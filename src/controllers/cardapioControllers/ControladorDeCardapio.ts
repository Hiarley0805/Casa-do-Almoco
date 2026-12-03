import { GestaoPratoFacade } from '../../models/modelsCardapio/facades/GestaoPratoFacade'
import type { IGestaoPratoFacade } from '../../models/modelsCardapio/facades/IGestaoPratoFacade'
import type {
  NovoPratoInput,
  PratoModel
} from './ControladorDeCardapioDTO/ControladorDeCardapioDTO'

const gestaoPrato: IGestaoPratoFacade = GestaoPratoFacade

export const ControladorDeCardapio = {
  listarPratos(): PratoModel[] {
    return gestaoPrato.listar()
  },

  buscarPorId(id: number): PratoModel | null {
    return gestaoPrato.buscarPorId(id)
  },

  criarPrato(dados: NovoPratoInput, usuarioId: number): PratoModel {
    return gestaoPrato.criar(dados, usuarioId)
  },

  atualizarPrato(id: number, dados: NovoPratoInput, usuarioId: number): PratoModel {
    return gestaoPrato.atualizar(id, dados, usuarioId)
  },

  removerPrato(id: number): boolean {
    return gestaoPrato.remover(id)
  }
}