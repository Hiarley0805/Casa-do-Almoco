import { ItemModel } from '../../Item'
import type { PedidoModel } from '../../Pedido'
import { QueryCardapio } from '../../modelsCardapio/queryCardapio'
import { QueryItem } from '../../queryItems/queryItem'
import { arredondarQtd } from './arredondarQtd'

export type ConsumoPorItem = Map<number, { nome: string; necessario: number }>

export function validarEstoqueDoPedido(pedido: PedidoModel): ConsumoPorItem {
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

  return consumoPorItem
}

export function listarInsumosEmAlerta(consumoPorItem: ConsumoPorItem): ItemModel[] {
  // Verifica alertas de quantidade mínima nos insumos consumidos pelo fechamento
  const idsInsumosBaixados = Array.from(consumoPorItem.keys())
  const itensEmAlerta = idsInsumosBaixados
    .map((id) => QueryItem.buscarPorId(id))
    .filter((insumo): insumo is ItemModel => insumo !== null && insumo.qtdAtual <= insumo.qtdMinima)

  return itensEmAlerta
}