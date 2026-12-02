import { describe, expect, it } from 'vitest'
import {
  AdicionalEstoqueDecorator,
  AdicionalLivreDecorator,
  DescontoItemDecorator,
  ItemAvulsoBase,
  ItemEstoqueBase,
  PratoBase,
  aplicarDecorators,
  consolidarConsumoItemVendavel
} from './index'

describe('Padrão Decorator - Itens Vendáveis (Prato e Item)', () => {
  it('decora um prato empilhando adicional de estoque, adicional livre e desconto', () => {
    const prato = new PratoBase(
      { id: 1, nome: 'Prato Executivo', preco: 30 },
      [{ itemId: 10, nome: 'Arroz', quantidade: 0.2, unidade: 'kg' }]
    )

    const comBacon = new AdicionalEstoqueDecorator(
      prato,
      { itemId: 11, nome: 'Bacon', quantidade: 0.1, unidade: 'kg' },
      6.5,
      'Bacon Extra'
    )
    const comMolho = new AdicionalLivreDecorator(comBacon, 'Molho Especial', 3.5)
    const comDesconto = new DescontoItemDecorator(comMolho, 10, 'Fidelidade')

    expect(comDesconto.getDescricao()).toBe(
      'Prato Executivo + Bacon Extra + Molho Especial (Fidelidade -10%)'
    )
    // (30 + 6.5 + 3.5) * 0.9 = 36
    expect(comDesconto.getPrecoUnitario()).toBe(36)
    expect(comDesconto.getConsumoEstoque()).toEqual([
      { itemId: 10, nome: 'Arroz', quantidade: 0.2, unidade: 'kg' },
      { itemId: 11, nome: 'Bacon', quantidade: 0.1, unidade: 'kg' }
    ])
  })

  it('decora um item de estoque e consolida consumos duplicados do mesmo insumo', () => {
    const bebida = new ItemEstoqueBase(
      { id: 5, nome: 'Suco Natural', unidade: 'L' },
      8
    )

    const decorado = aplicarDecorators(bebida, [
      {
        tipo: 'estoque',
        insumo: { itemId: 5, nome: 'Suco Natural', quantidade: 0.25, unidade: 'L' },
        precoAdicional: 2,
        descricao: 'Dose Extra'
      },
      { tipo: 'livre', descricao: 'Gelo e Limão', precoAdicional: 0 }
    ])

    expect(decorado.getDescricao()).toBe('Suco Natural + Dose Extra + Gelo e Limão')
    expect(decorado.getPrecoUnitario()).toBe(10)

    const consolidado = consolidarConsumoItemVendavel(decorado, 2)
    expect(consolidado.get(5)).toEqual({
      itemId: 5,
      nome: 'Suco Natural',
      unidade: 'L',
      quantidade: 2.5
    })
  })

  it('decora um item avulso livre sem gerar consumo de estoque', () => {
    const avulso = new ItemAvulsoBase('Sobremesa do Dia', 12)
    const decorado = new DescontoItemDecorator(
      new AdicionalLivreDecorator(avulso, 'Calda de Chocolate', 3),
      20
    )

    expect(decorado.getDescricao()).toBe('Sobremesa do Dia + Calda de Chocolate (-20%)')
    expect(decorado.getPrecoUnitario()).toBe(12)
    expect(decorado.getConsumoEstoque()).toEqual([])
  })

  it('respeita a ordem de empilhamento dos decorators no cálculo do preço', () => {
    const base = new ItemAvulsoBase('Lanche', 20)

    // Desconto antes do adicional: (20 * 0.9) + 10 = 28
    const descontoAntes = aplicarDecorators(base, [
      { tipo: 'desconto', percentual: 10 },
      { tipo: 'livre', descricao: 'Extra', precoAdicional: 10 }
    ])
    // Adicional antes do desconto: (20 + 10) * 0.9 = 27
    const descontoDepois = aplicarDecorators(base, [
      { tipo: 'livre', descricao: 'Extra', precoAdicional: 10 },
      { tipo: 'desconto', percentual: 10 }
    ])

    expect(descontoAntes.getPrecoUnitario()).toBe(28)
    expect(descontoDepois.getPrecoUnitario()).toBe(27)
  })

  it('rejeita parâmetros inválidos nos componentes base e decorators', () => {
    const base = new ItemAvulsoBase('Item Base', 10)
    expect(() => new ItemAvulsoBase('   ', 10)).toThrow('nome do item avulso')
    expect(() => new ItemAvulsoBase('Item', -1)).toThrow('maior ou igual a zero')
    expect(
      () =>
        new AdicionalEstoqueDecorator(
          base,
          { itemId: 1, nome: 'Queijo', quantidade: 0, unidade: 'kg' },
          2
        )
    ).toThrow('maior que zero')
    expect(() => new AdicionalLivreDecorator(base, '   ', 2)).toThrow('obrigatória')
    expect(() => new AdicionalLivreDecorator(base, 'Molho', -5)).toThrow('maior ou igual a zero')
    expect(() => new DescontoItemDecorator(base, 0)).toThrow('percentual de desconto')
    expect(() => new DescontoItemDecorator(base, 150)).toThrow('percentual de desconto')
  })
})
