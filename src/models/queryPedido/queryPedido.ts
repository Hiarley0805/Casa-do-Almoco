import { getDatabase } from '../../main/database'
import { ErroEstoque, type ItemModel } from '../Item'
import {
  arredondarQtd,
  converterQuantidade,
  unidadeEstoqueValida,
  validarCasasDecimaisQtd,
  type UnidadeEstoque
} from '../Unidade'
import {
  arredondarMoedaPedido,
  consolidarItensPedido,
  normalizarAdicionaisEntrada,
  normalizarItemAvulso,
  quantidadeParaBaixa,
  type AdicionalItemPedido,
  type AdicionalItemPedidoEntrada,
  type ItemPedidoEntrada,
  type ItensDoPedido,
  type PedidoModel,
  type TipoAdicionalPedido
} from '../Pedido'
import {
  ItemAvulsoBase,
  ItemEstoqueBase,
  PratoBase,
  aplicarDecorators,
  consolidarConsumoItemVendavel,
  type AdicionalResolvido,
  type ConsumoInsumo,
  type IItemVendavel
} from '../decorators'
import { QueryCardapio, quantidadeEmEstoque } from '../queryCardapio/queryCardapio'
import { QueryFinanceiro } from '../queryFinanceiro/queryFinanceiro'
import { QueryHistoricoEstoque } from '../queryItems/queryHistoricoEstoque'
import { QueryUsuario } from '../queryUser/queryUsuario'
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
  preco_base?: number | null
}

export interface ItemPedidoAdicionalRow {
  id: number
  id_item_pedido: number
  tipo: TipoAdicionalPedido
  item_estoque_id: number | null
  descricao: string
  quantidade: number
  unidade: string | null
  valor: number
}

interface AdicionalPersistir {
  tipo: TipoAdicionalPedido
  itemEstoqueId: number | null
  descricao: string
  quantidade: number
  unidade: string | null
  valor: number
}

export type { ItemPedidoEntrada } from '../Pedido'

/** Converte timestamp do SQLite ou ISO para string ISO UTC. */
function paraIsoUtc(valor: string | null): string | null {
  if (!valor) return null
  if (valor.includes('T')) return valor.endsWith('Z') ? valor : `${valor}Z`
  return `${valor.replace(' ', 'T')}Z`
}

function mapearAdicionalRow(row: ItemPedidoAdicionalRow): AdicionalItemPedido {
  return {
    id: row.id,
    tipo: row.tipo,
    ...(row.item_estoque_id !== null ? { itemId: row.item_estoque_id } : {}),
    descricao: row.descricao,
    quantidade: Number(row.quantidade),
    ...(row.unidade !== null ? { unidade: row.unidade } : {}),
    valor: arredondarMoedaPedido(Number(row.valor))
  }
}

function formatarDescricaoDecorada(
  nomeBase: string,
  precoBase: number,
  adicionais: readonly AdicionalItemPedido[]
): string {
  const resolvidos: AdicionalResolvido[] = adicionais.map((adicional): AdicionalResolvido => {
    if (adicional.tipo === 'estoque') {
      const unidade: UnidadeEstoque = unidadeEstoqueValida(adicional.unidade) ? adicional.unidade : 'unid.'
      return {
        tipo: 'estoque',
        insumo: {
          itemId: adicional.itemId ?? 0,
          nome: adicional.descricao,
          quantidade: adicional.quantidade,
          unidade
        },
        precoAdicional: adicional.valor,
        descricao: adicional.descricao
      }
    }
    if (adicional.tipo === 'livre') {
      return { tipo: 'livre', descricao: adicional.descricao, precoAdicional: adicional.valor }
    }
    return {
      tipo: 'desconto',
      percentual: adicional.valor,
      descricao: adicional.descricao || undefined
    }
  })
  return aplicarDecorators(new ItemAvulsoBase(nomeBase, precoBase), resolvidos).getDescricao()
}

function mapearItemPedido(
  row: ItemPedidoRow,
  nomePrato?: string,
  adicionais: AdicionalItemPedido[] = []
): ItensDoPedido {
  const quantidade = Number(row.quantidade)
  const precoUnitario = arredondarMoedaPedido(Number(row.preco_unitario))
  const nomeBase = row.nome_avulso ?? nomePrato ?? `Prato #${row.id_prato}`
  if (adicionais.length === 0) {
    return {
      id: row.id_item_pedido,
      pratoId: row.id_prato,
      itemId: row.item_estoque_id ?? undefined,
      nome: nomeBase,
      precoUnitario,
      quantidade,
      subTotal: arredondarMoedaPedido(quantidade * precoUnitario)
    }
  }

  const precoBase = arredondarMoedaPedido(Number(row.preco_base ?? row.preco_unitario))
  return {
    id: row.id_item_pedido,
    pratoId: row.id_prato,
    itemId: row.item_estoque_id ?? undefined,
    nome: formatarDescricaoDecorada(nomeBase, precoBase, adicionais),
    nomeBase,
    precoBase,
    precoUnitario,
    quantidade,
    subTotal: arredondarMoedaPedido(quantidade * precoUnitario),
    adicionais
  }
}

function subtotalEmCentavos(quantidade: number, precoUnitario: number): number {
  const subtotal = arredondarMoedaPedido(quantidade * arredondarMoedaPedido(precoUnitario))
  return Math.round(subtotal * 100)
}

function mapearPedido(row: PedidoRow, itens: ItensDoPedido[]): PedidoModel {
  // Usa o valor salvo na tabela pedido (mantido sincronizado enquanto aberto e congelado após fechado)
  const valorPersistido = arredondarMoedaPedido(Number(row.valor ?? 0))
  const idFechamento = Number(row.fechado_por)
  const fechadoPor = row.fechado_por && /^[1-9]\d*$/.test(row.fechado_por) && Number.isSafeInteger(idFechamento)
    ? QueryUsuario.buscarPorId(idFechamento)?.nome ?? row.fechado_por
    : row.fechado_por
  return {
    id: row.id_pedido,
    mesa: row.mesa,
    status: row.status,
    itens,
    valor: valorPersistido,
    criadoEm: new Date(paraIsoUtc(row.criado_em) ?? row.criado_em),
    fechadoEm: row.fechado_em ? new Date(paraIsoUtc(row.fechado_em) ?? row.fechado_em) : null,
    fechadoPor,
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
  const adicionais = normalizarAdicionaisEntrada(item.adicionais)
  const campoAdicionais = adicionais.length > 0 ? { adicionais } : {}
  if (item.pratoId == null) {
    let nome = item.nome
    if (item.itemId !== undefined) {
      if (!Number.isSafeInteger(item.itemId) || item.itemId <= 0) throw new Error('Item do estoque inválido.')
      const insumo = QueryItem.buscarPorId(item.itemId)
      if (!insumo) throw new ErroEstoque('Item avulso não encontrado no estoque.')
      nome = insumo.nome
    }
    return {
      ...normalizarItemAvulso(nome, item.precoUnitario, item.itemId),
      itemId: item.itemId,
      quantidade: item.quantidade,
      ...campoAdicionais
    }
  }
  if (!Number.isSafeInteger(item.pratoId) || item.pratoId <= 0) {
    throw new Error('Identificador de prato inválido.')
  }
  return { ...item, ...campoAdicionais }
}

function resolverAdicionaisEntrada(
  adicionais: readonly AdicionalItemPedidoEntrada[] | undefined,
  quantidadePedido: number
): { resolvidos: AdicionalResolvido[]; persistir: AdicionalPersistir[] } {
  const normalizados = normalizarAdicionaisEntrada(adicionais)
  const resolvidos: AdicionalResolvido[] = []
  const persistir: AdicionalPersistir[] = []

  for (const adicional of normalizados) {
    if (adicional.tipo === 'estoque') {
      const insumo = QueryItem.buscarPorId(adicional.itemId)
      if (!insumo) {
        throw new ErroEstoque('Item adicional não encontrado no estoque.')
      }
      const unidade = adicional.unidade ?? insumo.unidade
      const consumoUnitario = converterQuantidade(adicional.quantidade, unidade, insumo.unidade)
      if (consumoUnitario === null) {
        throw new ErroEstoque(
          `A unidade "${unidade}" de "${adicional.descricao ?? insumo.nome}" é incompatível com a unidade do estoque ("${insumo.unidade}").`
        )
      }
      quantidadeParaBaixa(consumoUnitario * quantidadePedido, insumo)
      const descricao = adicional.descricao ?? insumo.nome
      resolvidos.push({
        tipo: 'estoque',
        insumo: {
          itemId: insumo.id,
          nome: insumo.nome,
          quantidade: consumoUnitario,
          unidade: insumo.unidade
        },
        precoAdicional: adicional.precoAdicional,
        descricao
      })
      persistir.push({
        tipo: 'estoque',
        itemEstoqueId: insumo.id,
        descricao,
        quantidade: adicional.quantidade,
        unidade,
        valor: adicional.precoAdicional
      })
    } else if (adicional.tipo === 'livre') {
      resolvidos.push({
        tipo: 'livre',
        descricao: adicional.descricao,
        precoAdicional: adicional.precoAdicional
      })
      persistir.push({
        tipo: 'livre',
        itemEstoqueId: null,
        descricao: adicional.descricao,
        quantidade: 1,
        unidade: null,
        valor: adicional.precoAdicional
      })
    } else {
      resolvidos.push({
        tipo: 'desconto',
        percentual: adicional.percentual,
        descricao: adicional.descricao
      })
      persistir.push({
        tipo: 'desconto',
        itemEstoqueId: null,
        descricao: adicional.descricao ?? '',
        quantidade: 1,
        unidade: null,
        valor: adicional.percentual
      })
    }
  }

  return { resolvidos, persistir }
}

function inserirLinhaPedido(idPedido: number, item: ItemPedidoEntrada, precoBaseAnterior?: number): void {
  const avulso = item.pratoId == null
  let base: IItemVendavel

  if (avulso) {
    if (item.itemId !== undefined) {
      if (!Number.isSafeInteger(item.itemId) || item.itemId <= 0) throw new Error('Item do estoque inválido.')
      const insumo = QueryItem.buscarPorId(item.itemId)
      if (!insumo) throw new ErroEstoque('Item avulso não encontrado no estoque.')
      quantidadeParaBaixa(item.quantidade, insumo)
      base = new ItemEstoqueBase(insumo, item.precoUnitario)
    } else {
      base = new ItemAvulsoBase(item.nome, item.precoUnitario)
    }
  } else {
    const prato = QueryCardapio.buscarPratoPorId(item.pratoId)
    if (!prato) throw new Error(`Prato com ID ${item.pratoId} não encontrado no cardápio.`)
    const componentesConsumo: ConsumoInsumo[] = []
    for (const componente of prato.componentes) {
      const insumo = QueryCardapio.buscarInsumo(componente)
      if (insumo) {
        const porPorcao = quantidadeEmEstoque(componente, insumo.unidade)
        quantidadeParaBaixa(porPorcao * item.quantidade, insumo)
        componentesConsumo.push({
          itemId: insumo.id,
          nome: insumo.nome,
          quantidade: porPorcao,
          unidade: insumo.unidade
        })
      } else if (unidadeEstoqueValida(componente.unidade)) {
        // Sem vínculo inequívoco, a receita ainda define a precisão na sua própria unidade.
        quantidadeParaBaixa(componente.quantidade * item.quantidade, {
          nome: componente.nome,
          unidade: componente.unidade
        })
      }
    }
    base = new PratoBase(prato, componentesConsumo, precoBaseAnterior)
  }

  const { resolvidos, persistir } = resolverAdicionaisEntrada(item.adicionais, item.quantidade)
  const itemVendavel = aplicarDecorators(base, resolvidos)
  const precoFinal = itemVendavel.getPrecoUnitario()
  const precoBase = persistir.length > 0 ? base.getPrecoUnitario() : null

  const db = getDatabase()
  const resultado = db.prepare(
    `INSERT INTO item_pedido (id_pedido, id_prato, nome_avulso, quantidade, preco_unitario, preco_base, item_estoque_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    idPedido,
    item.pratoId ?? null,
    avulso ? base.getDescricao() : null,
    item.quantidade,
    precoFinal,
    precoBase,
    avulso ? item.itemId ?? null : null
  )

  if (persistir.length > 0) {
    const idItemPedido = Number(resultado.lastInsertRowid)
    const inserirAdicional = db.prepare(
      `INSERT INTO item_pedido_adicional (id_item_pedido, tipo, item_estoque_id, descricao, quantidade, unidade, valor)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    for (const adicional of persistir) {
      inserirAdicional.run(
        idItemPedido,
        adicional.tipo,
        adicional.itemEstoqueId,
        adicional.descricao,
        adicional.quantidade,
        adicional.unidade,
        adicional.valor
      )
    }
  }
}

function reconstruirItemVendavelParaBaixa(item: ItensDoPedido): IItemVendavel {
  let base: IItemVendavel

  if (item.pratoId === null) {
    if (item.itemId !== undefined) {
      const insumo = QueryItem.buscarPorId(item.itemId)
      if (!insumo) throw new ErroEstoque('Item avulso não encontrado no estoque.')
      quantidadeParaBaixa(item.quantidade, insumo)
      base = new ItemEstoqueBase(insumo, item.precoBase ?? item.precoUnitario)
    } else {
      base = new ItemAvulsoBase(item.nomeBase ?? item.nome, item.precoBase ?? item.precoUnitario)
    }
  } else {
    const prato = QueryCardapio.buscarPratoPorId(item.pratoId)
    if (!prato) {
      throw new ErroEstoque(`Prato "${item.nome}" não encontrado no cardápio.`)
    }
    const componentes = QueryCardapio.componentesParaBaixa(prato)
    const consumos: ConsumoInsumo[] = componentes.map((componente) => {
      const insumo = QueryItem.buscarPorId(componente.id)
      if (!insumo) throw new ErroEstoque(`Insumo #${componente.id} não encontrado no estoque.`)
      return {
        itemId: insumo.id,
        nome: insumo.nome,
        quantidade: componente.quantidade,
        unidade: insumo.unidade
      }
    })
    base = new PratoBase(prato, consumos, item.precoBase ?? item.precoUnitario)
  }

  const adicionaisResolvidos: AdicionalResolvido[] = (item.adicionais ?? []).map((adicional): AdicionalResolvido => {
    if (adicional.tipo === 'estoque') {
      if (adicional.itemId === undefined) {
        throw new ErroEstoque(`Adicional "${adicional.descricao}" sem vínculo de estoque.`)
      }
      const insumo = QueryItem.buscarPorId(adicional.itemId)
      if (!insumo) {
        throw new ErroEstoque(`Insumo adicional "${adicional.descricao}" não encontrado no estoque.`)
      }
      const unidade = adicional.unidade ?? insumo.unidade
      const consumoUnitario = converterQuantidade(adicional.quantidade, unidade, insumo.unidade)
      if (consumoUnitario === null) {
        throw new ErroEstoque(
          `A unidade "${unidade}" de "${adicional.descricao}" é incompatível com a unidade do estoque ("${insumo.unidade}").`
        )
      }
      quantidadeParaBaixa(consumoUnitario * item.quantidade, insumo)
      return {
        tipo: 'estoque',
        insumo: {
          itemId: insumo.id,
          nome: insumo.nome,
          quantidade: consumoUnitario,
          unidade: insumo.unidade
        },
        precoAdicional: adicional.valor,
        descricao: adicional.descricao
      }
    }
    if (adicional.tipo === 'livre') {
      return { tipo: 'livre', descricao: adicional.descricao, precoAdicional: adicional.valor }
    }
    return { tipo: 'desconto', percentual: adicional.valor, descricao: adicional.descricao || undefined }
  })

  return aplicarDecorators(base, adicionaisResolvidos)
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

function buscarAdicionaisPorItens(idsItensPedido: number[]): Map<number, AdicionalItemPedido[]> {
  const porItem = new Map<number, AdicionalItemPedido[]>()
  if (!idsItensPedido.length) return porItem

  const db = getDatabase()
  const placeholders = idsItensPedido.map(() => '?').join(', ')
  const rows = db
    .prepare(`SELECT * FROM item_pedido_adicional WHERE id_item_pedido IN (${placeholders}) ORDER BY id ASC`)
    .all(...idsItensPedido) as ItemPedidoAdicionalRow[]

  for (const row of rows) {
    const lista = porItem.get(row.id_item_pedido) ?? []
    lista.push(mapearAdicionalRow(row))
    porItem.set(row.id_item_pedido, lista)
  }
  return porItem
}

function mapearItensPedido(rows: ItemPedidoRow[]) {
  const idsPratos = rows.map((row) => row.id_prato).filter((id): id is number => id !== null)
  const idsItens = rows.map((row) => row.id_item_pedido)
  const nomes = buscarNomesPratosPorIds([...new Set(idsPratos)])
  const adicionaisPorItem = buscarAdicionaisPorItens(idsItens)
  return rows.map((row) => ({
    idPedido: row.id_pedido,
    item: mapearItemPedido(
      row,
      row.id_prato === null ? undefined : nomes.get(row.id_prato),
      adicionaisPorItem.get(row.id_item_pedido) ?? []
    )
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

      const precosBaseAnteriores = new Map<number, number>()
      for (const itemExistente of QueryPedido.buscarItensDoPedido(idPedido)) {
        if (itemExistente.pratoId !== null && !precosBaseAnteriores.has(itemExistente.pratoId)) {
          precosBaseAnteriores.set(
            itemExistente.pratoId,
            itemExistente.precoBase ?? itemExistente.precoUnitario
          )
        }
      }

      db.prepare('DELETE FROM item_pedido WHERE id_pedido = ?').run(idPedido)

      for (const item of consolidados) {
        const precoBaseAnterior = item.pratoId == null ? undefined : precosBaseAnteriores.get(item.pratoId)
        inserirLinhaPedido(idPedido, item, precoBaseAnterior)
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
        const itemVendavel = reconstruirItemVendavelParaBaixa(item)
        const consumosItem = consolidarConsumoItemVendavel(itemVendavel, item.quantidade)
        for (const [itemId, detalhe] of consumosItem) {
          consumo.set(itemId, (consumo.get(itemId) ?? 0) + detalhe.quantidade)
        }
      }

      const insuficientes: string[] = []
      const baixas: Array<{
        id: number
        novaQtd: number
        qtdConsumida: number
        nome: string
        unidade: UnidadeEstoque
      }> = []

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
          baixas.push({
            id,
            novaQtd,
            qtdConsumida,
            nome: insumo.nome,
            unidade: insumo.unidade
          })
        }
      }

      if (insuficientes.length > 0) {
        throw new ErroEstoque(`Estoque insuficiente para: ${insuficientes.join('; ')}.`)
      }

      const itensEmAlerta: ItemModel[] = []
      for (const baixa of baixas) {
        const atualizado = QueryItem.atualizarQuantidade(baixa.id, baixa.novaQtd)
        if (!atualizado) throw new Error(`Não foi possível atualizar o estoque do insumo #${baixa.id}.`)
        QueryHistoricoEstoque.registrar({
          itemId: baixa.id,
          itemNome: baixa.nome,
          tipo: 'SAIDA',
          quantidade: baixa.qtdConsumida,
          unidade: baixa.unidade,
          responsavel: `Pedido #${idPedido} (${usuario})`
        })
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
