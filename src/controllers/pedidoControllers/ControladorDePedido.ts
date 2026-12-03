import { FechamentoPedidoFacade } from '../../models/modelsPedido/facades/FechamentoPedidoFacade'
import type { IFechamentoPedidoFacade } from '../../models/modelsPedido/facades/IFechamentoPedidoFacade'
import { normalizarItens, validarCriador, validarMesa } from '../../models/modelsPedido/validacao/validacaoPedido'
import { QueryPedido } from '../../models/modelsPedido/queryPedido'
import type {
  FechamentoPedido,
  ItemPedidoEntrada,
  PedidoModel
} from './ControladorDePedidoDto/ControladorDePedidoDTO'

export type { FechamentoPedido }

const fechamento: IFechamentoPedidoFacade = FechamentoPedidoFacade

export const ControladorDePedido = {
  listarAbertos(): PedidoModel[] {
    return QueryPedido.listarAbertos()
  },

  listarFechados(): PedidoModel[] {
    return QueryPedido.listarFechados()
  },

  buscarPorId(id: number): PedidoModel | null {
    return QueryPedido.buscarPorId(id)
  },

  buscarAbertoPorMesa(mesa: number): PedidoModel | null {
    return QueryPedido.buscarAbertoPorMesa(mesa)
  },

  criarPedido(mesa: number, itens: ItemPedidoEntrada[], usuarioId: number): PedidoModel {
    const criador = validarCriador(usuarioId)
    const mesaValida = validarMesa(mesa)
    const aberto = QueryPedido.buscarAbertoPorMesa(mesaValida)
    if (aberto) {
      throw new Error(`MESA_OCUPADA:${aberto.id}`)
    }

    const itensValidos = normalizarItens(itens)
    try {
      const novoPedido = QueryPedido.criar(mesaValida, itensValidos, criador)
      if (!novoPedido) throw new Error('Erro ao recuperar o pedido recém-criado.')
      return novoPedido
    } catch (error) {
      if ((error as { code?: string })?.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        const pedidoExistente = QueryPedido.buscarAbertoPorMesa(mesaValida)
        if (pedidoExistente) throw new Error(`MESA_OCUPADA:${pedidoExistente.id}`)
      }
      throw error
    }
  },

  atualizarPedido(idPedido: number, itens: ItemPedidoEntrada[]): PedidoModel {
    const pedido = QueryPedido.buscarPorId(idPedido)
    if (!pedido) {
      throw new Error('Pedido não encontrado.')
    }
    if (pedido.status !== 'aberto') {
      throw new Error('Pedido fechado não pode ser alterado.')
    }

    const itensValidos = normalizarItens(itens)

    const atualizado = QueryPedido.atualizar(idPedido, itensValidos)
    if (!atualizado) {
      throw new Error('Não foi possível atualizar o pedido.')
    }
    return atualizado
  },

  fecharPedido(idPedido: number, responsavelFechamento: string | number): FechamentoPedido {
    return fechamento.fechar(idPedido, responsavelFechamento)
  }
}

export function createControladorDePedido() {
  return ControladorDePedido
}

export type ControladorDePedido = typeof ControladorDePedido