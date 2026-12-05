import type { ItemModel } from '../../Item'
import type { ItensDoPedido, PedidoModel } from '../../Pedido'
import type { ConsumoPorItem } from '../estoque/consultaEstoquePedido'

/**
 * Contrato da fachada de estoque.
 * Quem usa o estoque (fechamento de pedido, testes, etc.) depende apenas
 * desta interface, nunca das funções internas de consulta e baixa.
 */
export interface IEstoqueFacade {
  validarDisponibilidade(pedido: PedidoModel): ConsumoPorItem
  baixar(itensDoPedido: ItensDoPedido[], responsavel: string, userId?: number): void
  listarEmAlerta(consumoPorItem: ConsumoPorItem): ItemModel[]
}