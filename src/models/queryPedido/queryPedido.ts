import { getDatabase } from '../../main/database'
import type { ItensDoPedido, PedidoModel } from '../Pedido'
import { QueryCardapio } from '../queryCardapio/queryCardapio'
import { QueryItem } from '../queryItems/queryItem'

export interface PedidoRow {
  id_pedido: number
  mesa: number
  status: 'aberto' | 'fechado'
  valor: number // Coluna REAL persistida no banco e incrementada conforme itens entram/são atualizados
  criado_em: string
  fechado_em: string | null
  fechado_por: string | null
}

export interface ItemPedidoRow {
  id_item_pedido: number
  id_pedido: number
  id_prato: number
  quantidade: number
  preco_unitario: number
}

export interface ItemPedidoEntrada {
  pratoId: number
  quantidade: number
}

/** Converte timestamp do SQLite ou ISO para string ISO UTC. */
function paraIsoUtc(valor: string | null): string | null {
  if (!valor) return null
  if (valor.includes('T')) return valor.endsWith('Z') ? valor : `${valor}Z`
  return `${valor.replace(' ', 'T')}Z`
}

function arredondarMoeda(valor: number): number {
  return Math.round(valor * 100) / 100
}

function arredondarQtd(valor: number, casas = 3): number {
  const fator = Math.pow(10, casas)
  return Math.round(valor * fator) / fator
}

function mapearItemPedido(row: ItemPedidoRow, nomePrato?: string): ItensDoPedido {
  const quantidade = Number(row.quantidade)
  const precoUnitario = arredondarMoeda(Number(row.preco_unitario))
  return {
    pratoId: row.id_prato,
    nome: nomePrato ?? `Prato #${row.id_prato}`,
    precoUnitario,
    quantidade,
    subTotal: arredondarMoeda(quantidade * precoUnitario)
  }
}

function mapearPedido(row: PedidoRow, itens: ItensDoPedido[]): PedidoModel {
  // Usa o valor salvo na tabela pedido (mantido sincronizado enquanto aberto e congelado após fechado)
  const valorPersistido = arredondarMoeda(Number(row.valor ?? 0))
  return {
    id: row.id_pedido,
    mesa: row.mesa,
    status: row.status,
    itens,
    valor: valorPersistido,
    criadoEm: new Date(paraIsoUtc(row.criado_em) ?? row.criado_em),
    fechadoEm: row.fechado_em ? new Date(paraIsoUtc(row.fechado_em) ?? row.fechado_em) : null,
    fechadoPor: row.fechado_por
  }
}

/** Recalcula e persiste o valor total apenas se o pedido ainda estiver 'aberto'. */
function sincronizarValorPedidoAberto(idPedido: number): void {
  const db = getDatabase()
  const pedido = db
    .prepare('SELECT status FROM pedido WHERE id_pedido = ?')
    .get(idPedido) as { status: 'aberto' | 'fechado' } | undefined

  // Pedido fechado não pode ter seu valor alterado
  if (!pedido || pedido.status !== 'aberto') {
    throw new Error('Pedido fechado ou inexistente não pode ter o valor alterado.')
  }

  const somaRow = db
    .prepare(
      `SELECT COALESCE(SUM(quantidade * preco_unitario), 0) AS total
       FROM item_pedido
       WHERE id_pedido = ?`
    )
    .get(idPedido) as { total: number }

  const novoValor = arredondarMoeda(Number(somaRow?.total ?? 0))
  db.prepare("UPDATE pedido SET valor = ? WHERE id_pedido = ? AND status = 'aberto'").run(
    novoValor,
    idPedido
  )
}

function consolidarItens(itens: ItemPedidoEntrada[]): Map<number, number> {
  const consolidados = new Map<number, number>()
  for (const item of itens) {
    if (!item || !Number.isInteger(item.pratoId) || item.pratoId <= 0) {
      throw new Error('Identificador de prato inválido.')
    }
    if (!Number.isFinite(item.quantidade) || item.quantidade <= 0) {
      throw new Error('Quantidade deve ser maior que zero.')
    }
    const atual = consolidados.get(item.pratoId) ?? 0
    consolidados.set(item.pratoId, arredondarQtd(atual + item.quantidade))
  }
  return consolidados
}

function buscarNomesPratosPorIds(idsPratos: number[]): Map<number, string> {
  const nomes = new Map<number, string>()
  if (!idsPratos.length) return nomes

  const db = getDatabase()
  const placeholders = idsPratos.map(() => '?').join(', ')
  const rows = db
    .prepare(`SELECT id, nome FROM cardapio_pratos WHERE id IN (${placeholders})`)
    .all(...idsPratos) as Array<{ id: number; nome: string }>

  for (const r of rows) {
    nomes.set(r.id, r.nome)
  }
  return nomes
}

export const QueryPedido = {
  buscarItensDoPedido(idPedido: number): ItensDoPedido[] {
    if (!Number.isInteger(idPedido) || idPedido <= 0) return []
    const db = getDatabase()
    const rows = db
      .prepare('SELECT * FROM item_pedido WHERE id_pedido = ? ORDER BY id_item_pedido ASC')
      .all(idPedido) as ItemPedidoRow[]

    const idsPratos = [...new Set(rows.map((r) => r.id_prato))]
    const nomesPorPrato = buscarNomesPratosPorIds(idsPratos)

    return rows.map((r) => mapearItemPedido(r, nomesPorPrato.get(r.id_prato)))
  },

  buscarPorId(id: number): PedidoModel | null {
    if (!Number.isInteger(id) || id <= 0) return null
    const db = getDatabase()
    const row = db.prepare('SELECT * FROM pedido WHERE id_pedido = ?').get(id) as
      | PedidoRow
      | undefined
    if (!row) return null
    return mapearPedido(row, QueryPedido.buscarItensDoPedido(id))
  },

  buscarAbertoPorMesa(mesa: number): PedidoModel | null {
    if (!Number.isInteger(mesa) || mesa <= 0) return null
    const db = getDatabase()
    const row = db
      .prepare("SELECT * FROM pedido WHERE mesa = ? AND status = 'aberto'")
      .get(mesa) as PedidoRow | undefined
    if (!row) return null
    return mapearPedido(row, QueryPedido.buscarItensDoPedido(row.id_pedido))
  },

  listarAbertos(): PedidoModel[] {
    const db = getDatabase()
    const pedidos = db
      .prepare("SELECT * FROM pedido WHERE status = 'aberto' ORDER BY criado_em ASC")
      .all() as PedidoRow[]
    if (!pedidos.length) return []

    const itens = db
      .prepare('SELECT * FROM item_pedido ORDER BY id_item_pedido ASC')
      .all() as ItemPedidoRow[]
    const nomesPorPrato = buscarNomesPratosPorIds([...new Set(itens.map((i) => i.id_prato))])

    const porPedido = new Map<number, ItensDoPedido[]>()
    for (const i of itens) {
      const lista = porPedido.get(i.id_pedido) ?? []
      lista.push(mapearItemPedido(i, nomesPorPrato.get(i.id_prato)))
      porPedido.set(i.id_pedido, lista)
    }

    return pedidos.map((p) => mapearPedido(p, porPedido.get(p.id_pedido) ?? []))
  },

  listarFechados(): PedidoModel[] {
    const db = getDatabase()
    const pedidos = db
      .prepare("SELECT * FROM pedido WHERE status = 'fechado' ORDER BY fechado_em DESC")
      .all() as PedidoRow[]
    if (!pedidos.length) return []

    const itens = db
      .prepare('SELECT * FROM item_pedido ORDER BY id_item_pedido ASC')
      .all() as ItemPedidoRow[]
    const nomesPorPrato = buscarNomesPratosPorIds([...new Set(itens.map((i) => i.id_prato))])

    const porPedido = new Map<number, ItensDoPedido[]>()
    for (const i of itens) {
      const lista = porPedido.get(i.id_pedido) ?? []
      lista.push(mapearItemPedido(i, nomesPorPrato.get(i.id_prato)))
      porPedido.set(i.id_pedido, lista)
    }

    return pedidos.map((p) => mapearPedido(p, porPedido.get(p.id_pedido) ?? []))
  },

  inserirItemDoPedido(idPedido: number, item: ItemPedidoEntrada): void {
    if (!Number.isInteger(idPedido) || idPedido <= 0) {
      throw new Error('Identificador de pedido inválido.')
    }
    if (!item || !Number.isFinite(item.quantidade) || item.quantidade <= 0) {
      throw new Error('Quantidade do item deve ser maior que zero.')
    }

    const db = getDatabase()
    const pedido = db
      .prepare('SELECT status FROM pedido WHERE id_pedido = ?')
      .get(idPedido) as { status: 'aberto' | 'fechado' } | undefined

    // Bloqueia inserção/alteração de valor se o pedido já estiver fechado
    if (!pedido || pedido.status !== 'aberto') {
      throw new Error('Não é possível adicionar itens ou alterar valor de pedido fechado.')
    }

    const prato = QueryCardapio.buscarPratoPorId(item.pratoId)
    if (!prato) {
      throw new Error(`Prato com ID ${item.pratoId} não encontrado no cardápio.`)
    }

    const subtotalItem = arredondarMoeda(item.quantidade * prato.preco)

    // Insere o item e incrementa o valor do pedido aberto
    db.prepare(
      `INSERT INTO item_pedido (id_pedido, id_prato, quantidade, preco_unitario)
       VALUES (?, ?, ?, ?)`
    ).run(idPedido, prato.id, item.quantidade, prato.preco)

    db.prepare(
      `UPDATE pedido
       SET valor = ROUND(valor + ?, 2)
       WHERE id_pedido = ? AND status = 'aberto'`
    ).run(subtotalItem, idPedido)
  },

  criar(mesa: number, itens: ItemPedidoEntrada[]): PedidoModel | null {
    if (!Number.isInteger(mesa) || mesa <= 0) {
      throw new Error('Identificador de mesa inválido.')
    }
    if (!Array.isArray(itens) || itens.length === 0) {
      throw new Error('O pedido deve conter ao menos um item.')
    }

    const consolidados = consolidarItens(itens)
    const db = getDatabase()

    const executar = db.transaction((): number => {
      const resultado = db
        .prepare("INSERT INTO pedido (mesa, status, valor, criado_em) VALUES (?, 'aberto', 0, ?)")
        .run(mesa, new Date().toISOString())
      const idPedido = Number(resultado.lastInsertRowid)

      // Cada item inserido incrementa o valor do pedido aberto
      for (const [pratoId, quantidade] of consolidados.entries()) {
        QueryPedido.inserirItemDoPedido(idPedido, { pratoId, quantidade })
      }

      return idPedido
    })

    const idCriado = executar()
    return QueryPedido.buscarPorId(idCriado)
  },

  atualizar(idPedido: number, itens: ItemPedidoEntrada[]): PedidoModel | null {
    if (!Number.isInteger(idPedido) || idPedido <= 0) return null
    if (!Array.isArray(itens) || itens.length === 0) {
      throw new Error('O pedido deve conter ao menos um item.')
    }

    const consolidados = consolidarItens(itens)
    const db = getDatabase()

    const executar = db.transaction((): boolean => {
      const row = db.prepare('SELECT status FROM pedido WHERE id_pedido = ?').get(idPedido) as
        | { status: string }
        | undefined
      // Pedido fechado não pode ser alterado nem ter seu valor recalculado
      if (!row || row.status !== 'aberto') return false

      const antigos = new Map(
        QueryPedido.buscarItensDoPedido(idPedido).map((i): [number, ItensDoPedido] => [
          i.pratoId,
          i
        ])
      )

      db.prepare('DELETE FROM item_pedido WHERE id_pedido = ?').run(idPedido)

      const stmt = db.prepare(
        `INSERT INTO item_pedido (id_pedido, id_prato, quantidade, preco_unitario)
         VALUES (?, ?, ?, ?)`
      )

      for (const [pratoId, quantidade] of consolidados.entries()) {
        const antigo = antigos.get(pratoId)
        if (antigo) {
          stmt.run(idPedido, pratoId, quantidade, antigo.precoUnitario)
        } else {
          const prato = QueryCardapio.buscarPratoPorId(pratoId)
          if (!prato) {
            throw new Error(`Prato com ID ${pratoId} não encontrado no cardápio.`)
          }
          stmt.run(idPedido, pratoId, quantidade, prato.preco)
        }
      }

      // Atualiza o valor do pedido aberto após a alteração dos itens
      sincronizarValorPedidoAberto(idPedido)

      return true
    })

    if (!executar()) return null
    return QueryPedido.buscarPorId(idPedido)
  },

  fechar(idPedido: number, responsavelFechamento: string): PedidoModel | null {
    if (!Number.isInteger(idPedido) || idPedido <= 0) return null
    const usuario = responsavelFechamento?.trim()
    if (!usuario) {
      throw new Error('Usuário responsável pelo fechamento é obrigatório.')
    }

    const db = getDatabase()

    const executar = db.transaction((): boolean => {
      const pedidoAtual = db
        .prepare('SELECT id_pedido, status FROM pedido WHERE id_pedido = ?')
        .get(idPedido) as { id_pedido: number; status: string } | undefined

      if (!pedidoAtual || pedidoAtual.status !== 'aberto') {
        return false
      }

      const itensDoPedido = QueryPedido.buscarItensDoPedido(idPedido)
      if (!itensDoPedido.length) {
        throw new Error('Não é possível fechar um pedido sem itens.')
      }

      const consumoPorItemEstoque = new Map<number, number>()
      const rotuloPorItemEstoque = new Map<number, string>()

      for (const item of itensDoPedido) {
        const prato = QueryCardapio.buscarPratoPorId(item.pratoId)
        if (!prato) {
          throw new Error(`Prato com ID ${item.pratoId} não encontrado no cardápio.`)
        }
        const componentes = QueryCardapio.componentesParaBaixa(prato)

        if (!componentes.length) {
          throw new Error(`Prato "${prato.nome}" não possui composição de estoque definida.`)
        }

        for (const comp of componentes) {
          const qtdNecessaria = arredondarQtd(comp.quantidade * item.quantidade)
          const acumulado = consumoPorItemEstoque.get(comp.id) ?? 0
          consumoPorItemEstoque.set(comp.id, arredondarQtd(acumulado + qtdNecessaria))
          rotuloPorItemEstoque.set(comp.id, comp.nome)
        }
      }

      const insuficientes: string[] = []
      const baixasPlanejadas: Array<{ id: number; novaQtd: number }> = []

      for (const [itemEstoqueId, qtdConsumida] of consumoPorItemEstoque.entries()) {
        const registro = QueryItem.buscarPorId(itemEstoqueId)
        const nomeExibicao =
          registro?.nome ?? rotuloPorItemEstoque.get(itemEstoqueId) ?? `Item #${itemEstoqueId}`

        if (!registro) {
          throw new Error(`Item de estoque com ID ${itemEstoqueId} não encontrado para baixa.`)
        }

        if (registro.qtdAtual < qtdConsumida) {
          insuficientes.push(
            `${nomeExibicao} (disponível: ${registro.qtdAtual}, necessário: ${qtdConsumida})`
          )
        } else {
          baixasPlanejadas.push({
            id: itemEstoqueId,
            novaQtd: arredondarQtd(registro.qtdAtual - qtdConsumida)
          })
        }
      }

      if (insuficientes.length > 0) {
        throw new Error(`Estoque insuficiente para: ${insuficientes.join(', ')}`)
      }

      for (const baixa of baixasPlanejadas) {
        QueryItem.atualizarQuantidade(baixa.id, baixa.novaQtd)
      }

      // Garante que o valor final está consolidado antes de fechar, sem alterar o valor após fechar
      sincronizarValorPedidoAberto(idPedido)

      const resultado = db
        .prepare(
          `UPDATE pedido
           SET status = 'fechado', fechado_em = ?, fechado_por = ?
           WHERE id_pedido = ? AND status = 'aberto'`
        )
        .run(new Date().toISOString(), usuario, idPedido)

      return resultado.changes === 1
    })

    if (!executar()) return null
    return QueryPedido.buscarPorId(idPedido)
  }
}

export const queryPedido = QueryPedido
export default QueryPedido
