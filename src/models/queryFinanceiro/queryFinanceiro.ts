import { getDatabase } from '../../main/database'
import { arredondarMoedaPedido } from '../Pedido'

export interface MovimentacaoFinanceiraModel {
  id: number
  pedidoId?: number | null
  itemEstoqueId?: number | null
  dataHora: string
  tipo: 'RECEITA' | 'DESPESA'
  categoria: string
  descricao?: string
  valor: number
}

interface FinanceiroRow {
  id: number
  pedido_id: number | null
  item_estoque_id?: number | null
  tipo: 'receita' | 'despesa'
  categoria?: string | null
  valor: number
  descricao: string | null
  criado_em: string | null
}

function tabelaExiste(): boolean {
  return !!getDatabase()
    .prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'financeiro'")
    .get()
}

function paraIsoUtc(valor: string | null): string {
  if (!valor) return new Date().toISOString()
  if (valor.includes('T')) return valor.endsWith('Z') ? valor : `${valor}Z`
  return `${valor.replace(' ', 'T')}Z`
}

export const QueryFinanceiro = {
  registrarReceita(pedidoId: number, valor: number, descricao: string, categoria = 'Vendas'): void {
    if (!Number.isFinite(valor) || valor <= 0) {
      throw new Error('O valor da receita deve ser maior que zero.')
    }

    getDatabase()
      .prepare(
        "INSERT INTO financeiro (pedido_id, tipo, categoria, valor, descricao) VALUES (?, 'receita', ?, ?, ?)"
      )
      .run(pedidoId, categoria, arredondarMoedaPedido(valor), descricao)
  },

  registrarDespesa(
    valor: number,
    categoria: string,
    descricao: string,
    itemEstoqueId?: number
  ): void {
    if (!tabelaExiste()) return
    const valorArredondado = arredondarMoedaPedido(valor)
    if (!Number.isFinite(valorArredondado) || valorArredondado <= 0) return

    getDatabase()
      .prepare(
        "INSERT INTO financeiro (pedido_id, item_estoque_id, tipo, categoria, valor, descricao) VALUES (NULL, ?, 'despesa', ?, ?, ?)"
      )
      .run(itemEstoqueId ?? null, categoria.trim() || 'Estoque', valorArredondado, descricao)
  },

  listarMovimentacoes(): MovimentacaoFinanceiraModel[] {
    if (!tabelaExiste()) return []
    const rows = getDatabase()
      .prepare('SELECT * FROM financeiro ORDER BY criado_em DESC, id DESC')
      .all() as FinanceiroRow[]

    return rows.map((row) => ({
      id: row.id,
      pedidoId: row.pedido_id,
      itemEstoqueId: row.item_estoque_id ?? null,
      dataHora: paraIsoUtc(row.criado_em),
      tipo: row.tipo === 'receita' ? 'RECEITA' : 'DESPESA',
      categoria: row.categoria?.trim() || (row.tipo === 'receita' ? 'Vendas' : 'Estoque'),
      descricao: row.descricao ?? undefined,
      valor: arredondarMoedaPedido(Number(row.valor))
    }))
  }
}
