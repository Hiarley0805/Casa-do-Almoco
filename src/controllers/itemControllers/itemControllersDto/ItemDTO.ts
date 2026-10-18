import type { ItemModel, NovoItemDTO } from '../../../models/Item'

export const CATEGORIAS_ITEM = [
  'Bebidas',
  'Carnes',
  'Vegetais',
  'Alimentos Não Perecíveis'
] as const

export type CategoriaItem = (typeof CATEGORIAS_ITEM)[number]

export interface AtualizarQuantidadeDTO {
  id: number
  novaQtd: number
}

export interface MovimentacaoEstoqueDTO {
  id: number
  quantidade: number
}

export interface ReferenciaItemDTO {
  nome: string
  categoria?: string
  tipo?: string
}

export type { ItemModel, NovoItemDTO }
