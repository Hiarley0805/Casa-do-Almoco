import { describe, expect, it } from 'vitest'
import { normalizarItemAvulso } from '../../../models/Pedido'
import { validarQuantidadePrato } from './itensPedido'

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
