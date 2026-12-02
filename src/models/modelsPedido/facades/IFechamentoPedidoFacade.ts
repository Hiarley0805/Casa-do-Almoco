import type { ItemModel } from '../../Item'
import type { PedidoModel } from '../../Pedido'

export interface FechamentoPedido {
  pedido: PedidoModel
  itensEmAlerta: ItemModel[]
}

/**
 * Contrato da fachada de fechamento de pedido.
 * Esconde do cliente a ordem das etapas: validar o pedido, checar o estoque,
 * fechar (baixa + receita) e levantar os alertas de estoque mínimo.
 */
export interface IFechamentoPedidoFacade {
  fechar(idPedido: number, responsavelFechamento: string | number): FechamentoPedido
}