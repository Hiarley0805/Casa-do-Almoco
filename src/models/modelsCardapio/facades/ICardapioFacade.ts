import type {
  AtorAuditoria,
  IngredienteComponenteInput,
  ComponenteCadastradoModel,
  PratoModel,
  PratoPersistir
} from '../../Prato'

/**
 * Contrato da fachada de persistência do cardápio.
 * Quem precisa de pratos e componentes cadastrados depende desta interface, não do QueryCardapio.
 */
export interface ICardapioFacade {
  listarPratos(): PratoModel[]
  buscarPratoPorId(id: number): PratoModel | null
  nomeEmUso(nomeNormalizado: string, ignorarId?: number): boolean
  inserirPrato(dados: PratoPersistir, ator: AtorAuditoria): PratoModel
  substituirPrato(id: number, dados: PratoPersistir, ator: AtorAuditoria): PratoModel | null
  removerPrato(id: number): boolean

  listarComponentesCadastrados(): ComponenteCadastradoModel[]
  buscarComponenteCadastradoPorId(id: number): ComponenteCadastradoModel | null | undefined
  nomeComponenteCadastradoEmUso(nomeNormalizado: string): boolean
  inserirComponenteCadastrado(
    nome: string,
    nomeNormalizado: string,
    valor: number,
    ingredientes: IngredienteComponenteInput[]
  ): ComponenteCadastradoModel
  atualizarComponenteCadastrado(
    id: number,
    nome: string,
    nomeNormalizado: string,
    valor: number,
    ingredientes: IngredienteComponenteInput[]
  ): ComponenteCadastradoModel
  removerComponenteCadastrado(id: number): boolean
}