import { arredondarMoedaPedido } from '../Pedido'
import type { ConsumoInsumo, IItemVendavel } from './IItemVendavel'
import { ItemVendavelDecorator } from './ItemVendavelDecorator'

/**
 * Decorator para adicional vinculado a um insumo do estoque.
 * Soma o valor adicional ao preço unitário e acrescenta o insumo à lista de consumo.
 */
export class AdicionalEstoqueDecorator extends ItemVendavelDecorator {
  private readonly insumo: ConsumoInsumo
  private readonly precoAdicional: number
  private readonly rotulo: string

  constructor(
    itemDecorado: IItemVendavel,
    insumo: ConsumoInsumo,
    precoAdicional: number,
    rotulo?: string
  ) {
    super(itemDecorado)
    if (!Number.isFinite(insumo.quantidade) || insumo.quantidade <= 0) {
      throw new Error(`A quantidade do adicional "${insumo.nome}" deve ser maior que zero.`)
    }
    if (!Number.isFinite(precoAdicional) || precoAdicional < 0) {
      throw new Error(`O preço do adicional "${insumo.nome}" deve ser maior ou igual a zero.`)
    }
    const descricaoLimpa = (rotulo ?? insumo.nome).trim().replace(/\s+/g, ' ')
    if (!descricaoLimpa) {
      throw new Error('A descrição do adicional de estoque é obrigatória.')
    }

    this.insumo = { ...insumo }
    this.precoAdicional = arredondarMoedaPedido(precoAdicional)
    this.rotulo = descricaoLimpa
  }

  override getDescricao(): string {
    return `${super.getDescricao()} + ${this.rotulo}`
  }

  override getPrecoUnitario(): number {
    return arredondarMoedaPedido(super.getPrecoUnitario() + this.precoAdicional)
  }

  override getConsumoEstoque(): ConsumoInsumo[] {
    return [...super.getConsumoEstoque(), { ...this.insumo }]
  }
}

/**
 * Decorator para adicional livre (sem baixa direta de estoque), como preparo especial ou embalagem.
 */
export class AdicionalLivreDecorator extends ItemVendavelDecorator {
  private readonly descricaoAdicional: string
  private readonly precoAdicional: number

  constructor(itemDecorado: IItemVendavel, descricaoAdicional: string, precoAdicional: number) {
    super(itemDecorado)
    const descricaoLimpa = descricaoAdicional.trim().replace(/\s+/g, ' ')
    if (!descricaoLimpa) {
      throw new Error('A descrição do adicional é obrigatória.')
    }
    if (!Number.isFinite(precoAdicional) || precoAdicional < 0) {
      throw new Error(`O preço do adicional "${descricaoLimpa}" deve ser maior ou igual a zero.`)
    }
    this.descricaoAdicional = descricaoLimpa
    this.precoAdicional = arredondarMoedaPedido(precoAdicional)
  }

  override getDescricao(): string {
    return `${super.getDescricao()} + ${this.descricaoAdicional}`
  }

  override getPrecoUnitario(): number {
    return arredondarMoedaPedido(super.getPrecoUnitario() + this.precoAdicional)
  }
}

/**
 * Decorator para desconto percentual aplicado sobre o preço unitário acumulado do item.
 */
export class DescontoItemDecorator extends ItemVendavelDecorator {
  private readonly percentual: number
  private readonly motivo: string

  constructor(itemDecorado: IItemVendavel, percentual: number, motivo = '') {
    super(itemDecorado)
    if (!Number.isFinite(percentual) || percentual <= 0 || percentual > 100) {
      throw new Error('O percentual de desconto deve ser maior que zero e no máximo 100%.')
    }
    this.percentual = arredondarMoedaPedido(percentual)
    this.motivo = motivo.trim().replace(/\s+/g, ' ')
  }

  override getDescricao(): string {
    const detalhe = this.motivo ? `${this.motivo} -${this.percentual}%` : `-${this.percentual}%`
    return `${super.getDescricao()} (${detalhe})`
  }

  override getPrecoUnitario(): number {
    const fator = 1 - this.percentual / 100
    return Math.max(0, arredondarMoedaPedido(super.getPrecoUnitario() * fator))
  }
}

/** Um adicional pode consumir vários insumos sem repetir a cobrança por ingrediente. */
export class AdicionalComponenteDecorator extends AdicionalLivreDecorator {
  private readonly consumos: readonly ConsumoInsumo[]

  constructor(
    item: IItemVendavel,
    descricao: string,
    valor: number,
    consumos: readonly ConsumoInsumo[]
  ) {
    super(item, descricao, valor)
    for (const consumo of consumos) {
      if (!Number.isFinite(consumo.quantidade) || consumo.quantidade <= 0) {
        throw new Error('A quantidade do ingrediente adicional deve ser finita e maior que zero.')
      }
    }
    this.consumos = consumos.map((c) => ({ ...c }))
  }

  override getConsumoEstoque(): ConsumoInsumo[] {
    return [...super.getConsumoEstoque(), ...this.consumos.map((c) => ({ ...c }))]
  }
}
