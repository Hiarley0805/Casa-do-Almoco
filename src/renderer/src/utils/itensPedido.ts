import {
  chaveAdicionaisItem,
  quantidadeParaBaixa,
  type AdicionalItemPedido
} from '../../../models/Pedido'
import {
  ItemAvulsoBase,
  aplicarDecorators,
  type AdicionalResolvido
} from '../../../models/decorators'
import {
  unidadeAceitaDecimal,
  unidadeEstoqueValida,
  validarCasasDecimaisQtd,
  type UnidadeEstoque
} from '../../../models/Unidade'
import type { ItemPedido } from '../views/Pedidos'

export type NovoItemFormulario = Pick<
  ItemPedido,
  'pratoId' | 'itemId' | 'tipo' | 'nome' | 'nomeBase' | 'precoBase' | 'precoUnitario' | 'adicionais'
> & {
  quantidade: string
}

export type ItemFormulario = NovoItemFormulario & {
  identificador: string
  subtotal?: number
}

export function validarQuantidadePrato(
  quantidade: number,
  componentes: readonly { nome: string; quantidade: number; unidade: string }[]
): void {
  validarCasasDecimaisQtd(quantidade)
  for (const componente of componentes) {
    // A precisão após conversão depende da unidade real do estoque, validada no backend.
    if (unidadeEstoqueValida(componente.unidade) && !unidadeAceitaDecimal(componente.unidade)) {
      quantidadeParaBaixa(componente.quantidade * quantidade, {
        nome: componente.nome,
        unidade: componente.unidade
      })
    }
  }
}

/**
 * Aplica a cadeia de decorators sobre um ItemFormulario para recalcular
 * sua descrição e preço unitário preservando nomeBase e precoBase.
 */
export function aplicarAdicionaisNoItemFormulario(
  item: ItemFormulario,
  adicionais: AdicionalItemPedido[]
): ItemFormulario {
  const nomeBase = item.nomeBase ?? item.nome
  const precoBase = item.precoBase ?? item.precoUnitario

  if (adicionais.length === 0) {
    return {
      ...item,
      nome: nomeBase,
      nomeBase: undefined,
      precoUnitario: precoBase,
      precoBase: undefined,
      adicionais: undefined
    }
  }

  const resolvidos: AdicionalResolvido[] = adicionais.map((adicional): AdicionalResolvido => {
    if (adicional.tipo === 'estoque') {
      const unidade: UnidadeEstoque = unidadeEstoqueValida(adicional.unidade) ? adicional.unidade : 'unid.'
      return {
        tipo: 'estoque',
        insumo: {
          itemId: adicional.itemId ?? 0,
          nome: adicional.descricao,
          quantidade: adicional.quantidade,
          unidade
        },
        precoAdicional: adicional.valor,
        descricao: adicional.descricao
      }
    }
    if (adicional.tipo === 'componente') {
      return {
        tipo: 'componente',
        descricao: adicional.descricao,
        precoAdicional: adicional.valor * adicional.quantidade,
        consumos: []
      }
    }
    if (adicional.tipo === 'livre') {
      return {
        tipo: 'livre',
        descricao: adicional.descricao,
        precoAdicional: adicional.valor
      }
    }
    return {
      tipo: 'desconto',
      percentual: adicional.valor,
      descricao: adicional.descricao || undefined
    }
  })

  const decorado = aplicarDecorators(new ItemAvulsoBase(nomeBase, precoBase), resolvidos)

  return {
    ...item,
    nome: decorado.getDescricao(),
    nomeBase,
    precoBase,
    precoUnitario: decorado.getPrecoUnitario(),
    adicionais
  }
}

export function incluirItemFormulario(
  itens: ItemFormulario[],
  novo: ItemFormulario
): ItemFormulario[] {
  const assinaturaNovo = chaveAdicionaisItem(novo.adicionais)
  const existente = itens.find((item) => {
    if (chaveAdicionaisItem(item.adicionais) !== assinaturaNovo) return false
    if (novo.pratoId !== null) {
      return item.pratoId !== null && String(item.pratoId) === String(novo.pratoId)
    }
    return (
      item.pratoId === null &&
      item.itemId === novo.itemId &&
      (item.nomeBase ?? item.nome) === (novo.nomeBase ?? novo.nome) &&
      (item.precoBase ?? item.precoUnitario) === (novo.precoBase ?? novo.precoUnitario)
    )
  })
  if (!existente) return [...itens, novo]

  const quantidade = Number(existente.quantidade) + Number(novo.quantidade)
  const ajustada = String(Math.round(quantidade * 1000) / 1000)
  return itens.map((item) => (item === existente ? { ...item, quantidade: ajustada } : item))
}
