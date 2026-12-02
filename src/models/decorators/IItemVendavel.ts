import type { UnidadeEstoque } from '../Unidade'

export interface ConsumoInsumo {
  itemId: number
  nome: string
  /** Quantidade unitária já convertida para a unidade do estoque. */
  quantidade: number
  unidade: UnidadeEstoque
}

/**
 * Contrato base (Component) do padrão Decorator para itens vendáveis de um pedido
 * (pratos do cardápio, itens vinculados ao estoque ou itens avulsos livres).
 */
export interface IItemVendavel {
  getDescricao(): string
  getPrecoUnitario(): number
  getConsumoEstoque(): ConsumoInsumo[]
}
