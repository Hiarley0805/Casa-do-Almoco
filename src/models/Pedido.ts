


export interface PedidoModel {
  id?: number
  mesa: number
  status: 'aberto' | 'fechado'
  itens: ItensDoPedido[]
  valor: number
  criadoEm: Date
  fechadoEm: Date | null
  fechadoPor: number | null //id_user
}

export interface ItensDoPedido {
  pratoId: number
  nome: string
  precoUnitario: number
  quantidade: number
  subTotal: number
}