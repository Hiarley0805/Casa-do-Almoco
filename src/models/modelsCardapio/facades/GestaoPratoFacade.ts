import type {
  AtorAuditoria,
  ComponenteCadastradoModel,
  NovoComponenteCadastradoInput,
  NovoPratoInput,
  PratoModel,
  PratoPersistir
} from '../../Prato'
import { ValidadorDeAtor } from '../validacao/ValidadorDeAtor'
import {
  ValidadorDeComponenteCadastrado,
  type ComponenteCadastradoPersistir
} from '../validacao/ValidadorDeComponenteCadastrado'
import { ValidadorDeIdPrato } from '../validacao/ValidadorDeIdPrato'
import { ValidadorDePrato } from '../validacao/ValidadorDePrato'
import type { IValidador } from '../validacao/IValidador'
import { CardapioFacade } from './CardapioFacade'
import type { ICardapioFacade } from './ICardapioFacade'
import type { IGestaoPratoFacade } from './IGestaoPratoFacade'

const MENSAGEM_PRATO_DUPLICADO = 'Já existe um prato com este nome. Edite o prato existente.'
const MENSAGEM_COMPONENTE_DUPLICADO = 'Já existe um componente cadastrado com este nome.'

export interface DependenciasGestaoPrato {
  cardapio: ICardapioFacade
  validadorDeId: IValidador<unknown, number>
  validadorDeAtor: IValidador<unknown, AtorAuditoria>
  validadorDePrato: IValidador<NovoPratoInput, PratoPersistir>
  validadorDeComponenteCadastrado: IValidador<
    NovoComponenteCadastradoInput,
    ComponenteCadastradoPersistir
  >
}

export class GestaoPratoFacadeImpl implements IGestaoPratoFacade {
  private readonly cardapio: ICardapioFacade
  private readonly validadorDeId: IValidador<unknown, number>
  private readonly validadorDeAtor: IValidador<unknown, AtorAuditoria>
  private readonly validadorDePrato: IValidador<NovoPratoInput, PratoPersistir>
  private readonly validadorDeComponenteCadastrado: IValidador<
    NovoComponenteCadastradoInput,
    ComponenteCadastradoPersistir
  >

  constructor(dependencias: Partial<DependenciasGestaoPrato> = {}) {
    this.cardapio = dependencias.cardapio ?? CardapioFacade
    this.validadorDeId = dependencias.validadorDeId ?? new ValidadorDeIdPrato()
    this.validadorDeAtor = dependencias.validadorDeAtor ?? new ValidadorDeAtor()
    this.validadorDePrato = dependencias.validadorDePrato ?? new ValidadorDePrato()
    this.validadorDeComponenteCadastrado =
      dependencias.validadorDeComponenteCadastrado ?? new ValidadorDeComponenteCadastrado()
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
      throw new Error(MENSAGEM_PRATO_DUPLICADO)
    }

    try {
      return this.cardapio.inserirPrato(prato, ator)
    } catch (error) {
      return this.traduzirErroUnico(error, MENSAGEM_PRATO_DUPLICADO)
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
      throw new Error(MENSAGEM_PRATO_DUPLICADO)
    }

    try {
      const atualizado = this.cardapio.substituirPrato(pratoId, prato, ator)
      if (!atualizado) throw new Error('Prato não encontrado.')
      return atualizado
    } catch (error) {
      return this.traduzirErroUnico(error, MENSAGEM_PRATO_DUPLICADO)
    }
  }

  remover(id: number): boolean {
    const pratoId = this.validadorDeId.validar(id)
    if (!this.cardapio.buscarPratoPorId(pratoId)) {
      throw new Error('Prato não encontrado.')
    }
    try {
      return this.cardapio.removerPrato(pratoId)
    } catch (error) {
      if ((error as { code?: string } | null)?.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
        throw new Error(
          'Não é possível remover o prato, pois está em uso em um pedido aberto ou no histórico.'
        )
      }
      throw error
    }
  }

  listarComponentesCadastrados(): ComponenteCadastradoModel[] {
    return this.cardapio.listarComponentesCadastrados()
  }

  criarComponenteCadastrado(dados: NovoComponenteCadastradoInput): ComponenteCadastradoModel {
    const componente = this.validadorDeComponenteCadastrado.validar(dados)

    if (this.cardapio.nomeComponenteCadastradoEmUso(componente.nomeNormalizado)) {
      throw new Error(MENSAGEM_COMPONENTE_DUPLICADO)
    }

    try {
      return this.cardapio.inserirComponenteCadastrado(
        componente.nome,
        componente.nomeNormalizado,
        componente.valor,
        componente.ingredientes
      )
    } catch (error) {
      return this.traduzirErroUnico(error, MENSAGEM_COMPONENTE_DUPLICADO)
    }
  }

  atualizarComponenteCadastrado(
    id: number,
    dados: NovoComponenteCadastradoInput
  ): ComponenteCadastradoModel {
    const componente = this.validadorDeComponenteCadastrado.validar(dados)
    if (!this.cardapio.buscarComponenteCadastradoPorId(id))
      throw new Error('Componente não encontrado.')
    try {
      return this.cardapio.atualizarComponenteCadastrado(
        id,
        componente.nome,
        componente.nomeNormalizado,
        componente.valor,
        componente.ingredientes
      )
    } catch (error) {
      return this.traduzirErroUnico(error, MENSAGEM_COMPONENTE_DUPLICADO)
    }
  }

  removerComponenteCadastrado(id: number): boolean {
    if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) {
      throw new Error('Componente não encontrado.')
    }
    if (!this.cardapio.buscarComponenteCadastradoPorId(id)) {
      throw new Error('Componente não encontrado.')
    }
    return this.cardapio.removerComponenteCadastrado(id)
  }

  /** Converte violação de UNIQUE (corrida entre duas chamadas) na mensagem de duplicidade. */
  private traduzirErroUnico(error: unknown, mensagem: string): never {
    const codigo = (error as { code?: string } | null)?.code
    if (codigo === 'SQLITE_CONSTRAINT_UNIQUE') {
      throw new Error(mensagem)
    }
    throw error
  }
}

export const GestaoPratoFacade: IGestaoPratoFacade = new GestaoPratoFacadeImpl()

export type GestaoPratoFacade = IGestaoPratoFacade