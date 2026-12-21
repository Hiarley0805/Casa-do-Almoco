import type {
  AtorAuditoria,
  IngredienteComponenteInput,
  ComponenteCadastradoModel,
  PratoModel,
  PratoPersistir
} from '../../Prato'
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

  listarComponentesCadastrados(): ComponenteCadastradoModel[] {
    return QueryCardapio.listarComponentesCadastrados()
  }

  buscarComponenteCadastradoPorId(id: number): ComponenteCadastradoModel | null | undefined {
    return QueryCardapio.buscarComponenteCadastradoPorId(id)
  }

  nomeComponenteCadastradoEmUso(nomeNormalizado: string): boolean {
    return QueryCardapio.nomeComponenteCadastradoEmUso(nomeNormalizado)
  }

  inserirComponenteCadastrado(
    nome: string,
    nomeNormalizado: string,
    valor: number,
    ingredientes: IngredienteComponenteInput[]
  ): ComponenteCadastradoModel {
    return QueryCardapio.inserirComponenteCadastrado(nome, nomeNormalizado, valor, ingredientes)
  }

  atualizarComponenteCadastrado(
    id: number,
    nome: string,
    nomeNormalizado: string,
    valor: number,
    ingredientes: IngredienteComponenteInput[]
  ): ComponenteCadastradoModel {
    return QueryCardapio.atualizarComponenteCadastrado(
      id,
      nome,
      nomeNormalizado,
      valor,
      ingredientes
    )
  }

  removerComponenteCadastrado(id: number): boolean {
    return QueryCardapio.removerComponenteCadastrado(id)
  }
}

export const CardapioFacade: ICardapioFacade = new CardapioFacadeImpl()

export type CardapioFacade = ICardapioFacade