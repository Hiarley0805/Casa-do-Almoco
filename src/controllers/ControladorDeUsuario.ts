import { randomBytes, scryptSync, timingSafeEqual } from 'crypto'
import { getDatabase } from '../main/database'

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

interface LinhaUsuario {
  id_user: number
  nome: string
  email: string
  senha: string
  perfil: Perfil
}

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

function paraModelo(linha: LinhaUsuario): UsuarioModel {
  return { id: linha.id_user, nome: linha.nome, email: linha.email, perfil: linha.perfil }
}

function buscarLinha(id: number): LinhaUsuario | undefined {
  return getDatabase().prepare('SELECT * FROM user WHERE id_user = ?').get(id) as
    | LinhaUsuario
    | undefined
}

function contarUsuarios(): number {
  const linha = getDatabase().prepare('SELECT COUNT(*) AS total FROM user').get() as {
    total: number
  }
  return Number(linha.total)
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
  const existente = getDatabase().prepare('SELECT id_user FROM user WHERE email = ?').get(email) as
    | { id_user: number }
    | undefined
  if (existente && existente.id_user !== ignorarId) {
    throw new Error('Este e-mail (login) já está em uso.')
  }
}

function verificarNomeLivre(nome: string): void {
  const existente = getDatabase()
    .prepare('SELECT id_user FROM user WHERE lower(nome) = lower(?)')
    .get(nome)
  if (existente) {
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

  const resultado = getDatabase()
    .prepare('INSERT INTO user (nome, email, senha, perfil) VALUES (?, ?, ?, ?)')
    .run(nome, email, hashSenha(senha), perfil)

  const criada = buscarLinha(Number(resultado.lastInsertRowid))
  if (!criada) throw new Error('Falha ao criar o usuário.')
  return paraModelo(criada)
}

export const ControladorDeUsuario = {
  listarUsuarios(): UsuarioModel[] {
    const linhas = getDatabase()
      .prepare('SELECT id_user, nome, email, perfil FROM user ORDER BY nome')
      .all() as Omit<LinhaUsuario, 'senha'>[]
    return linhas.map((l) => paraModelo({ ...l, senha: '' }))
  },

  precisaPrimeiroAcesso(): boolean {
    return contarUsuarios() === 0
  },

  criarPrimeiroUsuario(dados: PrimeiroUsuarioInput): UsuarioModel {
    if (contarUsuarios() > 0) {
      throw new Error('O primeiro acesso já foi concluído.')
    }
    return criarUsuario({ ...dados, perfil: 'Dono' })
  },

  criarUsuario,

  autenticar(email: string, senha: string): UsuarioModel {
    const linha = getDatabase()
      .prepare('SELECT * FROM user WHERE email = ?')
      .get(normalizarEmail(txt(email))) as LinhaUsuario | undefined

    if (!linha || !conferirSenha(txt(senha), linha.senha)) {
      throw new Error('E-mail ou senha inválidos.')
    }
    return paraModelo(linha)
  },

  atualizarCredenciais(id: number, dados: { email?: string; senha?: string }): UsuarioModel {
    const linha = buscarLinha(id)
    if (!linha) throw new Error('Usuário não encontrado.')

    const novoEmail = dados?.email ? normalizarEmail(txt(dados.email)) : linha.email
    validarEmail(novoEmail)
    verificarEmailLivre(novoEmail, id)

    const novaSenha = txt(dados?.senha)
    if (novaSenha) validarSenha(novaSenha)
    const senhaFinal = novaSenha ? hashSenha(novaSenha) : linha.senha

    getDatabase()
      .prepare('UPDATE user SET email = ?, senha = ? WHERE id_user = ?')
      .run(novoEmail, senhaFinal, id)

    const atualizada = buscarLinha(id)
    if (!atualizada) throw new Error('Usuário não encontrado.')
    return paraModelo(atualizada)
  }
}