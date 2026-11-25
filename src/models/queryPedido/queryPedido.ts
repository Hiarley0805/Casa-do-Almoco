import { getDatabase } from '../../main/database'
import { ErroEstoque, type ItemModel } from '../Item'
import { arredondarQtd, unidadeAceitaDecimal, unidadeEstoqueValida, validarCasasDecimaisQtd } from '../Unidade'
import {
  arredondarMoedaPedido,
  consolidarItensPedido,
  normalizarItemAvulso,
  type ItemPedidoEntrada,
  type ItensDoPedido,
  type PedidoModel
} from '../Pedido'
import { QueryCardapio, quantidadeEmEstoque } from '../queryCardapio/queryCardapio'
import { QueryFinanceiro } from '../queryFinanceiro/queryFinanceiro'
import { QueryItem } from '../queryItems/queryItem'

export interface PedidoRow {
  id_pedido: number
  mesa: number
  status: 'aberto' | 'fechado'
  valor: number // Coluna REAL persistida no banco e incrementada conforme itens entram/são atualizados
  criado_em: string
  fechado_em: string | null
  fechado_por: string | null
  atendente_nome: string | null
}

export interface ItemPedidoRow {
  id_item_pedido: number
  id_pedido: number
  id_prato: number | null
  nome_avulso: string | null
  item_estoque_id: number | null
  quantidade: number
  preco_unitario: number
}

export type { ItemPedidoEntrada } from '../Pedido'

/** Converte timestamp do SQLite ou ISO para string ISO UTC. */
function paraIsoUtc(valor: string | null): string | null {
  if (!valor) return null
  if (valor.includes('T')) return valor.endsWith('Z') ? valor : `${valor}Z`
  return `${valor.replace(' ', 'T')}Z`
}

function mapearItemPedido(row: ItemPedidoRow, nomePrato?: string): ItensDoPedido {
  const quantidade = Number(row.quantidade)
  const precoUnitario = arredondarMoedaPedido(Number(row.preco_unitario))
  return {
    id: row.id_item_pedido,
    pratoId: row.id_prato,
    itemId: row.item_estoque_id ?? undefined,
    nome: row.nome_avulso ?? nomePrato ?? `Prato #${row.id_prato}`,
    precoUnitario,
    quantidade,
    subTotal: arredondarMoedaPedido(quantidade * precoUnitario)
  }
}

function subtotalEmCentavos(quantidade: number, precoUnitario: number): number {
  const subtotal = arredondarMoedaPedido(quantidade * arredondarMoedaPedido(precoUnitario))
  return Math.round(subtotal * 100)
}

function mapearPedido(row: PedidoRow, itens: ItensDoPedido[]): PedidoModel {
  // Usa o valor salvo na tabela pedido (mantido sincronizado enquanto aberto e congelado após fechado)
  const valorPersistido = arredondarMoedaPedido(Number(row.valor ?? 0))
  return {
    id: row.id_pedido,
    mesa: row.mesa,
    status: row.status,
    itens,
    valor: valorPersistido,
    criadoEm: new Date(paraIsoUtc(row.criado_em) ?? row.criado_em),
    fechadoEm: row.fechado_em ? new Date(paraIsoUtc(row.fechado_em) ?? row.fechado_em) : null,
    fechadoPor: row.fechado_por,
    usuarioNome: row.atendente_nome ?? undefined
  }
}

/** Recalcula e persiste o valor total apenas se o pedido ainda estiver 'aberto'. */
function sincronizarValorPedidoAberto(idPedido: number): number {
  const db = getDatabase()
  const pedido = db
    .prepare('SELECT status FROM pedido WHERE id_pedido = ?')
    .get(idPedido) as { status: 'aberto' | 'fechado' } | undefined

  // Pedido fechado não pode ter seu valor alterado
  if (!pedido || pedido.status !== 'aberto') {
    throw new Error('Pedido fechado ou inexistente não pode ter o valor alterado.')
  }

  const itens = db
    .prepare(
      'SELECT quantidade, preco_unitario FROM item_pedido WHERE id_pedido = ?'
    )
    .all(idPedido) as Pick<ItemPedidoRow, 'quantidade' | 'preco_unitario'>[]

  const centavos = itens.reduce(
    (soma, { quantidade, preco_unitario }) =>
      soma + subtotalEmCentavos(quantidade, preco_unitario),
    0
  )
  const novoValor = centavos / 100
  if (!Number.isSafeInteger(centavos) || Math.round(novoValor * 100) !== centavos) {
    throw new Error('O valor total do pedido é muito grande.')
  }
  db.prepare("UPDATE pedido SET valor = ? WHERE id_pedido = ? AND status = 'aberto'").run(
    novoValor,
    idPedido
  )
  return novoValor
}

function validarItem(item: ItemPedidoEntrada): ItemPedidoEntrada {
  if (!item || !Number.isFinite(item.quantidade) || item.quantidade <= 0) {
    throw new Error('Quantidade do item deve ser maior que zero.')
  }
  validarCasasDecimaisQtd(item.quantidade)
  if (item.pratoId == null) {
    return { ...normalizarItemAvulso(item.nome, item.precoUnitario), itemId: item.itemId, quantidade: item.quantidade }
  }
  if (!Number.isSafeInteger(item.pratoId) || item.pratoId <= 0) {
    throw new Error('Identificador de prato inválido.')
  }
  return item
}

function quantidadeParaBaixa(quantidade: number, insumo: Pick<ItemModel, 'nome' | 'unidade'>): number {
  const consumo = arredondarQtd(quantidade)
  if (!Number.isFinite(consumo) || consumo <= 0) {
    throw new ErroEstoque(
      `A quantidade de "${insumo.nome}" não pode ser registrada em ${insumo.unidade} com três casas decimais.`
    )
  }
  const inteiro = Math.round(quantidade)
  const tolerancia = Number.EPSILON * Math.max(1, Math.abs(quantidade)) * 4
  if (!unidadeAceitaDecimal(insumo.unidade) && Math.abs(quantidade - inteiro) > tolerancia) {
    throw new ErroEstoque(`O consumo de "${insumo.nome}" deve ser inteiro em ${insumo.unidade}.`)
  }
  return consumo
}

function inserirLinhaPedido(idPedido: number, item: ItemPedidoEntrada, precoAnterior?: number): void {
  const avulso = item.pratoId == null
  let preco = item.precoUnitario
  if (avulso && item.itemId !== undefined) {
    if (!Number.isSafeInteger(item.itemId) || item.itemId <= 0) throw new Error('Item do estoque inválido.')
    const insumo = QueryItem.buscarPorId(item.itemId)
    if (!insumo) throw new ErroEstoque('Item avulso não encontrado no estoque.')
    quantidadeParaBaixa(item.quantidade, insumo)
  }
  if (!avulso) {
    const prato = QueryCardapio.buscarPratoPorId(item.pratoId)
    if (!prato) throw new Error(`Prato com ID ${item.pratoId} não encontrado no cardápio.`)
    for (const componente of prato.componentes) {
      const insumo = QueryCardapio.buscarInsumo(componente)
      if (insumo) {
        const porPorcao = quantidadeEmEstoque(componente, insumo.unidade)
        quantidadeParaBaixa(porPorcao * item.quantidade, insumo)
      } else if (unidadeEstoqueValida(componente.unidade)) {
        // Sem vínculo inequívoco, a receita ainda define a precisão na sua própria unidade.
        quantidadeParaBaixa(componente.quantidade * item.quantidade, {
          nome: componente.nome, unidade: componente.unidade
        })
      }
    }
    preco = precoAnterior ?? prato.preco
  }
  getDatabase().prepare(
    `INSERT INTO item_pedido (id_pedido, id_prato, nome_avulso, quantidade, preco_unitario, item_estoque_id)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(idPedido, item.pratoId ?? null, avulso ? item.nome : null, item.quantidade, preco, avulso ? item.itemId ?? null : null)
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

function mapearItensPedido(rows: ItemPedidoRow[]) {
  const ids = rows.map((row) => row.id_prato).filter((id) => id !== null)
  const nomes = buscarNomesPratosPorIds([...new Set(ids)])
  return rows.map((row) => ({
    idPedido: row.id_pedido,
    item: mapearItemPedido(row, row.id_prato === null ? undefined : nomes.get(row.id_prato))
  }))
}

export const QueryPedido = {
  buscarItensDoPedido(idPedido: number): ItensDoPedido[] {
    if (!Number.isInteger(idPedido) || idPedido <= 0) return []
    const db = getDatabase()
    const rows = db
      .prepare('SELECT * FROM item_pedido WHERE id_pedido = ? ORDER BY id_item_pedido ASC')
      .all(idPedido) as ItemPedidoRow[]

    return mapearItensPedido(rows).map(({ item }) => item)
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
    const porPedido = new Map<number, ItensDoPedido[]>()
    for (const { idPedido, item } of mapearItensPedido(itens)) {
      const lista = porPedido.get(idPedido) ?? []
      lista.push(item)
      porPedido.set(idPedido, lista)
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
    const porPedido = new Map<number, ItensDoPedido[]>()
    for (const { idPedido, item } of mapearItensPedido(itens)) {
      const lista = porPedido.get(idPedido) ?? []
      lista.push(item)
      porPedido.set(idPedido, lista)
    }

    return pedidos.map((p) => mapearPedido(p, porPedido.get(p.id_pedido) ?? []))
  },

  inserirItemDoPedido(idPedido: number, item: ItemPedidoEntrada): void {
    if (!Number.isInteger(idPedido) || idPedido <= 0) {
      throw new Error('Identificador de pedido inválido.')
    }
    const itemValidado = validarItem(item)
    const db = getDatabase()
    db.transaction(() => {
      inserirLinhaPedido(idPedido, itemValidado)
      sincronizarValorPedidoAberto(idPedido)
    }).immediate()
  },

  criar(mesa: number, itens: ItemPedidoEntrada[], atendenteNome?: string): PedidoModel | null {
    if (!Number.isInteger(mesa) || mesa <= 0) {
      throw new Error('Identificador de mesa inválido.')
    }
    if (!Array.isArray(itens) || itens.length === 0) {
      throw new Error('O pedido deve conter ao menos um item.')
    }

    const consolidados = consolidarItensPedido(itens.map(validarItem))
    const db = getDatabase()

    const executar = db.transaction((): number => {
      const resultado = db
        .prepare("INSERT INTO pedido (mesa, status, valor, criado_em, atendente_nome) VALUES (?, 'aberto', 0, ?, ?)")
        .run(mesa, new Date().toISOString(), atendenteNome ?? null)
      const idPedido = Number(resultado.lastInsertRowid)

      for (const item of consolidados) inserirLinhaPedido(idPedido, item)
      sincronizarValorPedidoAberto(idPedido)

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

    const consolidados = consolidarItensPedido(itens.map(validarItem))
    const db = getDatabase()

    const executar = db.transaction((): boolean => {
      const row = db.prepare('SELECT status FROM pedido WHERE id_pedido = ?').get(idPedido) as
        | { status: string }
        | undefined
      // Pedido fechado não pode ser alterado nem ter seu valor recalculado
      if (!row || row.status !== 'aberto') return false

      const precosAnteriores = new Map(
        QueryPedido.buscarItensDoPedido(idPedido)
          .filter((item) => item.pratoId !== null)
          .map((item) => [item.pratoId, item.precoUnitario])
      )

      db.prepare('DELETE FROM item_pedido WHERE id_pedido = ?').run(idPedido)

      for (const item of consolidados) {
        const precoAnterior = item.pratoId == null ? undefined : precosAnteriores.get(item.pratoId)
        inserirLinhaPedido(idPedido, item, precoAnterior)
      }

      // Atualiza o valor do pedido aberto após a alteração dos itens
      sincronizarValorPedidoAberto(idPedido)

      return true
    })

    if (!executar()) return null
    return QueryPedido.buscarPorId(idPedido)
  },

  fechar(
    idPedido: number,
    responsavelFechamento: string
  ): { pedido: PedidoModel; itensEmAlerta: ItemModel[] } | null {
    if (!Number.isInteger(idPedido) || idPedido <= 0) return null
    const usuario = responsavelFechamento?.trim()
    if (!usuario) {
      throw new Error('Usuário responsável pelo fechamento é obrigatório.')
    }

    const db = getDatabase()

    const executar = db.transaction((): ItemModel[] | null => {
      const pedidoAtual = db
        .prepare('SELECT status FROM pedido WHERE id_pedido = ?')
        .get(idPedido) as { status: string } | undefined
      if (pedidoAtual?.status !== 'aberto') return null

      const itensDoPedido = QueryPedido.buscarItensDoPedido(idPedido)
      if (!itensDoPedido.length) {
        throw new ErroEstoque('Não é possível fechar um pedido sem itens.')
      }

      const consumo = new Map<number, number>()
      for (const item of itensDoPedido) {
        if (item.pratoId === null) {
          if (item.itemId !== undefined) {
            const insumo = QueryItem.buscarPorId(item.itemId)
            if (!insumo) throw new ErroEstoque('Item avulso não encontrado no estoque.')
            quantidadeParaBaixa(item.quantidade, insumo)
            consumo.set(item.itemId, (consumo.get(item.itemId) ?? 0) + item.quantidade)
          }
          continue
        }
        const prato = QueryCardapio.buscarPratoPorId(item.pratoId)
        if (!prato) {
          throw new ErroEstoque(`Prato "${item.nome}" não encontrado no cardápio.`)
        }
        const componentes = QueryCardapio.componentesParaBaixa(prato)
        if (!componentes.length) {
          throw new ErroEstoque(`Prato "${prato.nome}" não possui composição de estoque definida.`)
        }

        for (const componente of componentes) {
          const quantidade = componente.quantidade * item.quantidade
          consumo.set(componente.id, (consumo.get(componente.id) ?? 0) + quantidade)
        }
      }

      const insuficientes: string[] = []
      const baixas: Array<{ id: number; novaQtd: number }> = []

      for (const [id, quantidade] of consumo) {
        const insumo = QueryItem.buscarPorId(id)
        if (!insumo) throw new ErroEstoque(`Insumo #${id} não encontrado no estoque.`)

        const qtdConsumida = quantidadeParaBaixa(quantidade, insumo)
        const novaQtd = arredondarQtd(insumo.qtdAtual - qtdConsumida)
        if (novaQtd < 0) {
          insuficientes.push(
            `${insumo.nome} (necessário: ${qtdConsumida}, disponível: ${insumo.qtdAtual} ${insumo.unidade})`
          )
        } else {
          baixas.push({ id, novaQtd })
        }
      }

      if (insuficientes.length > 0) {
        throw new ErroEstoque(`Estoque insuficiente para: ${insuficientes.join('; ')}.`)
      }

      const itensEmAlerta: ItemModel[] = []
      for (const baixa of baixas) {
        const atualizado = QueryItem.atualizarQuantidade(baixa.id, baixa.novaQtd)
        if (!atualizado) throw new Error(`Não foi possível atualizar o estoque do insumo #${baixa.id}.`)
        if (atualizado.qtdAtual <= atualizado.qtdMinima) itensEmAlerta.push(atualizado)
      }

      // Garante que o valor final está consolidado antes de fechar, sem alterar o valor após fechar
      const valorTotal = sincronizarValorPedidoAberto(idPedido)

      const resultado = db
        .prepare(
          `UPDATE pedido
           SET status = 'fechado', fechado_em = ?, fechado_por = ?
           WHERE id_pedido = ? AND status = 'aberto'`
        )
        .run(new Date().toISOString(), usuario, idPedido)

      if (resultado.changes !== 1) throw new Error('Não foi possível atualizar o status do pedido.')

      QueryFinanceiro.registrarReceita(idPedido, valorTotal, `Fechamento do pedido #${idPedido}`)
      return itensEmAlerta
    })

    const itensEmAlerta = executar.immediate()
    if (itensEmAlerta === null) return null
    const pedido = QueryPedido.buscarPorId(idPedido)
    return pedido && { pedido, itensEmAlerta }
  }
}

export const queryPedido = QueryPedido
export default QueryPedido
