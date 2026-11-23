import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getDatabase } from '../../../main/database'
import { QueryUsuario } from '../../../models/queryUser/queryUsuario'
import { ControladorDeUsuario } from '../ControladorDeUsuario'

vi.mock('../../../main/database', async () => {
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

// ═════════════════════════════════════════════════════════════
// US3 — Cadastro de usuários locais
// "Quero cadastrar usuários locais para acessar o sistema"
// ═════════════════════════════════════════════════════════════

describe('US3 - Cadastro de usuários', () => {
  beforeEach(() => {
    getDatabase().exec('DELETE FROM user')
  })

  // ───────────────────────────────────────────────────────────
  // CA1 - Dado um novo usuário com nome e senha preenchidos,
  //       quando for salvo, então o usuário deve ser criado e
  //       listado entre os usuários do sistema
  // ───────────────────────────────────────────────────────────

  it('CA1 - usuário criado é listado entre os usuários do sistema', () => {
    ControladorDeUsuario.criarUsuario({ ...dono, perfil: 'Dono' })

    const lista = ControladorDeUsuario.listarUsuarios()
    expect(lista).toHaveLength(1)
    expect(lista[0].nome).toBe('Maria Silva')
    expect(lista[0].email).toBe('maria@empresa.com')
    expect(lista[0].perfil).toBe('Dono')
  })

  it('CA1 - senha é gravada com hash e nunca é devolvida na listagem', () => {
    ControladorDeUsuario.criarUsuario({ ...dono, perfil: 'Dono' })

    const linha = getDatabase().prepare('SELECT senha FROM user').get() as { senha: string }
    expect(linha.senha).not.toBe(dono.senha)
    expect(linha.senha.startsWith('scrypt$')).toBe(true)

    const lista = ControladorDeUsuario.listarUsuarios()
    expect(lista[0]).not.toHaveProperty('senha')
  })

  // ───────────────────────────────────────────────────────────
  // CA2 - Dado um usuário já existente no sistema, quando
  //       alguém tentar criar outro usuário com o mesmo login,
  //       então o sistema deve rejeitar e informar que o login
  //       já está em uso.
  //       (No projeto, o login é o e-mail.)
  // ───────────────────────────────────────────────────────────

  it('CA2 - login (e-mail) duplicado é rejeitado com mensagem de login em uso', () => {
    ControladorDeUsuario.criarUsuario({ ...dono, perfil: 'Dono' })

    expect(() =>
      ControladorDeUsuario.criarUsuario({
        nome: 'Outra Pessoa',
        email: 'MARIA@empresa.com',
        senha: '1234',
        perfil: 'Funcionário'
      })
    ).toThrow('já está em uso')
  })

  it('CA2 - nome duplicado também é rejeitado', () => {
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

  // ───────────────────────────────────────────────────────────
  // CA3 - Dado um dos campos obrigatórios (nome ou senha) vazio,
  //       quando tentar salvar, então o sistema deve impedir a
  //       criação e indicar qual campo está faltando
  // ───────────────────────────────────────────────────────────

  it('CA3 - nome vazio é rejeitado com mensagem indicando o campo', () => {
    expect(() =>
      ControladorDeUsuario.criarUsuario({ ...dono, nome: '', perfil: 'Dono' })
    ).toThrow('nome é obrigatório')
  })

  it('CA3 - senha vazia é rejeitada com mensagem indicando o campo', () => {
    expect(() =>
      ControladorDeUsuario.criarUsuario({ ...dono, senha: '', perfil: 'Dono' })
    ).toThrow('senha é obrigatória')
  })

  it('CA3 - e-mail vazio também é rejeitado (campo obrigatório no projeto)', () => {
    expect(() =>
      ControladorDeUsuario.criarUsuario({ ...dono, email: '', perfil: 'Dono' })
    ).toThrow('e-mail é obrigatório')
  })

  // ───────────────────────────────────────────────────────────
  // CA4 - Dado uma senha com menos de um número mínimo de
  //       caracteres definido, quando tentar salvar, então o
  //       sistema deve rejeitar e informar o requisito mínimo
  // ───────────────────────────────────────────────────────────

  it('CA4 - senha com menos de 4 caracteres é rejeitada com o mínimo informado', () => {
    expect(() =>
      ControladorDeUsuario.criarUsuario({ ...dono, senha: '123', perfil: 'Dono' })
    ).toThrow('no mínimo 4 caracteres')
  })

  // ───────────────────────────────────────────────────────────
  // Bordas e normalizações (não são CAs, são defesas)
  // ───────────────────────────────────────────────────────────

  it('e-mail é salvo em minúsculas e sem espaços', () => {
    const usuario = ControladorDeUsuario.criarUsuario({
      ...dono,
      email: '  Maria@Empresa.COM ',
      perfil: 'Dono'
    })
    expect(usuario.email).toBe('maria@empresa.com')
  })

  it('rejeita perfil inválido', () => {
    expect(() =>
      ControladorDeUsuario.criarUsuario({ ...dono, perfil: 'Admin' as never })
    ).toThrow('Perfil inválido')
  })

  it('rejeita e-mail com formato inválido', () => {
    expect(() =>
      ControladorDeUsuario.criarUsuario({ ...dono, email: 'sem-arroba', perfil: 'Dono' })
    ).toThrow('e-mail válido')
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

// ═════════════════════════════════════════════════════════════
// US3 — Primeiro acesso (extensão)
// Sem isso, o sistema fica trancado sem usuário inicial.
// ═════════════════════════════════════════════════════════════

describe('US3 - Regra Adicional (Primeiro Acesso)', () => {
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

// ═════════════════════════════════════════════════════════════
// US3 — Autenticação e credenciais (extensão)
// Login e edição de credenciais.
// ═════════════════════════════════════════════════════════════

describe('US3 - Regra Adicional (Autenticação)', () => {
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

  it('rejeita autenticação quando o hash armazenado está corrompido', () => {
    const { id } = ControladorDeUsuario.criarUsuario({ ...dono, perfil: 'Dono' })
    getDatabase().prepare('UPDATE user SET senha = ? WHERE id_user = ?').run('scrypt$inválido$inválido', id)
    expect(() => ControladorDeUsuario.autenticar(dono.email, dono.senha))
      .toThrow('E-mail ou senha inválidos')
  })

  it.each([null, '', 123])('rejeita autenticação com hash armazenado inválido (%s)', (senha) => {
    const { id } = ControladorDeUsuario.criarUsuario({ ...dono, perfil: 'Dono' })
    // Simula a leitura de uma linha legada fora da restrição NOT NULL do schema atual.
    const busca = vi.spyOn(QueryUsuario, 'buscarLinhaPorEmail').mockImplementationOnce(() =>
      getDatabase().prepare('SELECT id_user, nome, email, ? AS senha, perfil FROM user WHERE id_user = ?')
        .get(senha, id) as ReturnType<typeof QueryUsuario.buscarLinhaPorEmail>
    )
    try {
      expect(() => ControladorDeUsuario.autenticar(dono.email, dono.senha))
        .toThrow('E-mail ou senha inválidos.')
    } finally {
      busca.mockRestore()
    }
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
    ).toThrow('já está em uso')
  })

  it('atualizar usuário inexistente falha', () => {
    expect(() => ControladorDeUsuario.atualizarCredenciais(999, { senha: 'abcd' })).toThrow(
      'Usuário não encontrado'
    )
  })
})

describe('[Extra] Remoção de usuários', () => {
  beforeEach(() => {
    getDatabase().exec('DELETE FROM user')
  })

  const funcionario = {
    nome: 'João Alves',
    email: 'joao@empresa.com',
    senha: '5678',
    perfil: 'Funcionário' as const
  }

  it('remove usuário comum e ele some da listagem', () => {
    ControladorDeUsuario.criarUsuario({ ...dono, perfil: 'Dono' })
    const comum = ControladorDeUsuario.criarUsuario(funcionario)

    expect(ControladorDeUsuario.removerUsuario(comum.id)).toBe(true)

    const lista = ControladorDeUsuario.listarUsuarios()
    expect(lista).toHaveLength(1)
    expect(lista[0].nome).toBe('Maria Silva')
    expect(lista[0]).not.toHaveProperty('senha')
  })

  it('bloqueia a remoção do único Dono, mesmo havendo outros usuários', () => {
    const unicoDono = ControladorDeUsuario.criarUsuario({ ...dono, perfil: 'Dono' })
    ControladorDeUsuario.criarUsuario(funcionario)

    expect(() => ControladorDeUsuario.removerUsuario(unicoDono.id)).toThrow(
      'Não é possível remover o último usuário com perfil Dono.'
    )
    expect(ControladorDeUsuario.listarUsuarios()).toHaveLength(2)
  })

  it('permite remover um Dono quando existe outro Dono', () => {
    const primeiro = ControladorDeUsuario.criarUsuario({ ...dono, perfil: 'Dono' })
    ControladorDeUsuario.criarUsuario({
      nome: 'Carlos Souza',
      email: 'carlos@empresa.com',
      senha: '9999',
      perfil: 'Dono'
    })

    expect(ControladorDeUsuario.removerUsuario(primeiro.id)).toBe(true)

    const lista = ControladorDeUsuario.listarUsuarios()
    expect(lista).toHaveLength(1)
    expect(lista[0].nome).toBe('Carlos Souza')
  })

  it('remover usuário inexistente falha', () => {
    expect(() => ControladorDeUsuario.removerUsuario(999)).toThrow('Usuário não encontrado')
  })
})
