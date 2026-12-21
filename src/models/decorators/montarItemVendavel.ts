import {
  AdicionalComponenteDecorator,
  AdicionalEstoqueDecorator,
  AdicionalLivreDecorator,
  DescontoItemDecorator
} from './AdicionalDecorators'
import type { ConsumoInsumo, IItemVendavel } from './IItemVendavel'

export type AdicionalResolvido =
  | { tipo: 'componente'; descricao: string; precoAdicional: number; consumos: ConsumoInsumo[] }
  | {
      tipo: 'estoque'
      insumo: ConsumoInsumo
      precoAdicional: number
      descricao?: string
    }
  | {
      tipo: 'livre'
      descricao: string
      precoAdicional: number
    }
  | {
      tipo: 'desconto'
      percentual: number
      descricao?: string
    }

/**
 * Envolve um IItemVendavel base com a cadeia ordenada de decorators.
 */
export function aplicarDecorators(
  base: IItemVendavel,
  adicionais: readonly AdicionalResolvido[] = []
): IItemVendavel {
  let atual: IItemVendavel = base
  for (const adicional of adicionais) {
    if (adicional.tipo === 'componente') {
      atual = new AdicionalComponenteDecorator(
        atual,
        adicional.descricao,
        adicional.precoAdicional,
        adicional.consumos
      )
    } else if (adicional.tipo === 'estoque') {
      atual = new AdicionalEstoqueDecorator(
        atual,
        adicional.insumo,
        adicional.precoAdicional,
        adicional.descricao
      )
    } else if (adicional.tipo === 'livre') {
      atual = new AdicionalLivreDecorator(atual, adicional.descricao, adicional.precoAdicional)
    } else {
      atual = new DescontoItemDecorator(atual, adicional.percentual, adicional.descricao)
    }
  }
  return atual
}

/**
 * Consolida o consumo total de insumos de um item vendável multiplicado pela quantidade pedida.
 */
export function consolidarConsumoItemVendavel(
  item: IItemVendavel,
  quantidadePedido: number
): Map<number, ConsumoInsumo> {
  const mapa = new Map<number, ConsumoInsumo>()
  for (const consumo of item.getConsumoEstoque()) {
    const total = consumo.quantidade * quantidadePedido
    const anterior = mapa.get(consumo.itemId)
    mapa.set(consumo.itemId, {
      itemId: consumo.itemId,
      nome: consumo.nome,
      unidade: consumo.unidade,
      quantidade: (anterior?.quantidade ?? 0) + total
    })
  }
  return mapa
}
