import type { ConsumoInsumo, IItemVendavel } from './IItemVendavel'

/**
 * Decorator abstrato que encapsula um IItemVendavel e delega as operações base.
 */
export abstract class ItemVendavelDecorator implements IItemVendavel {
  constructor(protected readonly itemDecorado: IItemVendavel) {}

  getDescricao(): string {
    return this.itemDecorado.getDescricao()
  }

  getPrecoUnitario(): number {
    return this.itemDecorado.getPrecoUnitario()
  }

  getConsumoEstoque(): ConsumoInsumo[] {
    return this.itemDecorado.getConsumoEstoque()
  }
}
