import { ElectronAPI } from '@electron-toolkit/preload'

export interface ItemData {
  id: number
  nome: string
  categoria: string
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

export interface CustomApi {
  listarItens: () => Promise<ItemData[]>
  criarItem: (dados: NovoItemInput) => Promise<ItemData>
  atualizarQuantidade: (id: number, novaQtd: number) => Promise<ItemData>
  atualizarPreco: (id: number, novoPreco: number) => Promise<ItemData>
  removerItem: (id: number) => Promise<boolean>
  buscarItemPorId: (id: number) => Promise<ItemData | null>
  registrarEntrada: (id: number, quantidade: number) => Promise<ItemData>
  registrarSaida: (id: number, quantidade: number) => Promise<ItemData>
  listarNotificacoes: () => Promise<NotificacaoItemData[]>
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
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: CustomApi
  }
}
