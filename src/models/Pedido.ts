import { ErroEstoque, type ItemModel } from './Item'
import {
  arredondarQtd,
  unidadeAceitaDecimal,
  unidadeEstoqueValida,
  validarCasasDecimaisQtd,
  type UnidadeEstoque
} from './Unidade'

export type TipoAdicionalPedido = 'estoque' | 'livre' | 'desconto' | 'componente'

export type AdicionalItemPedidoEntrada =
  | {
      tipo: 'componente'
      componenteCadastradoId: number
      quantidade: number
      precoAdicional: number
      descricao?: string
    }
  | {
      tipo: 'estoque'
      itemId: number
      quantidade: number
      unidade?: UnidadeEstoque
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

export interface AdicionalItemPedido {
  id?: number
  tipo: TipoAdicionalPedido
  itemId?: number
  componenteCadastradoId?: number
  descricao: string
  quantidade: number
  unidade?: string
  /** Preço adicional (para tipos 'estoque' e 'livre') ou percentual (para tipo 'desconto'). */
  valor: number
}

export interface PedidoModel {
  id?: number
  mesa: number
  status: 'aberto' | 'fechado'
  itens: ItensDoPedido[]
  valor: number
  criadoEm: Date
  fechadoEm: Date | null
  fechadoPor: string | null
  fechadoPorId?: number | null
  criadoPorId?: number | null
  criadoPorNome?: string
  usuarioNome?: string
}

export type ItemPedidoEntrada =
  | {
      pratoId: number
      quantidade: number
      nome?: string
      precoUnitario?: number
      adicionais?: AdicionalItemPedidoEntrada[]
    }
  | {
      pratoId?: null
      itemId?: number
      quantidade: number
      nome: string
      precoUnitario: number
      adicionais?: AdicionalItemPedidoEntrada[]
    }

export interface ItensDoPedido {
  id: number
  pratoId: number | null
  itemId?: number
  nome: string
  nomeBase?: string
  precoBase?: number
  precoUnitario: number
  quantidade: number
  subTotal: number
  adicionais?: AdicionalItemPedido[]
}

export function arredondarMoedaPedido(valor: number): number {
  return Math.round((valor + Number.EPSILON * Math.abs(valor)) * 100) / 100
}

export function normalizarItemAvulso(nome: unknown, preco: unknown, itemId?: number) {
  const nomeNormalizado = typeof nome === 'string' ? nome.trim().replace(/\s+/g, ' ') : ''
  if (itemId !== undefined && (!Number.isSafeInteger(itemId) || itemId <= 0)) {
    throw new Error('Item do estoque inválido.')
  }
  if (!nomeNormalizado) throw new Error('O nome do item avulso é obrigatório.')
  if (itemId === undefined && [...nomeNormalizado].length <= 2) {
    throw new Error('O nome do item avulso deve ter mais de 2 caracteres.')
  }

  const precoUnitario = typeof preco === 'number' && preco >= 0 ? arredondarMoedaPedido(preco) : NaN
  if (!Number.isFinite(precoUnitario)) {
    throw new Error('O preço unitário do item avulso deve ser um número maior ou igual a zero.')
  }

  return { pratoId: null, nome: nomeNormalizado, precoUnitario }
}

export function normalizarAdicionaisEntrada(
  adicionais?: readonly AdicionalItemPedidoEntrada[]
): AdicionalItemPedidoEntrada[] {
  if (!adicionais || adicionais.length === 0) return []
  if (!Array.isArray(adicionais)) {
    throw new Error('A lista de adicionais do item é inválida.')
  }

  return adicionais.map((adicional): AdicionalItemPedidoEntrada => {
    if (!adicional || typeof adicional !== 'object') {
      throw new Error('Adicional do item inválido.')
    }

    if (adicional.tipo === 'componente') {
      if (
        !Number.isSafeInteger(adicional.componenteCadastradoId) ||
        adicional.componenteCadastradoId <= 0
      )
        throw new Error('Componente inválido no adicional.')
      if (!Number.isFinite(adicional.quantidade) || adicional.quantidade <= 0)
        throw new Error('A quantidade do adicional deve ser maior que zero.')
      validarCasasDecimaisQtd(adicional.quantidade)
      if (!Number.isFinite(adicional.precoAdicional) || adicional.precoAdicional < 0)
        throw new Error('O preço do adicional deve ser finito e maior ou igual a zero.')
      return {
        tipo: 'componente',
        componenteCadastradoId: adicional.componenteCadastradoId,
        quantidade: adicional.quantidade,
        precoAdicional: arredondarMoedaPedido(adicional.precoAdicional),
        ...(adicional.descricao ? { descricao: adicional.descricao.trim() } : {})
      }
    }

    if (adicional.tipo === 'estoque') {
      if (!Number.isSafeInteger(adicional.itemId) || adicional.itemId <= 0) {
        throw new Error('Item do estoque inválido no adicional.')
      }
      if (typeof adicional.quantidade !== 'number' || !Number.isFinite(adicional.quantidade) || adicional.quantidade <= 0) {
        throw new Error('A quantidade do adicional deve ser maior que zero.')
      }
      validarCasasDecimaisQtd(adicional.quantidade)
      const quantidade = arredondarQtd(adicional.quantidade)
      if (adicional.unidade !== undefined && !unidadeEstoqueValida(adicional.unidade)) {
        throw new Error('A unidade do adicional de estoque é inválida.')
      }
      const precoAdicional =
        typeof adicional.precoAdicional === 'number' && adicional.precoAdicional >= 0
          ? arredondarMoedaPedido(adicional.precoAdicional)
          : NaN
      if (!Number.isFinite(precoAdicional)) {
        throw new Error('O preço do adicional deve ser um número maior ou igual a zero.')
      }
      const descricao =
        typeof adicional.descricao === 'string' && adicional.descricao.trim()
          ? adicional.descricao.trim().replace(/\s+/g, ' ')
          : undefined
      return {
        tipo: 'estoque',
        itemId: adicional.itemId,
        quantidade,
        ...(adicional.unidade !== undefined ? { unidade: adicional.unidade } : {}),
        precoAdicional,
        ...(descricao !== undefined ? { descricao } : {})
      }
    }

    if (adicional.tipo === 'livre') {
      const descricao =
        typeof adicional.descricao === 'string' ? adicional.descricao.trim().replace(/\s+/g, ' ') : ''
      if (!descricao) {
        throw new Error('A descrição do adicional é obrigatória.')
      }
      const precoAdicional =
        typeof adicional.precoAdicional === 'number' && adicional.precoAdicional >= 0
          ? arredondarMoedaPedido(adicional.precoAdicional)
          : NaN
      if (!Number.isFinite(precoAdicional)) {
        throw new Error('O preço do adicional deve ser um número maior ou igual a zero.')
      }
      return { tipo: 'livre', descricao, precoAdicional }
    }

    if (adicional.tipo === 'desconto') {
      const percentual =
        typeof adicional.percentual === 'number' && adicional.percentual > 0 && adicional.percentual <= 100
          ? arredondarMoedaPedido(adicional.percentual)
          : NaN
      if (!Number.isFinite(percentual)) {
        throw new Error('O percentual de desconto do item deve ser maior que zero e no máximo 100%.')
      }
      const descricao =
        typeof adicional.descricao === 'string' && adicional.descricao.trim()
          ? adicional.descricao.trim().replace(/\s+/g, ' ')
          : undefined
      return {
        tipo: 'desconto',
        percentual,
        ...(descricao !== undefined ? { descricao } : {})
      }
    }

    throw new Error('Tipo de adicional inválido.')
  })
}

export function chaveAdicionaisItem(
  adicionais?: readonly (AdicionalItemPedidoEntrada | AdicionalItemPedido)[]
): string {
  if (!adicionais || adicionais.length === 0) return ''
  return JSON.stringify(
    adicionais.map((adicional) => {
      if (adicional.tipo === 'componente') {
        const valor = 'precoAdicional' in adicional ? adicional.precoAdicional : adicional.valor
        return [
          'componente',
          adicional.componenteCadastradoId,
          adicional.quantidade,
          valor,
          adicional.descricao ?? null
        ]
      }
      if (adicional.tipo === 'estoque') {
        const valor = 'precoAdicional' in adicional ? adicional.precoAdicional : adicional.valor
        return ['estoque', adicional.itemId, adicional.quantidade, adicional.unidade ?? null, valor, adicional.descricao ?? null]
      }
      if (adicional.tipo === 'livre') {
        const valor = 'precoAdicional' in adicional ? adicional.precoAdicional : adicional.valor
        return ['livre', adicional.descricao, valor]
      }
      const percentual = 'percentual' in adicional ? adicional.percentual : adicional.valor
      return ['desconto', percentual, adicional.descricao ?? null]
    })
  )
}

export function chaveConsolidacaoItem(
  item: Pick<ItemPedidoEntrada, 'pratoId' | 'nome' | 'precoUnitario' | 'adicionais'> & { itemId?: number }
): string {
  const assinaturaAdicionais = chaveAdicionaisItem(item.adicionais)
  if (item.pratoId != null) {
    return assinaturaAdicionais ? `prato:${item.pratoId}:${assinaturaAdicionais}` : `prato:${item.pratoId}`
  }
  return JSON.stringify([item.itemId, item.nome, item.precoUnitario, assinaturaAdicionais])
}

export function quantidadeParaBaixa(quantidade: number, insumo: Pick<ItemModel, 'nome' | 'unidade'>): number {
  try {
    validarCasasDecimaisQtd(quantidade)
  } catch {
    throw new ErroEstoque(
      `O consumo de "${insumo.nome}" deve ter no máximo três casas decimais em ${insumo.unidade}.`
    )
  }
  const consumo = arredondarQtd(quantidade)
  if (!Number.isFinite(consumo) || consumo <= 0) {
    throw new ErroEstoque(
      `A quantidade de "${insumo.nome}" não pode ser registrada em ${insumo.unidade} com três casas decimais.`
    )
  }
  if (!unidadeAceitaDecimal(insumo.unidade) && !Number.isInteger(consumo)) {
    throw new ErroEstoque(`O consumo de "${insumo.nome}" deve ser inteiro em ${insumo.unidade}.`)
  }
  return consumo
}

export function consolidarItensPedido(itens: ItemPedidoEntrada[]): ItemPedidoEntrada[] {
  const somados = new Map<string, ItemPedidoEntrada>()
  for (const item of itens) {
    const adicionais = normalizarAdicionaisEntrada(item.adicionais)
    const itemNormalizado: ItemPedidoEntrada =
      adicionais.length > 0 ? { ...item, adicionais } : { ...item }
    if (adicionais.length === 0) {
      delete itemNormalizado.adicionais
    }
    const chave = chaveConsolidacaoItem(itemNormalizado)
    const anterior = somados.get(chave)
    const quantidade = Math.round(((anterior?.quantidade ?? 0) + item.quantidade) * 1000) / 1000
    if (!Number.isFinite(quantidade)) throw new Error('A quantidade total do item é muito grande.')
    if (quantidade <= 0) throw new Error('Quantidade do item deve ser maior que zero.')
    somados.set(chave, { ...itemNormalizado, quantidade })
  }
  return [...somados.values()]
}