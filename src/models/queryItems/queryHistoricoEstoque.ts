import { getDatabase } from '../../main/database'
import { arredondarQtd, unidadeEstoqueValida, type UnidadeEstoque } from '../Unidade'

export type TipoMovimentacaoEstoque = 'ENTRADA' | 'SAIDA'

export interface MovimentacaoEstoqueModel {
  id: number
  itemId: number
  itemNome: string
  tipo: TipoMovimentacaoEstoque
  quantidade: number
  unidade: UnidadeEstoque
  dataHora: string
  responsavel: string
  userId?: number | null
}

export interface NovaMovimentacaoEstoqueInput {
  itemId: number
  itemNome: string
  tipo: TipoMovimentacaoEstoque
  quantidade: number
  unidade: UnidadeEstoque
  responsavel?: string
  userId?: number | null
}

interface HistoricoEstoqueRow {
  id: number
  item_estoque_id: number
  item_nome: string
  user_id: number | null
  tipo: TipoMovimentacaoEstoque
  quantidade: number
  unidade: string
  responsavel: string
  data_hora: string | null
}

function tabelaExiste(): boolean {
  return !!getDatabase()
    .prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'historico_item_estoque'")
    .get()
}

function paraIsoUtc(valor: string | null): string {
  if (!valor) return new Date().toISOString()
  if (valor.includes('T')) return valor.endsWith('Z') ? valor : `${valor}Z`
  return `${valor.replace(' ', 'T')}Z`
}

function mapearRow(row: HistoricoEstoqueRow): MovimentacaoEstoqueModel {
  return {
    id: row.id,
    itemId: row.item_estoque_id,
    itemNome: row.item_nome,
    tipo: row.tipo,
    quantidade: Number(row.quantidade),
    unidade: unidadeEstoqueValida(row.unidade) ? row.unidade : 'unid.',
    dataHora: paraIsoUtc(row.data_hora),
    responsavel: row.responsavel || 'Sistema',
    userId: row.user_id
  }
}

export const QueryHistoricoEstoque = {
  registrar(dados: NovaMovimentacaoEstoqueInput): void {
    if (!tabelaExiste())
      throw new Error('Não foi possível registrar a movimentação: tabela de histórico ausente.')
    const qtd = arredondarQtd(dados.quantidade)
    if (!Number.isFinite(qtd) || qtd <= 0) return

    getDatabase()
      .prepare(
        `INSERT INTO historico_item_estoque
           (item_estoque_id, item_nome, user_id, tipo, quantidade, unidade, responsavel, data_hora)
         VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`
      )
      .run(
        dados.itemId,
        dados.itemNome,
        dados.userId ?? null,
        dados.tipo,
        qtd,
        dados.unidade,
        dados.responsavel?.trim() || 'Sistema'
      )
  },

  listarMovimentacoes(): MovimentacaoEstoqueModel[] {
    if (!tabelaExiste()) return []
    const rows = getDatabase()
      .prepare('SELECT * FROM historico_item_estoque ORDER BY data_hora DESC, id DESC')
      .all() as HistoricoEstoqueRow[]
    return rows.map(mapearRow)
  }
}

export default QueryHistoricoEstoque
