import { app, shell, BrowserWindow, ipcMain } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { initDatabase } from './database'
import { ControladorDeItem } from '../controllers/itemControllers/ControladorDeItem'
import { ControladorDePedido } from '../controllers/pedidoControllers/ControladorDePedido'
import { ControladorDeUsuario } from '../controllers/usuarioControllers/ControladorDeUsuario'
import { ControladorDeCardapio } from '../controllers/cardapioControllers/ControladorDeCardapio'
import { QueryFinanceiro } from '../models/queryFinanceiro/queryFinanceiro'
import {
  componenteCardapioIpc,
  idIpc,
  itensPedidoIpc,
  novoItemIpc,
  novoUsuarioIpc,
  numeroIpc,
  numeroPositivoIpc,
  pratoIpc,
  primeiroUsuarioIpc,
  registroIpc,
  textoIpc,
  unidadeIpc
} from './validacaoIpc'
import { startServer, stopServer } from '../server/server'

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    autoHideMenuBar: true,
    title: 'Casa do Almoço',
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
  electronApp.setAppUserModelId('com.casadoalmoco.app')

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

  ipcMain.handle('itens:criar', (_, dados: unknown) =>
    ControladorDeItem.criarItem(novoItemIpc(dados))
  )

  ipcMain.handle('itens:atualizar-qtd', (_, dados: unknown) => {
    const { id, novaQtd } = registroIpc(dados)
    return ControladorDeItem.atualizarQuantidade(idIpc(id), numeroIpc(novaQtd, 'A quantidade'))
  })

  ipcMain.handle('itens:atualizar-preco', (_, dados: unknown) => {
    const { id, novoPreco } = registroIpc(dados)
    return ControladorDeItem.atualizarPreco(idIpc(id), numeroIpc(novoPreco, 'O preço'))
  })

  ipcMain.handle('itens:atualizar-unidade', (_, dados: unknown) => {
    const { id, unidade } = registroIpc(dados)
    return ControladorDeItem.atualizarUnidade(idIpc(id), unidadeIpc(unidade))
  })

  ipcMain.handle('itens:entrada', (_, dados: unknown) => {
    const { id, quantidade, usuarioId } = registroIpc(dados)
    return ControladorDeItem.registrarEntrada(
      idIpc(id), numeroPositivoIpc(quantidade, 'A quantidade'), idIpc(usuarioId, 'Identificador de usuário')
    )
  })

  ipcMain.handle('itens:saida', (_, dados: unknown) => {
    const { id, quantidade, usuarioId } = registroIpc(dados)
    return ControladorDeItem.registrarSaida(
      idIpc(id), numeroPositivoIpc(quantidade, 'A quantidade'), idIpc(usuarioId, 'Identificador de usuário')
    )
  })

  ipcMain.handle('itens:remover', (_, id: unknown) => ControladorDeItem.removerItem(idIpc(id)))
  ipcMain.handle('itens:buscar-id', (_, id: unknown) => ControladorDeItem.buscarPorId(idIpc(id)))

  ipcMain.handle('itens:notificacoes', () => {
    return ControladorDeItem.listarNotificacoes()
  })

  ipcMain.handle('itens:ultima-atualizacao', () => {
    return ControladorDeItem.obterUltimaAtualizacaoEstoque()
  })

  ipcMain.handle('itens:movimentacoes', () => {
    return ControladorDeItem.listarMovimentacoes()
  })

  ipcMain.handle('financeiro:movimentacoes', () => {
    return QueryFinanceiro.listarMovimentacoes()
  })

  ControladorDeItem.aoNotificar((notificacao, notificacoes) => {
    for (const win of BrowserWindow.getAllWindows()) {
      if (win.isDestroyed() || win.webContents.isDestroyed()) continue
      try {
        win.webContents.send('itens:notificacao', {
          notificacao,
          notificacoes
        })
      } catch (error) {
        console.warn('Não foi possível entregar a notificação de estoque à janela.', error)
      }
    }
  })

  // IPC Handlers para usuários
  ipcMain.handle('usuarios:listar', () => ControladorDeUsuario.listarUsuarios())
  ipcMain.handle('usuarios:primeiro-acesso', () => ControladorDeUsuario.precisaPrimeiroAcesso())
  ipcMain.handle('usuarios:criar-primeiro', (_, dados: unknown) =>
    ControladorDeUsuario.criarPrimeiroUsuario(primeiroUsuarioIpc(dados))
  )
  ipcMain.handle('usuarios:criar', (_, dados: unknown) =>
    ControladorDeUsuario.criarUsuario(novoUsuarioIpc(dados))
  )
  ipcMain.handle('usuarios:autenticar', (_, entrada: unknown) => {
    const { email, senha } = registroIpc(entrada)
    return ControladorDeUsuario.autenticar(textoIpc(email, 'O e-mail'), textoIpc(senha, 'A senha'))
  })
  ipcMain.handle('usuarios:atualizar-credenciais', (_, entrada: unknown) => {
    const { id, dados } = registroIpc(entrada)
    const { email, senha } = registroIpc(dados)
    return ControladorDeUsuario.atualizarCredenciais(idIpc(id), {
      email: email === undefined ? undefined : textoIpc(email, 'O e-mail'),
      senha: senha === undefined ? undefined : textoIpc(senha, 'A senha')
    })
  })
  ipcMain.handle('usuarios:remover', (_, id: unknown) => ControladorDeUsuario.removerUsuario(idIpc(id)))

  ipcMain.handle('pedidos:listar-abertos', () => ControladorDePedido.listarAbertos())
  ipcMain.handle('pedidos:listar-fechados', () => ControladorDePedido.listarFechados())
  ipcMain.handle('pedidos:buscar-id', (_, id: unknown) => ControladorDePedido.buscarPorId(idIpc(id)))
  ipcMain.handle('pedidos:buscar-aberto-mesa', (_, mesa: unknown) =>
    ControladorDePedido.buscarAbertoPorMesa(idIpc(mesa, 'Número da mesa'))
  )
  ipcMain.handle('pedidos:criar', (_, entrada: unknown) => {
    const { mesa, itens, atendenteId } = registroIpc(entrada)
    return ControladorDePedido.criarPedido(
      idIpc(mesa, 'Número da mesa'), itensPedidoIpc(itens),
      idIpc(atendenteId, 'Identificador de usuário')
    )
  })
  ipcMain.handle('pedidos:atualizar', (_, entrada: unknown) => {
    const { idPedido, itens } = registroIpc(entrada)
    return ControladorDePedido.atualizarPedido(idIpc(idPedido), itensPedidoIpc(itens))
  })
  ipcMain.handle('pedidos:fechar', (_, entrada: unknown) => {
    const { idPedido, responsavelFechamento } = registroIpc(entrada)
    const fechamento = ControladorDePedido.fecharPedido(
      idIpc(idPedido),
      typeof responsavelFechamento === 'number'
        ? idIpc(responsavelFechamento, 'Identificador do responsável')
        : textoIpc(responsavelFechamento, 'O responsável')
    )
    if (fechamento.itensEmAlerta.length === 0) ControladorDeItem.emitirNotificacao(null)
    for (const item of fechamento.itensEmAlerta) ControladorDeItem.notificacao(item)
    return fechamento
  })

  ipcMain.handle('cardapio:listar', () => ControladorDeCardapio.listarPratos())
  ipcMain.handle('cardapio:criar', (_, entrada: unknown) => {
    const { dados, usuarioId } = registroIpc(entrada)
    return ControladorDeCardapio.criarPrato(pratoIpc(dados), idIpc(usuarioId, 'Identificador de usuário'))
  })
  ipcMain.handle('cardapio:atualizar', (_, entrada: unknown) => {
    const { id, dados, usuarioId } = registroIpc(entrada)
    return ControladorDeCardapio.atualizarPrato(
      idIpc(id),
      pratoIpc(dados),
      idIpc(usuarioId, 'Identificador de usuário')
    )
  })
  ipcMain.handle('cardapio:remover', (_, id: unknown) => ControladorDeCardapio.removerPrato(idIpc(id)))
  ipcMain.handle('cardapio:componentes-listar', () => ControladorDeCardapio.listarComponentesCadastrados())
  ipcMain.handle('cardapio:componentes-criar', (_, dados: unknown) =>
    ControladorDeCardapio.criarComponenteCadastrado(componenteCardapioIpc(dados))
  )
  ipcMain.handle('cardapio:componentes-atualizar', (_, entrada: unknown) => {
    const { id, dados } = registroIpc(entrada)
    return ControladorDeCardapio.atualizarComponenteCadastrado(
      idIpc(id),
      componenteCardapioIpc(dados)
    )
  })
  ipcMain.handle('cardapio:componentes-remover', (_, id: unknown) =>
    ControladorDeCardapio.removerComponenteCadastrado(idIpc(id))
  )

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
