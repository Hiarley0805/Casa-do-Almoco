import { ElectronAPI } from '@electron-toolkit/preload'

declare global {
  // Tipos usados pela tela (espelham src/models/Item.ts)
  interface ItemEstoque {
    id: number
    nome: string
    preco: number
    categoria: string
    qtdAtual: number
    qtdMinima: number
  }

  interface Window {
    electron: ElectronAPI
    api: {
      listarItens: () => Promise<ItemEstoque[]>
      cadastrarItem: (
        dados: Omit<ItemEstoque, 'id'>
      ) => Promise<{ ok: boolean; erro?: string; item?: ItemEstoque }>
      atualizarQuantidade: (id: number, qtd: number) => Promise<ItemEstoque | null>
    }
  }
}