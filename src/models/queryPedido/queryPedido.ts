import { getDatabase } from '../../main/database'
import { ItemModel } from '../Item'
import { ItensDoPedido, PedidoModel } from '../Pedido'
import { QueryItem } from '../queryItems/queryItem'

export interface PedidoDbRow {
  id_pedido: number
  mesa: number
  status: 'aberto' | 'fechado'
  criado_em: string
  fechado_em: string | null
  fechado_por: number | null
}

export interface ItemPedidoDbRow {
  id_prato: number
  nome: string
  quantidade: number
  preco_unitario: number
}

export interface ItemEntrada {
  pratoId: ItemModel['id']
  quantidade: number
}

function arredondarQtd(valor: number, casas = 3): number {
  const fator = Math.pow(10, casas)
  return Math.round(valor * fator) / fator
}

export function mapRowToItemPedido(row: ItemPedidoDbRow): ItensDoPedido {
  const quantidade = Number(row.quantidade)
  const precoUnitario = Number(row.preco_unitario)
  return {
    pratoId: row.id_prato,
    nome: row.nome,
    precoUnitario,
    quantidade,
    subTotal: quantidade * precoUnitario
  }
}

export function mapRowToPedido(
  row: PedidoDbRow | undefined | null,
  itens: ItensDoPedido[]
): PedidoModel | null {
  if (!row) return null
  return {
    id: row.id_pedido,
    mesa: row.mesa,
    status: row.status,
    itens,
    valor: itens.reduce((total, i) => total + i.subTotal, 0),
    criadoEm: new Date(row.criado_em),
    fechadoEm: row.fechado_em ? new Date(row.fechado_em) : null,
    fechadoPor: row.fechado_por
  }
}

export const QueryPedido = {
  buscarItensDoPedido(idPedido: number): ItensDoPedido[] {
    const db = getDatabase()
    const rows = db
      .prepare(
        'SELECT id_prato, nome, quantidade, preco_unitario FROM item_pedido WHERE id_pedido = ?'
      )
      .all(idPedido) as ItemPedidoDbRow[]
    return rows.map((r) => mapRowToItemPedido(r))
  },

  buscarPorId(id: number): PedidoModel | null {
    const db = getDatabase()
    const row = db.prepare('SELECT * FROM pedido WHERE id_pedido = ?').get(id) as
      | PedidoDbRow
      | undefined
    return mapRowToPedido(row, row ? this.buscarItensDoPedido(id) : [])
  },

  buscarAbertoPorMesa(mesa: number): PedidoModel | null {
    const db = getDatabase()
    const row = db
      .prepare("SELECT * FROM pedido WHERE mesa = ? AND status = 'aberto'")
      .get(mesa) as PedidoDbRow | undefined
    return mapRowToPedido(row, row ? this.buscarItensDoPedido(row.id_pedido) : [])
  },

  listarAbertos(): PedidoModel[] {
    const db = getDatabase()
    const rows = db
      .prepare("SELECT * FROM pedido WHERE status = 'aberto' ORDER BY criado_em")
      .all() as PedidoDbRow[]
    return rows.map((r) => mapRowToPedido(r, this.buscarItensDoPedido(r.id_pedido))!)
  },

  listarFechados(): PedidoModel[] {
    const db = getDatabase()
    const rows = db
      .prepare("SELECT * FROM pedido WHERE status = 'fechado' ORDER BY fechado_em DESC")
      .all() as PedidoDbRow[]
    return rows.map((r) => mapRowToPedido(r, this.buscarItensDoPedido(r.id_pedido))!)
  },

  inserirItemDoPedido(idPedido: number, item: ItemEntrada): void {
    const db = getDatabase()
    const prato = QueryItem.buscarPorId(item.pratoId)!
    db.prepare(
      `
      INSERT INTO item_pedido (id_pedido, id_prato, nome, quantidade, preco_unitario)
      VALUES (?, ?, ?, ?, ?)
    `
    ).run(idPedido, prato.id, prato.nome, item.quantidade, prato.preco)
  },

  criar(mesa: number, itens: ItemEntrada[]): PedidoModel | null {
    const db = getDatabase()
    const executar = db.transaction(() => {
      const result = db
        .prepare('INSERT INTO pedido (mesa, status, criado_em) VALUES (?, ?, ?)')
        .run(mesa, 'aberto', new Date().toISOString())
      const idPedido = Number(result.lastInsertRowid)
      for (const item of itens) {
        this.inserirItemDoPedido(idPedido, item)
      }
      return idPedido
    })
    return this.buscarPorId(executar())
  },

  atualizar(idPedido: number, itens: ItemEntrada[]): PedidoModel | null {
    const db = getDatabase()
    const executar = db.transaction(() => {
      const row = db.prepare('SELECT status FROM pedido WHERE id_pedido = ?').get(idPedido) as
        | { status: string }
        | undefined
      if (!row || row.status !== 'aberto') return false

      const antigos = new Map(
        this.buscarItensDoPedido(idPedido).map((i): [number, ItensDoPedido] => [i.pratoId, i])
      )
      db.prepare('DELETE FROM item_pedido WHERE id_pedido = ?').run(idPedido)

      const stmt = db.prepare(`
        INSERT INTO item_pedido (id_pedido, id_prato, nome, quantidade, preco_unitario)
        VALUES (?, ?, ?, ?, ?)
      `)
      for (const item of itens) {
        const antigo = antigos.get(item.pratoId)
        if (antigo) {
          stmt.run(idPedido, item.pratoId, antigo.nome, item.quantidade, antigo.precoUnitario)
        } else {
          this.inserirItemDoPedido(idPedido, item)
        }
      }
      return true
    })
    if (!executar()) return null
    return this.buscarPorId(idPedido)
  },

  fechar(idPedido: number, idUsuario: number): PedidoModel | null {
    const db = getDatabase()
    const executar = db.transaction(() => {
      const result = db
        .prepare(
          "UPDATE pedido SET status = 'fechado', fechado_em = ?, fechado_por = ? WHERE id_pedido = ? AND status = 'aberto'"
        )
        .run(new Date().toISOString(), idUsuario, idPedido)
      if (result.changes !== 1) return false

      for (const i of this.buscarItensDoPedido(idPedido)) {
        const prato = QueryItem.buscarPorId(i.pratoId)!
        QueryItem.atualizarQuantidade(i.pratoId, arredondarQtd(prato.qtdAtual - i.quantidade))
      }
      return true
    })
    if (!executar()) return null
    return this.buscarPorId(idPedido)
  }
}

export const queryPedido = QueryPedido
export default QueryPedido