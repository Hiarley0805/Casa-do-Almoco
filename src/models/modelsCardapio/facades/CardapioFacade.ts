import type { AtorAuditoria, PratoModel, PratoPersistir } from '../../Prato'
import { QueryCardapio } from '../queryCardapio'
import type { ICardapioFacade } from './ICardapioFacade'

export class CardapioFacadeImpl implements ICardapioFacade {
  listarPratos(): PratoModel[] {
    return QueryCardapio.listarPratos()
  }

  buscarPratoPorId(id: number): PratoModel | null {
    return QueryCardapio.buscarPratoPorId(id)
  }

  nomeEmUso(nomeNormalizado: string, ignorarId?: number): boolean {
    return QueryCardapio.nomeEmUso(nomeNormalizado, ignorarId)
  }

  inserirPrato(dados: PratoPersistir, ator: AtorAuditoria): PratoModel {
    return QueryCardapio.inserirPrato(dados, ator)
  }

  substituirPrato(id: number, dados: PratoPersistir, ator: AtorAuditoria): PratoModel | null {
    return QueryCardapio.substituirPrato(id, dados, ator)
  }

  removerPrato(id: number): boolean {
    return QueryCardapio.removerPrato(id)
  }
}

export const CardapioFacade: ICardapioFacade = new CardapioFacadeImpl()

export type CardapioFacade = ICardapioFacade