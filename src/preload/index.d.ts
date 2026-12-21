import type { IngredienteComponenteInput, IngredienteComponenteModel } from '../models/Prato'
import { ElectronAPI } from '@electron-toolkit/preload'
import type {
  AdicionalItemPedido,
  AdicionalItemPedidoEntrada,
  ItemPedidoEntrada,
  ItensDoPedido
} from '../models/Pedido'
import type { MovimentacaoFinanceiraModel } from '../models/queryFinanceiro/queryFinanceiro'
import type { MovimentacaoEstoqueModel } from '../models/queryItems/queryHistoricoEstoque'
import type { UnidadeEstoque } from '../models/Unidade'

export type {
  AdicionalItemPedido,
  AdicionalItemPedidoEntrada,
  ItemPedidoEntrada
} from '../models/Pedido'
export type MovimentacaoEstoqueData = MovimentacaoEstoqueModel
export type MovimentacaoFinanceiraData = MovimentacaoFinanceiraModel

export interface ItemData {
  id: number
  nome: string
  categoria: string
  unidade: UnidadeEstoque
  tipo?: string
  preco: number
  qtdAtual: number
  qtd?: number
  qtdMinima: number
  criadoEm?: string
  atualizadoEm?: string
}

export interface NovoItemInput {
  nome: string
  categoria: string
  unidade?: UnidadeEstoque
  preco: number
  qtdMinima: number
  qtdAtual?: number
}

export interface NotificacaoItemData extends ItemData {
  emAlerta: true
  flag: 'vermelha'
  mensagem: string
}

export interface EventoNotificacaoItem {
  notificacao: NotificacaoItemData | null
  notificacoes: NotificacaoItemData[]
}

export type PerfilUsuario = 'Dono' | 'Funcionário'

export interface UsuarioData {
  id: number
  nome: string
  email: string
  perfil: PerfilUsuario
}

export interface NovoUsuarioInput {
  nome: string
  email: string
  senha: string
  perfil: PerfilUsuario
}

export interface PrimeiroUsuarioInput {
  nome: string
  email: string
  senha: string
}

export interface ComponentePratoData {
  componenteCadastradoId?: number
  id: number
  itemId?: number
  nome: string
  quantidade: number
  unidade: string
  preco: number
}

export interface PratoData {
  id: number
  nome: string
  preco: number
  componentes: ComponentePratoData[]
  criadoPorId: number | null
  criadoPorNome: string
  atualizadoPorId: number | null
  atualizadoPorNome: string | null
  criadoEm: string
  atualizadoEm: string
}

export interface ComponentePratoInput {
  componenteCadastradoId?: number
  itemId?: number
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

export interface ComponenteCadastradoData {
  ingredientes: IngredienteComponenteModel[]
  receitaConfigurada: boolean
  custo: number
  id: number
  nome: string
  valor: number
  criadoEm: string
}

export interface NovoComponenteCadastradoInput {
  ingredientes: IngredienteComponenteInput[]
  nome: string
  valor: number
}

export type StatusPedido = 'aberto' | 'fechado'

export type ItemPedidoData = ItensDoPedido

export interface PedidoData {
  id: number
  mesa: number
  status: StatusPedido
  itens: ItemPedidoData[]
  valor: number
  criadoEm: Date | string
  fechadoEm?: Date | string | null
  fechadoPor?: string | null
  fechadoPorId?: number | null
  usuarioNome?: string
  criadoPorId?: number | null
  criadoPorNome?: string
}

export interface FechamentoPedidoData {
  pedido: PedidoData
  itensEmAlerta: ItemData[]
}

export interface CustomApi {
  listarPratos: () => Promise<PratoData[]>
  criarPrato: (dados: NovoPratoInput, usuarioId: number) => Promise<PratoData>
  atualizarPrato: (id: number, dados: NovoPratoInput, usuarioId: number) => Promise<PratoData>
  removerPrato: (id: number) => Promise<boolean>
  listarComponentesCardapio: () => Promise<ComponenteCadastradoData[]>
  criarComponenteCardapio: (dados: NovoComponenteCadastradoInput) => Promise<ComponenteCadastradoData>
  atualizarComponenteCardapio: (
    id: number,
    dados: NovoComponenteCadastradoInput
  ) => Promise<ComponenteCadastradoData>
  removerComponenteCardapio: (id: number) => Promise<boolean>
  listarItens: () => Promise<ItemData[]>
  criarItem: (dados: NovoItemInput) => Promise<ItemData>
  atualizarQuantidade: (id: number, novaQtd: number) => Promise<ItemData>
  atualizarPreco: (id: number, novoPreco: number) => Promise<ItemData>
  atualizarUnidade: (id: number, unidade: UnidadeEstoque) => Promise<ItemData>
  removerItem: (id: number) => Promise<boolean>
  buscarItemPorId: (id: number) => Promise<ItemData | null>
  registrarEntrada: (id: number, quantidade: number, usuarioId: number) => Promise<ItemData>
  registrarSaida: (id: number, quantidade: number, usuarioId: number) => Promise<ItemData>
  listarNotificacoes: () => Promise<NotificacaoItemData[]>
  obterUltimaAtualizacaoEstoque: () => Promise<string | null>
  listarMovimentacoes: () => Promise<MovimentacaoEstoqueData[]>
  listarMovimentacoesFinanceiras: () => Promise<MovimentacaoFinanceiraData[]>
  onNotificacaoItem: (callback: (dados: EventoNotificacaoItem) => void) => () => void
  listarUsuarios: () => Promise<UsuarioData[]>
  precisaPrimeiroAcesso: () => Promise<boolean>
  criarPrimeiroUsuario: (dados: PrimeiroUsuarioInput) => Promise<UsuarioData>
  criarUsuario: (dados: NovoUsuarioInput) => Promise<UsuarioData>
  autenticarUsuario: (email: string, senha: string) => Promise<UsuarioData>
  atualizarCredenciais: (
    id: number,
    dados: { email?: string; senha?: string }
  ) => Promise<UsuarioData>
  removerUsuario: (id: number) => Promise<boolean>
  listarPedidosAbertos: () => Promise<PedidoData[]>
  listarPedidosFechados: () => Promise<PedidoData[]>
  buscarPedidoPorId: (id: number) => Promise<PedidoData | null>
  buscarPedidoAbertoPorMesa: (mesa: number) => Promise<PedidoData | null>
  criarPedido: (mesa: number, itens: ItemPedidoEntrada[], atendenteId: number) => Promise<PedidoData>
  atualizarPedido: (idPedido: number, itens: ItemPedidoEntrada[]) => Promise<PedidoData>
  fecharPedido: (
    idPedido: number,
    responsavelFechamento: string | number
  ) => Promise<FechamentoPedidoData>
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: CustomApi
  }
}
