import {
  PERFIS,
  type Perfil,
  type UsuarioModel,
  type NovoUsuarioInput,
  type PrimeiroUsuarioInput,
  type LinhaUsuario
} from '../../../models/Usuario'

export interface AutenticarUsuarioDTO {
  email: string
  senha: string
}

export interface AtualizarCredenciaisDTO {
  email?: string
  senha?: string
}

export { PERFIS }
export type {
  Perfil,
  UsuarioModel,
  NovoUsuarioInput,
  PrimeiroUsuarioInput,
  LinhaUsuario
}
