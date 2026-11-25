import { ErroEstoque, type ItemModel } from '../../models/Item'
import {
  consolidarItensPedido,
  normalizarItemAvulso,
  type ItemPedidoEntrada,
  type PedidoModel
} from '../../models/Pedido'
import { QueryCardapio } from '../../models/queryCardapio/queryCardapio'
import { arredondarQtd, validarCasasDecimaisQtd, validarPrecisaoQtd } from '../../models/Unidade'
import { QueryItem } from '../../models/queryItems/queryItem'
import { QueryUsuario } from '../../models/queryUser/queryUsuario'
import { QueryPedido } from '../../models/queryPedido/queryPedido'

export interface FechamentoPedido {
  pedido: PedidoModel
  itensEmAlerta: ItemModel[]
}

function validarMesa(mesa: unknown): number {
  if (mesa === undefined || mesa === null || mesa === '') {
    throw new Error('A mesa é obrigatória.')
  }
  if (typeof mesa !== 'number' || !Number.isInteger(mesa) || mesa <= 0) {
    throw new Error('Informe uma mesa válida (número inteiro maior que zero).')
  }
  return mesa
}

function normalizarItens(itens: ItemPedidoEntrada[]): ItemPedidoEntrada[] {
  if (!Array.isArray(itens) || itens.length === 0) {
    throw new Error('O pedido precisa ter ao menos um item.')
  }

  const normalizados = itens.map((item): ItemPedidoEntrada => {
    if (!item) throw new Error('Item do pedido inválido.')
    if (typeof item.quantidade === 'number' && Number.isFinite(item.quantidade) && item.quantidade > 0) {
      validarCasasDecimaisQtd(item.quantidade)
    }
    const qtd = typeof item.quantidade === 'number' ? arredondarQtd(item.quantidade) : NaN
    if (item.pratoId == null) {
      let avulso = normalizarItemAvulso(item.nome, item.precoUnitario)
      if (item.itemId !== undefined) {
        if (!Number.isSafeInteger(item.itemId) || item.itemId <= 0) throw new Error('Item do estoque inválido.')
        const insumo = QueryItem.buscarPorId(item.itemId)
        if (!insumo) throw new Error('Item avulso não encontrado no estoque.')
        validarPrecisaoQtd(qtd, insumo.unidade)
        avulso = normalizarItemAvulso(insumo.nome, item.precoUnitario)
      }
      if (!Number.isFinite(qtd) || qtd <= 0) {
        throw new Error(`Informe uma quantidade válida para ${avulso.nome} (maior que zero).`)
      }
      return { ...avulso, itemId: item.itemId, quantidade: qtd }
    }

    if (!Number.isSafeInteger(item.pratoId) || item.pratoId <= 0) {
      throw new Error('Identificador de prato inválido.')
    }

    const prato = QueryCardapio.buscarPratoPorId(item.pratoId)
    if (!prato) {
      throw new Error('Prato não encontrado no cardápio.')
    }

    if (!Number.isFinite(qtd) || qtd <= 0) {
      throw new Error(`Informe uma quantidade válida para ${prato.nome} (maior que zero).`)
    }

    return { pratoId: prato.id, quantidade: qtd }
  })

  return consolidarItensPedido(normalizados)
}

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

  criarPedido(mesa: number, itens: ItemPedidoEntrada[], atendenteId?: number): PedidoModel {
    const atendente = atendenteId === undefined ? null : QueryUsuario.buscarPorId(atendenteId)
    if (atendenteId !== undefined && (!Number.isSafeInteger(atendenteId) || atendenteId <= 0 || !atendente)) {
      throw new Error('Atendente não encontrado.')
    }
    const mesaValida = validarMesa(mesa)
    const aberto = QueryPedido.buscarAbertoPorMesa(mesaValida)
    if (aberto) {
      throw new Error(`MESA_OCUPADA:${aberto.id}`)
    }

    const itensValidos = normalizarItens(itens)
    try {
      const novoPedido = QueryPedido.criar(mesaValida, itensValidos, atendente?.nome)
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
    const usuario =
      typeof responsavelFechamento === 'number'
        ? Number.isInteger(responsavelFechamento) && responsavelFechamento > 0
          ? String(responsavelFechamento)
          : ''
        : typeof responsavelFechamento === 'string'
          ? responsavelFechamento.trim()
          : ''

    if (!usuario) {
      throw new Error('Usuário inválido para fechar o pedido.')
    }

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

    let fechamento: FechamentoPedido | null
    try {
      fechamento = QueryPedido.fechar(idPedido, usuario)
    } catch (error) {
      if (error instanceof ErroEstoque) throw error
      throw new Error('Falha ao fechar o pedido. Nenhuma alteração foi aplicada.')
    }
    if (!fechamento) {
      throw new Error('Não foi possível fechar o pedido. Nenhuma alteração foi aplicada.')
    }
    return fechamento
  }
}

export function createControladorDePedido() {
  return ControladorDePedido
}

export type ControladorDePedido = typeof ControladorDePedido
