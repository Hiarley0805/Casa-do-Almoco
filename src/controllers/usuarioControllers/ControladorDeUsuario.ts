import { randomBytes, scryptSync, timingSafeEqual } from 'crypto'
import {
  PERFIS,
  Perfil,
  UsuarioModel,
  NovoUsuarioInput,
  PrimeiroUsuarioInput
} from '../../models/Usuario'
import { QueryUsuario, paraModelo } from '../../models/queryUser/queryUsuario'
import { AtualizarCredenciaisDTO } from './usuarioControllersDto/UsuarioDTO'

export { PERFIS }
export type { Perfil, UsuarioModel, NovoUsuarioInput, PrimeiroUsuarioInput }

const SENHA_MINIMA = 4
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function txt(valor: unknown): string {
  return typeof valor === 'string' ? valor : ''
}

function normalizarEmail(email: string): string {
  return email.trim().toLowerCase()
}

function hashSenha(senha: string): string {
  const salt = randomBytes(16)
  const hash = scryptSync(senha, salt, 64)
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`
}

function conferirSenha(senha: string, armazenada: string): boolean {
  const [esquema, saltHex, hashHex] = armazenada.split('$')
  if (esquema !== 'scrypt' || !saltHex || !hashHex) return false
  const esperado = Buffer.from(hashHex, 'hex')
  const calculado = scryptSync(senha, Buffer.from(saltHex, 'hex'), esperado.length)
  return timingSafeEqual(esperado, calculado)
}

function validarEmail(email: string): void {
  if (!email) {
    throw new Error('O e-mail é obrigatório.')
  }
  if (!EMAIL_REGEX.test(email)) {
    throw new Error('Informe um e-mail válido.')
  }
}

function validarSenha(senha: string): void {
  if (!senha) {
    throw new Error('A senha é obrigatória.')
  }
  if (senha.length < SENHA_MINIMA) {
    throw new Error(`A senha deve ter no mínimo ${SENHA_MINIMA} caracteres.`)
  }
}

function verificarEmailLivre(email: string, ignorarId?: number): void {
  if (QueryUsuario.emailEmUso(email, ignorarId)) {
    throw new Error('Este e-mail (login) já está em uso.')
  }
}

function verificarNomeLivre(nome: string): void {
  if (QueryUsuario.nomeEmUso(nome)) {
    throw new Error('Já existe um usuário com este nome.')
  }
}

function criarUsuario(dados: NovoUsuarioInput): UsuarioModel {
  const nome = txt(dados?.nome).trim()
  const email = normalizarEmail(txt(dados?.email))
  const senha = txt(dados?.senha)
  const perfil = dados?.perfil

  if (!nome) throw new Error('O nome é obrigatório.')
  validarEmail(email)
  validarSenha(senha)
  if (!PERFIS.includes(perfil)) throw new Error('Perfil inválido.')

  verificarNomeLivre(nome)
  verificarEmailLivre(email)

  const criada = QueryUsuario.inserirUsuario({
    nome,
    email,
    senhaHash: hashSenha(senha),
    perfil
  })
  if (!criada) throw new Error('Falha ao criar o usuário.')
  return criada
}

export const ControladorDeUsuario = {
  listarUsuarios(): UsuarioModel[] {
    return QueryUsuario.listarUsuarios()
  },

  precisaPrimeiroAcesso(): boolean {
    return QueryUsuario.contarUsuarios() === 0
  },

  criarPrimeiroUsuario(dados: PrimeiroUsuarioInput): UsuarioModel {
    if (QueryUsuario.contarUsuarios() > 0) {
      throw new Error('O primeiro acesso já foi concluído.')
    }
    return criarUsuario({ ...dados, perfil: 'Dono' })
  },

  criarUsuario,

  autenticar(email: string, senha: string): UsuarioModel {
    const linha = QueryUsuario.buscarLinhaPorEmail(normalizarEmail(txt(email)))

    if (!linha || !conferirSenha(txt(senha), linha.senha)) {
      throw new Error('E-mail ou senha inválidos.')
    }
    return paraModelo(linha)
  },

  atualizarCredenciais(id: number, dados: AtualizarCredenciaisDTO): UsuarioModel {
    const linha = QueryUsuario.buscarLinhaPorId(id)
    if (!linha) throw new Error('Usuário não encontrado.')

    const novoEmail = dados?.email ? normalizarEmail(txt(dados.email)) : linha.email
    validarEmail(novoEmail)
    verificarEmailLivre(novoEmail, id)

    const novaSenha = txt(dados?.senha)
    if (novaSenha) validarSenha(novaSenha)
    const senhaFinal = novaSenha ? hashSenha(novaSenha) : linha.senha

    const atualizada = QueryUsuario.atualizarCredenciais(id, novoEmail, senhaFinal)
    if (!atualizada) throw new Error('Usuário não encontrado.')
    return atualizada
  },

  removerUsuario(id: number): boolean {
    const usuario = QueryUsuario.buscarPorId(id)
    if (!usuario) throw new Error('Usuário não encontrado.')

    if (usuario.perfil === 'Dono' && QueryUsuario.contarPorPerfil('Dono') <= 1) {
      throw new Error('Não é possível remover o último usuário com perfil Dono.')
    }

    const removido = QueryUsuario.removerUsuario(id)
    if (!removido) throw new Error('Usuário não encontrado.')
    return true
  }
}