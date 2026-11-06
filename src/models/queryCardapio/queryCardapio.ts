import { getDatabase } from '../../main/database'
import type {
  AtorAuditoria,
  ComponentePratoModel,
  PratoModel,
  PratoPersistir
} from '../Prato'

interface PratoRow {
  id: number
  nome: string
  nome_normalizado: string
  preco: number
  criado_por: number | null
  criado_por_nome: string
  atualizado_por: number | null
  atualizado_por_nome: string | null
  criado_em: string
  atualizado_em: string
}

interface ComponenteRow {
  id: number
  prato_id: number
  nome: string
  quantidade: number
  unidade: string
  preco: number
}

/** SQLite devolve 'YYYY-MM-DD HH:MM:SS' (UTC, sem fuso). Converte para ISO UTC. */
function paraIsoUtc(valor: string): string {
  if (!valor) return valor
  if (valor.includes('T')) return valor.endsWith('Z') ? valor : `${valor}Z`
  return `${valor.replace(' ', 'T')}Z`
}

function mapearComponente(row: ComponenteRow): ComponentePratoModel {
  return {
    id: row.id,
    nome: row.nome,
    quantidade: row.quantidade,
    unidade: row.unidade,
    preco: row.preco
  }
}

function mapearPrato(row: PratoRow, componentes: ComponentePratoModel[]): PratoModel {
  return {
    id: row.id,
    nome: row.nome,
    preco: row.preco,
    componentes,
    criadoPorId: row.criado_por,
    criadoPorNome: row.criado_por_nome,
    atualizadoPorId: row.atualizado_por,
    atualizadoPorNome: row.atualizado_por_nome,
    criadoEm: paraIsoUtc(row.criado_em),
    atualizadoEm: paraIsoUtc(row.atualizado_em)
  }
}

export const QueryCardapio = {
  /** Duas consultas agrupadas em JS (evita produto cartesiano). Ordenada por nome. */
  listarPratos(): PratoModel[] {
    const db = getDatabase()
    const pratos = db
      .prepare('SELECT * FROM cardapio_pratos ORDER BY nome_normalizado ASC')
      .all() as PratoRow[]
    const componentes = db
      .prepare('SELECT * FROM cardapio_componentes ORDER BY id ASC')
      .all() as ComponenteRow[]

    const porPrato = new Map<number, ComponentePratoModel[]>()
    for (const c of componentes) {
      const lista = porPrato.get(c.prato_id) ?? []
      lista.push(mapearComponente(c))
      porPrato.set(c.prato_id, lista)
    }

    return pratos.map((p) => mapearPrato(p, porPrato.get(p.id) ?? []))
  },

  buscarPratoPorId(id: number): PratoModel | null {
    const db = getDatabase()
    const row = db.prepare('SELECT * FROM cardapio_pratos WHERE id = ?').get(id) as
      | PratoRow
      | undefined
    if (!row) return null
    const componentes = db
      .prepare('SELECT * FROM cardapio_componentes WHERE prato_id = ? ORDER BY id ASC')
      .all(id) as ComponenteRow[]
    return mapearPrato(row, componentes.map(mapearComponente))
  },

  nomeEmUso(nomeNormalizado: string, ignorarId?: number): boolean {
    const db = getDatabase()
    const row =
      ignorarId === undefined
        ? db.prepare('SELECT 1 AS x FROM cardapio_pratos WHERE nome_normalizado = ?').get(nomeNormalizado)
        : db
            .prepare('SELECT 1 AS x FROM cardapio_pratos WHERE nome_normalizado = ? AND id <> ?')
            .get(nomeNormalizado, ignorarId)
    return row !== undefined
  },

  /** Insere prato + componentes em uma única transação. */
  inserirPrato(dados: PratoPersistir, ator: AtorAuditoria): PratoModel {
    const db = getDatabase()

    const executar = db.transaction((): number => {
      const resultado = db
        .prepare(
          `INSERT INTO cardapio_pratos
             (nome, nome_normalizado, preco, criado_por, criado_por_nome)
           VALUES (?, ?, ?, ?, ?)`
        )
        .run(dados.nome, dados.nomeNormalizado, dados.preco, ator.id, ator.nome)
      const pratoId = Number(resultado.lastInsertRowid)

      const inserirComponente = db.prepare(
        `INSERT INTO cardapio_componentes
           (prato_id, nome, nome_normalizado, quantidade, unidade, preco)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      for (const c of dados.componentes) {
        inserirComponente.run(pratoId, c.nome, c.nomeNormalizado, c.quantidade, c.unidade, c.preco)
      }
      return pratoId
    })

    const id = executar()
    return QueryCardapio.buscarPratoPorId(id) as PratoModel
  },

  /** Atualiza prato e substitui todos os componentes, em uma transação. Preserva criado_por*. */
  substituirPrato(id: number, dados: PratoPersistir, ator: AtorAuditoria): PratoModel | null {
    const db = getDatabase()

    const executar = db.transaction((): boolean => {
      const resultado = db
        .prepare(
          `UPDATE cardapio_pratos
              SET nome = ?, nome_normalizado = ?, preco = ?,
                  atualizado_por = ?, atualizado_por_nome = ?
            WHERE id = ?`
        )
        .run(dados.nome, dados.nomeNormalizado, dados.preco, ator.id, ator.nome, id)
      if (resultado.changes === 0) return false

      db.prepare('DELETE FROM cardapio_componentes WHERE prato_id = ?').run(id)
      const inserirComponente = db.prepare(
        `INSERT INTO cardapio_componentes
           (prato_id, nome, nome_normalizado, quantidade, unidade, preco)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      for (const c of dados.componentes) {
        inserirComponente.run(id, c.nome, c.nomeNormalizado, c.quantidade, c.unidade, c.preco)
      }
      return true
    })

    if (!executar()) return null
    return QueryCardapio.buscarPratoPorId(id)
  },

  removerPrato(id: number): boolean {
    const db = getDatabase()
    const resultado = db.prepare('DELETE FROM cardapio_pratos WHERE id = ?').run(id)
    return resultado.changes > 0
  }
}
