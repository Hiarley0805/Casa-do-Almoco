import { describe, expect, it } from 'vitest'
import { normalizarItemAvulso } from '../../../models/Pedido'
import {
  aplicarAdicionaisNoItemFormulario,
  incluirItemFormulario,
  validarQuantidadePrato,
  type ItemFormulario
} from './itensPedido'

describe('quantidade antes de adicionar um prato nos formulários', () => {
  const refrigerante = [{ nome: 'Refrigerante Lata', quantidade: 1, unidade: 'unid.' }]

  it('rejeita meia unidade antes de incluir o prato', () => {
    expect(() => validarQuantidadePrato(0.5, refrigerante)).toThrow('deve ser inteiro')
  })

  it('aceita quantidades inteiras e meia porção cujo consumo seja inteiro', () => {
    expect(() => validarQuantidadePrato(2, refrigerante)).not.toThrow()
    expect(() => validarQuantidadePrato(0.5, [
      { nome: 'Ovo', quantidade: 2, unidade: 'unid.' }
    ])).not.toThrow()
  })

  it('verifica cada componente mesmo que a receita também possua ingredientes em kg', () => {
    expect(() => validarQuantidadePrato(0.5, [
      { nome: 'Farinha', quantidade: 0.1, unidade: 'kg' }, ...refrigerante
    ])).toThrow('Refrigerante Lata')
  })

  it('preserva porções decimais e rejeita precisão excessiva da quantidade informada', () => {
    const farinha = [{ nome: 'Farinha', quantidade: 0.1, unidade: 'kg' }]
    expect(() => validarQuantidadePrato(0.5, farinha)).not.toThrow()
    // 0,0005 kg equivale a 0,5 g e pode ser válido quando o estoque usa g.
    expect(() => validarQuantidadePrato(0.005, farinha)).not.toThrow()
    expect(() => validarQuantidadePrato(1.0001, farinha)).toThrow('três casas decimais')
  })
})

describe('nome do avulso na seleção de um item de estoque', () => {
  it('aceita o nome de dois caracteres do cadastro quando há um ID válido', () => {
    expect(normalizarItemAvulso('Pó', 10, 42)).toEqual({ pratoId: null, nome: 'Pó', precoUnitario: 10 })
  })

  it.each(['Pó', 'ab'])('preserva a rejeição de %s para avulsos livres', (nome) => {
    expect(() => normalizarItemAvulso(nome, 10)).toThrow('mais de 2 caracteres')
  })

  it('continua rejeitando nome vazio, ID inválido e preço inválido no item vinculado', () => {
    expect(() => normalizarItemAvulso('  ', 10, 42)).toThrow('nome do item avulso é obrigatório')
    expect(() => normalizarItemAvulso('Pó', 10, 0)).toThrow('Item do estoque inválido')
    expect(() => normalizarItemAvulso('Pó', -1, 42)).toThrow('maior ou igual a zero')
    expect(() => normalizarItemAvulso('Pó', Infinity, 42)).toThrow('maior ou igual a zero')
  })
})

describe('decorators de adicionais no formulário de pedido', () => {
  it('recalcula nome e preço unitário via Decorator preservando nomeBase e precoBase', () => {
    const item: ItemFormulario = {
      identificador: '1',
      pratoId: 10,
      tipo: 'prato',
      nome: 'Prato Executivo',
      quantidade: '1',
      precoUnitario: 30
    }

    const decorado = aplicarAdicionaisNoItemFormulario(item, [
      { tipo: 'livre', descricao: 'Ovo Frito', quantidade: 1, valor: 4 },
      { tipo: 'desconto', descricao: 'Promo', quantidade: 1, valor: 10 }
    ])

    expect(decorado.nome).toBe('Prato Executivo + Ovo Frito (Promo -10%)')
    expect(decorado.nomeBase).toBe('Prato Executivo')
    expect(decorado.precoBase).toBe(30)
    expect(decorado.precoUnitario).toBe(30.6)

    const limpo = aplicarAdicionaisNoItemFormulario(decorado, [])
    expect(limpo.nome).toBe('Prato Executivo')
    expect(limpo.precoUnitario).toBe(30)
    expect(limpo.adicionais).toBeUndefined()
  })

  it('não agrupa o mesmo prato quando os adicionais são diferentes', () => {
    const simples: ItemFormulario = {
      identificador: '1',
      pratoId: 10,
      tipo: 'prato',
      nome: 'Prato Executivo',
      quantidade: '1',
      precoUnitario: 30
    }
    const comAdicional = aplicarAdicionaisNoItemFormulario(
      { ...simples, identificador: '2' },
      [{ tipo: 'livre', descricao: 'Bacon Extra', quantidade: 1, valor: 6 }]
    )

    const lista = incluirItemFormulario([simples], comAdicional)
    expect(lista).toHaveLength(2)

    const listaSomada = incluirItemFormulario(lista, { ...comAdicional, identificador: '3' })
    expect(listaSomada).toHaveLength(2)
    expect(listaSomada[1].quantidade).toBe('2')
  })
})

it('calcula a prévia do componente adicional por porção, mantém seu vínculo e aplica desconto uma única vez', () => {
  const item: ItemFormulario = {
    identificador: '1',
    pratoId: 1,
    tipo: 'prato',
    nome: 'Executivo',
    quantidade: '2',
    precoUnitario: 30
  }
  const adicional = {
    tipo: 'componente' as const,
    componenteCadastradoId: 42,
    descricao: 'Baião',
    quantidade: 2,
    valor: 7
  }
  const decorado = aplicarAdicionaisNoItemFormulario(item, [
    adicional,
    { tipo: 'desconto', descricao: 'Fidelidade', quantidade: 1, valor: 10 }
  ])
  expect(decorado.precoUnitario).toBe(39.6)
  expect(decorado.adicionais?.[0]).toEqual(adicional)
  expect(incluirItemFormulario([decorado], { ...decorado, identificador: '2' })).toHaveLength(1)
  const outro = aplicarAdicionaisNoItemFormulario(item, [
    { ...adicional, componenteCadastradoId: 43 }
  ])
  expect(incluirItemFormulario([decorado], outro)).toHaveLength(2)
})
