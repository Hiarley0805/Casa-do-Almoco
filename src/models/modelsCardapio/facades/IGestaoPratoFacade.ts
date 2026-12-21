import type {
  ComponenteCadastradoModel,
  NovoComponenteCadastradoInput,
  NovoPratoInput,
  PratoModel
} from '../../Prato'

/**
 * Contrato da fachada de gestão de pratos e componentes cadastrados.
 * Esconde do controlador a ordem das etapas: validar o ator e os dados,
 * checar nome duplicado, persistir e traduzir erros de banco.
 */
export interface IGestaoPratoFacade {
  listar(): PratoModel[]
  buscarPorId(id: number): PratoModel | null
  criar(dados: NovoPratoInput, usuarioId: number): PratoModel
  atualizar(id: number, dados: NovoPratoInput, usuarioId: number): PratoModel
  remover(id: number): boolean

  listarComponentesCadastrados(): ComponenteCadastradoModel[]
  criarComponenteCadastrado(dados: NovoComponenteCadastradoInput): ComponenteCadastradoModel
  atualizarComponenteCadastrado(
    id: number,
    dados: NovoComponenteCadastradoInput
  ): ComponenteCadastradoModel
  removerComponenteCadastrado(id: number): boolean
}