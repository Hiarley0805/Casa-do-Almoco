import { ElectronAPI } from '@electron-toolkit/preload'

export interface ItemData {
  id: number
  nome: string
  categoria: string
  tipo?: string
  preco: number
  qtdAtual: number
  qtd?: number
  qtdMinima: number
  criadoEm?: string
  atualizadoEm?: string
}

export interface NovoItemInput {
  nome: string
  categoria: string
  preco: number
  qtdMinima: number
  qtdAtual?: number
}

export interface CustomApi {
  listarItens: () => Promise<ItemData[]>
  criarItem: (dados: NovoItemInput) => Promise<ItemData>
  atualizarQuantidade: (id: number, novaQtd: number) => Promise<ItemData>
  removerItem: (id: number) => Promise<boolean>
  buscarItemPorId: (id: number) => Promise<ItemData | null>
  registrarEntrada: (id: number, quantidade: number) => Promise<ItemData>
  registrarSaida: (id: number, quantidade: number) => Promise<ItemData>
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: CustomApi
  }
}
