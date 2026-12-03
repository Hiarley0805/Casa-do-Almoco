import type { PedidoModel } from '../../Pedido'
import { EstoqueFacade } from './EstoqueFacade'
import type { IEstoqueFacade } from './IEstoqueFacade'
import type { FechamentoPedido, IFechamentoPedidoFacade } from './IFechamentoPedidoFacade'
import { QueryPedido } from '../queryPedido'

export class FechamentoPedidoFacadeImpl implements IFechamentoPedidoFacade {
  private readonly estoque: IEstoqueFacade

  constructor(estoque: IEstoqueFacade = EstoqueFacade) {
    this.estoque = estoque
  }

  fechar(idPedido: number, responsavelFechamento: string | number): FechamentoPedido {
    const usuario = this.normalizarResponsavel(responsavelFechamento)
    if (!usuario) {
      throw new Error('Usuário inválido para fechar o pedido.')
    }

    const pedido = this.exigirPedidoFechavel(idPedido)
    const consumoPorItem = this.estoque.validarDisponibilidade(pedido)
    const fechado = this.persistirFechamento(idPedido, usuario)
    const itensEmAlerta = this.estoque.listarEmAlerta(consumoPorItem)

    return { pedido: fechado, itensEmAlerta }
  }

  private normalizarResponsavel(responsavelFechamento: string | number): string {
    return typeof responsavelFechamento === 'number'
      ? Number.isInteger(responsavelFechamento) && responsavelFechamento > 0
        ? String(responsavelFechamento)
        : ''
      : (responsavelFechamento ?? '').trim()
  }

  private exigirPedidoFechavel(idPedido: number): PedidoModel {
    const pedido = QueryPedido.buscarPorId(idPedido)
    if (!pedido) {
      throw new Error('Pedido não encontrado.')
    }
    if (pedido.status === 'fechado') {
      throw new Error('Este pedido já foi fechado.')
    }
    if (pedido.itens.length === 0) {
      throw new Error('O pedido precisa ter ao menos um item.')
    }
    if (pedido.valor === 0) {
      throw new Error('O total do pedido deve ser maior que zero para registrar a receita.')
    }
    return pedido
  }

  private persistirFechamento(idPedido: number, usuario: string): PedidoModel {
    let fechado: PedidoModel | null
    try {
      fechado = QueryPedido.fechar(idPedido, usuario)
    } catch {
      throw new Error('Falha ao fechar o pedido. Nenhuma alteração foi aplicada.')
    }
    if (!fechado) {
      throw new Error('Não foi possível fechar o pedido. Nenhuma alteração foi aplicada.')
    }
    return fechado
  }
}

export const FechamentoPedidoFacade: IFechamentoPedidoFacade = new FechamentoPedidoFacadeImpl()

export type FechamentoPedidoFacade = IFechamentoPedidoFacade