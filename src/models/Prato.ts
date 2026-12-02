import { UNIDADES_ESTOQUE } from './Unidade'

export const UNIDADES_PERMITIDAS = [...UNIDADES_ESTOQUE, 'colher', 'xícara'] as const
export type UnidadeComponente = (typeof UNIDADES_PERMITIDAS)[number]

export function normalizarNomeCardapio(texto: string): string {
  return texto
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('pt-BR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

export function mensagemComponenteDuplicado(nome: string): string {
  return `O componente "${nome}" já foi adicionado ao prato. Ajuste a quantidade do componente existente.`
}

export interface ComponentePratoModel {
  id: number
  nome: string
  quantidade: number
  unidade: string
  preco: number
  itemId?: number
}

export interface PratoModel {
  id: number
  nome: string
  preco: number
  componentes: ComponentePratoModel[]
  criadoPorId: number | null
  criadoPorNome: string
  atualizadoPorId: number | null
  atualizadoPorNome: string | null
  criadoEm: string // ISO UTC
  atualizadoEm: string // ISO UTC
}

export interface ComponentePratoInput {
  itemId?: number
  nome: string
  quantidade: number
  unidade: string
  preco?: number
}

export interface NovoPratoInput {
  nome: string
  preco: number
  componentes: ComponentePratoInput[]
}

/** Dados já validados e normalizados, prontos para persistir. */
export interface PratoPersistir {
  nome: string
  nomeNormalizado: string
  preco: number
  componentes: Array<{
    itemId?: number
    nome: string
    nomeNormalizado: string
    quantidade: number
    unidade: string
    preco?: number
  }>
}

export interface AtorAuditoria {
  id: number
  nome: string
}

export interface ComponenteCadastradoModel {
  id: number
  nome: string
  valor: number
  criadoEm: string
}

export interface NovoComponenteCadastradoInput {
  nome: string
  valor: number
}
