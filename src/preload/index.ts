import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type { Item, NovoItem, ResultadoCadastro } from '../models/Item'

// Custom APIs for renderer
const api = {
  listarItens: (): Promise<Item[]> => ipcRenderer.invoke('item:listar'),
  cadastrarItem: (dados: NovoItem): Promise<ResultadoCadastro> =>
    ipcRenderer.invoke('item:cadastrar', dados),
  atualizarQuantidade: (id: number, qtd: number): Promise<Item | null> =>
    ipcRenderer.invoke('item:atualizarQuantidade', id, qtd)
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