export const PERFIS = ['Dono', 'Funcionário'] as const
export type Perfil = (typeof PERFIS)[number]

export interface UsuarioModel {
  id: number
  nome: string
  email: string
  perfil: Perfil
}

export interface NovoUsuarioInput {
  nome: string
  email: string
  senha: string
  perfil: Perfil
}

export type PrimeiroUsuarioInput = Omit<NovoUsuarioInput, 'perfil'>

export interface LinhaUsuario {
  id_user: number
  nome: string
  email: string
  senha: string
  perfil: Perfil
}
