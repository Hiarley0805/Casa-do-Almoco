import { resolverReceitaComponente } from '../../modelsCardapio/receitaComponente'
import { ErroEstoque } from '../../Item'
import { QueryCardapio } from '../../modelsCardapio/queryCardapio'
import { QueryItem } from '../../queryItems/queryItem'
import {
  normalizarAdicionaisEntrada, normalizarItemAvulso, quantidadeParaBaixa,
  type AdicionalItemPedidoEntrada, type ItemPedidoEntrada
} from '../../Pedido'
import { converterQuantidade, validarPrecisaoQtd } from '../../Unidade'

export interface NormalizadorDeItemPedido {
  normalizar(item: ItemPedidoEntrada, quantidade: number): ItemPedidoEntrada
}

function validarAdicionais(
  adicionais: readonly AdicionalItemPedidoEntrada[] | undefined,
  quantidadeItem: number
): AdicionalItemPedidoEntrada[] {
  const normalizados = normalizarAdicionaisEntrada(adicionais)
  return normalizados.map((adicional): AdicionalItemPedidoEntrada => {
    if (adicional.tipo === 'componente') {
      const receita = resolverReceitaComponente(
        adicional.componenteCadastradoId,
        adicional.quantidade
      )
      for (const consumo of receita.consumos)
        quantidadeParaBaixa(consumo.quantidade * quantidadeItem, consumo)
      return adicional
    }
    if (adicional.tipo !== 'estoque') return adicional

    const insumo = QueryItem.buscarPorId(adicional.itemId)
    if (!insumo) {
      throw new Error('Item adicional não encontrado no estoque.')
    }
    const unidade = adicional.unidade ?? insumo.unidade
    const consumoUnitario = converterQuantidade(adicional.quantidade, unidade, insumo.unidade)
    if (consumoUnitario === null) {
      throw new ErroEstoque(
        `A unidade "${unidade}" de "${adicional.descricao ?? insumo.nome}" é incompatível com a unidade do estoque ("${insumo.unidade}").`
      )
    }
    quantidadeParaBaixa(consumoUnitario * quantidadeItem, insumo)

    return {
      ...adicional,
      unidade,
      descricao: adicional.descricao ?? insumo.nome
    }
  })
}

export class ItemAvulsoNormalizador implements NormalizadorDeItemPedido {
  normalizar(item: ItemPedidoEntrada, quantidade: number): ItemPedidoEntrada {
    if (item.pratoId != null) throw new Error('Item avulso inválido.')
    let nome = item.nome
    if (item.itemId !== undefined) {
      if (!Number.isSafeInteger(item.itemId) || item.itemId <= 0) throw new Error('Item do estoque inválido.')
      const insumo = QueryItem.buscarPorId(item.itemId)
      if (!insumo) throw new Error('Item avulso não encontrado no estoque.')
      validarPrecisaoQtd(quantidade, insumo.unidade)
      nome = insumo.nome
    }
    const avulso = normalizarItemAvulso(nome, item.precoUnitario, item.itemId)
    if (!Number.isFinite(quantidade) || quantidade <= 0) {
      throw new Error(`Informe uma quantidade válida para ${avulso.nome} (maior que zero).`)
    }
    const adicionais = validarAdicionais(item.adicionais, quantidade)
    return { ...avulso, itemId: item.itemId, quantidade, ...(adicionais.length ? { adicionais } : {}) }
  }
}

export class ItemPratoNormalizador implements NormalizadorDeItemPedido {
  normalizar(item: ItemPedidoEntrada, quantidade: number): ItemPedidoEntrada {
    const pratoId = item.pratoId
    if (pratoId == null || !Number.isSafeInteger(pratoId) || pratoId <= 0) {
      throw new Error('Identificador de prato inválido.')
    }
    const prato = QueryCardapio.buscarPratoPorId(pratoId)
    if (!prato) throw new Error('Prato não encontrado no cardápio.')
    if (!Number.isFinite(quantidade) || quantidade <= 0) {
      throw new Error(`Informe uma quantidade válida para ${prato.nome} (maior que zero).`)
    }
    const adicionais = validarAdicionais(item.adicionais, quantidade)
    return { pratoId: prato.id, quantidade, ...(adicionais.length ? { adicionais } : {}) }
  }
}
