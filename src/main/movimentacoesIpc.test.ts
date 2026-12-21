import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ipcRenderer } from 'electron'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CustomApi } from '../preload/index.d'
import { getDatabase, initDatabase } from './database'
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
    DELETE FROM item_pedido_adicional;
    DELETE FROM item_pedido;
    DELETE FROM pedido;
    DELETE FROM cardapio_componentes;
    DELETE FROM cardapio_pratos;
    DELETE FROM cardapio_componentes_cadastro;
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
  it('preserva Ana como criadora e Beto como responsável pelo fechamento na leitura do pedido', async () => {
    const item = await novoItem()
    await api().registrarEntrada(item.id, 2, 1)
    const prato = await api().criarPrato({
      nome: 'Prato de teste', preco: 30,
      componentes: [{ itemId: item.id, nome: item.nome, quantidade: 0.5, unidade: 'kg' }]
    }, 1)
    const pedido = await api().criarPedido(1, [{ pratoId: prato.id, quantidade: 1 }], 1)
    expect(await api().buscarPedidoPorId(pedido.id)).toMatchObject({
      criadoPorId: 1, criadoPorNome: 'Ana', status: 'aberto'
    })
    await api().fecharPedido(pedido.id, 2)
    expect(await api().buscarPedidoPorId(pedido.id)).toMatchObject({
      criadoPorId: 1, criadoPorNome: 'Ana', fechadoPorId: 2, fechadoPor: 'Beto', status: 'fechado'
    })
    expect(getDatabase().prepare(
      'SELECT criado_por, criado_por_nome, fechado_por_id, fechado_por FROM pedido WHERE id_pedido = ?'
    ).get(pedido.id)).toEqual({ criado_por: 1, criado_por_nome: 'Ana', fechado_por_id: 2, fechado_por: 'Beto' })
  })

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


async function pratoComEstoque(quantidade = 500, unidade = 'g', preco = 15) {
  const item = await api().criarItem({
    nome: 'Arroz Branco', categoria: 'Alimentos', unidade: 'kg', preco: 20, qtdAtual: 5, qtdMinima: 0.1
  })
  const prato = await api().criarPrato({
    nome: 'Executivo', preco,
    componentes: [{ itemId: item.id, nome: item.nome, quantidade, unidade }]
  }, 1)
  return { item, prato }
}

describe('Regressões pós-merge — cardápio e fechamento via IPC', () => {
  it.each([9.99, 10, 10.01])('valida preço %s para 500 g a R$ 20/kg no backend', async (preco) => {
    if (preco < 10) await expect(pratoComEstoque(500, 'g', preco)).rejects.toThrow('custo total')
    else expect((await pratoComEstoque(500, 'g', preco)).prato.preco).toBe(preco)
  })

  it('recusa aumentar a composição para R$ 12 sem alterar o prato salvo por R$ 10', async () => {
    const { item, prato } = await pratoComEstoque(500, 'g', 10)
    await expect(api().atualizarPrato(prato.id, {
      nome: prato.nome, preco: 10,
      componentes: [{ itemId: item.id, nome: item.nome, quantidade: 600, unidade: 'g' }]
    }, 2)).rejects.toThrow('custo total')
    expect((await api().listarPratos()).find(p => p.id === prato.id)).toEqual(prato)
  })

  it('fecha 500 g com baixa de 0,5 kg, histórico identificado e receita', async () => {
    const { item, prato } = await pratoComEstoque()
    const pedido = await api().criarPedido(10, [{ pratoId: prato.id, quantidade: 1 }], 1)
    const antes = estadoPersistido()
    expect((await api().buscarItemPorId(item.id))?.qtdAtual).toBe(5)
    expect(antes.financeiro).toEqual([])
    await api().fecharPedido(pedido.id, 2)
    expect((await api().buscarItemPorId(item.id))?.qtdAtual).toBe(4.5)
    expect(await api().listarMovimentacoes()).toEqual(expect.arrayContaining([
      expect.objectContaining({ tipo: 'SAIDA', itemId: item.id, quantidade: 0.5, unidade: 'kg', userId: 2, responsavel: `Pedido #${pedido.id} (Beto)` })
    ]))
    expect(await api().listarMovimentacoesFinanceiras()).toEqual([
      expect.objectContaining({ tipo: 'RECEITA', pedidoId: pedido.id, valor: 15 })
    ])
    const confirmado = estadoPersistido()
    await expect(api().fecharPedido(pedido.id, 2)).rejects.toThrow('já foi fechado')
    expect(estadoPersistido()).toEqual(confirmado)
  })

  it('estoque insuficiente mantém pedido aberto sem saldo, histórico ou receita parciais', async () => {
    const { prato } = await pratoComEstoque(6, 'kg', 150)
    const pedido = await api().criarPedido(11, [{ pratoId: prato.id, quantidade: 1 }], 1)
    const antes = estadoPersistido()
    await expect(api().fecharPedido(pedido.id, 2)).rejects.toThrow('Estoque insuficiente')
    expect(estadoPersistido()).toEqual(antes)
    expect((await api().buscarPedidoPorId(pedido.id))?.status).toBe('aberto')
  })

  it.each(['financeiro', 'historico_item_estoque'] as const)(
    'rollback completo quando a inserção em %s falha, sem alerta', async (tabela) => {
      const { prato } = await pratoComEstoque()
      const pedido = await api().criarPedido(12, [{ pratoId: prato.id, quantidade: 1 }], 1)
      const antes = estadoPersistido()
      const emitir = vi.spyOn(ControladorDeItem, 'emitirNotificacao')
      getDatabase().exec(`CREATE TEMP TRIGGER falha_fechamento BEFORE INSERT ON ${tabela}
        BEGIN SELECT RAISE(ABORT, 'falha controlada de fechamento'); END`)
      try {
        await expect(api().fecharPedido(pedido.id, 2)).rejects.toThrow('Nenhuma alteração foi aplicada')
        expect(estadoPersistido()).toEqual(antes)
        expect((await api().buscarPedidoPorId(pedido.id))?.status).toBe('aberto')
        expect(emitir).not.toHaveBeenCalled()
      } finally { getDatabase().exec('DROP TRIGGER falha_fechamento') }
    }
  )
})


describe('Regressões pós-merge — itens completos do pedido via IPC', () => {
  it('salva, reabre, edita e fecha prato decorado com avulso vinculado preservando total e consumo', async () => {
    const { item: arroz, prato } = await pratoComEstoque(500, 'g', 30)
    const bacon = await api().criarItem({ nome: 'Bacon', categoria: 'Carnes', unidade: 'kg', preco: 40, qtdAtual: 2, qtdMinima: 0.1 })
    const suco = await api().criarItem({ nome: 'Suco', categoria: 'Bebidas', unidade: 'L', preco: 5, qtdAtual: 10, qtdMinima: 1 })
    const itens = [
      { pratoId: prato.id, quantidade: 2, adicionais: [
        { tipo: 'estoque' as const, itemId: bacon.id, quantidade: 100, unidade: 'g' as const, precoAdicional: 6.5, descricao: 'Bacon Extra' },
        { tipo: 'livre' as const, descricao: 'Molho', precoAdicional: 3.5 },
        { tipo: 'desconto' as const, percentual: 10, descricao: 'Fidelidade' }
      ] },
      { pratoId: null, itemId: suco.id, nome: suco.nome, precoUnitario: 5, quantidade: 3,
        adicionais: [{ tipo: 'livre' as const, descricao: 'Gelo', precoAdicional: 1 }] }
    ]
    const pedido = await api().criarPedido(20, itens, 1)
    expect(pedido.valor).toBe(90)
    const reaberto = await api().buscarPedidoPorId(pedido.id)
    expect(reaberto).toEqual(pedido)
    expect(reaberto?.itens[0]).toMatchObject({ precoBase: 30, precoUnitario: 36, quantidade: 2 })
    expect(reaberto?.itens[0].nome).toContain('Fidelidade -10%')
    expect(reaberto?.itens[0].adicionais).toHaveLength(3)
    expect(reaberto?.itens[1]).toMatchObject({ itemId: suco.id, precoBase: 5, precoUnitario: 6 })
    expect((await api().buscarItemPorId(arroz.id))?.qtdAtual).toBe(5)
    expect((await api().listarMovimentacoes()).filter(m => m.tipo === 'SAIDA')).toEqual([])
    expect(await api().listarMovimentacoesFinanceiras()).toEqual([])

    const atualizado = await api().atualizarPedido(pedido.id, [{ ...itens[0], quantidade: 3 }, itens[1]])
    expect(atualizado.valor).toBe(126)
    expect(atualizado.itens[0].precoUnitario).toBe(36)
    expect(await api().buscarPedidoPorId(pedido.id)).toEqual(atualizado)
    expect(getDatabase().prepare('SELECT COUNT(*) AS n FROM item_pedido_adicional').get()).toEqual({ n: 4 })
    await api().fecharPedido(pedido.id, 2)
    const fechado = await api().buscarPedidoPorId(pedido.id)
    expect(fechado).toMatchObject({ status: 'fechado', valor: 126, criadoPorNome: 'Ana', fechadoPor: 'Beto' })
    expect(fechado?.itens).toEqual(atualizado.itens)
    expect((await api().buscarItemPorId(arroz.id))?.qtdAtual).toBe(3.5)
    expect((await api().buscarItemPorId(bacon.id))?.qtdAtual).toBe(1.7)
    expect((await api().buscarItemPorId(suco.id))?.qtdAtual).toBe(7)
    expect(await api().listarMovimentacoes()).toEqual(expect.arrayContaining([
      expect.objectContaining({ itemId: arroz.id, tipo: 'SAIDA', quantidade: 1.5, userId: 2 }),
      expect.objectContaining({ itemId: bacon.id, tipo: 'SAIDA', quantidade: 0.3, userId: 2 }),
      expect.objectContaining({ itemId: suco.id, tipo: 'SAIDA', quantidade: 3, userId: 2 })
    ]))
    expect(await api().listarMovimentacoesFinanceiras()).toEqual([
      expect.objectContaining({ pedidoId: pedido.id, tipo: 'RECEITA', valor: 126 })
    ])
  })

  it('não aplica baixa parcial quando apenas o adicional físico está sem saldo', async () => {
    const { prato } = await pratoComEstoque()
    const extra = await api().criarItem({ nome: 'Extra', categoria: 'Carnes', unidade: 'kg', preco: 10, qtdAtual: 1, qtdMinima: 0.1 })
    const pedido = await api().criarPedido(21, [{ pratoId: prato.id, quantidade: 1,
      adicionais: [{ tipo: 'estoque', itemId: extra.id, quantidade: 2, unidade: 'kg', precoAdicional: 20 }]
    }], 1)
    const antes = estadoPersistido()
    await expect(api().fecharPedido(pedido.id, 2)).rejects.toThrow('Estoque insuficiente')
    expect(estadoPersistido()).toEqual(antes)
    expect((await api().buscarPedidoPorId(pedido.id))?.status).toBe('aberto')
  })
})

describe('Compatibilidade de autoria e valores pelo IPC', () => {
  it('preserva o nome numérico gravado quando há ID de fechamento, mesmo existindo outro usuário de ID 5', async () => {
    getDatabase().exec(`
      INSERT INTO user (id_user, nome, email, senha) VALUES
        (3, '5', 'nome-numerico@example.com', 'hash-de-teste'),
        (5, 'Outro Usuário', 'id-cinco@example.com', 'hash-de-teste');
    `)
    const { prato } = await pratoComEstoque()
    const pedido = await api().criarPedido(30, [{ pratoId: prato.id, quantidade: 1 }], 1)
    const fechado = await api().fecharPedido(pedido.id, 3)
    expect(fechado.pedido).toMatchObject({ fechadoPorId: 3, fechadoPor: '5' })
    expect(await api().buscarPedidoPorId(pedido.id)).toMatchObject({ fechadoPorId: 3, fechadoPor: '5' })
    expect((await api().listarPedidosFechados())[0]).toMatchObject({ fechadoPorId: 3, fechadoPor: '5' })
    expect(getDatabase().prepare('SELECT fechado_por_id, fechado_por FROM pedido WHERE id_pedido = ?')
      .get(pedido.id)).toEqual({ fechado_por_id: 3, fechado_por: '5' })
  })

  it('continua resolvendo ID textual legado sem fechado_por_id e mantém o valor registrado se o usuário não existe', async () => {
    getDatabase().prepare('INSERT INTO user (id_user, nome, email, senha) VALUES (?, ?, ?, ?)')
      .run(5, 'Usuário Legado', 'legado-cinco@example.com', 'hash-de-teste')
    const { prato } = await pratoComEstoque()
    const pedido = await api().criarPedido(31, [{ pratoId: prato.id, quantidade: 1 }], 1)
    await api().fecharPedido(pedido.id, '5')
    expect(getDatabase().prepare('SELECT fechado_por_id, fechado_por FROM pedido WHERE id_pedido = ?')
      .get(pedido.id)).toEqual({ fechado_por_id: null, fechado_por: '5' })
    expect(await api().buscarPedidoPorId(pedido.id)).toMatchObject({ fechadoPorId: null, fechadoPor: 'Usuário Legado' })
    getDatabase().prepare('DELETE FROM user WHERE id_user = ?').run(5)
    expect(await api().buscarPedidoPorId(pedido.id)).toMatchObject({ fechadoPorId: null, fechadoPor: '5' })
  })

  it.each([NaN, Infinity])('recusa preço %s pelo IPC ao criar e editar prato sem alterar os dados', async (preco) => {
    const { prato } = await pratoComEstoque()
    const dados = { nome: prato.nome, preco, componentes: prato.componentes }
    const mensagem = 'O preço do prato deve ser um número finito maior que zero.'
    await expect(api().criarPrato({ ...dados, nome: 'Prato inválido' }, 1)).rejects.toThrow(mensagem)
    await expect(api().atualizarPrato(prato.id, dados, 2)).rejects.toThrow(mensagem)
    expect(await api().listarPratos()).toEqual([prato])
  })
})


describe('Histórico obrigatório no fechamento via IPC', () => {
  it('ausência da tabela obrigatória de histórico impede fechar e preserva saldo, financeiro e pedido, sem alertas', async () => {
    const { prato } = await pratoComEstoque()
    const pedido = await api().criarPedido(47, [{ pratoId: prato.id, quantidade: 3 }], 1)
    const db = getDatabase()
    const antes = estadoPersistido()
    const emitir = vi.spyOn(ControladorDeItem, 'emitirNotificacao')
    db.exec('DROP TABLE historico_item_estoque')
    try {
      await expect(api().fecharPedido(pedido.id, 2)).rejects.toThrow(
        'Nenhuma alteração foi aplicada'
      )
      expect(db.prepare('SELECT * FROM itens ORDER BY id').all()).toEqual(antes.itens)
      expect(db.prepare('SELECT * FROM financeiro ORDER BY id').all()).toEqual(antes.financeiro)
      expect((await api().buscarPedidoPorId(pedido.id))?.status).toBe('aberto')
      expect(emitir).not.toHaveBeenCalled()
    } finally {
      initDatabase()
    }
  })
})
