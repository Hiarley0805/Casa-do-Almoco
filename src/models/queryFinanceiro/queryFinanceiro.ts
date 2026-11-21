import { getDatabase } from '../../main/database'

export const QueryFinanceiro = {
  registrarReceita(pedidoId: number, valor: number, descricao: string): void {
    if (!Number.isFinite(valor) || valor <= 0) {
      throw new Error('O valor da receita deve ser maior que zero.')
    }

    getDatabase()
      .prepare("INSERT INTO financeiro (pedido_id, tipo, valor, descricao) VALUES (?, 'receita', ?, ?)")
      .run(pedidoId, valor, descricao)
  }
}
