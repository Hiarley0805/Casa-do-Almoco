import type { AtorAuditoria, NovoPratoInput, PratoModel, PratoPersistir } from '../../Prato'
import { ValidadorDeAtor } from '../validacao/ValidadorDeAtor'
import { ValidadorDeIdPrato } from '../validacao/ValidadorDeIdPrato'
import { ValidadorDePrato } from '../validacao/ValidadorDePrato'
import type { IValidador } from '../validacao/IValidador'
import { CardapioFacade } from './CardapioFacade'
import type { ICardapioFacade } from './ICardapioFacade'
import type { IGestaoPratoFacade } from './IGestaoPratoFacade'

export interface DependenciasGestaoPrato {
  cardapio: ICardapioFacade
  validadorDeId: IValidador<unknown, number>
  validadorDeAtor: IValidador<unknown, AtorAuditoria>
  validadorDePrato: IValidador<NovoPratoInput, PratoPersistir>
}

export class GestaoPratoFacadeImpl implements IGestaoPratoFacade {
  private readonly cardapio: ICardapioFacade
  private readonly validadorDeId: IValidador<unknown, number>
  private readonly validadorDeAtor: IValidador<unknown, AtorAuditoria>
  private readonly validadorDePrato: IValidador<NovoPratoInput, PratoPersistir>

  constructor(dependencias: Partial<DependenciasGestaoPrato> = {}) {
    this.cardapio = dependencias.cardapio ?? CardapioFacade
    this.validadorDeId = dependencias.validadorDeId ?? new ValidadorDeIdPrato()
    this.validadorDeAtor = dependencias.validadorDeAtor ?? new ValidadorDeAtor()
    this.validadorDePrato = dependencias.validadorDePrato ?? new ValidadorDePrato()
  }

  listar(): PratoModel[] {
    return this.cardapio.listarPratos()
  }

  buscarPorId(id: number): PratoModel | null {
    return this.cardapio.buscarPratoPorId(this.validadorDeId.validar(id))
  }

  criar(dados: NovoPratoInput, usuarioId: number): PratoModel {
    const ator = this.validadorDeAtor.validar(usuarioId)
    const prato = this.validadorDePrato.validar(dados)

    if (this.cardapio.nomeEmUso(prato.nomeNormalizado)) {
      throw new Error('Já existe um prato com este nome.')
    }

    try {
      return this.cardapio.inserirPrato(prato, ator)
    } catch (error) {
      return this.traduzirErroUnico(error)
    }
  }

  atualizar(id: number, dados: NovoPratoInput, usuarioId: number): PratoModel {
    const pratoId = this.validadorDeId.validar(id)
    const ator = this.validadorDeAtor.validar(usuarioId)

    if (!this.cardapio.buscarPratoPorId(pratoId)) {
      throw new Error('Prato não encontrado.')
    }

    const prato = this.validadorDePrato.validar(dados)
    if (this.cardapio.nomeEmUso(prato.nomeNormalizado, pratoId)) {
      throw new Error('Já existe um prato com este nome.')
    }

    try {
      const atualizado = this.cardapio.substituirPrato(pratoId, prato, ator)
      if (!atualizado) throw new Error('Prato não encontrado.')
      return atualizado
    } catch (error) {
      return this.traduzirErroUnico(error)
    }
  }

  remover(id: number): boolean {
    const pratoId = this.validadorDeId.validar(id)
    if (!this.cardapio.buscarPratoPorId(pratoId)) {
      throw new Error('Prato não encontrado.')
    }
    return this.cardapio.removerPrato(pratoId)
  }

  /** Converte violação de UNIQUE (corrida entre duas chamadas) na mesma mensagem de duplicidade. */
  private traduzirErroUnico(error: unknown): never {
    const codigo = (error as { code?: string } | null)?.code
    if (codigo === 'SQLITE_CONSTRAINT_UNIQUE') {
      throw new Error('Já existe um prato com este nome.')
    }
    throw error
  }
}

export const GestaoPratoFacade: IGestaoPratoFacade = new GestaoPratoFacadeImpl()

export type GestaoPratoFacade = IGestaoPratoFacade