import { ItemModel } from '../../models/Item'
import { PedidoModel } from '../../models/Pedido'
import { QueryItem } from '../../models/queryItems/queryItem'
import { QueryPedido, ItemEntrada } from '../../models/queryPedido/queryPedido'

export interface FechamentoPedido {
  pedido: PedidoModel
  itensEmAlerta: ItemModel[]
}

function arredondarQtd(valor: number, casas = 3): number {
  const fator = Math.pow(10, casas)
  return Math.round(valor * fator) / fator
}

function categoriaAceitaDecimal(categoria: string): boolean {
  return categoria === 'Carnes' || categoria === 'Vegetais'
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

function normalizarItens(itens: ItemEntrada[]): ItemEntrada[] {
  if (!Array.isArray(itens) || itens.length === 0) {
    throw new Error('O pedido precisa ter ao menos um item.')
  }

  const somados = new Map<number, number>()
  for (const item of itens) {
    const prato = QueryItem.buscarPorId(item.pratoId)
    if (!prato) {
      throw new Error('Prato não encontrado no cardápio.')
    }

    const qtd = typeof item.quantidade === 'number' ? arredondarQtd(item.quantidade) : NaN
    if (!Number.isFinite(qtd) || qtd <= 0) {
      throw new Error(`Informe uma quantidade válida para ${prato.nome} (maior que zero).`)
    }
    if (!categoriaAceitaDecimal(prato.categoria) && !Number.isInteger(qtd)) {
      throw new Error(`${prato.nome} não aceita quantidade decimal. Use um número inteiro.`)
    }

    somados.set(prato.id, arredondarQtd((somados.get(prato.id) ?? 0) + qtd))
  }

  return Array.from(somados, ([pratoId, quantidade]) => ({ pratoId, quantidade }))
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

  criarPedido(mesa: number, itens: ItemEntrada[]): PedidoModel {
    const mesaValida = validarMesa(mesa)
    const itensValidos = normalizarItens(itens)

    const aberto = QueryPedido.buscarAbertoPorMesa(mesaValida)
    if (aberto) {
      throw new Error(
        `A mesa ${mesaValida} já possui um pedido aberto (nº ${aberto.id}). Abra o pedido existente para editá-lo.`
      )
    }

    const novoPedido = QueryPedido.criar(mesaValida, itensValidos)
    if (!novoPedido) {
      throw new Error('Erro ao recuperar o pedido recém-criado.')
    }
    return novoPedido
  },

  atualizarPedido(idPedido: number, itens: ItemEntrada[]): PedidoModel {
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

  fecharPedido(idPedido: number, idUsuario: number): FechamentoPedido {
    if (!Number.isInteger(idUsuario) || idUsuario <= 0) {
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

    const semEstoque: string[] = []
    for (const item of pedido.itens) {
      const prato = QueryItem.buscarPorId(item.pratoId)
      const disponivel = prato ? prato.qtdAtual : 0
      if (disponivel < item.quantidade) {
        semEstoque.push(`${item.nome} (necessário: ${item.quantidade}, disponível: ${disponivel})`)
      }
    }
    if (semEstoque.length > 0) {
      throw new Error(`Estoque insuficiente para: ${semEstoque.join('; ')}.`)
    }

    let fechado: PedidoModel | null
    try {
      fechado = QueryPedido.fechar(idPedido, idUsuario)
    } catch {
      throw new Error('Falha ao fechar o pedido. Nenhuma alteração foi aplicada.')
    }
    if (!fechado) {
      throw new Error('Não foi possível fechar o pedido. Nenhuma alteração foi aplicada.')
    }

    const itensEmAlerta = fechado.itens
      .map((i) => QueryItem.buscarPorId(i.pratoId))
      .filter((p): p is ItemModel => p !== null && p.qtdAtual <= p.qtdMinima)

    return { pedido: fechado, itensEmAlerta }
  }
}

export function createControladorDePedido() {
  return ControladorDePedido
}

export type ControladorDePedido = typeof ControladorDePedido