import { getDatabase } from '../../main/database'
import { ItemModel, NovoItemDTO } from '../Item'
import { normalizarNomeCardapio } from '../Prato'
import {
  arredondarQtd,
  unidadeAceitaDecimal,
  unidadeLegada,
  unidadesCompativeis,
  validarPrecisaoQtd,
  type UnidadeEstoque
} from '../Unidade'

export interface ItemDbRow {
  id: number
  nome: string
  categoria: string
  unidade: UnidadeEstoque
  preco: number
  qtd_atual: number
  qtd_minima: number
  criado_em: string
  atualizado_em: string
}

export function mapRowToItem(row: ItemDbRow | undefined | null): ItemModel | null {
  if (!row) return null
  return {
    id: row.id,
    nome: row.nome,
    categoria: row.categoria,
    unidade: row.unidade,
    tipo: row.categoria, // alias de compatibilidade com versões antigas
    preco: Number(row.preco),
    qtdAtual: Number(row.qtd_atual),
    qtd: Number(row.qtd_atual), // alias de compatibilidade
    qtdMinima: Number(row.qtd_minima),
    criadoEm: row.criado_em,
    atualizadoEm: row.atualizado_em
  }
}

function tabelaExiste(db: ReturnType<typeof getDatabase>, nome: string): boolean {
  return !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = ?").get(nome)
}

function unidadesDosComponentes(item: ItemModel): string[] {
  const componentes = getDatabase().prepare(
    'SELECT item_id, nome, unidade FROM cardapio_componentes WHERE item_id = ? OR item_id IS NULL'
  ).all(item.id) as { item_id: number | null; nome: string; unidade: string }[]
  const nome = normalizarNomeCardapio(item.nome)
  const unidades = componentes
    .filter((componente) => componente.item_id !== null || normalizarNomeCardapio(componente.nome) === nome)
    .map((componente) => componente.unidade)
  if (tabelaExiste(getDatabase(), 'cardapio_componente_ingredientes')) {
    const ingredientes = getDatabase()
      .prepare('SELECT unidade FROM cardapio_componente_ingredientes WHERE item_id = ?')
      .all(item.id) as { unidade: string }[]
    unidades.push(...ingredientes.map((i) => i.unidade))
  }
  return unidades
}

function salvarQuantidade(id: number, novaQtd: number): ItemModel | null {
  const db = getDatabase()
  const resultado = db.prepare('UPDATE itens SET qtd_atual = ? WHERE id = ?').run(novaQtd, id)
  return resultado.changes === 1 ? QueryItem.buscarPorId(id) : null
}

export const QueryItem = {
  listarItens(): ItemModel[] {
    const db = getDatabase()
    const rows = db.prepare('SELECT * FROM itens ORDER BY id DESC').all() as ItemDbRow[]
    return rows.map((r) => mapRowToItem(r)!)
  },

  buscarUltimaAtualizacao(): string | null {
    const db = getDatabase()
    const row = db
      .prepare('SELECT MAX(atualizado_em) AS ultima_atualizacao FROM itens')
      .get() as { ultima_atualizacao: string | null } | undefined
    return row?.ultima_atualizacao ?? null
  },

  buscarPorId(id: number): ItemModel | null {
    const db = getDatabase()
    const row = db.prepare('SELECT * FROM itens WHERE id = ?').get(id) as ItemDbRow | undefined
    return mapRowToItem(row)
  },

  buscarPorNome(nome: string): ItemModel | null {
    const db = getDatabase()
    const row = db
      .prepare('SELECT * FROM itens WHERE LOWER(TRIM(nome)) = LOWER(TRIM(?))')
      .get(nome) as ItemDbRow | undefined
    return mapRowToItem(row)
  },

  buscarPorNomeECategoria(nome: string, categoria: string): ItemModel | null {
    const db = getDatabase()
    const row = db
      .prepare(
        'SELECT * FROM itens WHERE LOWER(TRIM(nome)) = LOWER(TRIM(?)) AND LOWER(TRIM(categoria)) = LOWER(TRIM(?))'
      )
      .get(nome, categoria) as ItemDbRow | undefined
    return mapRowToItem(row)
  },

  jaExiste(
    nomeOuItem: string | { nome: string; categoria?: string; tipo?: string },
    categoria?: string
  ): boolean {
    const db = getDatabase()
    let nome: string
    let cat: string | undefined = categoria

    if (typeof nomeOuItem === 'object' && nomeOuItem !== null) {
      nome = nomeOuItem.nome
      cat = cat || nomeOuItem.categoria || nomeOuItem.tipo
    } else {
      nome = String(nomeOuItem)
    }

    if (cat) {
      const row = db
        .prepare(
          'SELECT id FROM itens WHERE LOWER(TRIM(nome)) = LOWER(TRIM(?)) AND LOWER(TRIM(categoria)) = LOWER(TRIM(?))'
        )
        .get(nome, cat)
      return !!row
    }

    const row = db
      .prepare('SELECT id FROM itens WHERE LOWER(TRIM(nome)) = LOWER(TRIM(?))')
      .get(nome)
    return !!row
  },

  getItem(item: { nome: string; tipo?: string; categoria?: string }): ItemModel | null {
    const cat = item.categoria || item.tipo
    if (cat) {
      return this.buscarPorNomeECategoria(item.nome, cat)
    }
    return this.buscarPorNome(item.nome)
  },

  inserirItem(dados: NovoItemDTO): ItemModel | null {
    const { nome, categoria, unidade = unidadeLegada(categoria.trim()), preco, qtdMinima, qtdAtual = 0 } = dados
    const db = getDatabase()
    const stmt = db.prepare(`
      INSERT INTO itens (nome, categoria, unidade, preco, qtd_atual, qtd_minima)
      VALUES (?, ?, ?, ?, ?, ?)
    `)

    const result = stmt.run(nome.trim(), categoria.trim(), unidade, preco || 0, qtdAtual || 0, qtdMinima)
    return this.buscarPorId(Number(result.lastInsertRowid))
  },

  atualizarQuantidade(id: number, novaQtd: number): ItemModel | null {
    return getDatabase().transaction(() => {
      const item = this.buscarPorId(id)
      if (!item) return null
      validarPrecisaoQtd(novaQtd, item.unidade)
      return salvarQuantidade(id, arredondarQtd(novaQtd))
    }).immediate()
  },

  movimentarQuantidade(id: number, variacao: number): ItemModel | null {
    return getDatabase().transaction(() => {
      const item = this.buscarPorId(id)
      if (!item) return null
      validarPrecisaoQtd(variacao, item.unidade)
      const movimento = Math.sign(variacao) * arredondarQtd(Math.abs(variacao))
      const total = arredondarQtd(item.qtdAtual + movimento)
      if (!Number.isFinite(total)) throw new Error('A quantidade total do item é muito grande.')
      if (total < 0) throw new Error('Quantidade insuficiente em estoque.')
      return salvarQuantidade(id, total)
    }).immediate()
  },

  atualizarPreco(id: number, novoPreco: number): ItemModel | null {
    const db = getDatabase()
    db.prepare('UPDATE itens SET preco = ? WHERE id = ?').run(novoPreco, id)
    return this.buscarPorId(id)
  },

  atualizarUnidade(id: number, unidade: UnidadeEstoque): ItemModel | null {
    const db = getDatabase()
    return db.transaction(() => {
      const item = this.buscarPorId(id)
      if (!item || item.unidade === unidade) return item
      if (!unidadeAceitaDecimal(unidade) && ![item.qtdAtual, item.qtdMinima].every(Number.isInteger)) {
        throw new Error('A unidade escolhida exige quantidades de estoque inteiras.')
      }
      if (db.prepare('SELECT 1 FROM item_pedido WHERE item_estoque_id = ? LIMIT 1').get(id)) {
        throw new Error('Não é possível alterar a unidade de um item avulso vinculado a pedidos ou ao histórico.')
      }
      const compativeis: readonly string[] = unidadesCompativeis(unidade)
      if (unidadesDosComponentes(item).some((medida) => !compativeis.includes(medida))) {
        throw new Error('Não é possível alterar a unidade. Há componentes no cardápio com medidas incompatíveis.')
      }
      if (tabelaExiste(db, 'item_pedido_adicional')) {
        const adicionaisVinculados = db
          .prepare('SELECT unidade FROM item_pedido_adicional WHERE item_estoque_id = ?')
          .all(id) as { unidade: string | null }[]
        if (adicionaisVinculados.some((adicional) => !adicional.unidade || !compativeis.includes(adicional.unidade))) {
          throw new Error('Não é possível alterar a unidade. Há adicionais em pedidos com medidas incompatíveis.')
        }
      }

      db.prepare('UPDATE itens SET unidade = ? WHERE id = ?').run(unidade, id)
      return this.buscarPorId(id)
    }).immediate()
  },

  removerItem(id: number): boolean {
    const db = getDatabase()
    return db.transaction(() => {
      const item = this.buscarPorId(id)
      if (!item) return false
      if (unidadesDosComponentes(item).length > 0) {
        throw new Error('Não é possível remover o item, pois está em uso no cardápio.')
      }
      if (
        db.prepare('SELECT 1 FROM item_pedido WHERE item_estoque_id = ? LIMIT 1').get(id) ||
        (tabelaExiste(db, 'item_pedido_adicional') &&
          db.prepare('SELECT 1 FROM item_pedido_adicional WHERE item_estoque_id = ? LIMIT 1').get(id))
      ) {
        throw new Error('Não é possível remover o item, pois está em uso em um pedido ou no histórico.')
      }
      if (item.qtdAtual > 0) {
        throw new Error(
          'Não é possível remover um item com estoque. Registre a saída de toda a quantidade antes de remover.'
        )
      }
      return db.prepare('DELETE FROM itens WHERE id = ?').run(id).changes > 0
    }).immediate()
  }
}

export const queryItem = QueryItem
export default QueryItem
