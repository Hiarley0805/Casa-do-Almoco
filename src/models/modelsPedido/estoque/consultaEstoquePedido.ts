import { resolverReceitaComponente } from '../../modelsCardapio/receitaComponente'
import { ErroEstoque, type ItemModel } from '../../Item'
import { quantidadeParaBaixa, type ItensDoPedido, type PedidoModel } from '../../Pedido'
import { converterQuantidade, type UnidadeEstoque } from '../../Unidade'
import { QueryCardapio } from '../../modelsCardapio/queryCardapio'
import { QueryItem } from '../../queryItems/queryItem'
import {
  ItemAvulsoBase,
  ItemEstoqueBase,
  PratoBase,
  aplicarDecorators,
  consolidarConsumoItemVendavel,
  type AdicionalResolvido,
  type ConsumoInsumo,
  type IItemVendavel
} from '../../decorators'

export type ConsumoPorItem = Map<
  number,
  { nome: string; necessario: number; unidade: UnidadeEstoque }
>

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

  const adicionaisResolvidos: AdicionalResolvido[] = (item.adicionais ?? []).map(
    (adicional): AdicionalResolvido => {
      if (adicional.tipo === 'estoque') {
        if (adicional.itemId === undefined) {
          throw new ErroEstoque(`Adicional "${adicional.descricao}" sem vínculo de estoque.`)
        }
        const insumo = QueryItem.buscarPorId(adicional.itemId)
        if (!insumo) {
          throw new ErroEstoque(
            `Insumo adicional "${adicional.descricao}" não encontrado no estoque.`
          )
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
      if (adicional.tipo === 'componente') {
        if (!adicional.componenteCadastradoId)
          throw new ErroEstoque('Adicional de componente sem vínculo.')
        const receita = resolverReceitaComponente(
          adicional.componenteCadastradoId,
          adicional.quantidade
        )
        return {
          tipo: 'componente',
          descricao: adicional.descricao,
          precoAdicional: adicional.valor * adicional.quantidade,
          consumos: receita.consumos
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
    }
  )

  return aplicarDecorators(base, adicionaisResolvidos)
}

export function validarEstoqueDoPedido(pedido: Pick<PedidoModel, 'itens'>): ConsumoPorItem {
  const consumoPorItem: ConsumoPorItem = new Map()
  for (const item of pedido.itens) {
    const vendavel = reconstruirItemVendavelParaBaixa(item)
    for (const [id, consumo] of consolidarConsumoItemVendavel(vendavel, item.quantidade)) {
      const anterior = consumoPorItem.get(id)?.necessario ?? 0
      consumoPorItem.set(id, {
        nome: consumo.nome,
        unidade: consumo.unidade,
        necessario: anterior + consumo.quantidade
      })
    }
  }

  const insuficientes: string[] = []
  for (const [id, info] of consumoPorItem) {
    const insumo = QueryItem.buscarPorId(id)
    if (!insumo) throw new ErroEstoque(`Insumo #${id} não encontrado no estoque.`)
    info.necessario = quantidadeParaBaixa(info.necessario, insumo)
    if (insumo.qtdAtual < info.necessario) {
      insuficientes.push(
        `${insumo.nome} (necessário: ${info.necessario}, disponível: ${insumo.qtdAtual} ${insumo.unidade})`
      )
    }
  }
  if (insuficientes.length)
    throw new ErroEstoque(`Estoque insuficiente para: ${insuficientes.join('; ')}.`)
  return consumoPorItem
}

export function listarInsumosEmAlerta(consumoPorItem: ConsumoPorItem): ItemModel[] {
  return [...consumoPorItem.keys()]
    .map((id) => QueryItem.buscarPorId(id))
    .filter((item): item is ItemModel => item !== null && item.qtdAtual <= item.qtdMinima)
}
