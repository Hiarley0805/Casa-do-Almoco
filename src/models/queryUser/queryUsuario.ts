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

  inserirUsuario(
    dados: { nome: string; email: string; senhaHash: string; perfil: Perfil },
    somentePrimeiro = false
  ): UsuarioModel | null {
    const db = getDatabase()
    return db.transaction(() => {
      if (somentePrimeiro && this.contarUsuarios() > 0) {
        throw new Error('O primeiro acesso já foi concluído.')
      }
      if (this.nomeEmUso(dados.nome)) throw new Error('Já existe um usuário com este nome.')
      if (this.emailEmUso(dados.email)) throw new Error('Este e-mail (login) já está em uso.')
      const resultado = db
        .prepare('INSERT INTO user (nome, email, senha, perfil) VALUES (?, ?, ?, ?)')
        .run(dados.nome, dados.email, dados.senhaHash, dados.perfil)

      return this.buscarPorId(Number(resultado.lastInsertRowid))
    }).immediate()
  },

  atualizarCredenciais(id: number, email?: string, senhaHash?: string): UsuarioModel | null {
    const db = getDatabase()
    return db.transaction(() => {
      if (email !== undefined && this.emailEmUso(email, id)) {
        throw new Error('Este e-mail (login) já está em uso.')
      }
      db.prepare('UPDATE user SET email = COALESCE(?, email), senha = COALESCE(?, senha) WHERE id_user = ?')
        .run(email ?? null, senhaHash ?? null, id)
      return this.buscarPorId(id)
    }).immediate()
  },

  contarPorPerfil(perfil: Perfil): number {
    const linha = getDatabase()
      .prepare('SELECT COUNT(*) AS total FROM user WHERE perfil = ?')
      .get(perfil) as { total: number }
    return Number(linha.total)
  },

  removerUsuario(id: number): boolean {
    const db = getDatabase()
    return db.transaction(() => {
      const usuario = this.buscarPorId(id)
      if (!usuario) return false
      if (usuario.perfil === 'Dono' && this.contarPorPerfil('Dono') <= 1) {
        throw new Error('Não é possível remover o último usuário com perfil Dono.')
      }
      return db.prepare('DELETE FROM user WHERE id_user = ?').run(id).changes === 1
    }).immediate()
  }
}

export const queryUsuario = QueryUsuario
export default QueryUsuario
