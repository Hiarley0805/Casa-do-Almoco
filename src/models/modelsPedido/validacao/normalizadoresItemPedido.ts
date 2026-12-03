import { QueryCardapio } from '../../modelsCardapio/queryCardapio'
import { normalizarItemAvulso, type ItemPedidoEntrada } from '../../Pedido'

/**
 * Cada tipo de item do pedido (avulso ou prato do cardápio) sabe se validar
 * e se normalizar. Quem monta o pedido só chama `normalizar`, sem testar o tipo.
 */
export interface NormalizadorDeItemPedido {
  normalizar(item: ItemPedidoEntrada, quantidade: number): ItemPedidoEntrada
}

// Categorias de insumo/componente que aceitam quantidade decimal no estoque
function categoriaAceitaDecimal(categoria?: string): boolean {
  return categoria === 'Carnes' || categoria === 'Vegetais'
}

function quantidadeInvalida(quantidade: number): boolean {
  return !Number.isFinite(quantidade) || quantidade <= 0
}

export class ItemAvulsoNormalizador implements NormalizadorDeItemPedido {
  normalizar(item: ItemPedidoEntrada, quantidade: number): ItemPedidoEntrada {
    const avulso = normalizarItemAvulso(item.nome, item.precoUnitario)
    if (quantidadeInvalida(quantidade)) {
      throw new Error(`Informe uma quantidade válida para ${avulso.nome} (maior que zero).`)
    }
    return { ...avulso, quantidade }
  }
}

export class ItemPratoNormalizador implements NormalizadorDeItemPedido {
  normalizar(item: ItemPedidoEntrada, quantidade: number): ItemPedidoEntrada {
    const pratoId = item.pratoId
    if (pratoId == null || !Number.isSafeInteger(pratoId) || pratoId <= 0) {
      throw new Error('Identificador de prato inválido.')
    }

    const prato = QueryCardapio.buscarPratoPorId(pratoId)
    if (!prato) {
      throw new Error('Prato não encontrado no cardápio.')
    }

    if (quantidadeInvalida(quantidade)) {
      throw new Error(`Informe uma quantidade válida para ${prato.nome} (maior que zero).`)
    }

    // Se o prato for vendido por unidade (sem componentes decimais), bloqueia quantidade fracionada
    const componentes = prato.componentes ?? []
    const permiteDecimal = componentes.some((c) => {
      const insumo = QueryCardapio.buscarInsumo(c)
      return categoriaAceitaDecimal(insumo?.categoria)
    })
    if (!permiteDecimal && !Number.isInteger(quantidade)) {
      throw new Error(`${prato.nome} não aceita quantidade decimal. Use um número inteiro.`)
    }

    return { pratoId: prato.id, quantidade }
  }
}