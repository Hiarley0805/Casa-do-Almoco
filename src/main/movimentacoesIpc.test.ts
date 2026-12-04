import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ipcRenderer } from 'electron'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CustomApi } from '../preload/index.d'
import { getDatabase } from './database'
import { ControladorDeItem } from '../controllers/itemControllers/ControladorDeItem'

const runtime = vi.hoisted(() => ({
  caminhoBanco: '',
  pronto: undefined as Promise<unknown> | undefined,
  handlers: new Map<string, (evento: unknown, dados: unknown) => unknown>(),
  janela: {} as { api: CustomApi }
}))

// Somente o transporte/janela do Electron é simulado. Preload, handlers,
// validações, controllers, queries e SQLite são os usados pela aplicação.
vi.mock('electron', () => ({
  app: {
    getPath: () => runtime.caminhoBanco,
    whenReady: () => ({
      then: (iniciar: () => Promise<unknown>) => { runtime.pronto = iniciar(); return runtime.pronto }
    }),
    on: vi.fn(), quit: vi.fn()
  },
  shell: { openExternal: vi.fn() },
  BrowserWindow: class {
    static getAllWindows() { return [] }
    webContents = { setWindowOpenHandler: vi.fn() }
    on = vi.fn()
    show = vi.fn()
    loadFile = vi.fn()
    loadURL = vi.fn()
  },
  ipcMain: {
    handle: (canal: string, handler: (evento: unknown, dados: unknown) => unknown) =>
      runtime.handlers.set(canal, handler),
    on: vi.fn()
  },
  ipcRenderer: {
    invoke: async (canal: string, dados: unknown) => {
      const handler = runtime.handlers.get(canal)
      if (!handler) throw new Error(`Handler não registrado: ${canal}`)
      return handler({}, dados)
    },
    on: vi.fn(), removeListener: vi.fn()
  },
  contextBridge: {
    exposeInMainWorld: (nome: string, api: CustomApi) => {
      if (nome === 'api') runtime.janela.api = api
    }
  }
}))
vi.mock('@electron-toolkit/utils', () => ({
  electronApp: { setAppUserModelId: vi.fn() },
  optimizer: { watchWindowShortcuts: vi.fn() }, is: { dev: false }
}))
vi.mock('@electron-toolkit/preload', () => ({ electronAPI: {} }))
vi.mock('../server/server', () => ({ startServer: vi.fn().mockResolvedValue(undefined), stopServer: vi.fn() }))
vi.mock('../../resources/icon.png?asset', () => ({ default: 'icone-de-teste' }))

beforeAll(async () => {
  runtime.caminhoBanco = mkdtempSync(join(tmpdir(), 'casa-movimentacoes-ipc-'))
  vi.stubGlobal('window', runtime.janela)
  await import('./index')
  await runtime.pronto
  await import('../preload/index')
})

afterAll(() => {
  getDatabase().close()
  vi.unstubAllGlobals()
  rmSync(runtime.caminhoBanco, { recursive: true, force: true })
})

beforeEach(() => {
  getDatabase().exec(`
    DELETE FROM financeiro;
    DELETE FROM historico_item_estoque;
    DELETE FROM itens;
    DELETE FROM user;
    INSERT INTO user (id_user, nome, email, senha, perfil) VALUES
      (1, 'Ana', 'ana@example.com', 'hash-de-teste', 'Dono'),
      (2, 'Beto', 'beto@example.com', 'hash-de-teste', 'Funcionário');
  `)
})

afterEach(() => vi.restoreAllMocks())

const api = () => runtime.janela.api
const novoItem = (preco = 10) => api().criarItem({
  nome: 'Farinha', categoria: 'Alimentos', unidade: 'kg',
  preco, qtdAtual: 0, qtdMinima: 0.1
})

function estadoPersistido() {
  const db = getDatabase()
  return {
    itens: db.prepare('SELECT * FROM itens ORDER BY id').all(),
    historico: db.prepare('SELECT * FROM historico_item_estoque ORDER BY id').all(),
    financeiro: db.prepare('SELECT * FROM financeiro ORDER BY id').all()
  }
}

describe('US7/US8 — movimentações manuais pelo preload e IPC', () => {
  it('grava os IDs e os nomes do banco para Ana/Beto e os entrega ao histórico', async () => {
    const item = await novoItem()
    await api().registrarEntrada(item.id, 2, 1)
    await api().registrarSaida(item.id, 0.5, 2)

    expect(getDatabase().prepare(
      'SELECT tipo, user_id, responsavel FROM historico_item_estoque ORDER BY id'
    ).all()).toEqual([
      { tipo: 'ENTRADA', user_id: 1, responsavel: 'Ana' },
      { tipo: 'SAIDA', user_id: 2, responsavel: 'Beto' }
    ])
    expect(await api().listarMovimentacoes()).toEqual([
      expect.objectContaining({ itemId: item.id, tipo: 'SAIDA', quantidade: 0.5, userId: 2, responsavel: 'Beto' }),
      expect.objectContaining({ itemId: item.id, tipo: 'ENTRADA', quantidade: 2, userId: 1, responsavel: 'Ana' })
    ])
    expect((await api().buscarItemPorId(item.id))?.qtdAtual).toBe(1.5)
    expect(await api().listarMovimentacoesFinanceiras()).toEqual([
      expect.objectContaining({ tipo: 'DESPESA', categoria: 'Alimentos', valor: 20, itemEstoqueId: item.id })
    ])

    getDatabase().prepare('UPDATE user SET nome = ? WHERE id_user = ?').run('Ana Renomeada', 1)
    expect((await api().listarMovimentacoes())[1].responsavel).toBe('Ana')
  })

  it('continua lendo movimentações antigas sem user_id junto às novas', async () => {
    const item = await novoItem()
    getDatabase().prepare(`
      INSERT INTO historico_item_estoque
        (item_estoque_id, item_nome, tipo, quantidade, unidade, responsavel, data_hora)
      VALUES (?, ?, 'ENTRADA', 1, 'kg', 'Estoque', '2020-01-01 12:00:00')
    `).run(item.id, item.nome)
    await api().registrarEntrada(item.id, 1, 1)
    expect(await api().listarMovimentacoes()).toEqual([
      expect.objectContaining({ responsavel: 'Ana', userId: 1 }),
      expect.objectContaining({ responsavel: 'Estoque', userId: null, dataHora: '2020-01-01T12:00:00Z' })
    ])
  })

  it.each([undefined, null, 'Ana', '1', 0, -1, 1.5, NaN, 999999])(
    'recusa usuário ausente, inválido ou inexistente (%s) sem alterar dados', async (usuarioId) => {
      const item = await novoItem()
      await api().registrarEntrada(item.id, 1, 1)
      const antes = estadoPersistido()
      for (const canal of ['itens:entrada', 'itens:saida']) {
        // Entrada propositalmente desconhecida para exercitar a validação do handler.
        await expect(ipcRenderer.invoke(canal, {
          id: item.id, quantidade: 1, usuarioId
        })).rejects.toThrow()
      }
      expect(estadoPersistido()).toEqual(antes)
    }
  )

  it('desfaz saldo, histórico e despesa quando a inserção financeira falha e não emite alerta', async () => {
    const item = await novoItem()
    await api().registrarEntrada(item.id, 1, 1)
    const antes = estadoPersistido()
    const notificar = vi.spyOn(ControladorDeItem, 'notificacao')
    const db = getDatabase()
    db.exec(`CREATE TEMP TRIGGER falhar_despesa BEFORE INSERT ON financeiro
      WHEN NEW.tipo = 'despesa'
      BEGIN SELECT RAISE(ABORT, 'Falha financeira simulada'); END`)
    try {
      await expect(api().registrarEntrada(item.id, 2, 2)).rejects.toThrow('Falha financeira simulada')
      expect(estadoPersistido()).toEqual(antes)
      expect(notificar).not.toHaveBeenCalled()
    } finally {
      db.exec('DROP TRIGGER falhar_despesa')
    }
  })

  it('desfaz a saída quando o histórico falha, sem novos lançamentos ou alertas', async () => {
    const item = await novoItem()
    await api().registrarEntrada(item.id, 1, 1)
    const antes = estadoPersistido()
    const notificar = vi.spyOn(ControladorDeItem, 'notificacao')
    const db = getDatabase()
    db.exec(`CREATE TEMP TRIGGER falhar_historico_saida BEFORE INSERT ON historico_item_estoque
      WHEN NEW.tipo = 'SAIDA'
      BEGIN SELECT RAISE(ABORT, 'Falha no histórico da saída simulada'); END`)
    try {
      await expect(api().registrarSaida(item.id, 1, 2)).rejects.toThrow('Falha no histórico da saída simulada')
      expect(estadoPersistido()).toEqual(antes)
      expect(notificar).not.toHaveBeenCalled()
    } finally {
      db.exec('DROP TRIGGER falhar_historico_saida')
    }
  })

  it('emite o alerta somente após confirmar saldo, histórico e despesa na transação', async () => {
    const item = await novoItem()
    const db = getDatabase()
    const notificar = vi.spyOn(ControladorDeItem, 'notificacao').mockImplementation((atualizado) => {
      expect(db.inTransaction).toBe(false)
      expect(atualizado.qtdAtual).toBe(2)
      expect(estadoPersistido().historico).toHaveLength(1)
      expect(estadoPersistido().financeiro).toHaveLength(1)
      return null
    })
    await api().registrarEntrada(item.id, 2, 1)
    expect(notificar).toHaveBeenCalledTimes(1)
  })

  it('mantém a reposição sem despesa quando o custo é zero', async () => {
    const item = await novoItem(0)
    await api().registrarEntrada(item.id, 1, 1)
    expect((await api().buscarItemPorId(item.id))?.qtdAtual).toBe(1)
    expect(await api().listarMovimentacoes()).toHaveLength(1)
    expect(await api().listarMovimentacoesFinanceiras()).toEqual([])
  })
})
