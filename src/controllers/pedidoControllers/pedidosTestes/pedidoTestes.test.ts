import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => caminhoBanco } }))

import { ControladorDePedido } from '../ControladorDePedido'
import { ControladorDeItem } from '../../itemControllers/ControladorDeItem'
import { ControladorDeCardapio } from '../../cardapioControllers/ControladorDeCardapio'
import { getDatabase, initDatabase } from '../../../main/database'

const caminhoBanco = mkdtempSync(join(tmpdir(), 'casa-do-almoco-pedidos-'))

beforeAll(() => {
  initDatabase()
  getDatabase().prepare('INSERT INTO user (id_user, nome, email, senha) VALUES (?, ?, ?, ?)').run(
    1, 'Caixa', 'caixa@example.com', 'hash-de-teste'
  )
})

afterAll(() => {
  getDatabase().close()
  rmSync(caminhoBanco, { recursive: true, force: true })
})

const obterIdPedido = (p: unknown): number =>
  (p as { id?: number; idPedido?: number }).id ??
  (p as { id?: number; idPedido?: number }).idPedido ??
  0

function seedCardapioEInsumos() {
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

  const pratoCarne = ControladorDeCardapio.criarPrato({
    nome: 'Porção de Picanha',
    preco: 65,
    componentes: [{ nome: 'picanha', quantidade: 1500, unidade: 'g' }]
  }, 1)

  const pratoRefri = ControladorDeCardapio.criarPrato({
    nome: 'Refrigerante',
    preco: 8,
    componentes: [{ nome: refrigerante.nome, quantidade: 1, unidade: 'unid.' }]
  }, 1)

  const pratoCarneId = pratoCarne.id
  const pratoRefriId = pratoRefri.id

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
      DELETE FROM financeiro;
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

  it('migra item_pedido preservando linhas, chaves, sequência, índices e triggers', () => {
    const db = getDatabase()
    const pedido = ControladorDePedido.criarPedido(1, [{ pratoId: pratoRefriId, quantidade: 2 }], 1)
    const idPedido = obterIdPedido(pedido)
    db.exec(`
      DROP TABLE item_pedido;
      CREATE TABLE item_pedido (
        id_item_pedido INTEGER PRIMARY KEY AUTOINCREMENT,
        id_pedido INTEGER NOT NULL REFERENCES pedido(id_pedido) ON DELETE CASCADE,
        id_prato INTEGER NOT NULL REFERENCES cardapio_pratos(id),
        quantidade REAL NOT NULL CHECK(quantidade > 0),
        preco_unitario REAL NOT NULL,
        UNIQUE (id_pedido, id_prato)
      );
      CREATE INDEX idx_teste_item_prato ON item_pedido(id_prato);
      CREATE TRIGGER trg_teste_item_quantidade BEFORE UPDATE OF quantidade ON item_pedido
      WHEN NEW.quantidade > 1000
      BEGIN
        SELECT RAISE(ABORT, 'Quantidade acima do limite de teste.');
      END;
    `)
    db.prepare('INSERT INTO item_pedido VALUES (?, ?, ?, ?, ?)').run(112, idPedido, pratoRefriId, 2, 8)
    db.prepare('UPDATE sqlite_sequence SET seq = 200 WHERE name = ?').run('item_pedido')

    try {
      initDatabase()
      expect(db.pragma('foreign_keys', { simple: true })).toBe(1)
      expect(db.pragma('foreign_key_check')).toEqual([])
      expect(ControladorDePedido.buscarPorId(idPedido)?.itens).toEqual([
        { id: 112, pratoId: pratoRefriId, nome: 'Refrigerante', quantidade: 2, precoUnitario: 8, subTotal: 16 }
      ])
      expect(db.pragma('index_list(item_pedido)')).toContainEqual(
        expect.objectContaining({ name: 'idx_teste_item_prato' })
      )
      expect(() => db.prepare('UPDATE item_pedido SET quantidade = 1001 WHERE id_item_pedido = 112').run())
        .toThrow('Quantidade acima do limite de teste.')

      const novo = ControladorDePedido.criarPedido(2, [
        { pratoId: null, nome: 'Molho extra', quantidade: 1, precoUnitario: 2 }
      ], 1)
      expect(novo.itens[0].id).toBeGreaterThan(200)
      initDatabase()
      expect(ControladorDePedido.buscarPorId(obterIdPedido(novo))).toEqual(novo)
    } finally {
      db.exec('DROP TRIGGER IF EXISTS trg_teste_item_quantidade; DROP INDEX IF EXISTS idx_teste_item_prato;')
    }
  })

  describe('Criação e validações iniciais', () => {
    it('cria pedido com status aberto, calcula valor e aparece na lista de abertos', () => {
      const pedido = ControladorDePedido.criarPedido(1, [
        { pratoId: pratoCarneId, quantidade: 1 },
        { pratoId: pratoRefriId, quantidade: 2 }
      ], 1)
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
        ControladorDePedido.criarPedido(undefined as any, [{ pratoId: pratoRefriId, quantidade: 1 }], 1)
      ).toThrow('A mesa é obrigatória.')

      for (const mesaInvalida of [0, -2, 1.5, NaN]) {
        expect(() =>
          ControladorDePedido.criarPedido(mesaInvalida, [{ pratoId: pratoRefriId, quantidade: 1 }], 1)
        ).toThrow('Informe uma mesa válida')
      }
    })

    it('rejeita pedido sem itens', () => {
      expect(() => ControladorDePedido.criarPedido(1, [], 1)).toThrow(
        'O pedido precisa ter ao menos um item.'
      )
    })

    it('impede criar segundo pedido aberto para a mesma mesa', () => {
      const existente = ControladorDePedido.criarPedido(3, [{ pratoId: pratoRefriId, quantidade: 1 }], 1)

      expect(() =>
        ControladorDePedido.criarPedido(3, [{ pratoId: pratoRefriId, quantidade: 2 }], 1)
      ).toThrow(new Error(`MESA_OCUPADA:${obterIdPedido(existente)}`))
      expect(ControladorDePedido.listarAbertos()).toEqual([existente])
    })

    it('consolida quantidades quando o mesmo prato é enviado mais de uma vez', () => {
      const pedido = ControladorDePedido.criarPedido(2, [
        { pratoId: pratoRefriId, quantidade: 1 },
        { pratoId: pratoRefriId, quantidade: 3 }
      ], 1)

      expect(pedido.itens).toHaveLength(1)
      expect(pedido.itens[0].quantidade).toBe(4)
      expect(pedido.valor).toBe(32)
    })

    it('cria pedido com item avulso e calcula o valor total corretamente', () => {
      const pedido = ControladorDePedido.criarPedido(2, [
        { pratoId: null, nome: ' Porção extra de baião ', quantidade: 1, precoUnitario: 4.25 },
        { nome: 'Porção extra de baião', quantidade: 2, precoUnitario: 4.25 },
        { nome: 'Porção extra de baião', quantidade: 1, precoUnitario: 5 },
        { nome: 'Cortesia', quantidade: 1, precoUnitario: 0 }
      ], 1)

      expect(pedido.valor).toBe(17.75)
      expect(pedido.itens).toEqual([
        { id: expect.any(Number), pratoId: null, nome: 'Porção extra de baião', quantidade: 3, precoUnitario: 4.25, subTotal: 12.75 },
        { id: expect.any(Number), pratoId: null, nome: 'Porção extra de baião', quantidade: 1, precoUnitario: 5, subTotal: 5 },
        { id: expect.any(Number), pratoId: null, nome: 'Cortesia', quantidade: 1, precoUnitario: 0, subTotal: 0 }
      ])
      expect(new Set(pedido.itens.map((item) => item.id)).size).toBe(3)
      expect(ControladorDePedido.listarAbertos()).toEqual([pedido])
    })

    it('rejeita avulso com nome curto, preço negativo ou não finito', () => {
      expect(() => ControladorDePedido.criarPedido(2, [
        { nome: '  ab  ', quantidade: 1, precoUnitario: 2 }
      ], 1)).toThrow('mais de 2 caracteres')
      for (const precoUnitario of [-1, NaN, Infinity]) {
        expect(() => ControladorDePedido.criarPedido(2, [
          { nome: 'Molho extra', quantidade: 1, precoUnitario }
        ], 1)).toThrow('maior ou igual a zero')
      }
      expect(ControladorDePedido.listarAbertos()).toEqual([])
    })

    it.each([0, -1, NaN])('rejeita quantidade inválida (%s)', (qtdInvalida) => {
      expect(() =>
        ControladorDePedido.criarPedido(1, [{ pratoId: pratoRefriId, quantidade: qtdInvalida }], 1)
      ).toThrow('Informe uma quantidade válida')
    })

    it('rejeita quantidade decimal para prato que não aceita decimal', () => {
      expect(() =>
        ControladorDePedido.criarPedido(1, [{ pratoId: pratoRefriId, quantidade: 1.5 }], 1)
      ).toThrow('não aceita quantidade decimal')
    })
  })

  describe('Atualização de pedido aberto', () => {
    it('atualiza pedido adicionando um item avulso a um pedido existente', () => {
      const criado = ControladorDePedido.criarPedido(4, [{ pratoId: pratoRefriId, quantidade: 1 }], 1)
      const id = obterIdPedido(criado)
      getDatabase().prepare('UPDATE cardapio_pratos SET preco = ? WHERE id = ?').run(10, pratoRefriId)

      const atualizado = ControladorDePedido.atualizarPedido(id, [
        { pratoId: pratoRefriId, quantidade: 2 },
        { pratoId: null, nome: 'Porção extra de baião', quantidade: 3, precoUnitario: 5.5 }
      ])

      expect(atualizado.valor).toBe(32.5)
      expect(atualizado.itens).toMatchObject([
        { pratoId: pratoRefriId, quantidade: 2, precoUnitario: 8, subTotal: 16 },
        { pratoId: null, nome: 'Porção extra de baião', quantidade: 3, precoUnitario: 5.5, subTotal: 16.5 }
      ])
      expect(ControladorDePedido.buscarPorId(id)).toEqual(atualizado)
      expect(ControladorDeItem.buscarPorId(refriId)?.qtdAtual).toBe(12)

      const semAvulso = ControladorDePedido.atualizarPedido(id, [
        { pratoId: pratoRefriId, quantidade: 2 }
      ])
      expect(semAvulso.itens).toHaveLength(1)
      expect(semAvulso.valor).toBe(16)
    })

    it('atualiza itens e recalcula o valor sem baixar estoque antes do fechamento', () => {
      const criado = ControladorDePedido.criarPedido(4, [
        { pratoId: pratoRefriId, quantidade: 1 }
      ], 1)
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
      ], 1)
      const criadoId = obterIdPedido(criado)

      ControladorDePedido.fecharPedido(criadoId, 'atendente1')

      expect(() =>
        ControladorDePedido.atualizarPedido(criadoId, [{ pratoId: pratoRefriId, quantidade: 3 }])
      ).toThrow('Pedido fechado não pode ser alterado.')
    })
  })

  describe('Fechamento de pedido, estoque e alertas', () => {
    it('fecha pedido e registra receita no financeiro', () => {
      const pedido = ControladorDePedido.criarPedido(6, [
        { pratoId: pratoRefriId, quantidade: 2 },
        { nome: 'Molho extra', quantidade: 1, precoUnitario: 3.5 }
      ], 1)
      const idPedido = obterIdPedido(pedido)
      const consultarLancamentos = getDatabase().prepare(
        'SELECT pedido_id, tipo, valor FROM financeiro WHERE pedido_id = ?'
      )
      expect(consultarLancamentos.all(idPedido)).toEqual([])

      const { pedido: fechado } = ControladorDePedido.fecharPedido(idPedido, 1)

      expect(fechado.status).toBe('fechado')
      expect(fechado.valor).toBe(19.5)
      expect(() => ControladorDePedido.fecharPedido(idPedido, 1)).toThrow('já foi fechado')
      expect(consultarLancamentos.all(idPedido)).toEqual([
        { pedido_id: idPedido, tipo: 'receita', valor: fechado.valor }
      ])
    })

    it('desfaz o fechamento e a baixa de estoque se a receita falhar', () => {
      const pedido = ControladorDePedido.criarPedido(6, [{ pratoId: pratoRefriId, quantidade: 2 }], 1)
      const idPedido = obterIdPedido(pedido)
      const estoqueAntes = ControladorDeItem.buscarPorId(refriId)
      const db = getDatabase()
      db.exec(`
        CREATE TEMP TRIGGER testar_falha_financeiro
        BEFORE INSERT ON financeiro
        BEGIN
          SELECT RAISE(ABORT, 'Falha no financeiro para o teste');
        END;
      `)

      try {
        expect(() => ControladorDePedido.fecharPedido(idPedido, 1)).toThrow('Falha ao fechar o pedido')
        expect(ControladorDePedido.buscarPorId(idPedido)).toEqual(pedido)
        expect(ControladorDeItem.buscarPorId(refriId)).toEqual(estoqueAntes)
        expect(db.prepare('SELECT id FROM financeiro').all()).toEqual([])
      } finally {
        db.exec('DROP TRIGGER testar_falha_financeiro')
      }

      expect(ControladorDePedido.fecharPedido(idPedido, 1).pedido.status).toBe('fechado')
    })

    it('mantém aberto um pedido sem valor quando a receita exige um total positivo', () => {
      const pedido = ControladorDePedido.criarPedido(6, [
        { nome: 'Cortesia', quantidade: 1, precoUnitario: 0 }
      ], 1)
      const idPedido = obterIdPedido(pedido)

      expect(() => ControladorDePedido.fecharPedido(idPedido, 1)).toThrow('maior que zero')
      expect(ControladorDePedido.buscarPorId(idPedido)).toEqual(pedido)
      expect(getDatabase().prepare('SELECT id FROM financeiro').all()).toEqual([])
    })

    it('fecha pedido, registra responsável e data, baixa composição e dispara alerta de estoque mínimo', () => {
      // Ajusta refrigerante para que 9 unidades consumidas deixem 0 <= qtdMinima (4)
      ControladorDeItem.atualizarQuantidade(refriId, 9)

      const pedido = ControladorDePedido.criarPedido(6, [
        { pratoId: pratoCarneId, quantidade: 2 }, // consome 3.0 de Picanha -> sobra 7.0 (> 2)
        { pratoId: pratoRefriId, quantidade: 9 } // consome 9.0 de Refrigerante -> sobra 0.0 (<= 4)
      ], 1)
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

    it('fecha pedido com item avulso sem dar baixa no estoque e sem quebrar', () => {
      const pedido = ControladorDePedido.criarPedido(6, [
        { pratoId: null, nome: 'Refrigerante Lata', quantidade: 0.5, precoUnitario: 2.01 },
        { pratoId: null, nome: 'Molho extra', quantidade: 0.5, precoUnitario: 2.01 }
      ], 1)
      const resultado = ControladorDePedido.fecharPedido(obterIdPedido(pedido), 1)

      expect(resultado.pedido.status).toBe('fechado')
      expect(resultado.pedido.valor).toBe(2.02)
      expect(resultado.pedido.valor).toBe(pedido.valor)
      expect(resultado.itensEmAlerta).toEqual([])
      expect(ControladorDeItem.buscarPorId(refriId)?.qtdAtual).toBe(12)
      expect(ControladorDePedido.listarFechados()).toEqual([resultado.pedido])
    })

    it('dá baixa apenas nos pratos ao fechar um pedido misto', () => {
      const pedido = ControladorDePedido.criarPedido(6, [
        { pratoId: pratoRefriId, quantidade: 2 },
        { nome: 'Refrigerante Lata', quantidade: 3, precoUnitario: 5 }
      ], 1)

      const resultado = ControladorDePedido.fecharPedido(obterIdPedido(pedido), 1)
      expect(resultado.pedido.valor).toBe(31)
      expect(ControladorDeItem.buscarPorId(refriId)?.qtdAtual).toBe(10)
    })

    it('bloqueia fechamento e não baixa estoque quando algum insumo é insuficiente', () => {
      // Picanha tem 10 disponíveis; 7 porções exigem 10.5
      const pedido = ControladorDePedido.criarPedido(7, [
        { pratoId: pratoCarneId, quantidade: 7 }
      ], 1)
      const pedidoId = obterIdPedido(pedido)

      expect(() => ControladorDePedido.fecharPedido(pedidoId, 'caixa_ana')).toThrow(
        'Estoque insuficiente para:'
      )

      const lido = ControladorDePedido.buscarPorId(pedidoId)
      expect(lido?.status).toBe('aberto')
      expect(ControladorDeItem.buscarPorId(carneId)?.qtdAtual).toBe(10)
    })

    it('mantém o pedido aberto se o nome do componente apontar para mais de um insumo', () => {
      ControladorDeItem.criarItem({
        nome: 'Refrigerante Lata',
        categoria: 'Alimentos Não Perecíveis',
        preco: 1,
        qtdMinima: 1,
        qtdAtual: 20
      })
      const pedido = ControladorDePedido.criarPedido(8, [{ pratoId: pratoRefriId, quantidade: 2 }], 1)
      const id = obterIdPedido(pedido)

      expect(() => ControladorDePedido.fecharPedido(id, 1)).toThrow('um único item de estoque')
      expect(ControladorDePedido.buscarPorId(id)?.status).toBe('aberto')
      expect(ControladorDeItem.buscarPorId(refriId)?.qtdAtual).toBe(12)
    })

    it('impede fechar o mesmo pedido duas vezes ou baixar estoque em duplicidade', () => {
      const pedido = ControladorDePedido.criarPedido(8, [
        { pratoId: pratoRefriId, quantidade: 2 }
      ], 1)
      const pedidoId = obterIdPedido(pedido)

      ControladorDePedido.fecharPedido(pedidoId, 'caixa_ana')

      expect(() => ControladorDePedido.fecharPedido(pedidoId, 'caixa_ana')).toThrow(
        'Este pedido já foi fechado.'
      )
      expect(ControladorDeItem.buscarPorId(refriId)?.qtdAtual).toBe(10)
    })
  })

  describe('Usuário que registrou o pedido', () => {
    it('grava criado_por e o nome do usuário ao criar', () => {
      const pedido = ControladorDePedido.criarPedido(30, [{ pratoId: pratoRefriId, quantidade: 1 }], 1)

      expect(pedido.criadoPorId).toBe(1)
      expect(pedido.criadoPorNome).toBe('Caixa')
      expect(ControladorDePedido.buscarPorId(obterIdPedido(pedido))).toEqual(pedido)
    })

    it('mantém o criador ao atualizar e ao fechar o pedido', () => {
      const pedido = ControladorDePedido.criarPedido(31, [{ pratoId: pratoRefriId, quantidade: 1 }], 1)
      const id = obterIdPedido(pedido)

      const atualizado = ControladorDePedido.atualizarPedido(id, [{ pratoId: pratoRefriId, quantidade: 2 }])
      expect(atualizado.criadoPorId).toBe(1)
      expect(atualizado.criadoPorNome).toBe('Caixa')

      const { pedido: fechado } = ControladorDePedido.fecharPedido(id, 1)
      expect(fechado.criadoPorId).toBe(1)
      expect(fechado.criadoPorNome).toBe('Caixa')
    })

    it.each([undefined, null, 0, -1, 1.5, '1', 9999])('rejeita usuário inválido %s', (usuario) => {
      expect(() =>
        ControladorDePedido.criarPedido(
          32,
          [{ pratoId: pratoRefriId, quantidade: 1 }],
          usuario as unknown as number
        )
      ).toThrow('Usuário não identificado.')
      expect(getDatabase().prepare('SELECT COUNT(*) AS n FROM pedido').get()).toEqual({ n: 0 })
    })

    it('apagar o usuário mantém o pedido e o nome snapshot (SET NULL)', () => {
      const db = getDatabase()
      db.prepare('INSERT INTO user (id_user, nome, email, senha) VALUES (?, ?, ?, ?)').run(
        2, 'Temporário', 'temporario@example.com', 'hash-de-teste'
      )
      const pedido = ControladorDePedido.criarPedido(33, [{ pratoId: pratoRefriId, quantidade: 1 }], 2)
      db.prepare('DELETE FROM user WHERE id_user = ?').run(2)

      const lido = ControladorDePedido.buscarPorId(obterIdPedido(pedido))
      expect(lido?.criadoPorId).toBeNull()
      expect(lido?.criadoPorNome).toBe('Temporário')
    })

    it('adiciona criado_por em um banco antigo sem perder os pedidos existentes', () => {
      const db = getDatabase()
      const pedido = ControladorDePedido.criarPedido(34, [{ pratoId: pratoRefriId, quantidade: 1 }], 1)
      const id = obterIdPedido(pedido)
      db.pragma('foreign_keys = OFF')
      try {
        db.exec(`
          CREATE TABLE pedido_antigo (
            id_pedido INTEGER PRIMARY KEY AUTOINCREMENT,
            mesa INTEGER NOT NULL,
            status TEXT NOT NULL DEFAULT 'aberto' CHECK(status IN ('aberto', 'fechado')),
            valor REAL NOT NULL DEFAULT 0 CHECK(valor >= 0),
            criado_em TEXT NOT NULL,
            fechado_por TEXT,
            fechado_em TEXT
          );
          INSERT INTO pedido_antigo (id_pedido, mesa, status, valor, criado_em, fechado_por, fechado_em)
          SELECT id_pedido, mesa, status, valor, criado_em, fechado_por, fechado_em FROM pedido;
          DROP TABLE pedido;
          ALTER TABLE pedido_antigo RENAME TO pedido;
        `)
      } finally {
        db.pragma('foreign_keys = ON')
      }

      initDatabase()

      const colunas = (db.pragma('table_info(pedido)') as { name: string }[]).map(({ name }) => name)
      expect(colunas).toEqual(expect.arrayContaining(['criado_por', 'criado_por_nome']))
      expect(ControladorDePedido.buscarPorId(id)).toEqual({
        ...pedido,
        criadoPorId: null,
        criadoPorNome: 'Não informado'
      })
    })
  })
})