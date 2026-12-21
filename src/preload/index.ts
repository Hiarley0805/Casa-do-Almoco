import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type {
  ComponenteCadastradoData,
  CustomApi,
  EventoNotificacaoItem,
  ItemPedidoEntrada,
  NovoComponenteCadastradoInput,
  PratoData,
  NovoPratoInput
} from './index.d'

// Custom APIs for renderer
const api: CustomApi = {
  listarPratos: (): Promise<PratoData[]> => ipcRenderer.invoke('cardapio:listar'),
  criarPrato: (dados: NovoPratoInput, usuarioId: number): Promise<PratoData> =>
    ipcRenderer.invoke('cardapio:criar', { dados, usuarioId }),
  atualizarPrato: (id: number, dados: NovoPratoInput, usuarioId: number): Promise<PratoData> =>
    ipcRenderer.invoke('cardapio:atualizar', { id, dados, usuarioId }),
  removerPrato: (id: number): Promise<boolean> => ipcRenderer.invoke('cardapio:remover', id),
  listarComponentesCardapio: (): Promise<ComponenteCadastradoData[]> =>
    ipcRenderer.invoke('cardapio:componentes-listar'),
  criarComponenteCardapio: (dados: NovoComponenteCadastradoInput): Promise<ComponenteCadastradoData> =>
    ipcRenderer.invoke('cardapio:componentes-criar', dados),
  atualizarComponenteCardapio: (id, dados) =>
    ipcRenderer.invoke('cardapio:componentes-atualizar', { id, dados }),
  removerComponenteCardapio: (id: number): Promise<boolean> =>
    ipcRenderer.invoke('cardapio:componentes-remover', id),

  listarItens: () => ipcRenderer.invoke('itens:listar'),
  criarItem: (dados) => ipcRenderer.invoke('itens:criar', dados),
  atualizarQuantidade: (id: number, novaQtd: number) =>
    ipcRenderer.invoke('itens:atualizar-qtd', { id, novaQtd }),
  atualizarPreco: (id: number, novoPreco: number) =>
    ipcRenderer.invoke('itens:atualizar-preco', { id, novoPreco }),
  atualizarUnidade: (id, unidade) => ipcRenderer.invoke('itens:atualizar-unidade', { id, unidade }),
  removerItem: (id: number) => ipcRenderer.invoke('itens:remover', id),
  buscarItemPorId: (id: number) => ipcRenderer.invoke('itens:buscar-id', id),
  registrarEntrada: (id: number, quantidade: number, usuarioId: number) =>
    ipcRenderer.invoke('itens:entrada', { id, quantidade, usuarioId }),
  registrarSaida: (id: number, quantidade: number, usuarioId: number) =>
    ipcRenderer.invoke('itens:saida', { id, quantidade, usuarioId }),
  listarNotificacoes: () => ipcRenderer.invoke('itens:notificacoes'),
  obterUltimaAtualizacaoEstoque: () => ipcRenderer.invoke('itens:ultima-atualizacao'),
  listarMovimentacoes: () => ipcRenderer.invoke('itens:movimentacoes'),
  listarMovimentacoesFinanceiras: () => ipcRenderer.invoke('financeiro:movimentacoes'),
  onNotificacaoItem: (callback) => {
    const listener = (_event: unknown, dados: EventoNotificacaoItem): void => callback(dados)
    ipcRenderer.on('itens:notificacao', listener)
    return () => {
      ipcRenderer.removeListener('itens:notificacao', listener)
    }
  },
  listarUsuarios: () => ipcRenderer.invoke('usuarios:listar'),
  precisaPrimeiroAcesso: () => ipcRenderer.invoke('usuarios:primeiro-acesso'),
  criarPrimeiroUsuario: (dados) => ipcRenderer.invoke('usuarios:criar-primeiro', dados),
  criarUsuario: (dados) => ipcRenderer.invoke('usuarios:criar', dados),
  autenticarUsuario: (email: string, senha: string) =>
    ipcRenderer.invoke('usuarios:autenticar', { email, senha }),
  atualizarCredenciais: (id, dados) =>
    ipcRenderer.invoke('usuarios:atualizar-credenciais', { id, dados }),
  removerUsuario: (id: number) => ipcRenderer.invoke('usuarios:remover', id),
  listarPedidosAbertos: () => ipcRenderer.invoke('pedidos:listar-abertos'),
  listarPedidosFechados: () => ipcRenderer.invoke('pedidos:listar-fechados'),
  buscarPedidoPorId: (id: number) => ipcRenderer.invoke('pedidos:buscar-id', id),
  buscarPedidoAbertoPorMesa: (mesa: number) => ipcRenderer.invoke('pedidos:buscar-aberto-mesa', mesa),
  criarPedido: (mesa: number, itens: ItemPedidoEntrada[], atendenteId: number) =>
    ipcRenderer.invoke('pedidos:criar', { mesa, itens, atendenteId }),
  atualizarPedido: (idPedido: number, itens: ItemPedidoEntrada[]) =>
    ipcRenderer.invoke('pedidos:atualizar', { idPedido, itens }),
  fecharPedido: (idPedido: number, responsavelFechamento: string | number) =>
    ipcRenderer.invoke('pedidos:fechar', { idPedido, responsavelFechamento })
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
