import { ErroEstoque } from '../../Item'
import type { ItensDoPedido } from '../../Pedido'
import { arredondarQtd } from '../../Unidade'
import { QueryItem } from '../../queryItems/queryItem'
import { QueryHistoricoEstoque } from '../../queryItems/queryHistoricoEstoque'
import { validarEstoqueDoPedido } from './consultaEstoquePedido'

/** Executada dentro da transação de fechamento, junto ao status e à receita. */
export function baixarEstoqueDoPedido(
  itens: ItensDoPedido[], responsavel: string, userId?: number
): void {
  const consumo = validarEstoqueDoPedido({ itens })
  for (const [id, info] of consumo) {
    const insumo = QueryItem.buscarPorId(id)
    if (!insumo) throw new ErroEstoque(`Insumo #${id} não encontrado no estoque.`)
    const atualizado = QueryItem.atualizarQuantidade(id, arredondarQtd(insumo.qtdAtual - info.necessario))
    if (!atualizado) throw new Error(`Não foi possível atualizar o estoque do insumo #${id}.`)
    QueryHistoricoEstoque.registrar({
      itemId: id, itemNome: insumo.nome, tipo: 'SAIDA', quantidade: info.necessario,
      unidade: insumo.unidade, responsavel, userId
    })
  }
}
