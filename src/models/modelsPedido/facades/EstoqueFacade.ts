import type { ItemModel } from '../../Item'
import type { ItensDoPedido, PedidoModel } from '../../Pedido'
import { baixarEstoqueDoPedido } from '../estoque/baixaEstoquePedido'
import {
  listarInsumosEmAlerta,
  validarEstoqueDoPedido,
  type ConsumoPorItem
} from '../estoque/consultaEstoquePedido'
import type { IEstoqueFacade } from './IEstoqueFacade'

export class EstoqueFacadeImpl implements IEstoqueFacade {
  validarDisponibilidade(pedido: PedidoModel): ConsumoPorItem {
    return validarEstoqueDoPedido(pedido)
  }

  baixar(itensDoPedido: ItensDoPedido[], responsavel: string, userId?: number): void {
    baixarEstoqueDoPedido(itensDoPedido, responsavel, userId)
  }

  listarEmAlerta(consumoPorItem: ConsumoPorItem): ItemModel[] {
    return listarInsumosEmAlerta(consumoPorItem)
  }
}

export const EstoqueFacade: IEstoqueFacade = new EstoqueFacadeImpl()

export type EstoqueFacade = IEstoqueFacade