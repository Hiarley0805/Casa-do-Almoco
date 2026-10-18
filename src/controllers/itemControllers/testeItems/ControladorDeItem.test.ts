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
    )
  `)

  return { getDatabase: () => db, initDatabase: () => db }
})

import { ControladorDeItem } from '../ControladorDeItem'
import { getDatabase } from '../../../main/database'

describe('US1 - Cadastro de itens no estoque', () => {
  beforeEach(() => {
    getDatabase().exec('DELETE FROM itens')
  })

  it('CA1 - item salvo aparece na listagem com os dados corretos', () => {
    ControladorDeItem.criarItem({
      nome: 'Arroz',
      categoria: 'Alimentos Não Perecíveis',
      preco: 20,
      qtdMinima: 10
    })

    const itens = ControladorDeItem.listarItens()

    expect(itens).toHaveLength(1)
    expect(itens[0].nome).toBe('Arroz')
    expect(itens[0].categoria).toBe('Alimentos Não Perecíveis')
    expect(itens[0].preco).toBe(20)
    expect(itens[0].qtdMinima).toBe(10)
    expect(itens[0].qtdAtual).toBe(0)
  })

  it('CA2 - qtdMinima ausente é rejeitada', () => {
    expect(() =>
      ControladorDeItem.criarItem({
        nome: 'Feijão',
        categoria: 'Alimentos Não Perecíveis',
        preco: 9,
        qtdMinima: undefined as any
      })
    ).toThrow('A quantidade mínima deve ser maior que zero.')
  })

  it('CA3 - qtdMinima igual a zero é rejeitada', () => {
    expect(() =>
      ControladorDeItem.criarItem({
        nome: 'Feijão',
        categoria: 'Alimentos Não Perecíveis',
        preco: 9,
        qtdMinima: 0
      })
    ).toThrow('A quantidade mínima deve ser maior que zero.')
  })

  it('CA3 - qtdMinima negativa é rejeitada', () => {
    expect(() =>
      ControladorDeItem.criarItem({
        nome: 'Feijão',
        categoria: 'Alimentos Não Perecíveis',
        preco: 9,
        qtdMinima: -3
      })
    ).toThrow('A quantidade mínima deve ser maior que zero.')
  })

  it('CA4 - nome duplicado na mesma categoria é bloqueado', () => {
    ControladorDeItem.criarItem({
      nome: 'Arroz',
      categoria: 'Alimentos Não Perecíveis',
      preco: 20,
      qtdMinima: 10
    })

    expect(() =>
      ControladorDeItem.criarItem({
        nome: 'Arroz',
        categoria: 'Alimentos Não Perecíveis',
        preco: 25,
        qtdMinima: 15
      })
    ).toThrow('ITEM JÁ EXISTENTE!')
  })

  it('CA5 - quantidade atualizada persiste e é lida de volta', () => {
    const item = ControladorDeItem.criarItem({
      nome: 'Arroz',
      categoria: 'Alimentos Não Perecíveis',
      preco: 20,
      qtdMinima: 10
    })

    ControladorDeItem.atualizarQuantidade(item.id, 30)

    const lidoDeNovo = ControladorDeItem.buscarPorId(item.id)
    expect(lidoDeNovo?.qtdAtual).toBe(30)
  })
})

describe('US2 - Movimentação de estoque', () => {
  let id: number

  beforeEach(() => {
    getDatabase().exec('DELETE FROM itens')
    id = ControladorDeItem.criarItem({
      nome: 'Arroz',
      categoria: 'Alimentos Não Perecíveis',
      preco: 20,
      qtdMinima: 5,
      qtdAtual: 10
    }).id
  })

  it('CA1 - entrada soma ao valor atual', () => {
    ControladorDeItem.registrarEntrada(id, 5)

    expect(ControladorDeItem.buscarPorId(id)?.qtdAtual).toBe(15)
  })

  it('CA2 - saída subtrai do valor atual', () => {
    ControladorDeItem.registrarSaida(id, 4)

    expect(ControladorDeItem.buscarPorId(id)?.qtdAtual).toBe(6)
  })

  it('CA3 - saída maior que o disponível é bloqueada', () => {
    expect(() => ControladorDeItem.registrarSaida(id, 15)).toThrow('Quantidade insuficiente')

    expect(ControladorDeItem.buscarPorId(id)?.qtdAtual).toBe(10)
  })

  it.each([0, -5])('CA4 - quantidade %s é rejeitada', (valor) => {
    expect(() => ControladorDeItem.registrarEntrada(id, valor)).toThrow('maior que zero')
    expect(() => ControladorDeItem.registrarSaida(id, valor)).toThrow('maior que zero')
  })

  it('CA5 - consulta mostra o novo valor logo após a movimentação', () => {
    ControladorDeItem.registrarEntrada(id, 5)
    expect(ControladorDeItem.buscarPorId(id)?.qtdAtual).toBe(15)

    ControladorDeItem.registrarSaida(id, 3)
    expect(ControladorDeItem.buscarPorId(id)?.qtdAtual).toBe(12)
  })
})

describe('Validação de quantidade por categoria', () => {
  beforeEach(() => {
    getDatabase().exec('DELETE FROM itens')
  })

  it('bebida rejeita quantidade mínima decimal no cadastro', () => {
    expect(() =>
      ControladorDeItem.criarItem({
        nome: 'Coca-Cola Lata',
        categoria: 'Bebidas',
        preco: 5,
        qtdMinima: 2.5
      })
    ).toThrow('não aceita quantidade decimal')
  })

  it('alimento não perecível rejeita quantidade mínima decimal no cadastro', () => {
    expect(() =>
      ControladorDeItem.criarItem({
        nome: 'Feijão Preto',
        categoria: 'Alimentos Não Perecíveis',
        preco: 9,
        qtdMinima: 1.5
      })
    ).toThrow('não aceita quantidade decimal')
  })

  it('carne aceita quantidade mínima decimal no cadastro', () => {
    const item = ControladorDeItem.criarItem({
      nome: 'Picanha Bovina',
      categoria: 'Carnes',
      preco: 89,
      qtdMinima: 2.5
    })
    expect(item.qtdMinima).toBe(2.5)
  })

  it('bebida rejeita saída com decimal', () => {
    const item = ControladorDeItem.criarItem({
      nome: 'Suco de Laranja',
      categoria: 'Bebidas',
      preco: 7,
      qtdMinima: 10,
      qtdAtual: 20
    })
    expect(() => ControladorDeItem.registrarSaida(item.id, 2.5))
      .toThrow('não aceita quantidade decimal')
  })

  it('carne aceita entrada com decimal', () => {
    const item = ControladorDeItem.criarItem({
      nome: 'Costela Bovina',
      categoria: 'Carnes',
      preco: 45,
      qtdMinima: 1,
      qtdAtual: 5
    })
    const resultado = ControladorDeItem.registrarEntrada(item.id, 1.5)
    expect(resultado.qtdAtual).toBe(6.5)
  })
})