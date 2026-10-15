import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getDatabase } from '../main/database'
import { ControladorDeUsuario } from './ControladorDeUsuario'

vi.mock('../main/database', async () => {
  const Database = (await import('better-sqlite3')).default
  const db = new Database(':memory:')

  db.exec(`
    CREATE TABLE user (
      id_user INTEGER PRIMARY KEY AUTOINCREMENT,
      nome VARCHAR(255) NOT NULL,
      email VARCHAR(255) NOT NULL UNIQUE,
      senha VARCHAR(255) NOT NULL,
      perfil TEXT NOT NULL DEFAULT 'Funcionário' CHECK(perfil IN ('Dono', 'Funcionário'))
    );
  `)

  return { getDatabase: () => db, initDatabase: () => db }
})

const dono = { nome: 'Maria Silva', email: 'maria@empresa.com', senha: '1234' }

describe('Usuários - primeiro acesso', () => {
  beforeEach(() => {
    getDatabase().exec('DELETE FROM user')
  })

  it('com a tabela vazia, pede primeiro acesso', () => {
    expect(ControladorDeUsuario.precisaPrimeiroAcesso()).toBe(true)
  })

  it('primeiro usuário é criado como Dono e encerra o primeiro acesso', () => {
    const usuario = ControladorDeUsuario.criarPrimeiroUsuario(dono)
    expect(usuario.perfil).toBe('Dono')
    expect(ControladorDeUsuario.precisaPrimeiroAcesso()).toBe(false)
  })

  it('primeiro acesso ignora perfil enviado pelo chamador', () => {
    const usuario = ControladorDeUsuario.criarPrimeiroUsuario({
      ...dono,
      perfil: 'Funcionário'
    } as never)
    expect(usuario.perfil).toBe('Dono')
  })

  it('primeiro acesso é bloqueado quando já existe usuário', () => {
    ControladorDeUsuario.criarPrimeiroUsuario(dono)
    expect(() =>
      ControladorDeUsuario.criarPrimeiroUsuario({
        nome: 'Invasor',
        email: 'invasor@empresa.com',
        senha: '1234'
      })
    ).toThrow('primeiro acesso já foi concluído')
  })
})

describe('Usuários - cadastro', () => {
  beforeEach(() => {
    getDatabase().exec('DELETE FROM user')
  })

  it('senha é gravada com hash e a listagem não devolve senha', () => {
    ControladorDeUsuario.criarUsuario({ ...dono, perfil: 'Dono' })

    const linha = getDatabase().prepare('SELECT senha FROM user').get() as { senha: string }
    expect(linha.senha).not.toBe(dono.senha)
    expect(linha.senha.startsWith('scrypt$')).toBe(true)

    const lista = ControladorDeUsuario.listarUsuarios()
    expect(lista).toHaveLength(1)
    expect(lista[0]).not.toHaveProperty('senha')
  })

  it('e-mail é salvo em minúsculas', () => {
    const usuario = ControladorDeUsuario.criarUsuario({
      ...dono,
      email: '  Maria@Empresa.COM ',
      perfil: 'Dono'
    })
    expect(usuario.email).toBe('maria@empresa.com')
  })

  it('rejeita nome duplicado, ignorando maiúsculas', () => {
    ControladorDeUsuario.criarUsuario({ ...dono, perfil: 'Dono' })
    expect(() =>
      ControladorDeUsuario.criarUsuario({
        nome: 'maria silva',
        email: 'outra@empresa.com',
        senha: '1234',
        perfil: 'Funcionário'
      })
    ).toThrow('este nome')
  })

  it('rejeita e-mail duplicado, ignorando maiúsculas', () => {
    ControladorDeUsuario.criarUsuario({ ...dono, perfil: 'Dono' })
    expect(() =>
      ControladorDeUsuario.criarUsuario({
        nome: 'Outra Pessoa',
        email: 'MARIA@empresa.com',
        senha: '1234',
        perfil: 'Funcionário'
      })
    ).toThrow('este e-mail')
  })

  it('rejeita perfil inválido', () => {
    expect(() =>
      ControladorDeUsuario.criarUsuario({ ...dono, perfil: 'Admin' as never })
    ).toThrow('Perfil inválido')
  })

  it('rejeita e-mail inválido', () => {
    expect(() =>
      ControladorDeUsuario.criarUsuario({ ...dono, email: 'sem-arroba', perfil: 'Dono' })
    ).toThrow('e-mail válido')
  })

  it('rejeita senha curta', () => {
    expect(() =>
      ControladorDeUsuario.criarUsuario({ ...dono, senha: '123', perfil: 'Dono' })
    ).toThrow('no mínimo 4 caracteres')
  })

  it('rejeita dados que não são texto (IPC não valida tipos)', () => {
    expect(() =>
      ControladorDeUsuario.criarUsuario({
        nome: 123,
        email: {},
        senha: null,
        perfil: 'Dono'
      } as never)
    ).toThrow()
  })
})

describe('Usuários - autenticação e credenciais', () => {
  beforeEach(() => {
    getDatabase().exec('DELETE FROM user')
  })

  it('autentica com e-mail e senha corretos, sem diferenciar maiúsculas no e-mail', () => {
    ControladorDeUsuario.criarUsuario({ ...dono, perfil: 'Dono' })
    const usuario = ControladorDeUsuario.autenticar('MARIA@empresa.com', '1234')
    expect(usuario.nome).toBe('Maria Silva')
    expect(usuario).not.toHaveProperty('senha')
  })

  it('rejeita senha errada e e-mail inexistente com a mesma mensagem', () => {
    ControladorDeUsuario.criarUsuario({ ...dono, perfil: 'Dono' })
    expect(() => ControladorDeUsuario.autenticar(dono.email, 'errada')).toThrow(
      'E-mail ou senha inválidos'
    )
    expect(() => ControladorDeUsuario.autenticar('ninguem@empresa.com', '1234')).toThrow(
      'E-mail ou senha inválidos'
    )
  })

  it('atualizar só o e-mail mantém a senha antiga', () => {
    const { id } = ControladorDeUsuario.criarUsuario({ ...dono, perfil: 'Dono' })
    ControladorDeUsuario.atualizarCredenciais(id, { email: 'novo@empresa.com', senha: '' })
    expect(ControladorDeUsuario.autenticar('novo@empresa.com', '1234').id).toBe(id)
  })

  it('atualizar a senha troca o login', () => {
    const { id } = ControladorDeUsuario.criarUsuario({ ...dono, perfil: 'Dono' })
    ControladorDeUsuario.atualizarCredenciais(id, { senha: 'nova-senha' })
    expect(() => ControladorDeUsuario.autenticar(dono.email, '1234')).toThrow()
    expect(ControladorDeUsuario.autenticar(dono.email, 'nova-senha').id).toBe(id)
  })

  it('não deixa trocar para um e-mail que já é de outro usuário', () => {
    ControladorDeUsuario.criarUsuario({ ...dono, perfil: 'Dono' })
    const outro = ControladorDeUsuario.criarUsuario({
      nome: 'João Alves',
      email: 'joao@empresa.com',
      senha: '5678',
      perfil: 'Funcionário'
    })
    expect(() =>
      ControladorDeUsuario.atualizarCredenciais(outro.id, { email: 'maria@empresa.com' })
    ).toThrow('este e-mail')
  })

  it('atualizar usuário inexistente falha', () => {
    expect(() => ControladorDeUsuario.atualizarCredenciais(999, { senha: 'abcd' })).toThrow(
      'Usuário não encontrado'
    )
  })
})