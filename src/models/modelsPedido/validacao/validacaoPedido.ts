import { consolidarItensPedido, type ItemPedidoEntrada } from '../../Pedido'
import { arredondarQtd } from '../estoque/arredondarQtd'
import {
  ItemAvulsoNormalizador,
  ItemPratoNormalizador,
  type NormalizadorDeItemPedido
} from './normalizadoresItemPedido'

const normalizadorAvulso: NormalizadorDeItemPedido = new ItemAvulsoNormalizador()
const normalizadorPrato: NormalizadorDeItemPedido = new ItemPratoNormalizador()

function normalizadorPara(item: ItemPedidoEntrada): NormalizadorDeItemPedido {
  return item.pratoId == null ? normalizadorAvulso : normalizadorPrato
}

export function validarMesa(mesa: unknown): number {
  if (mesa === undefined || mesa === null || mesa === '') {
    throw new Error('A mesa é obrigatória.')
  }
  if (typeof mesa !== 'number' || !Number.isInteger(mesa) || mesa <= 0) {
    throw new Error('Informe uma mesa válida (número inteiro maior que zero).')
  }
  return mesa
}

export function normalizarItens(itens: ItemPedidoEntrada[]): ItemPedidoEntrada[] {
  if (!Array.isArray(itens) || itens.length === 0) {
    throw new Error('O pedido precisa ter ao menos um item.')
  }

  const normalizados = itens.map((item): ItemPedidoEntrada => {
    if (!item) throw new Error('Item do pedido inválido.')
    const qtd = typeof item.quantidade === 'number' ? arredondarQtd(item.quantidade) : NaN
    return normalizadorPara(item).normalizar(item, qtd)
  })

  return consolidarItensPedido(normalizados)
}