import { ErroEstoque, type ItemModel } from './Item'
import { arredondarQtd, unidadeAceitaDecimal, validarCasasDecimaisQtd } from './Unidade'

export interface PedidoModel {
  id?: number
  mesa: number
  status: 'aberto' | 'fechado'
  itens: ItensDoPedido[]
  valor: number
  criadoEm: Date
  fechadoEm: Date | null
  fechadoPor: string | null
  usuarioNome?: string
}

export type ItemPedidoEntrada =
  | { pratoId: number; quantidade: number; nome?: string; precoUnitario?: number }
  | { pratoId?: null; itemId?: number; quantidade: number; nome: string; precoUnitario: number }

export interface ItensDoPedido {
  id: number
  pratoId: number | null
  itemId?: number
  nome: string
  precoUnitario: number
  quantidade: number
  subTotal: number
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
  const somados = new Map<number | string, ItemPedidoEntrada>()
  for (const item of itens) {
    const chave = item.pratoId ?? JSON.stringify([item.itemId, item.nome, item.precoUnitario])
    const anterior = somados.get(chave)
    const quantidade = Math.round(((anterior?.quantidade ?? 0) + item.quantidade) * 1000) / 1000
    if (!Number.isFinite(quantidade)) throw new Error('A quantidade total do item é muito grande.')
    if (quantidade <= 0) throw new Error('Quantidade do item deve ser maior que zero.')
    somados.set(chave, { ...item, quantidade })
  }
  return [...somados.values()]
}
