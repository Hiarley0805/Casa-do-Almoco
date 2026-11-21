import { getDatabase } from '../../main/database'
import { LinhaUsuario, Perfil, UsuarioModel } from '../Usuario'

export function paraModelo(linha: LinhaUsuario): UsuarioModel {
  return {
    id: linha.id_user,
    nome: linha.nome,
    email: linha.email,
    perfil: linha.perfil
  }
}

export const QueryUsuario = {
  listarUsuarios(): UsuarioModel[] {
    const linhas = getDatabase()
      .prepare('SELECT id_user, nome, email, perfil FROM user ORDER BY nome')
      .all() as Omit<LinhaUsuario, 'senha'>[]
    return linhas.map((l) => paraModelo({ ...l, senha: '' }))
  },

  buscarLinhaPorId(id: number): LinhaUsuario | undefined {
    return getDatabase().prepare('SELECT * FROM user WHERE id_user = ?').get(id) as
      | LinhaUsuario
      | undefined
  },

  buscarPorId(id: number): UsuarioModel | null {
    const linha = this.buscarLinhaPorId(id)
    return linha ? paraModelo(linha) : null
  },

  buscarLinhaPorEmail(email: string): LinhaUsuario | undefined {
    return getDatabase().prepare('SELECT * FROM user WHERE email = ?').get(email) as
      | LinhaUsuario
      | undefined
  },

  contarUsuarios(): number {
    const linha = getDatabase().prepare('SELECT COUNT(*) AS total FROM user').get() as {
      total: number
    }
    return Number(linha.total)
  },

  emailEmUso(email: string, ignorarId?: number): boolean {
    const existente = getDatabase()
      .prepare('SELECT id_user FROM user WHERE email = ?')
      .get(email) as { id_user: number } | undefined
    return Boolean(existente && existente.id_user !== ignorarId)
  },

  nomeEmUso(nome: string): boolean {
    const existente = getDatabase()
      .prepare('SELECT id_user FROM user WHERE lower(nome) = lower(?)')
      .get(nome)
    return Boolean(existente)
  },

  inserirUsuario(dados: {
    nome: string
    email: string
    senhaHash: string
    perfil: Perfil
  }): UsuarioModel | null {
    const resultado = getDatabase()
      .prepare('INSERT INTO user (nome, email, senha, perfil) VALUES (?, ?, ?, ?)')
      .run(dados.nome, dados.email, dados.senhaHash, dados.perfil)

    const criada = this.buscarLinhaPorId(Number(resultado.lastInsertRowid))
    return criada ? paraModelo(criada) : null
  },

  atualizarCredenciais(id: number, email: string, senhaHash: string): UsuarioModel | null {
    getDatabase()
      .prepare('UPDATE user SET email = ?, senha = ? WHERE id_user = ?')
      .run(email, senhaHash, id)

    const atualizada = this.buscarLinhaPorId(id)
    return atualizada ? paraModelo(atualizada) : null
  },

  contarPorPerfil(perfil: Perfil): number {
    const linha = getDatabase()
      .prepare('SELECT COUNT(*) AS total FROM user WHERE perfil = ?')
      .get(perfil) as { total: number }
    return Number(linha.total)
  },

  removerUsuario(id: number): boolean {
    const resultado = getDatabase().prepare('DELETE FROM user WHERE id_user = ?').run(id)
    return resultado.changes > 0
  }
}

export const queryUsuario = QueryUsuario
export default QueryUsuario
