import type { ItensDoPedido } from '../../Pedido'
import { QueryCardapio } from '../../modelsCardapio/queryCardapio'
import { QueryItem } from '../../queryItems/queryItem'
import { arredondarQtd } from './arredondarQtd'

export function baixarEstoqueDoPedido(itensDoPedido: ItensDoPedido[]): void {
  const consumoPorItemEstoque = new Map<number, number>()
  const rotuloPorItemEstoque = new Map<number, string>()

  for (const item of itensDoPedido) {
    if (item.pratoId === null) continue
    const prato = QueryCardapio.buscarPratoPorId(item.pratoId)
    if (!prato) {
      throw new Error(`Prato com ID ${item.pratoId} não encontrado no cardápio.`)
    }
    const componentes = QueryCardapio.componentesParaBaixa(prato)

    if (!componentes.length) {
      throw new Error(`Prato "${prato.nome}" não possui composição de estoque definida.`)
    }

    for (const comp of componentes) {
      const qtdNecessaria = arredondarQtd(comp.quantidade * item.quantidade)
      const acumulado = consumoPorItemEstoque.get(comp.id) ?? 0
      consumoPorItemEstoque.set(comp.id, arredondarQtd(acumulado + qtdNecessaria))
      rotuloPorItemEstoque.set(comp.id, comp.nome)
    }
  }

  const insuficientes: string[] = []
  const baixasPlanejadas: Array<{ id: number; novaQtd: number }> = []

  for (const [itemEstoqueId, qtdConsumida] of consumoPorItemEstoque.entries()) {
    const registro = QueryItem.buscarPorId(itemEstoqueId)
    const nomeExibicao =
      registro?.nome ?? rotuloPorItemEstoque.get(itemEstoqueId) ?? `Item #${itemEstoqueId}`

    if (!registro) {
      throw new Error(`Item de estoque com ID ${itemEstoqueId} não encontrado para baixa.`)
    }

    if (registro.qtdAtual < qtdConsumida) {
      insuficientes.push(
        `${nomeExibicao} (disponível: ${registro.qtdAtual}, necessário: ${qtdConsumida})`
      )
    } else {
      baixasPlanejadas.push({
        id: itemEstoqueId,
        novaQtd: arredondarQtd(registro.qtdAtual - qtdConsumida)
      })
    }
  }

  if (insuficientes.length > 0) {
    throw new Error(`Estoque insuficiente para: ${insuficientes.join(', ')}`)
  }

  for (const baixa of baixasPlanejadas) {
    QueryItem.atualizarQuantidade(baixa.id, baixa.novaQtd)
  }
}