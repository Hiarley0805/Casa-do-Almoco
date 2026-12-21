import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => caminhoBanco } }))

import { ControladorDePedido } from '../ControladorDePedido'
import { ControladorDeItem } from '../../itemControllers/ControladorDeItem'
import { ControladorDeCardapio } from '../../cardapioControllers/ControladorDeCardapio'
import { ControladorDeUsuario } from '../../usuarioControllers/ControladorDeUsuario'
import { getDatabase, initDatabase } from '../../../main/database'
import { QueryFinanceiro } from '../../../models/queryFinanceiro/queryFinanceiro'
import type { ComponentePratoInput, NovoPratoInput, PratoModel } from '../../../models/Prato'
import type { ItemModel } from '../../../models/Item'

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
      DELETE FROM historico_item_estoque;
      DELETE FROM item_pedido;
      DELETE FROM pedido;
      DELETE FROM cardapio_componentes;
      DELETE FROM cardapio_componentes_cadastro;
      DELETE FROM cardapio_pratos;
      DELETE FROM itens;
      DELETE FROM user WHERE id_user <> 1;
    `)

    const seeded = seedCardapioEInsumos()
    carneId = seeded.carne.id
    refriId = seeded.refrigerante.id
    pratoCarneId = seeded.pratoCarneId
    pratoRefriId = seeded.pratoRefriId
  })

  it('persiste o atendente da criação após editar, fechar, consultar e remover o usuário', () => {
    const db = getDatabase()
    const idAtendente = Number(db.prepare('INSERT INTO user (nome, email, senha) VALUES (?, ?, ?)')
      .run('Ana Atendente', 'ana-atendente@example.com', 'hash').lastInsertRowid)
    const pedido = ControladorDePedido.criarPedido(1, [{ pratoId: pratoRefriId, quantidade: 1 }], idAtendente)
    const id = obterIdPedido(pedido)
    expect(pedido.usuarioNome).toBe('Ana Atendente')
    expect(ControladorDePedido.atualizarPedido(id, [{ pratoId: pratoRefriId, quantidade: 2 }]).usuarioNome)
      .toBe('Ana Atendente')
    ControladorDePedido.fecharPedido(id, 1)
    ControladorDeUsuario.removerUsuario(idAtendente)
    expect(db.prepare('SELECT atendente_nome FROM pedido WHERE id_pedido = ?').get(id))
      .toEqual({ atendente_nome: 'Ana Atendente' })
    expect(ControladorDePedido.buscarPorId(id)?.usuarioNome).toBe('Ana Atendente')
    expect(ControladorDePedido.listarFechados()[0].usuarioNome).toBe('Ana Atendente')
  })

  it('rejeita um atendente inexistente antes de persistir o pedido', () => {
    expect(() => ControladorDePedido.criarPedido(1, [{ pratoId: pratoRefriId, quantidade: 1 }], 999999))
      .toThrow('Usuário não identificado.')
    expect(ControladorDePedido.listarAbertos()).toEqual([])
  })

  it('edita avulso vinculado e soma seu consumo ao do prato sem apagar o item do estoque', () => {
    const pedido = ControladorDePedido.criarPedido(1, [{ pratoId: pratoRefriId, quantidade: 2 }], 1)
    const id = obterIdPedido(pedido)
    const avulso = { pratoId: null, itemId: refriId, nome: 'Nome enviado', quantidade: 3, precoUnitario: 5 } as const
    const atualizado = ControladorDePedido.atualizarPedido(id, [
      { pratoId: pratoRefriId, quantidade: 2 }, avulso
    ])
    expect(atualizado.itens[1]).toMatchObject({ itemId: refriId, nome: 'Refrigerante Lata', quantidade: 3 })
    expect(ControladorDeItem.buscarPorId(refriId)?.qtdAtual).toBe(12)
    const fechado = ControladorDePedido.fecharPedido(id, 1).pedido
    expect(fechado.valor).toBe(31)
    expect(ControladorDeItem.buscarPorId(refriId)?.qtdAtual).toBe(7)
    expect(ControladorDePedido.listarFechados()[0].itens[1].itemId).toBe(refriId)
    expect(() => ControladorDePedido.fecharPedido(id, 1)).toThrow('já foi fechado')
    expect(ControladorDeItem.buscarPorId(refriId)?.qtdAtual).toBe(7)
  })

  it('rejeita avulso vinculado inexistente ou fracionado em unidades inteiras', () => {
    for (const entrada of [
      { itemId: 999999, quantidade: 1 }, { itemId: refriId, quantidade: 0.5 }
    ]) {
      expect(() => ControladorDePedido.criarPedido(1, [
        { ...entrada, nome: 'Refrigerante Lata', precoUnitario: 5 }
      ], 1)).toThrow()
    }
    expect(ControladorDePedido.listarAbertos()).toEqual([])
  })

  it('bloqueia alteração de unidade e exclusão do avulso em uso sem perder o vínculo', () => {
    const item = ControladorDeItem.criarItem({
      nome: 'Extra', categoria: 'Bebidas', unidade: 'L', preco: 5, qtdAtual: 1, qtdMinima: 0.1
    })
    const pedido = ControladorDePedido.criarPedido(1, [
      { itemId: item.id, nome: item.nome, quantidade: 1, precoUnitario: 5 }
    ], 1)
    expect(() => ControladorDeItem.atualizarUnidade(item.id, 'ml')).toThrow('vinculado a pedidos')
    ControladorDePedido.fecharPedido(obterIdPedido(pedido), 1)
    expect(() => ControladorDeItem.removerItem(item.id)).toThrow('em uso em um pedido ou no histórico')
    expect(ControladorDeItem.buscarPorId(item.id)?.qtdAtual).toBe(0)
  })

  it('valida todos os consumos do avulso e dos pratos antes de baixar qualquer saldo', () => {
    const pedido = ControladorDePedido.criarPedido(1, [
      { pratoId: pratoRefriId, quantidade: 2 },
      { itemId: refriId, nome: 'Refrigerante Lata', quantidade: 11, precoUnitario: 5 },
      { pratoId: pratoCarneId, quantidade: 1 }
    ], 1)
    const id = obterIdPedido(pedido)
    expect(() => ControladorDePedido.fecharPedido(id, 1)).toThrow('Estoque insuficiente')
    expect(ControladorDeItem.buscarPorId(refriId)?.qtdAtual).toBe(12)
    expect(ControladorDeItem.buscarPorId(carneId)?.qtdAtual).toBe(10)
    expect(ControladorDePedido.buscarPorId(id)?.status).toBe('aberto')
    expect(getDatabase().prepare('SELECT id FROM financeiro WHERE pedido_id = ?').all(id)).toEqual([])
  })

  it('desfaz também a baixa de avulso vinculado quando o financeiro falha', () => {
    const pedido = ControladorDePedido.criarPedido(1, [
      { itemId: refriId, nome: 'Refrigerante Lata', quantidade: 1, precoUnitario: 5 }
    ], 1)
    const db = getDatabase()
    db.exec("CREATE TRIGGER falha_receita_avulso BEFORE INSERT ON financeiro BEGIN SELECT RAISE(ABORT, 'Falha'); END")
    try {
      expect(() => ControladorDePedido.fecharPedido(obterIdPedido(pedido), 1)).toThrow('Nenhuma alteração')
      expect(ControladorDeItem.buscarPorId(refriId)?.qtdAtual).toBe(12)
      expect(ControladorDePedido.buscarPorId(obterIdPedido(pedido))?.status).toBe('aberto')
    } finally {
      db.exec('DROP TRIGGER falha_receita_avulso')
    }
  })

  it('rejeita precisão superior a três casas na criação e mantém o pedido numa edição inválida', () => {
    expect(() => ControladorDePedido.criarPedido(1, [{ pratoId: pratoCarneId, quantidade: 1.0001 }], 1))
      .toThrow('três casas decimais')
    expect(ControladorDePedido.listarAbertos()).toEqual([])
    const pedido = ControladorDePedido.criarPedido(1, [{ pratoId: pratoCarneId, quantidade: 1 }], 1)
    expect(() => ControladorDePedido.atualizarPedido(obterIdPedido(pedido), [
      { itemId: carneId, nome: 'Picanha', quantidade: 0.0009, precoUnitario: 80 }
    ])).toThrow('três casas decimais')
    expect(ControladorDePedido.buscarPorId(obterIdPedido(pedido))).toEqual(pedido)
  })

  it('migra unidades de estoque mantendo o significado dos saldos legados', () => {
    const arroz = ControladorDeItem.criarItem({
      nome: 'Arroz Branco', categoria: 'Alimentos Não Perecíveis', preco: 10, qtdMinima: 1, qtdAtual: 7
    })
    const prato = ControladorDeCardapio.criarPrato({
      nome: 'Arroz', preco: 12, componentes: [{ nome: arroz.nome, quantidade: 1, unidade: 'unid.' }]
    }, 1)
    const db = getDatabase()
    db.prepare('UPDATE cardapio_componentes SET item_id = ? WHERE prato_id = ?').run(arroz.id, prato.id)
    db.exec('ALTER TABLE itens DROP COLUMN unidade')

    initDatabase()
    expect(ControladorDeItem.buscarPorId(carneId)?.unidade).toBe('kg')
    expect(ControladorDeItem.buscarPorId(refriId)?.unidade).toBe('unid.')
    expect(ControladorDeItem.buscarPorId(arroz.id)).toMatchObject({ unidade: 'sacos', qtdAtual: 7 })
    expect(ControladorDeCardapio.buscarPorId(prato.id)?.componentes[0].unidade).toBe('sacos')
    ControladorDeCardapio.removerPrato(pratoRefriId)
    ControladorDeItem.atualizarUnidade(refriId, 'caixas')
    initDatabase()
    expect(ControladorDeItem.buscarPorId(refriId)?.unidade).toBe('caixas')
    expect(db.pragma('foreign_key_check')).toEqual([])
  })

  it('bloqueia a exclusão de ingrediente usado por ID ou por nome legado', () => {
    const ingrediente = ControladorDeItem.criarItem({
      nome: 'Farinha', categoria: 'Alimentos Não Perecíveis', unidade: 'kg', preco: 5, qtdMinima: 1
    })
    const prato = ControladorDeCardapio.criarPrato({
      nome: 'Farofa', preco: 12,
      componentes: [{ itemId: ingrediente.id, nome: 'Farinha de trigo', quantidade: 500, unidade: 'g' }]
    }, 1)
    ControladorDeItem.atualizarQuantidade(carneId, 0)

    for (const id of [ingrediente.id, carneId]) {
      expect(() => ControladorDeItem.removerItem(id)).toThrow('está em uso no cardápio')
      expect(ControladorDeItem.buscarPorId(id)).not.toBeNull()
    }
    expect(() => ControladorDeItem.atualizarUnidade(ingrediente.id, 'sacos')).toThrow('medidas incompatíveis')

    ControladorDeCardapio.removerPrato(prato.id)
    expect(ControladorDeItem.removerItem(ingrediente.id)).toBe(true)
  })

  it('protege pratos referenciados em pedidos abertos e no histórico', () => {
    const pedido = ControladorDePedido.criarPedido(6, [{ pratoId: pratoRefriId, quantidade: 1 }], 1)
    const id = obterIdPedido(pedido)
    expect(() => ControladorDeCardapio.removerPrato(pratoRefriId)).toThrow('está em uso em um pedido aberto')
    ControladorDePedido.fecharPedido(id, 1)
    expect(() => ControladorDeCardapio.removerPrato(pratoRefriId)).toThrow('no histórico')
    expect(ControladorDePedido.buscarPorId(id)?.itens[0].nome).toBe('Refrigerante')
  })

  it('preserva pedidos, responsável histórico e receita quando um funcionário é removido', () => {
    const db = getDatabase()
    const funcionario = Number(db.prepare(
      "INSERT INTO user (nome, email, senha) VALUES ('Atendente', 'atendente@example.com', 'hash-de-teste')"
    ).run().lastInsertRowid)
    const pedido = ControladorDePedido.criarPedido(6, [{ pratoId: pratoRefriId, quantidade: 1 }], 1)
    const fechado = ControladorDePedido.fecharPedido(obterIdPedido(pedido), funcionario).pedido
    expect(fechado.fechadoPor).toBe('Atendente')
    expect(ControladorDePedido.listarFechados().find(p => p.id === fechado.id)?.fechadoPor).toBe('Atendente')
    expect(db.prepare('SELECT fechado_por FROM pedido WHERE id_pedido = ?').get(fechado.id))
      .toEqual({ fechado_por: 'Atendente' })
    const aberto = ControladorDePedido.criarPedido(7, [{ pratoId: pratoRefriId, quantidade: 1 }], 1)

    expect(ControladorDeUsuario.removerUsuario(funcionario)).toBe(true)
    expect(ControladorDePedido.buscarPorId(obterIdPedido(fechado))?.fechadoPor).toBe('Atendente')
    expect(db.prepare('SELECT valor FROM financeiro WHERE pedido_id = ?').get(fechado.id)).toEqual({ valor: 8 })
    expect(ControladorDePedido.fecharPedido(obterIdPedido(aberto), 1).pedido.status).toBe('fechado')
    expect(db.pragma('foreign_key_check')).toEqual([])
  })

  it('preserva nomes já gravados no responsável pelo fechamento', () => {
    const pedido = ControladorDePedido.criarPedido(6, [{ pratoId: pratoRefriId, quantidade: 1 }], 1)
    const fechado = ControladorDePedido.fecharPedido(obterIdPedido(pedido), 'Ana Caixa').pedido
    expect(fechado.fechadoPor).toBe('Ana Caixa')
    expect(ControladorDePedido.buscarPorId(obterIdPedido(fechado))?.fechadoPor).toBe('Ana Caixa')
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

    it('rejeita porções que exigem uma fração de refrigerante', () => {
      expect(() =>
        ControladorDePedido.criarPedido(1, [{ pratoId: pratoRefriId, quantidade: 1.5 }], 1)
      ).toThrow('O consumo de "Refrigerante Lata" deve ser inteiro')
    })
  })

  describe('Precisão do consumo convertido', () => {
    function cadastrarReceitaEmGramas(gramas: number): { insumo: ItemModel; entrada: NovoPratoInput; prato: PratoModel } {
      const insumo = ControladorDeItem.criarItem({
        nome: 'Farinha fina', categoria: 'Alimentos Não Perecíveis', unidade: 'kg',
        preco: 10, qtdAtual: 1, qtdMinima: 0.1
      })
      const entrada = {
        nome: 'Pequena porção', preco: 10,
        componentes: [{ itemId: insumo.id, nome: insumo.nome, unidade: 'g', quantidade: gramas }]
      }
      const prato = ControladorDeCardapio.criarPrato(entrada, 1)
      return { insumo, entrada, prato }
    }

    it.each([0.5, 0.999])('rejeita %s porção de 1 g antes de persistir qualquer linha', (quantidade) => {
      const { insumo, prato } = cadastrarReceitaEmGramas(1)
      expect(() => ControladorDePedido.criarPedido(1, [
        { pratoId: pratoRefriId, quantidade: 1 }, { pratoId: prato.id, quantidade }
      ], 1)).toThrow('três casas decimais')
      expect(ControladorDePedido.listarAbertos()).toEqual([])
      expect(getDatabase().prepare('SELECT * FROM item_pedido').all()).toEqual([])
      expect(ControladorDeItem.buscarPorId(insumo.id)?.qtdAtual).toBe(1)
      expect(ControladorDeItem.buscarPorId(refriId)?.qtdAtual).toBe(12)
    })

    it.each([
      { gramas: 2, quantidade: 0.5, saldo: 0.999 },
      { gramas: 1, quantidade: 1, saldo: 0.999 },
      { gramas: 100, quantidade: 0.3, saldo: 0.97 }
    ])('baixa exatamente $gramas g vezes $quantidade porção quando representável', ({ gramas, quantidade, saldo }) => {
      const { insumo, prato } = cadastrarReceitaEmGramas(gramas)
      const pedido = ControladorDePedido.criarPedido(1, [{ pratoId: prato.id, quantidade }], 1)
      ControladorDePedido.fecharPedido(obterIdPedido(pedido), 1)
      expect(ControladorDeItem.buscarPorId(insumo.id)?.qtdAtual).toBe(saldo)
    })

    it('preserva o pedido e seus itens quando uma edição exige consumo não representável', () => {
      const { insumo, prato } = cadastrarReceitaEmGramas(1)
      const pedido = ControladorDePedido.criarPedido(1, [{ pratoId: pratoRefriId, quantidade: 1 }], 1)
      const id = obterIdPedido(pedido)
      expect(() => ControladorDePedido.atualizarPedido(id, [
        { pratoId: pratoRefriId, quantidade: 2 }, { pratoId: prato.id, quantidade: 0.5 }
      ])).toThrow('três casas decimais')
      expect(ControladorDePedido.buscarPorId(id)).toEqual(pedido)
      expect(ControladorDeItem.buscarPorId(insumo.id)?.qtdAtual).toBe(1)
      expect(ControladorDeItem.buscarPorId(refriId)?.qtdAtual).toBe(12)
    })

    it('revalida a precisão ao fechar e preserva estoque, status e financeiro se a receita mudou', () => {
      const { insumo, entrada, prato } = cadastrarReceitaEmGramas(2)
      const pedido = ControladorDePedido.criarPedido(1, [
        { itemId: refriId, nome: 'Refrigerante Lata', quantidade: 1, precoUnitario: 5 },
        { pratoId: prato.id, quantidade: 0.5 }
      ], 1)
      const id = obterIdPedido(pedido)
      ControladorDeCardapio.atualizarPrato(prato.id, {
        ...entrada, componentes: [{ ...entrada.componentes[0], quantidade: 1 }]
      }, 1)
      expect(() => ControladorDePedido.fecharPedido(id, 1)).toThrow('três casas decimais')
      expect(ControladorDePedido.buscarPorId(id)).toEqual(pedido)
      expect(ControladorDeItem.buscarPorId(insumo.id)?.qtdAtual).toBe(1)
      expect(ControladorDeItem.buscarPorId(refriId)?.qtdAtual).toBe(12)
      expect(getDatabase().prepare('SELECT * FROM financeiro WHERE pedido_id = ?').all(id)).toEqual([])
    })
  })

  it('cria e fecha pedido com o nome curto do cadastro, ignorando o nome enviado para o vínculo', () => {
    const insumo = ControladorDeItem.criarItem({
      nome: 'Pó', categoria: 'Alimentos Não Perecíveis', unidade: 'kg',
      preco: 10, qtdAtual: 1, qtdMinima: 0.1
    })
    const pedido = ControladorDePedido.criarPedido(1, [
      { itemId: insumo.id, nome: '', quantidade: 0.125, precoUnitario: 10 }
    ], 1)
    const id = obterIdPedido(pedido)
    expect(pedido.itens[0]).toMatchObject({ itemId: insumo.id, nome: 'Pó' })
    expect(getDatabase().prepare('SELECT nome_avulso, item_estoque_id FROM item_pedido WHERE id_pedido = ?').get(id))
      .toEqual({ nome_avulso: 'Pó', item_estoque_id: insumo.id })
    expect(ControladorDeItem.buscarPorId(insumo.id)?.qtdAtual).toBe(1)
    const fechado = ControladorDePedido.fecharPedido(id, 1).pedido
    expect(fechado.itens[0].nome).toBe('Pó')
    expect(ControladorDeItem.buscarPorId(insumo.id)?.qtdAtual).toBe(0.875)
    expect(fechado.valor).toBe(1.25)
  })

  it('mantém no SQLite a rejeição de nomes curtos livres e nomes vazios vinculados', () => {
    const pedido = ControladorDePedido.criarPedido(1, [{ pratoId: pratoRefriId, quantidade: 1 }], 1)
    const inserir = getDatabase().prepare(`
      INSERT INTO item_pedido (id_pedido, id_prato, item_estoque_id, nome_avulso, quantidade, preco_unitario)
      VALUES (?, NULL, ?, ?, 1, 5)
    `)
    expect(() => inserir.run(obterIdPedido(pedido), null, 'Pó')).toThrow('CHECK')
    expect(() => inserir.run(obterIdPedido(pedido), refriId, '  ')).toThrow('CHECK')
    expect(ControladorDePedido.buscarPorId(obterIdPedido(pedido))).toEqual(pedido)
  })

  describe('Consumo da composição por quantidade de porções', () => {
    function cadastrarReceita(ovos: number, farinhaKg: number) {
      const componentes: ComponentePratoInput[] = []
      if (ovos > 0) {
        const ovo = ControladorDeItem.criarItem({
          nome: 'Ovo', categoria: 'Alimentos Não Perecíveis', unidade: 'unid.',
          preco: 1, qtdAtual: 10, qtdMinima: 1
        })
        componentes.push({ itemId: ovo.id, nome: ovo.nome, unidade: ovo.unidade, quantidade: ovos })
      }
      if (farinhaKg > 0) {
        const farinha = ControladorDeItem.criarItem({
          nome: 'Farinha', categoria: 'Alimentos Não Perecíveis', unidade: 'kg',
          preco: 5, qtdAtual: 1, qtdMinima: 0.1
        })
        componentes.push({ itemId: farinha.id, nome: farinha.nome, unidade: farinha.unidade, quantidade: farinhaKg })
      }
      return ControladorDeCardapio.criarPrato({ nome: 'Porção', preco: 10, componentes }, 1)
    }

    it.each([0, 0.1])('rejeita meia porção com um ovo, mesmo com %s kg de farinha', (farinhaKg) => {
      const prato = cadastrarReceita(1, farinhaKg)
      expect(() => ControladorDePedido.criarPedido(1, [{ pratoId: prato.id, quantidade: 0.5 }], 1))
        .toThrow('O consumo de "Ovo" deve ser inteiro')
      expect(ControladorDePedido.listarAbertos()).toEqual([])
    })

    it.each([
      { ovos: 2, farinha: 0, porcoes: 0.5 },
      { ovos: 1, farinha: 0, porcoes: 2 },
      { ovos: 0, farinha: 0.1, porcoes: 0.5 },
      { ovos: 2, farinha: 0.1, porcoes: 0.5 }
    ])('fecha $porcoes porções com $ovos ovos e $farinha kg de farinha', ({ ovos, farinha, porcoes }) => {
      const prato = cadastrarReceita(ovos, farinha)
      const pedido = ControladorDePedido.criarPedido(1, [{ pratoId: prato.id, quantidade: porcoes }], 1)
      expect(ControladorDePedido.buscarPorId(obterIdPedido(pedido))?.itens[0].quantidade).toBe(porcoes)
      expect(ControladorDePedido.fecharPedido(obterIdPedido(pedido), 1).pedido.status).toBe('fechado')
      if (ovos) expect(ControladorDeItem.buscarPorNome('Ovo')?.qtdAtual).toBe(10 - ovos * porcoes)
      if (farinha) expect(ControladorDeItem.buscarPorNome('Farinha')?.qtdAtual).toBe(1 - farinha * porcoes)
    })

    it('preserva o pedido persistido quando uma edição exige meio ovo', () => {
      const prato = cadastrarReceita(1, 0.1)
      const pedido = ControladorDePedido.criarPedido(1, [{ pratoId: prato.id, quantidade: 2 }], 1)
      const id = obterIdPedido(pedido)
      expect(() => ControladorDePedido.atualizarPedido(id, [
        { pratoId: pratoCarneId, quantidade: 1 }, { pratoId: prato.id, quantidade: 0.5 }
      ])).toThrow('O consumo de "Ovo" deve ser inteiro')
      expect(ControladorDePedido.buscarPorId(id)).toEqual(pedido)
    })

    it('revalida o consumo ao fechar se a receita mudou após a criação', () => {
      const prato = cadastrarReceita(2, 0)
      const pedido = ControladorDePedido.criarPedido(1, [{ pratoId: prato.id, quantidade: 0.5 }], 1)
      const id = obterIdPedido(pedido)
      ControladorDeCardapio.atualizarPrato(prato.id, {
        ...prato, componentes: [{ ...prato.componentes[0], quantidade: 1 }]
      }, 1)
      expect(() => ControladorDePedido.fecharPedido(id, 1)).toThrow('O consumo de "Ovo" deve ser inteiro')
      expect(ControladorDePedido.buscarPorId(id)).toEqual(pedido)
      expect(ControladorDeItem.buscarPorNome('Ovo')?.qtdAtual).toBe(10)
      expect(getDatabase().prepare('SELECT id FROM financeiro WHERE pedido_id = ?').all(id)).toEqual([])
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
    it('soma em centavos e usa o mesmo total do pedido para a receita', () => {
      const pedido = ControladorDePedido.criarPedido(6, [
        { nome: 'Item A', quantidade: 1, precoUnitario: 0.1 },
        { nome: 'Item B', quantidade: 1, precoUnitario: 0.2 },
        { nome: 'Item C', quantidade: 0.5, precoUnitario: 2.01 }
      ], 1)
      const id = obterIdPedido(pedido)
      const fechado = ControladorDePedido.fecharPedido(id, 1).pedido
      expect(pedido.valor).toBe(1.31)
      expect(fechado.valor).toBe(pedido.valor)
      expect(getDatabase().prepare('SELECT valor FROM financeiro WHERE pedido_id = ?').get(id))
        .toEqual({ valor: pedido.valor })
    })

    it.each([
      { estoque: 'kg', receita: 'g', saldo: 0.1, consumo: 50, restante: 0.05 },
      { estoque: 'g', receita: 'kg', saldo: 100, consumo: 0.05, restante: 50 },
      { estoque: 'L', receita: 'ml', saldo: 1, consumo: 250, restante: 0.75 },
      { estoque: 'ml', receita: 'L', saldo: 1000, consumo: 0.25, restante: 750 }
    ] as const)('converte $receita para $estoque antes da baixa', ({ estoque, receita, saldo, consumo, restante }) => {
      const insumo = ControladorDeItem.criarItem({
        nome: 'Ingrediente da receita', categoria: 'Alimentos Não Perecíveis',
        unidade: estoque, preco: estoque === 'g' || estoque === 'ml' ? 0.01 : 5,
        qtdMinima: 0.05, qtdAtual: saldo
      })
      const prato = ControladorDeCardapio.criarPrato({
        nome: 'Porção', preco: 12,
        componentes: [{ itemId: insumo.id, nome: insumo.nome, quantidade: consumo, unidade: receita }]
      }, 1)
      const pedido = ControladorDePedido.criarPedido(6, [{ pratoId: prato.id, quantidade: 1 }], 1)

      expect(ControladorDePedido.fecharPedido(obterIdPedido(pedido), 1).pedido.status).toBe('fechado')
      expect(ControladorDeItem.buscarPorId(insumo.id)?.qtdAtual).toBe(restante)
    })

    it.each(['g', 'unid.'])('rejeita receita em %s para estoque em sacos', (unidade) => {
      const insumo = ControladorDeItem.criarItem({
        nome: 'Arroz Branco', categoria: 'Alimentos Não Perecíveis',
        unidade: 'sacos', preco: 10, qtdMinima: 1, qtdAtual: 10
      })
      const componente = { nome: insumo.nome, quantidade: 100, unidade }
      expect(() => ControladorDeCardapio.criarPrato({
        nome: 'Arroz', preco: 12, componentes: [{ ...componente, itemId: insumo.id }]
      }, 1)).toThrow('incompatível com a unidade do estoque ("sacos")')

      const prato = ControladorDeCardapio.criarPrato({
        nome: 'Arroz', preco: 12, componentes: [componente]
      }, 1)
      const itens = [{ pratoId: prato.id, quantidade: 1 }]
      expect(() => ControladorDePedido.criarPedido(6, itens, 1)).toThrow('incompatível com a unidade do estoque ("sacos")')
      expect(ControladorDePedido.buscarAbertoPorMesa(6)).toBeNull()
      expect(ControladorDeItem.buscarPorId(insumo.id)?.qtdAtual).toBe(10)

      if (unidade === 'g') {
        ControladorDeItem.atualizarUnidade(insumo.id, 'kg')
        const pedido = ControladorDePedido.criarPedido(6, itens, 1)
        ControladorDePedido.fecharPedido(obterIdPedido(pedido), 1)
        expect(ControladorDeItem.buscarPorId(insumo.id)?.qtdAtual).toBe(9.9)
      }
    })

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

  describe('Padrão Decorator - Adicionais e descontos em pratos e itens', () => {
    it('permite o mesmo prato sem adicionais e com adicionais na mesma mesa e baixa estoque combinado', () => {
      const pedido = ControladorDePedido.criarPedido(10, [
        { pratoId: pratoCarneId, quantidade: 1 },
        {
          pratoId: pratoCarneId,
          quantidade: 1,
          adicionais: [
            { tipo: 'estoque', itemId: carneId, quantidade: 500, unidade: 'g', precoAdicional: 15, descricao: 'Picanha Extra' },
            { tipo: 'livre', descricao: 'Farofa Especial', precoAdicional: 5 }
          ]
        }
      ], 1)
      const id = obterIdPedido(pedido)

      expect(pedido.itens).toHaveLength(2)
      expect(pedido.itens[0]).toMatchObject({
        pratoId: pratoCarneId,
        nome: 'Porção de Picanha',
        precoUnitario: 65,
        subTotal: 65
      })
      expect(pedido.itens[1]).toMatchObject({
        pratoId: pratoCarneId,
        nome: 'Porção de Picanha + Picanha Extra + Farofa Especial',
        nomeBase: 'Porção de Picanha',
        precoBase: 65,
        precoUnitario: 85,
        subTotal: 85
      })
      expect(pedido.valor).toBe(150)

      const { pedido: fechado } = ControladorDePedido.fecharPedido(id, 'caixa_ana')
      expect(fechado.status).toBe('fechado')
      expect(fechado.valor).toBe(150)
      // 2 pratos * 1.5kg = 3.0kg + 0.5kg do adicional = 3.5kg consumidos de 10kg -> 6.5kg
      expect(ControladorDeItem.buscarPorId(carneId)?.qtdAtual).toBe(6.5)
      expect(getDatabase().prepare('SELECT valor FROM financeiro WHERE pedido_id = ?').get(id)).toEqual({
        valor: 150
      })
    })

    it('consolida itens com a mesma pilha de decorators e aplica desconto percentual corretamente', () => {
      const adicionais = [
        { tipo: 'livre' as const, descricao: 'Molho da Casa', precoAdicional: 5 },
        { tipo: 'desconto' as const, percentual: 10, descricao: 'Promo' }
      ]
      const pedido = ControladorDePedido.criarPedido(11, [
        { pratoId: pratoCarneId, quantidade: 1, adicionais },
        { pratoId: pratoCarneId, quantidade: 2, adicionais }
      ], 1)

      expect(pedido.itens).toHaveLength(1)
      expect(pedido.itens[0].quantidade).toBe(3)
      // (65 + 5) * 0.9 = 63 cada -> 3 * 63 = 189
      expect(pedido.itens[0].precoUnitario).toBe(63)
      expect(pedido.itens[0].nome).toBe('Porção de Picanha + Molho da Casa (Promo -10%)')
      expect(pedido.valor).toBe(189)
    })

    it('decora item avulso vinculado ao estoque, dispara alerta de estoque mínimo e protege exclusão/unidade', () => {
      const bacon = ControladorDeItem.criarItem({
        nome: 'Bacon Extra',
        categoria: 'Carnes',
        unidade: 'kg',
        preco: 40,
        qtdMinima: 0.5,
        qtdAtual: 0.6
      })

      const pedido = ControladorDePedido.criarPedido(12, [
        {
          pratoId: null,
          itemId: refriId,
          nome: 'Refrigerante Lata',
          quantidade: 1,
          precoUnitario: 6,
          adicionais: [
            { tipo: 'estoque', itemId: bacon.id, quantidade: 200, unidade: 'g', precoAdicional: 8, descricao: 'Bacon Extra' },
            { tipo: 'livre', descricao: 'Copo com Gelo', precoAdicional: 1 }
          ]
        }
      ], 1)
      const id = obterIdPedido(pedido)

      expect(pedido.itens[0].nome).toBe('Refrigerante Lata + Bacon Extra + Copo com Gelo')
      expect(pedido.itens[0].precoBase).toBe(6)
      expect(pedido.itens[0].precoUnitario).toBe(15)
      expect(pedido.valor).toBe(15)

      const { pedido: fechado, itensEmAlerta } = ControladorDePedido.fecharPedido(id, 1)
      expect(fechado.status).toBe('fechado')
      expect(ControladorDeItem.buscarPorId(refriId)?.qtdAtual).toBe(11)
      // 0.6kg - 0.2kg = 0.4kg (<= qtdMinima 0.5kg)
      expect(ControladorDeItem.buscarPorId(bacon.id)?.qtdAtual).toBe(0.4)
      expect(itensEmAlerta.map((i) => i.id)).toContain(bacon.id)

      expect(() => ControladorDeItem.removerItem(bacon.id)).toThrow('em uso em um pedido ou no histórico')
    })

    it('bloqueia fechamento e preserva saldo quando o adicional de estoque não tem saldo suficiente', () => {
      const pedido = ControladorDePedido.criarPedido(13, [
        {
          pratoId: pratoRefriId,
          quantidade: 1,
          adicionais: [
            { tipo: 'estoque', itemId: carneId, quantidade: 11, unidade: 'kg', precoAdicional: 50 }
          ]
        }
      ], 1)
      const id = obterIdPedido(pedido)

      expect(() => ControladorDePedido.fecharPedido(id, 1)).toThrow('Estoque insuficiente')
      expect(ControladorDeItem.buscarPorId(refriId)?.qtdAtual).toBe(12)
      expect(ControladorDeItem.buscarPorId(carneId)?.qtdAtual).toBe(10)
      expect(ControladorDePedido.buscarPorId(id)?.status).toBe('aberto')
    })

    it('preserva preço base ao editar pedido aberto com decorators sem duplicar acréscimos', () => {
      const criado = ControladorDePedido.criarPedido(14, [
        {
          pratoId: pratoRefriId,
          quantidade: 1,
          adicionais: [{ tipo: 'livre', descricao: 'Limão', precoAdicional: 2 }]
        }
      ], 1)
      const id = obterIdPedido(criado)
      expect(criado.itens[0].precoUnitario).toBe(10)

      // Altera preço do prato no cardápio após abrir o pedido
      getDatabase().prepare('UPDATE cardapio_pratos SET preco = ? WHERE id = ?').run(15, pratoRefriId)

      const atualizado = ControladorDePedido.atualizarPedido(id, [
        {
          pratoId: pratoRefriId,
          quantidade: 2,
          adicionais: [{ tipo: 'livre', descricao: 'Limão', precoAdicional: 2 }]
        }
      ])

      expect(atualizado.itens[0].nome).toBe('Refrigerante + Limão')
      expect(atualizado.itens[0].precoBase).toBe(8)
      expect(atualizado.itens[0].precoUnitario).toBe(10)
      expect(atualizado.valor).toBe(20)
    })

    it('bloqueia alteração de unidade incompatível para insumo usado em adicional de pedido', () => {
      ControladorDePedido.criarPedido(15, [
        {
          pratoId: pratoRefriId,
          quantidade: 1,
          adicionais: [
            { tipo: 'estoque', itemId: carneId, quantidade: 200, unidade: 'g', precoAdicional: 12 }
          ]
        }
      ], 1)

      expect(() => ControladorDeItem.atualizarUnidade(carneId, 'unid.')).toThrow('medidas incompatíveis')
    })

    it('permite fechar pedido com prato que usa componente cadastrado pelo cardápio', () => {
      const molho = ControladorDeCardapio.criarComponenteCadastrado({
        nome: 'Molho Especial',
        valor: 4.5,
        ingredientes: [{ itemId: carneId, quantidade: 10, unidade: 'g' }]
      })
      const prato = ControladorDeCardapio.criarPrato(
        {
          nome: 'Lanche com Molho',
          preco: 25,
          componentes: [
            { itemId: refriId, nome: 'Refrigerante Lata', quantidade: 1, unidade: 'unid.' },
            {
              componenteCadastradoId: molho.id,
              nome: 'Molho Especial',
              quantidade: 1,
              unidade: 'unid.'
            }
          ]
        },
        1
      )

      const pedido = ControladorDePedido.criarPedido(16, [{ pratoId: prato.id, quantidade: 2 }], 1)
      const { pedido: fechado } = ControladorDePedido.fecharPedido(obterIdPedido(pedido), 1)

      expect(fechado.status).toBe('fechado')
      expect(fechado.valor).toBe(50)
      expect(ControladorDeItem.buscarPorId(carneId)?.qtdAtual).toBe(9.98)
      expect(ControladorDeItem.buscarPorId(refriId)?.qtdAtual).toBe(10)
    })
  })

  describe('Histórico de estoque e histórico financeiro', () => {
    it('registra entradas/saídas no histórico de estoque e receitas/despesas no histórico financeiro', () => {
      // Entrada de estoque gera movimentação ENTRADA e despesa no financeiro
      ControladorDeItem.registrarEntrada(refriId, 4, 'Ana')
      // Saída manual gera movimentação SAIDA
      ControladorDeItem.registrarSaida(refriId, 1, 'Beto')

      // Fechamento de pedido gera SAIDA de estoque e RECEITA no financeiro
      const pedido = ControladorDePedido.criarPedido(20, [{ pratoId: pratoRefriId, quantidade: 2 }], 1)
      ControladorDePedido.fecharPedido(obterIdPedido(pedido), 'caixa_ana')

      const movsEstoque = ControladorDeItem.listarMovimentacoes()
      expect(movsEstoque).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ itemId: refriId, tipo: 'ENTRADA', quantidade: 4, responsavel: 'Ana' }),
          expect.objectContaining({ itemId: refriId, tipo: 'SAIDA', quantidade: 1, responsavel: 'Beto' }),
          expect.objectContaining({
            itemId: refriId,
            tipo: 'SAIDA',
            quantidade: 2,
            responsavel: `Pedido #${obterIdPedido(pedido)} (caixa_ana)`
          })
        ])
      )

      const movsFinanceiro = QueryFinanceiro.listarMovimentacoes()
      expect(movsFinanceiro).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            tipo: 'DESPESA',
            categoria: 'Bebidas',
            valor: 20, // 4 * R$ 5
            itemEstoqueId: refriId
          }),
          expect.objectContaining({
            tipo: 'RECEITA',
            categoria: 'Vendas',
            valor: 16, // 2 * R$ 8
            pedidoId: obterIdPedido(pedido)
          })
        ])
      )
    })

    it('migra tabela financeiro legada preservando registros e integridade de chaves', () => {
      const db = getDatabase()
      const pedido = ControladorDePedido.criarPedido(21, [{ pratoId: pratoRefriId, quantidade: 1 }], 1)
      const idPedido = obterIdPedido(pedido)

      db.exec(`
        DROP TABLE financeiro;
        CREATE TABLE financeiro (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          pedido_id INTEGER NOT NULL,
          tipo TEXT NOT NULL CHECK(tipo IN ('receita', 'despesa')),
          valor REAL NOT NULL CHECK(valor > 0),
          descricao TEXT,
          criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (pedido_id) REFERENCES pedido(id_pedido)
        );
      `)
      db.prepare("INSERT INTO financeiro (pedido_id, tipo, valor, descricao) VALUES (?, 'receita', 8, 'Legado')").run(
        idPedido
      )

      initDatabase()
      expect(db.pragma('foreign_key_check')).toEqual([])

      // Agora aceita despesa sem pedido_id (vinculada a item_estoque_id)
      QueryFinanceiro.registrarDespesa(25, 'Carnes', 'Reposição', carneId)
      const lista = QueryFinanceiro.listarMovimentacoes()
      expect(lista).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ pedidoId: idPedido, tipo: 'RECEITA', categoria: 'Vendas', valor: 8 }),
          expect.objectContaining({ pedidoId: null, itemEstoqueId: carneId, tipo: 'DESPESA', categoria: 'Carnes', valor: 25 })
        ])
      )
    })

    it('migra tabela pedido legada sem coluna atendente_nome e permite cadastrar novos pedidos', () => {
      const db = getDatabase()
      db.exec('DROP TRIGGER bloquear_alteracao_pedido_fechado; ALTER TABLE pedido DROP COLUMN atendente_nome')

      initDatabase()
      const colunas = db.pragma('table_info(pedido)') as { name: string }[]
      expect(colunas.some(({ name }) => name === 'atendente_nome')).toBe(true)

      const criado = ControladorDePedido.criarPedido(22, [{ pratoId: pratoRefriId, quantidade: 1 }], 1)
      expect(criado.mesa).toBe(22)
      expect(criado.usuarioNome).toBe('Caixa')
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
        criadoPorNome: 'Não informado',
        usuarioNome: undefined
      })
    })
  })
})
