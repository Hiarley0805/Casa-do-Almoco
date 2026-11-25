import type { ItemPedido } from '../views/Pedidos'

export type NovoItemFormulario = Pick<ItemPedido, 'pratoId' | 'itemId' | 'tipo' | 'nome' | 'precoUnitario'> & {
  quantidade: string
}

export type ItemFormulario = NovoItemFormulario & {
  identificador: string
  subtotal?: number
}

export function incluirItemFormulario(
  itens: ItemFormulario[],
  novo: ItemFormulario
): ItemFormulario[] {
  const existente = itens.find((item) => {
    if (novo.pratoId !== null) {
      return item.pratoId !== null && String(item.pratoId) === String(novo.pratoId)
    }
    return (
      item.pratoId === null && item.itemId === novo.itemId && item.nome === novo.nome && item.precoUnitario === novo.precoUnitario
    )
  })
  if (!existente) return [...itens, novo]

  const quantidade = Number(existente.quantidade) + Number(novo.quantidade)
  const ajustada = String(Math.round(quantidade * 1000) / 1000)
  return itens.map((item) => (item === existente ? { ...item, quantidade: ajustada } : item))
}
