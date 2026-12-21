import { GestaoPratoFacade } from '../../models/modelsCardapio/facades/GestaoPratoFacade'
import type { IGestaoPratoFacade } from '../../models/modelsCardapio/facades/IGestaoPratoFacade'
import type {
  ComponenteCadastradoModel,
  NovoComponenteCadastradoInput,
  NovoPratoInput,
  PratoModel
} from '../../models/Prato'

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
  },

  listarComponentesCadastrados(): ComponenteCadastradoModel[] {
    return gestaoPrato.listarComponentesCadastrados()
  },

  criarComponenteCadastrado(dados: NovoComponenteCadastradoInput): ComponenteCadastradoModel {
    return gestaoPrato.criarComponenteCadastrado(dados)
  },

  atualizarComponenteCadastrado(
    id: number,
    dados: NovoComponenteCadastradoInput
  ): ComponenteCadastradoModel {
    return gestaoPrato.atualizarComponenteCadastrado(id, dados)
  },

  removerComponenteCadastrado(id: number): boolean {
    return gestaoPrato.removerComponenteCadastrado(id)
  }
}