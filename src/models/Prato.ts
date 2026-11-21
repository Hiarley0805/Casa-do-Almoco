export const UNIDADES_PERMITIDAS = ['kg', 'g', 'L', 'ml', 'unid.', 'colher', 'xícara'] as const;

export function normalizarNomeCardapio(texto: string): string {
  return texto
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('pt-BR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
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
    nome: string
    nomeNormalizado: string
    quantidade: number
    unidade: string
    preco: number
  }>
}

export interface AtorAuditoria {
  id: number
  nome: string
}
