import { describe, it, expect, beforeEach, vi } from 'vitest'

vi.mock('../../../main/database', async () => {
  const Database = (await import('better-sqlite3')).default
  const db = new Database(':memory:')

  db.exec(`
    CREATE TABLE itens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      categoria TEXT NOT NULL,
      preco REAL NOT NULL DEFAULT 0 CHECK(preco >= 0),
      qtd_atual REAL NOT NULL DEFAULT 0 CHECK(qtd_atual >= 0),
      qtd_minima REAL NOT NULL CHECK(qtd_minima > 0),
      criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
      atualizado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(nome, categoria)
    );

    CREATE TABLE cardapio_pratos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      preco REAL NOT NULL DEFAULT 0 CHECK(preco >= 0)
    );

    CREATE TABLE cardapio_componentes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      prato_id INTEGER NOT NULL,
      item_id INTEGER NOT NULL,
      quantidade REAL NOT NULL CHECK(quantidade > 0),
      FOREIGN KEY (prato_id) REFERENCES cardapio_pratos(id) ON DELETE CASCADE,
      FOREIGN KEY (item_id) REFERENCES itens(id)
    );

    CREATE TABLE pedido (
      id_pedido INTEGER PRIMARY KEY AUTOINCREMENT,
      mesa INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'aberto' CHECK(status IN ('aberto', 'fechado')),
      valor REAL NOT NULL DEFAULT 0 CHECK(valor >= 0),
      criado_em TEXT NOT NULL,
      fechado_por TEXT,
      fechado_em TEXT
    );

    CREATE TABLE item_pedido (
      id_item_pedido INTEGER PRIMARY KEY AUTOINCREMENT,
      id_pedido INTEGER NOT NULL,
      id_prato INTEGER NOT NULL,
      quantidade REAL NOT NULL CHECK(quantidade > 0),
      preco_unitario REAL NOT NULL,
      UNIQUE (id_pedido, id_prato),
      FOREIGN KEY (id_pedido) REFERENCES pedido(id_pedido) ON DELETE CASCADE,
      FOREIGN KEY (id_prato) REFERENCES cardapio_pratos(id)
    );

    CREATE UNIQUE INDEX IF NOT EXISTS um_pedido_aberto_por_mesa
      ON pedido(mesa) WHERE status = 'aberto';

    CREATE TRIGGER IF NOT EXISTS bloquear_alteracao_pedido_fechado
    BEFORE UPDATE ON pedido
    WHEN OLD.status = 'fechado'
    BEGIN
      SELECT RAISE(ABORT, 'Pedido fechado não pode ter valor ou dados alterados.');
    END;
  `)

  return { getDatabase: () => db, initDatabase: () => db }
})

import { ControladorDePedido } from '../ControladorDePedido'
import { ControladorDeItem } from '../../itemControllers/ControladorDeItem'
import { getDatabase } from '../../../main/database'

const obterIdPedido = (p: unknown): number =>
  (p as { id?: number; idPedido?: number }).id ??
  (p as { id?: number; idPedido?: number }).idPedido ??
  0

function seedCardapioEInsumos() {
  const db = getDatabase()

  // Insumos no estoque via ControladorDeItem
  const carne = ControladorDeItem.criarItem({
    nome: 'Picanha',
    categoria: 'Carnes',
    preco: 80,
    qtdMinima: 2,
    qtdAtual: 10
  })

  const refrigerante = ControladorDeItem.criarItem({
    nome: 'Refrigerante Lata',
    categoria: 'Bebidas',
    preco: 5,
    qtdMinima: 4,
    qtdAtual: 12
  })

  // Pratos no cardápio
  const pratoCarneRes = db
    .prepare('INSERT INTO cardapio_pratos (nome, preco) VALUES (?, ?)')
    .run('Porção de Picanha', 65)
  const pratoCarneId = Number(pratoCarneRes.lastInsertRowid)

  const pratoRefriRes = db
    .prepare('INSERT INTO cardapio_pratos (nome, preco) VALUES (?, ?)')
    .run('Refrigerante', 8)
  const pratoRefriId = Number(pratoRefriRes.lastInsertRowid)

  // Composição dos pratos
  db.prepare(
    'INSERT INTO cardapio_componentes (prato_id, item_id, quantidade) VALUES (?, ?, ?)'
  ).run(pratoCarneId, carne.id, 1.5)

  db.prepare(
    'INSERT INTO cardapio_componentes (prato_id, item_id, quantidade) VALUES (?, ?, ?)'
  ).run(pratoRefriId, refrigerante.id, 1)

  return { carne, refrigerante, pratoCarneId, pratoRefriId }
}

describe('US6 - Controlador de Pedido', () => {
  let carneId: number
  let refriId: number
  let pratoCarneId: number
  let pratoRefriId: number

  beforeEach(() => {
    const db = getDatabase()
    db.exec(`
      DELETE FROM item_pedido;
      DELETE FROM pedido;
      DELETE FROM cardapio_componentes;
      DELETE FROM cardapio_pratos;
      DELETE FROM itens;
    `)

    const seeded = seedCardapioEInsumos()
    carneId = seeded.carne.id
    refriId = seeded.refrigerante.id
    pratoCarneId = seeded.pratoCarneId
    pratoRefriId = seeded.pratoRefriId
  })

  describe('Criação e validações iniciais', () => {
    it('cria pedido com status aberto, calcula valor e aparece na lista de abertos', () => {
      const pedido = ControladorDePedido.criarPedido(1, [
        { pratoId: pratoCarneId, quantidade: 1 },
        { pratoId: pratoRefriId, quantidade: 2 }
      ])
      const pedidoId = obterIdPedido(pedido)

      expect(pedido.status).toBe('aberto')
      expect(pedido.mesa).toBe(1)
      expect(pedido.valor).toBe(81) // 65 + (2 * 8)
      expect(pedido.itens).toHaveLength(2)

      const abertos = ControladorDePedido.listarAbertos()
      expect(abertos).toHaveLength(1)
      expect(obterIdPedido(abertos[0])).toBe(pedidoId)
    })

    it('rejeita pedido sem mesa ou com mesa inválida', () => {
      expect(() =>
        ControladorDePedido.criarPedido(undefined as any, [{ pratoId: pratoRefriId, quantidade: 1 }])
      ).toThrow('A mesa é obrigatória.')

      for (const mesaInvalida of [0, -2, 1.5, NaN]) {
        expect(() =>
          ControladorDePedido.criarPedido(mesaInvalida, [{ pratoId: pratoRefriId, quantidade: 1 }])
        ).toThrow('Informe uma mesa válida')
      }
    })

    it('rejeita pedido sem itens', () => {
      expect(() => ControladorDePedido.criarPedido(1, [])).toThrow(
        'O pedido precisa ter ao menos um item.'
      )
    })

    it('impede criar segundo pedido aberto para a mesma mesa', () => {
      ControladorDePedido.criarPedido(3, [{ pratoId: pratoRefriId, quantidade: 1 }])

      expect(() =>
        ControladorDePedido.criarPedido(3, [{ pratoId: pratoRefriId, quantidade: 2 }])
      ).toThrow('já possui um pedido aberto')
    })

    it('consolida quantidades quando o mesmo prato é enviado mais de uma vez', () => {
      const pedido = ControladorDePedido.criarPedido(2, [
        { pratoId: pratoRefriId, quantidade: 1 },
        { pratoId: pratoRefriId, quantidade: 3 }
      ])

      expect(pedido.itens).toHaveLength(1)
      expect(pedido.itens[0].quantidade).toBe(4)
      expect(pedido.valor).toBe(32)
    })

    it.each([0, -1, NaN])('rejeita quantidade inválida (%s)', (qtdInvalida) => {
      expect(() =>
        ControladorDePedido.criarPedido(1, [{ pratoId: pratoRefriId, quantidade: qtdInvalida }])
      ).toThrow('Informe uma quantidade válida')
    })

    it('rejeita quantidade decimal para prato que não aceita decimal', () => {
      expect(() =>
        ControladorDePedido.criarPedido(1, [{ pratoId: pratoRefriId, quantidade: 1.5 }])
      ).toThrow('não aceita quantidade decimal')
    })
  })

  describe('Atualização de pedido aberto', () => {
    it('atualiza itens e recalcula o valor sem baixar estoque antes do fechamento', () => {
      const criado = ControladorDePedido.criarPedido(4, [
        { pratoId: pratoRefriId, quantidade: 1 }
      ])
      const criadoId = obterIdPedido(criado)

      const atualizado = ControladorDePedido.atualizarPedido(criadoId, [
        { pratoId: pratoRefriId, quantidade: 2 },
        { pratoId: pratoCarneId, quantidade: 1 }
      ])

      expect(atualizado.valor).toBe(81) // (2 * 8) + 65
      expect(atualizado.itens).toHaveLength(2)

      // Estoque não deve alterar na edição de pedido aberto
      expect(ControladorDeItem.buscarPorId(refriId)?.qtdAtual).toBe(12)
      expect(ControladorDeItem.buscarPorId(carneId)?.qtdAtual).toBe(10)
    })

    it('bloqueia atualização quando o pedido já está fechado', () => {
      const criado = ControladorDePedido.criarPedido(5, [
        { pratoId: pratoRefriId, quantidade: 1 }
      ])
      const criadoId = obterIdPedido(criado)

      ControladorDePedido.fecharPedido(criadoId, 'atendente1')

      expect(() =>
        ControladorDePedido.atualizarPedido(criadoId, [{ pratoId: pratoRefriId, quantidade: 3 }])
      ).toThrow('Pedido fechado não pode ser alterado.')
    })
  })

  describe('Fechamento de pedido, estoque e alertas', () => {
    it('fecha pedido, registra responsável e data, baixa composição e dispara alerta de estoque mínimo', () => {
      // Ajusta refrigerante para que 9 unidades consumidas deixem 0 <= qtdMinima (4)
      ControladorDeItem.atualizarQuantidade(refriId, 9)

      const pedido = ControladorDePedido.criarPedido(6, [
        { pratoId: pratoCarneId, quantidade: 2 }, // consome 3.0 de Picanha -> sobra 7.0 (> 2)
        { pratoId: pratoRefriId, quantidade: 9 } // consome 9.0 de Refrigerante -> sobra 0.0 (<= 4)
      ])
      const pedidoId = obterIdPedido(pedido)

      const resultado = ControladorDePedido.fecharPedido(pedidoId, 'caixa_ana')

      expect(resultado.pedido.status).toBe('fechado')
      expect(resultado.pedido.fechadoPor).toBe('caixa_ana')
      expect(resultado.pedido.fechadoEm).toBeInstanceOf(Date)
      expect(resultado.pedido.valor).toBe(202) // (2 * 65) + (9 * 8)

      expect(ControladorDeItem.buscarPorId(carneId)?.qtdAtual).toBe(7)
      expect(ControladorDeItem.buscarPorId(refriId)?.qtdAtual).toBe(0)

      expect(resultado.itensEmAlerta.map((i) => i.id)).toContain(refriId)
      expect(resultado.itensEmAlerta.map((i) => i.id)).not.toContain(carneId)
    })

    it('bloqueia fechamento e não baixa estoque quando algum insumo é insuficiente', () => {
      // Picanha tem 10 disponíveis; 7 porções exigem 10.5
      const pedido = ControladorDePedido.criarPedido(7, [
        { pratoId: pratoCarneId, quantidade: 7 }
      ])
      const pedidoId = obterIdPedido(pedido)

      expect(() => ControladorDePedido.fecharPedido(pedidoId, 'caixa_ana')).toThrow(
        'Estoque insuficiente para:'
      )

      const lido = ControladorDePedido.buscarPorId(pedidoId)
      expect(lido?.status).toBe('aberto')
      expect(ControladorDeItem.buscarPorId(carneId)?.qtdAtual).toBe(10)
    })

    it('impede fechar o mesmo pedido duas vezes ou baixar estoque em duplicidade', () => {
      const pedido = ControladorDePedido.criarPedido(8, [
        { pratoId: pratoRefriId, quantidade: 2 }
      ])
      const pedidoId = obterIdPedido(pedido)

      ControladorDePedido.fecharPedido(pedidoId, 'caixa_ana')

      expect(() => ControladorDePedido.fecharPedido(pedidoId, 'caixa_ana')).toThrow(
        'Este pedido já foi fechado.'
      )
      expect(ControladorDeItem.buscarPorId(refriId)?.qtdAtual).toBe(10)
    })
  })
})