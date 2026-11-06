import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type { PratoData, NovoPratoInput } from './index.d'

// Custom APIs for renderer
const api = {
  listarPratos: (): Promise<PratoData[]> => ipcRenderer.invoke('cardapio:listar'),
  criarPrato: (dados: NovoPratoInput, usuarioId: number): Promise<PratoData> =>
    ipcRenderer.invoke('cardapio:criar', { dados, usuarioId }),
  atualizarPrato: (id: number, dados: NovoPratoInput, usuarioId: number): Promise<PratoData> =>
    ipcRenderer.invoke('cardapio:atualizar', { id, dados, usuarioId }),
  removerPrato: (id: number): Promise<boolean> => ipcRenderer.invoke('cardapio:remover', id),

  listarItens: () => ipcRenderer.invoke('itens:listar'),
  criarItem: (dados: unknown) => ipcRenderer.invoke('itens:criar', dados),
  atualizarQuantidade: (id: number, novaQtd: number) =>
    ipcRenderer.invoke('itens:atualizar-qtd', { id, novaQtd }),
  removerItem: (id: number) => ipcRenderer.invoke('itens:remover', id),
  buscarItemPorId: (id: number) => ipcRenderer.invoke('itens:buscar-id', id),
  registrarEntrada: (id: number, quantidade: number) =>
    ipcRenderer.invoke('itens:entrada', { id, quantidade }),
  registrarSaida: (id: number, quantidade: number) =>
    ipcRenderer.invoke('itens:saida', { id, quantidade }),
  listarNotificacoes: () => ipcRenderer.invoke('itens:notificacoes'),
  onNotificacaoItem: (callback: (dados: unknown) => void) => {
    const listener = (_event: unknown, dados: unknown): void => callback(dados)
    ipcRenderer.on('itens:notificacao', listener)
    return () => {
      ipcRenderer.removeListener('itens:notificacao', listener)
    }
  },
  listarUsuarios: () => ipcRenderer.invoke('usuarios:listar'),
  precisaPrimeiroAcesso: () => ipcRenderer.invoke('usuarios:primeiro-acesso'),
  criarPrimeiroUsuario: (dados: unknown) => ipcRenderer.invoke('usuarios:criar-primeiro', dados),
  criarUsuario: (dados: unknown) => ipcRenderer.invoke('usuarios:criar', dados),
  autenticarUsuario: (email: string, senha: string) =>
    ipcRenderer.invoke('usuarios:autenticar', { email, senha }),
  atualizarCredenciais: (id: number, dados: unknown) =>
    ipcRenderer.invoke('usuarios:atualizar-credenciais', { id, dados })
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
