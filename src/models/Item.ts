export interface Item {
  id: number
  nome: string
  preco: number
  categoria: string
  qtdAtual: number
  qtdMinima: number
}

export type NovoItem = Omit<Item, 'id'>

export interface ResultadoCadastro {
  ok: boolean
  erro?: string
  item?: Item
}