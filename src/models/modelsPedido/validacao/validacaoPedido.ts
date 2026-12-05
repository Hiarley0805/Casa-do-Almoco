import { consolidarItensPedido, type ItemPedidoEntrada } from '../../Pedido'
import type { AtorAuditoria } from '../../Prato'
import type { IValidador } from '../../modelsCardapio/validacao/IValidador'
import { ValidadorDeAtor } from '../../modelsCardapio/validacao/ValidadorDeAtor'
import { arredondarQtd, validarCasasDecimaisQtd } from '../../Unidade'
import {
  ItemAvulsoNormalizador,
  ItemPratoNormalizador,
  type NormalizadorDeItemPedido
} from './normalizadoresItemPedido'

const normalizadorAvulso: NormalizadorDeItemPedido = new ItemAvulsoNormalizador()
const normalizadorPrato: NormalizadorDeItemPedido = new ItemPratoNormalizador()
const validadorDeCriador: IValidador<unknown, AtorAuditoria> = new ValidadorDeAtor()

function normalizadorPara(item: ItemPedidoEntrada): NormalizadorDeItemPedido {
  return item.pratoId == null ? normalizadorAvulso : normalizadorPrato
}

export function validarCriador(usuarioId: unknown): AtorAuditoria {
  return validadorDeCriador.validar(usuarioId)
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
    if (typeof item.quantidade === 'number' && Number.isFinite(item.quantidade) && item.quantidade > 0) {
      validarCasasDecimaisQtd(item.quantidade)
    }
    const qtd = typeof item.quantidade === 'number' ? arredondarQtd(item.quantidade) : NaN
    return normalizadorPara(item).normalizar(item, qtd)
  })

  return consolidarItensPedido(normalizados)
}