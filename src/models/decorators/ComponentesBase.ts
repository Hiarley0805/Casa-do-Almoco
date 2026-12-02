import type { ItemModel } from '../Item'
import { arredondarMoedaPedido } from '../Pedido'
import type { PratoModel } from '../Prato'
import type { ConsumoInsumo, IItemVendavel } from './IItemVendavel'

/**
 * Componente concreto para um prato do cardápio.
 */
export class PratoBase implements IItemVendavel {
  private readonly precoBase: number
  private readonly componentesConsumo: readonly ConsumoInsumo[]

  constructor(
    private readonly prato: Pick<PratoModel, 'id' | 'nome' | 'preco'>,
    componentesConsumo: readonly ConsumoInsumo[] = [],
    precoBaseSobrescrito?: number
  ) {
    const preco = precoBaseSobrescrito ?? prato.preco
    if (!Number.isFinite(preco) || preco < 0) {
      throw new Error(`Preço base inválido para o prato "${prato.nome}".`)
    }
    this.precoBase = arredondarMoedaPedido(preco)
    this.componentesConsumo = componentesConsumo.map((c) => ({ ...c }))
  }

  getPratoId(): number {
    return this.prato.id
  }

  getDescricao(): string {
    return this.prato.nome
  }

  getPrecoUnitario(): number {
    return this.precoBase
  }

  getConsumoEstoque(): ConsumoInsumo[] {
    return this.componentesConsumo.map((c) => ({ ...c }))
  }
}

/**
 * Componente concreto para um item avulso vinculado diretamente ao estoque.
 */
export class ItemEstoqueBase implements IItemVendavel {
  private readonly precoUnitario: number

  constructor(
    private readonly insumo: Pick<ItemModel, 'id' | 'nome' | 'unidade'>,
    precoUnitario: number
  ) {
    if (!Number.isFinite(precoUnitario) || precoUnitario < 0) {
      throw new Error(`Preço unitário inválido para o item "${insumo.nome}".`)
    }
    this.precoUnitario = arredondarMoedaPedido(precoUnitario)
  }

  getItemId(): number {
    return this.insumo.id
  }

  getDescricao(): string {
    return this.insumo.nome
  }

  getPrecoUnitario(): number {
    return this.precoUnitario
  }

  getConsumoEstoque(): ConsumoInsumo[] {
    return [
      {
        itemId: this.insumo.id,
        nome: this.insumo.nome,
        quantidade: 1,
        unidade: this.insumo.unidade
      }
    ]
  }
}

/**
 * Componente concreto para um item avulso livre (sem vínculo direto com o estoque).
 */
export class ItemAvulsoBase implements IItemVendavel {
  private readonly nome: string
  private readonly precoUnitario: number

  constructor(nome: string, precoUnitario: number) {
    const limpo = nome.trim().replace(/\s+/g, ' ')
    if (!limpo) {
      throw new Error('O nome do item avulso é obrigatório.')
    }
    if (!Number.isFinite(precoUnitario) || precoUnitario < 0) {
      throw new Error('O preço unitário do item avulso deve ser maior ou igual a zero.')
    }
    this.nome = limpo
    this.precoUnitario = arredondarMoedaPedido(precoUnitario)
  }

  getDescricao(): string {
    return this.nome
  }

  getPrecoUnitario(): number {
    return this.precoUnitario
  }

  getConsumoEstoque(): ConsumoInsumo[] {
    return []
  }
}
