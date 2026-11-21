import { app, shell, BrowserWindow, ipcMain } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { initDatabase } from './database'
import { ControladorDeItem } from '../controllers/itemControllers/ControladorDeItem'
import { ControladorDePedido } from '../controllers/pedidoControllers/ControladorDePedido'
import { ControladorDeUsuario } from '../controllers/usuarioControllers/ControladorDeUsuario'
import { ControladorDeCardapio } from '../controllers/cardapioControllers/ControladorDeCardapio'
import type { NovoPratoInput } from '../models/Prato'
import { startServer, stopServer } from '../server/server'

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(async () => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // Inicializa o banco de dados SQLite e cria a tabela itens
  initDatabase()

  // Inicia o servidor HTTP Express com Swagger UI na porta 3000
  try {
    await startServer(3000)
  } catch (err) {
    console.error('[API Server] Falha ao iniciar servidor HTTP:', err)
  }

  // IPC Handlers para gerenciamento de itens
  ipcMain.handle('itens:listar', () => {
    return ControladorDeItem.listarItens()
  })

  ipcMain.handle('itens:criar', (_, dados) => {
    return ControladorDeItem.criarItem(dados)
  })

  ipcMain.handle('itens:atualizar-qtd', (_, { id, novaQtd }) => {
    return ControladorDeItem.atualizarQuantidade(id, novaQtd)
  })

  ipcMain.handle('itens:atualizar-preco', (_, { id, novoPreco }) => {
    return ControladorDeItem.atualizarPreco(id, novoPreco)
  })

  ipcMain.handle('itens:entrada', (_, { id, quantidade }: { id: number; quantidade: number }) => {
  return ControladorDeItem.registrarEntrada(id, quantidade)
  })

  ipcMain.handle('itens:saida', (_, { id, quantidade }: { id: number; quantidade: number }) => {
    return ControladorDeItem.registrarSaida(id, quantidade)
  })

  ipcMain.handle('itens:remover', (_, id) => {
    return ControladorDeItem.removerItem(id)
  })

  ipcMain.handle('itens:buscar-id', (_, id) => {
    return ControladorDeItem.buscarPorId(id)
  })

  ipcMain.handle('itens:notificacoes', () => {
    return ControladorDeItem.listarNotificacoes()
  })

  ipcMain.handle('itens:ultima-atualizacao', () => {
    return ControladorDeItem.obterUltimaAtualizacaoEstoque()
  })

  ControladorDeItem.aoNotificar((notificacao, notificacoes) => {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) {
        win.webContents.send('itens:notificacao', {
          notificacao,
          notificacoes
        })
      }
    }
  })

    // IPC Handlers para usuários
  ipcMain.handle('usuarios:listar', () => ControladorDeUsuario.listarUsuarios())
  ipcMain.handle('usuarios:primeiro-acesso', () => ControladorDeUsuario.precisaPrimeiroAcesso())
  ipcMain.handle('usuarios:criar-primeiro', (_, dados) =>
    ControladorDeUsuario.criarPrimeiroUsuario(dados)
  )
  ipcMain.handle('usuarios:criar', (_, dados) => ControladorDeUsuario.criarUsuario(dados))
  ipcMain.handle('usuarios:autenticar', (_, { email, senha }) =>
    ControladorDeUsuario.autenticar(email, senha)
  )
  ipcMain.handle('usuarios:atualizar-credenciais', (_, { id, dados }) =>
    ControladorDeUsuario.atualizarCredenciais(id, dados)
  )
  ipcMain.handle('usuarios:remover', (_, id) => ControladorDeUsuario.removerUsuario(id))

  ipcMain.handle('pedidos:listar-abertos', () => ControladorDePedido.listarAbertos())
  ipcMain.handle('pedidos:listar-fechados', () => ControladorDePedido.listarFechados())
  ipcMain.handle('pedidos:buscar-id', (_, id) => ControladorDePedido.buscarPorId(id))
  ipcMain.handle('pedidos:buscar-aberto-mesa', (_, mesa) =>
    ControladorDePedido.buscarAbertoPorMesa(mesa)
  )
  ipcMain.handle('pedidos:criar', (_, { mesa, itens }) => ControladorDePedido.criarPedido(mesa, itens))
  ipcMain.handle('pedidos:atualizar', (_, { idPedido, itens }) =>
    ControladorDePedido.atualizarPedido(idPedido, itens)
  )
  ipcMain.handle('pedidos:fechar', (_, { idPedido, responsavelFechamento }) => {
    const fechamento = ControladorDePedido.fecharPedido(idPedido, responsavelFechamento)
    for (const item of fechamento.itensEmAlerta) ControladorDeItem.notificacao(item)
    return fechamento
  })

  ipcMain.handle('cardapio:listar', () => ControladorDeCardapio.listarPratos())

  ipcMain.handle('cardapio:criar', (_event, payload: { dados: NovoPratoInput; usuarioId: number }) =>
    ControladorDeCardapio.criarPrato(payload.dados, payload.usuarioId)
  )

  ipcMain.handle(
    'cardapio:atualizar',
    (_event, payload: { id: number; dados: NovoPratoInput; usuarioId: number }) =>
      ControladorDeCardapio.atualizarPrato(payload.id, payload.dados, payload.usuarioId)
  )

  ipcMain.handle('cardapio:remover', (_event, id: number) => ControladorDeCardapio.removerPrato(id))

  // IPC test
  ipcMain.on('ping', () => console.log('pong'))

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Finaliza o servidor HTTP quando a aplicação for encerrada
app.on('will-quit', () => {
  stopServer()
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
