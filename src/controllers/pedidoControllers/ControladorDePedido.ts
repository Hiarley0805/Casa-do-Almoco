import { ItemModel } from '../../models/Item'
import {
  consolidarItensPedido,
  normalizarItemAvulso,
  type ItemPedidoEntrada,
  type PedidoModel
} from '../../models/Pedido'
import { QueryCardapio } from '../../models/queryCardapio/queryCardapio'
import { QueryItem } from '../../models/queryItems/queryItem'
import { QueryPedido } from '../../models/queryPedido/queryPedido'

export interface FechamentoPedido {
  pedido: PedidoModel
  itensEmAlerta: ItemModel[]
}

function arredondarQtd(valor: number, casas = 3): number {
  const fator = Math.pow(10, casas)
  return Math.round(valor * fator) / fator
}

// Categorias de insumo/componente que aceitam quantidade decimal no estoque
function categoriaAceitaDecimal(categoria?: string): boolean {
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

function normalizarItens(itens: ItemPedidoEntrada[]): ItemPedidoEntrada[] {
  if (!Array.isArray(itens) || itens.length === 0) {
    throw new Error('O pedido precisa ter ao menos um item.')
  }

  const normalizados = itens.map((item): ItemPedidoEntrada => {
    if (!item) throw new Error('Item do pedido inválido.')
    const qtd = typeof item.quantidade === 'number' ? arredondarQtd(item.quantidade) : NaN
    if (item.pratoId == null) {
      const avulso = normalizarItemAvulso(item.nome, item.precoUnitario)
      if (!Number.isFinite(qtd) || qtd <= 0) {
        throw new Error(`Informe uma quantidade válida para ${avulso.nome} (maior que zero).`)
      }
      return { ...avulso, quantidade: qtd }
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

    // Se o prato for vendido por unidade (sem componentes decimais), bloqueia quantidade fracionada
    const componentes = prato.componentes ?? []
    const permiteDecimal = componentes.some((c) => {
      const insumo = QueryCardapio.buscarInsumo(c)
      return categoriaAceitaDecimal(insumo?.categoria)
    })
    if (!permiteDecimal && !Number.isInteger(qtd)) {
      throw new Error(`${prato.nome} não aceita quantidade decimal. Use um número inteiro.`)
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

  criarPedido(mesa: number, itens: ItemPedidoEntrada[]): PedidoModel {
    const mesaValida = validarMesa(mesa)
    const aberto = QueryPedido.buscarAbertoPorMesa(mesaValida)
    if (aberto) {
      throw new Error(`MESA_OCUPADA:${aberto.id}`)
    }

    const itensValidos = normalizarItens(itens)
    try {
      const novoPedido = QueryPedido.criar(mesaValida, itensValidos)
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

    // Valida disponibilidade com base na composição de cada prato no estoque
    const consumoPorItem = new Map<number, { nome: string; necessario: number }>()
    for (const item of pedido.itens) {
      if (item.pratoId == null) continue
      const prato = QueryCardapio.buscarPratoPorId(item.pratoId)
      if (!prato) {
        throw new Error(`Prato "${item.nome}" não encontrado no cardápio.`)
      }
      const componentes = QueryCardapio.componentesParaBaixa(prato)
      if (componentes.length === 0) {
        throw new Error(`Prato "${prato.nome}" não possui composição de estoque definida.`)
      }

      for (const comp of componentes) {
        const qtdNecessaria = arredondarQtd(comp.quantidade * item.quantidade)
        const atual = consumoPorItem.get(comp.id)
        consumoPorItem.set(comp.id, {
          nome: comp.nome,
          necessario: arredondarQtd((atual?.necessario ?? 0) + qtdNecessaria)
        })
      }
    }

    const semEstoque: string[] = []
    for (const [itemId, info] of consumoPorItem.entries()) {
      const insumo = QueryItem.buscarPorId(itemId)
      const disponivel = insumo ? insumo.qtdAtual : 0
      const nomeExibicao = insumo?.nome ?? info.nome
      if (disponivel < info.necessario) {
        semEstoque.push(
          `${nomeExibicao} (necessário: ${info.necessario}, disponível: ${disponivel})`
        )
      }
    }
    if (semEstoque.length > 0) {
      throw new Error(`Estoque insuficiente para: ${semEstoque.join('; ')}.`)
    }

    let fechado: PedidoModel | null
    try {
      fechado = QueryPedido.fechar(idPedido, usuario)
    } catch {
      throw new Error('Falha ao fechar o pedido. Nenhuma alteração foi aplicada.')
    }
    if (!fechado) {
      throw new Error('Não foi possível fechar o pedido. Nenhuma alteração foi aplicada.')
    }

    // Verifica alertas de quantidade mínima nos insumos consumidos pelo fechamento
    const idsInsumosBaixados = Array.from(consumoPorItem.keys())
    const itensEmAlerta = idsInsumosBaixados
      .map((id) => QueryItem.buscarPorId(id))
      .filter((insumo): insumo is ItemModel => insumo !== null && insumo.qtdAtual <= insumo.qtdMinima)

    return { pedido: fechado, itensEmAlerta }
  }
}

export function createControladorDePedido() {
  return ControladorDePedido
}

export type ControladorDePedido = typeof ControladorDePedido
