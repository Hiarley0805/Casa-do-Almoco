import { resolverReceitaComponente } from './receitaComponente'
import { getDatabase } from '../../main/database'
import { ErroEstoque } from '../Item'
import { arredondarMoedaPedido } from '../Pedido'
import { converterQuantidade, type UnidadeEstoque } from '../Unidade'
import {
  normalizarNomeCardapio,
  type AtorAuditoria,
  type ComponenteCadastradoModel,
  type ComponentePratoModel,
  type IngredienteComponenteInput,
  type IngredienteComponenteModel,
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

interface ComponenteRow {
  id: number
  prato_id: number
  componente_cadastro_id?: number | null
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
    itemId: row.item_id ?? undefined,
    componenteCadastradoId: row.componente_cadastro_id ?? undefined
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

function inserirComponentes(
  pratoId: number,
  componentes: PratoPersistir['componentes'],
  precosLegados?: ReadonlyMap<string, number>
): number {
  const inserir = getDatabase().prepare(
    `INSERT INTO cardapio_componentes
       (prato_id, item_id, componente_cadastro_id, nome, nome_normalizado, quantidade, unidade, preco)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
  let custoTotal = 0
  for (const componente of componentes) {
    const { itemId, componenteCadastradoId, nome, nomeNormalizado, quantidade, unidade, preco } =
      componente
    let custo = preco ?? precosLegados?.get(nomeNormalizado) ?? 0
    let quantidadeCusto = quantidade
    if (componenteCadastradoId !== undefined) {
      if (itemId !== undefined)
        throw new Error('Selecione um ingrediente ou um componente, não ambos.')
      const receita = resolverReceitaComponente(componenteCadastradoId)
      if (unidade !== 'unid.') throw new Error('Informe o componente em porções (unid.).')
      custo = receita.custo
    } else if (itemId !== undefined) {
      const insumo = QueryItem.buscarPorId(itemId)
      if (!insumo) throw new Error(`O ingrediente "${nome}" não foi encontrado no estoque.`)
      quantidadeCusto = quantidadeEmEstoque(componente, insumo.unidade)
      custo = insumo.preco
    }
    // Sem estoque, o preço registrado se refere à própria unidade do componente.
    custoTotal += quantidadeCusto * custo
    inserir.run(
      pratoId,
      itemId ?? null,
      componenteCadastradoId ?? null,
      nome,
      nomeNormalizado,
      quantidade,
      unidade,
      custo
    )
  }
  return arredondarMoedaPedido(custoTotal)
}

function validarPrecoDeVenda(preco: number, custoTotal: number): void {
  if (!Number.isFinite(custoTotal)) throw new Error('O custo total da composição é inválido.')
  if (Math.round(preco * 100) < Math.round(custoTotal * 100)) {
    const minimo = custoTotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
    throw new Error(
      `O preço de venda deve ser maior ou igual ao custo total da composição (${minimo}).`
    )
  }
}

export function quantidadeEmEstoque(
  componente: Pick<ComponentePratoModel, 'quantidade' | 'unidade' | 'nome'>,
  unidadeEstoque: UnidadeEstoque
): number {
  const quantidade = converterQuantidade(componente.quantidade, componente.unidade, unidadeEstoque)
  if (quantidade === null) {
    throw new ErroEstoque(
      `A unidade "${componente.unidade}" de "${componente.nome}" é incompatível com a unidade do estoque ("${unidadeEstoque}").`
    )
  }
  return quantidade
}

interface ComponenteCadastradoRow {
  id: number
  nome: string
  nome_normalizado: string
  valor: number
  criado_em: string | null
}

function mapearComponenteCadastrado(row: ComponenteCadastradoRow): ComponenteCadastradoModel {
  const ingredientes = getDatabase()
    .prepare(
      `SELECT r.item_id AS itemId, i.nome, r.quantidade, r.unidade
    FROM cardapio_componente_ingredientes r JOIN itens i ON i.id = r.item_id
    WHERE r.componente_id = ? ORDER BY r.id`
    )
    .all(row.id) as IngredienteComponenteModel[]
  return {
    id: row.id,
    nome: row.nome,
    valor: Number(row.valor),
    criadoEm: paraIsoUtc(row.criado_em),
    ingredientes,
    receitaConfigurada: ingredientes.length > 0,
    custo: ingredientes.length ? resolverReceitaComponente(row.id).custo : 0
  }
}

function salvarIngredientes(id: number, ingredientes: IngredienteComponenteInput[]): void {
  const inserir = getDatabase().prepare(
    'INSERT INTO cardapio_componente_ingredientes (componente_id, item_id, quantidade, unidade) VALUES (?, ?, ?, ?)'
  )
  for (const ingrediente of ingredientes)
    inserir.run(id, ingrediente.itemId, ingrediente.quantidade, ingrediente.unidade)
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

  ehComponenteCadastrado(nome: string): boolean {
    const db = getDatabase()
    const tabelaExiste = !!db
      .prepare(
        "SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'cardapio_componentes_cadastro'"
      )
      .get()
    if (!tabelaExiste) return false
    return QueryCardapio.nomeComponenteCadastradoEmUso(normalizarNomeCardapio(nome))
  },

  componentesParaBaixa(prato: PratoModel): { id: number; nome: string; quantidade: number }[] {
    const baixas: { id: number; nome: string; quantidade: number }[] = []
    for (const componente of prato.componentes) {
      if (componente.componenteCadastradoId !== undefined) {
        for (const consumo of resolverReceitaComponente(
          componente.componenteCadastradoId,
          componente.quantidade
        ).consumos) {
          baixas.push({ id: consumo.itemId, nome: consumo.nome, quantidade: consumo.quantidade })
        }
        continue
      }
      const insumo = QueryCardapio.buscarInsumo(componente)
      if (!insumo) {
        if (
          componente.itemId === undefined &&
          QueryCardapio.ehComponenteCadastrado(componente.nome)
        ) {
          const nomeNorm = normalizarNomeCardapio(componente.nome)
          const candidatos = QueryItem.listarItens().filter(
            (item) => normalizarNomeCardapio(item.nome) === nomeNorm
          )
          if (candidatos.length === 0)
            throw new ErroEstoque(
              `Configure e selecione novamente o componente "${componente.nome}" por seu cadastro antes de fechar o pedido.`
            )
        }
        throw new ErroEstoque(
          `O componente "${componente.nome}" de "${prato.nome}" precisa corresponder a um único item de estoque.`
        )
      }
      baixas.push({
        id: insumo.id,
        nome: insumo.nome,
        quantidade: quantidadeEmEstoque(componente, insumo.unidade)
      })
    }
    return baixas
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
      PratoRow | undefined
    if (!row) return null
    const componentes = db
      .prepare('SELECT * FROM cardapio_componentes WHERE prato_id = ? ORDER BY id ASC')
      .all(id) as ComponenteRow[]
    return mapearPrato(row, componentes.map(mapearComponente))
  },

  nomeEmUso(nomeNormalizado: string, ignorarId?: number): boolean {
    const db = getDatabase()
    const candidatos = db
      .prepare(
        `SELECT id, nome, nome_normalizado FROM cardapio_pratos
       WHERE nome_normalizado = ? OR nome_normalizado IS NULL`
      )
      .all(nomeNormalizado) as Pick<PratoRow, 'id' | 'nome' | 'nome_normalizado'>[]

    return candidatos.some(
      (prato) =>
        prato.id !== ignorarId &&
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

      validarPrecoDeVenda(dados.preco, inserirComponentes(pratoId, dados.componentes))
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

      const legados = db
        .prepare(
          'SELECT nome, preco FROM cardapio_componentes WHERE prato_id = ? AND item_id IS NULL'
        )
        .all(id) as Pick<ComponenteRow, 'nome' | 'preco'>[]
      const precosLegados = new Map(
        legados.map(({ nome, preco }) => [normalizarNomeCardapio(nome), preco])
      )
      db.prepare('DELETE FROM cardapio_componentes WHERE prato_id = ?').run(id)
      validarPrecoDeVenda(dados.preco, inserirComponentes(id, dados.componentes, precosLegados))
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
    const db = getDatabase()
    const rows = db
      .prepare('SELECT * FROM cardapio_componentes_cadastro ORDER BY nome_normalizado ASC')
      .all() as ComponenteCadastradoRow[]
    return rows.map(mapearComponenteCadastrado)
  },

  buscarComponenteCadastradoPorId(id: number): ComponenteCadastradoModel | null {
    const db = getDatabase()
    const row = db.prepare('SELECT * FROM cardapio_componentes_cadastro WHERE id = ?').get(id) as
      ComponenteCadastradoRow | undefined
    return row ? mapearComponenteCadastrado(row) : null
  },

  nomeComponenteCadastradoEmUso(nomeNormalizado: string): boolean {
    const db = getDatabase()
    const row = db
      .prepare('SELECT id FROM cardapio_componentes_cadastro WHERE nome_normalizado = ?')
      .get(nomeNormalizado)
    return !!row
  },

  inserirComponenteCadastrado(
    nome: string,
    nomeNormalizado: string,
    valor: number,
    ingredientes: IngredienteComponenteInput[]
  ): ComponenteCadastradoModel {
    const db = getDatabase()
    return db
      .transaction(() => {
        const resultado = db
          .prepare(
            `INSERT INTO cardapio_componentes_cadastro (nome, nome_normalizado, valor, criado_em)
        VALUES (?, ?, ?, CURRENT_TIMESTAMP)`
          )
          .run(nome, nomeNormalizado, valor)
        const id = Number(resultado.lastInsertRowid)
        salvarIngredientes(id, ingredientes)
        return QueryCardapio.buscarComponenteCadastradoPorId(id)!
      })
      .immediate()
  },

  atualizarComponenteCadastrado(
    id: number,
    nome: string,
    nomeNormalizado: string,
    valor: number,
    ingredientes: IngredienteComponenteInput[]
  ): ComponenteCadastradoModel {
    const db = getDatabase()
    return db
      .transaction(() => {
        const resultado = db
          .prepare(
            'UPDATE cardapio_componentes_cadastro SET nome = ?, nome_normalizado = ?, valor = ? WHERE id = ?'
          )
          .run(nome, nomeNormalizado, valor, id)
        if (!resultado.changes) throw new Error('Componente não encontrado.')
        db.prepare('DELETE FROM cardapio_componente_ingredientes WHERE componente_id = ?').run(id)
        salvarIngredientes(id, ingredientes)
        return QueryCardapio.buscarComponenteCadastradoPorId(id)!
      })
      .immediate()
  },

  removerComponenteCadastrado(id: number): boolean {
    const db = getDatabase()
    if (
      db
        .prepare('SELECT 1 FROM cardapio_componentes WHERE componente_cadastro_id = ? LIMIT 1')
        .get(id) ||
      db
        .prepare('SELECT 1 FROM item_pedido_adicional WHERE componente_cadastro_id = ? LIMIT 1')
        .get(id)
    ) {
      throw new Error(
        'Não é possível remover o componente, pois está em uso em um prato ou pedido.'
      )
    }
    const resultado = db.prepare('DELETE FROM cardapio_componentes_cadastro WHERE id = ?').run(id)
    return resultado.changes > 0
  }
}
