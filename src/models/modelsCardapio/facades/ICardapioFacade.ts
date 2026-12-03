import type { AtorAuditoria, PratoModel, PratoPersistir } from '../../Prato'

/**
 * Contrato da fachada de persistência do cardápio.
 * Quem precisa de pratos depende desta interface, não do QueryCardapio.
 */
export interface ICardapioFacade {
  listarPratos(): PratoModel[]
  buscarPratoPorId(id: number): PratoModel | null
  nomeEmUso(nomeNormalizado: string, ignorarId?: number): boolean
  inserirPrato(dados: PratoPersistir, ator: AtorAuditoria): PratoModel
  substituirPrato(id: number, dados: PratoPersistir, ator: AtorAuditoria): PratoModel | null
  removerPrato(id: number): boolean
}