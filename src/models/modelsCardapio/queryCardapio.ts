import { getDatabase } from '../../main/database'
import {
  normalizarNomeCardapio,
  type AtorAuditoria,
  type ComponenteCadastradoModel,
  type ComponentePratoModel,
  type PratoModel,
  type PratoPersistir
} from '../Prato'
import { QueryItem } from '../queryItems/queryItem'

interface PratoRow {
  id: number
  nome: string
  nome_normalizado: string | null
  preco: number
  criado_por: number | null
  criado_por_nome: string
  atualizado_por: number | null
  atualizado_por_nome: string | null
  criado_em: string | null
  atualizado_em: string | null
}

interface ComponenteCadastradoRow {
  id: number
  nome: string
  valor: number
  criado_em: string | null
}

interface ComponenteRow {
  id: number
  prato_id: number
  item_id?: number | null
  nome: string
  quantidade: number
  unidade: string
  preco: number
}

/** SQLite devolve 'YYYY-MM-DD HH:MM:SS' (UTC, sem fuso). Converte para ISO UTC. */
function paraIsoUtc(valor: string | null): string {
  if (!valor) return ''
  if (valor.includes('T')) return valor.endsWith('Z') ? valor : `${valor}Z`
  return `${valor.replace(' ', 'T')}Z`
}

function mapearComponente(row: ComponenteRow): ComponentePratoModel {
  return {
    id: row.id,
    nome: row.nome,
    quantidade: row.quantidade,
    unidade: row.unidade,
    preco: row.preco,
    itemId: row.item_id ?? undefined
  }
}

function mapearComponenteCadastrado(row: ComponenteCadastradoRow): ComponenteCadastradoModel {
  return { id: row.id, nome: row.nome, valor: row.valor, criadoEm: paraIsoUtc(row.criado_em) }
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
  buscarInsumo(componente: ComponentePratoModel) {
    if (componente.itemId !== undefined) return QueryItem.buscarPorId(componente.itemId)

    const nome = normalizarNomeCardapio(componente.nome)
    const candidatos = QueryItem.listarItens().filter(
      (item) => normalizarNomeCardapio(item.nome) === nome
    )
    return candidatos.length === 1 ? candidatos[0] : null
  },

  componentesParaBaixa(prato: PratoModel): { id: number; nome: string; quantidade: number }[] {
    return prato.componentes.map((componente) => {
      const insumo = QueryCardapio.buscarInsumo(componente)
      if (!insumo) {
        throw new Error(
          `O componente "${componente.nome}" de "${prato.nome}" precisa corresponder a um único item de estoque.`
        )
      }
      const estoqueEmKg = insumo.categoria === 'Carnes' || insumo.categoria === 'Vegetais'
      const { quantidade, unidade } = componente
      const dados = { id: insumo.id, nome: insumo.nome, quantidade }
      // Componentes migrados já registravam a quantidade na unidade do estoque.
      if (componente.itemId !== undefined) return dados
      if (estoqueEmKg && unidade === 'g') return { ...dados, quantidade: quantidade / 1000 }
      if (unidade === (estoqueEmKg ? 'kg' : 'unid.')) return dados

      throw new Error(
        `A unidade "${unidade}" de "${componente.nome}" é incompatível com a unidade do estoque.`
      )
    })
  },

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
    const candidatos = db.prepare(
      `SELECT id, nome, nome_normalizado FROM cardapio_pratos
       WHERE nome_normalizado = ? OR nome_normalizado IS NULL`
    ).all(nomeNormalizado) as Pick<PratoRow, 'id' | 'nome' | 'nome_normalizado'>[]

    return candidatos.some(
      (prato) => prato.id !== ignorarId &&
        (prato.nome_normalizado ?? normalizarNomeCardapio(prato.nome)) === nomeNormalizado
    )
  },

  /** Insere prato + componentes em uma única transação. */
  inserirPrato(dados: PratoPersistir, ator: AtorAuditoria): PratoModel {
    const db = getDatabase()

    const executar = db.transaction((): number => {
      const resultado = db
        .prepare(
          `INSERT INTO cardapio_pratos
             (nome, nome_normalizado, preco, criado_por, criado_por_nome, criado_em, atualizado_em)
           VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`
        )
        .run(dados.nome, dados.nomeNormalizado, dados.preco, ator.id, ator.nome)
      const pratoId = Number(resultado.lastInsertRowid)

      const inserirComponente = db.prepare(
        `INSERT INTO cardapio_componentes
           (prato_id, item_id, nome, nome_normalizado, quantidade, unidade, preco)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      for (const c of dados.componentes) {
        inserirComponente.run(
          pratoId,
          c.itemId ?? null,
          c.nome,
          c.nomeNormalizado,
          c.quantidade,
          c.unidade,
          c.preco ?? 0
        )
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
           (prato_id, item_id, nome, nome_normalizado, quantidade, unidade, preco)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      for (const c of dados.componentes) {
        inserirComponente.run(
          id,
          c.itemId ?? null,
          c.nome,
          c.nomeNormalizado,
          c.quantidade,
          c.unidade,
          c.preco ?? 0
        )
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
  },

  listarComponentesCadastrados(): ComponenteCadastradoModel[] {
    const linhas = getDatabase()
      .prepare(
        'SELECT id, nome, valor, criado_em FROM cardapio_componentes_cadastro ORDER BY nome_normalizado ASC'
      )
      .all() as ComponenteCadastradoRow[]
    return linhas.map(mapearComponenteCadastrado)
  },

  buscarComponenteCadastradoPorId(id: number): ComponenteCadastradoModel | null {
    const linha = getDatabase()
      .prepare('SELECT id, nome, valor, criado_em FROM cardapio_componentes_cadastro WHERE id = ?')
      .get(id) as ComponenteCadastradoRow | undefined
    return linha ? mapearComponenteCadastrado(linha) : null
  },

  nomeComponenteCadastradoEmUso(nomeNormalizado: string): boolean {
    return !!getDatabase()
      .prepare('SELECT 1 FROM cardapio_componentes_cadastro WHERE nome_normalizado = ?')
      .get(nomeNormalizado)
  },

  inserirComponenteCadastrado(
    nome: string,
    nomeNormalizado: string,
    valor: number
  ): ComponenteCadastradoModel {
    const resultado = getDatabase()
      .prepare(
        'INSERT INTO cardapio_componentes_cadastro (nome, nome_normalizado, valor) VALUES (?, ?, ?)'
      )
      .run(nome, nomeNormalizado, valor)
    return QueryCardapio.buscarComponenteCadastradoPorId(
      Number(resultado.lastInsertRowid)
    ) as ComponenteCadastradoModel
  },

  removerComponenteCadastrado(id: number): boolean {
    const resultado = getDatabase()
      .prepare('DELETE FROM cardapio_componentes_cadastro WHERE id = ?')
      .run(id)
    return resultado.changes > 0
  }
}