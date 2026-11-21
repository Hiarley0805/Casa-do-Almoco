import { ItemModel, NovoItemDTO, Item } from '../../models/Item'
import { QueryItem } from '../../models/queryItems/queryItem'
import { NotificacaoItemDTO } from './itemControllersDto/ItemDTO'

export type { NotificacaoItemDTO }

type OuvinteNotificacao = (
  notificacao: NotificacaoItemDTO | null,
  notificacoes: NotificacaoItemDTO[]
) => void

const notificacoesAtivas = new Map<number, NotificacaoItemDTO>()
const ouvintesNotificacao = new Set<OuvinteNotificacao>()

function arredondarQtd(valor: number, casas = 3): number {
  const fator = Math.pow(10, casas)
  return Math.round(valor * fator) / fator
}

function categoriaAceitaDecimal(categoria: string): boolean {
  return categoria === 'Carnes' || categoria === 'Vegetais';
}

function montarNotificacao(item: ItemModel): NotificacaoItemDTO {
  const qtdAtual = item.qtdAtual ?? item.qtd ?? 0
  return {
    ...item,
    qtdAtual,
    emAlerta: true,
    flag: 'vermelha',
    mensagem: `Alerta: "${item.nome}" está com estoque mínimo/crítico (${qtdAtual}/${item.qtdMinima}).`
  }
}

export const ControladorDeItem = {
  notificacao(item: ItemModel): NotificacaoItemDTO | null {
    if (!item) return null

    const qtdAtual = item.qtdAtual ?? item.qtd ?? 0
    const qtdMinima = item.qtdMinima

    if (qtdAtual <= qtdMinima) {
      const alerta = montarNotificacao(item)
      if (item.id !== undefined && item.id !== null) {
        notificacoesAtivas.set(item.id, alerta)
      }
      this.emitirNotificacao(alerta)
      return alerta
    }

    if (item.id !== undefined && item.id !== null) {
      notificacoesAtivas.delete(item.id)
    }
    this.emitirNotificacao(null)
    return null
  },

  listarNotificacoes(): NotificacaoItemDTO[] {
    const itens = this.listarItens()
    notificacoesAtivas.clear()
    const alertas: NotificacaoItemDTO[] = []

    for (const item of itens) {
      const qtdAtual = item.qtdAtual ?? item.qtd ?? 0
      if (qtdAtual <= item.qtdMinima) {
        const alerta = montarNotificacao(item)
        notificacoesAtivas.set(item.id, alerta)
        alertas.push(alerta)
      }
    }

    return alertas
  },

  aoNotificar(ouvinte: OuvinteNotificacao): () => void {
    ouvintesNotificacao.add(ouvinte)
    return () => {
      ouvintesNotificacao.delete(ouvinte)
    }
  },

  emitirNotificacao(notificacaoAtual: NotificacaoItemDTO | null): void {
    if (ouvintesNotificacao.size === 0) return
    const listaAtual = this.listarNotificacoes()
    for (const ouvinte of ouvintesNotificacao) {
      ouvinte(notificacaoAtual, listaAtual)
    }
  },

  listarItens(): ItemModel[] {
    return QueryItem.listarItens()
  },

  obterUltimaAtualizacaoEstoque(): string | null {
    const bruto = QueryItem.buscarUltimaAtualizacao()
    if (!bruto) return null

    // O SQLite grava CURRENT_TIMESTAMP em UTC e sem fuso ("YYYY-MM-DD HH:MM:SS").
    // Normaliza para ISO 8601 UTC para o renderer não ler como horário local.
    const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/.test(bruto)
      ? bruto.replace(' ', 'T') + 'Z'
      : bruto

    return Number.isNaN(new Date(iso).getTime()) ? null : iso
  },

  buscarPorId(id: number): ItemModel | null {
    return QueryItem.buscarPorId(id)
  },

  buscarPorNome(nome: string): ItemModel | null {
    return QueryItem.buscarPorNome(nome)
  },

  jaExiste(
    nomeOuItem: string | { nome: string; categoria?: string; tipo?: string },
    categoria?: string
  ): boolean {
    return QueryItem.jaExiste(nomeOuItem, categoria)
  },

  getItem(item: { nome: string; tipo?: string; categoria?: string }): ItemModel | null {
    return QueryItem.getItem(item)
  },

  compareItem(
    item1: { nome: string; tipo?: string; categoria?: string },
    item2: { nome: string; tipo?: string; categoria?: string }
  ): boolean {
    const cat1 = item1.categoria || item1.tipo
    const cat2 = item2.categoria || item2.tipo
    return item1.nome === item2.nome && cat1 === cat2
  },

  criarItem(dados: NovoItemDTO): ItemModel {
    const { nome, categoria, preco, qtdMinima, qtdAtual = 0 } = dados

    if (!nome || !nome.trim()) {
      throw new Error('O nome do item é obrigatório.')
    }
    if (!categoria || !categoria.trim()) {
      throw new Error('A categoria é obrigatória.')
    }
    if (qtdMinima === undefined || qtdMinima === null || qtdMinima <= 0 || isNaN(qtdMinima)) {
      throw new Error('A quantidade mínima deve ser maior que zero.')
    }
    if (preco < 0 || isNaN(preco)) {
      throw new Error('O preço não pode ser negativo.')
    }
    if (!categoriaAceitaDecimal(categoria.trim()) && !Number.isInteger(qtdMinima)) {
      throw new Error('Essa categoria não aceita quantidade decimal. Use um número inteiro.')
    }

    if (qtdAtual !== undefined && qtdAtual !== 0) {
      if (!categoriaAceitaDecimal(categoria.trim()) && !Number.isInteger(qtdAtual)) {
        throw new Error('Essa categoria não aceita quantidade decimal. Use um número inteiro.')
      }
    }
    if (this.jaExiste(nome.trim(), categoria.trim())) {
      throw new Error(`ITEM JÁ EXISTENTE! IMPEDIDO DUPLICIDADE. POR FAVOR, EDITE O ITEM EXISTENTE.`)
    }

    const novoItem = QueryItem.inserirItem({
      nome: nome.trim(),
      categoria: categoria.trim(),
      preco: preco || 0,
      qtdAtual: qtdAtual || 0,
      qtdMinima
    })
    if (!novoItem) {
      throw new Error('Erro ao recuperar o item recém-criado.')
    }
    this.notificacao(novoItem)
    return novoItem
  },

  atualizarQuantidade(id: number, novaQtd: number): ItemModel {
    if (novaQtd < 0 || isNaN(novaQtd)) {
      throw new Error('A quantidade não pode ser negativa.')
    }

    const itemAtual = this.buscarPorId(id)
    if (!itemAtual) {
      throw new Error('Item não encontrado.')
    }

    const itemAtualizado = QueryItem.atualizarQuantidade(id, novaQtd)
    if (!itemAtualizado) {
      throw new Error('Item não encontrado.')
    }
    this.notificacao(itemAtualizado)
    return itemAtualizado
  },

  atualizarPreco(id: number, novoPreco: number): ItemModel {
    if (typeof novoPreco !== 'number' || !Number.isFinite(novoPreco)) {
      throw new Error('O preço deve ser um número válido.')
    }
    if (novoPreco < 0) {
      throw new Error('O preço não pode ser negativo.')
    }

    const itemAtual = this.buscarPorId(id)
    if (!itemAtual) {
      throw new Error('Item não encontrado.')
    }

    const precoFinal = Math.round(novoPreco * 100) / 100

    if (!Number.isFinite(precoFinal)) {
      throw new Error('O preço informado é grande demais.')
    }
    if (precoFinal > 1000000) {
      throw new Error('O preço máximo permitido é R$ 1.000.000,00.')
    }

    const itemAtualizado = QueryItem.atualizarPreco(id, precoFinal)
    if (!itemAtualizado) {
      throw new Error('Item não encontrado.')
    }
    this.notificacao(itemAtualizado)
    return itemAtualizado
  },

  registrarEntrada(id: number, quantidade: number): ItemModel {
    const qtd = typeof quantidade === 'number' ? arredondarQtd(quantidade) : NaN
    if (!Number.isFinite(qtd) || qtd <= 0) {
      throw new Error('A quantidade deve ser maior que zero.')
    }

    const item = this.buscarPorId(id)
    if (!item) {
      throw new Error('Item não encontrado.')
    }
    
    if (!categoriaAceitaDecimal(item.categoria) && !Number.isInteger(qtd)) {
      throw new Error('Essa categoria não aceita quantidade decimal. Use um número inteiro.')
    }

    const novoTotal = arredondarQtd(item.qtdAtual + qtd)
    return this.atualizarQuantidade(id, novoTotal)
  },

  registrarSaida(id: number, quantidade: number): ItemModel {
    const qtd = typeof quantidade === 'number' ? arredondarQtd(quantidade) : NaN
    if (!Number.isFinite(qtd) || qtd <= 0) {
      throw new Error('A quantidade deve ser maior que zero.')
    }

    const item = this.buscarPorId(id)
    if (!item) {
      throw new Error('Item não encontrado.')
    }

    if (!categoriaAceitaDecimal(item.categoria) && !Number.isInteger(qtd)) {
      throw new Error('Essa categoria não aceita quantidade decimal. Use um número inteiro.')
    }

    const novoTotal = arredondarQtd(item.qtdAtual - qtd)
    if (novoTotal < 0) {
      throw new Error('Quantidade insuficiente em estoque.')
    }

    return this.atualizarQuantidade(id, novoTotal)
  },

  removerItem(id: number): boolean {
    const item = this.buscarPorId(id)
    if (!item) {
      throw new Error('Item não encontrado.')
    }
    if (item.qtdAtual > 0) {
      throw new Error(
        'Não é possível remover um item com estoque. Registre a saída de toda a quantidade antes de remover.'
      )
    }

    const removido = QueryItem.removerItem(id)
    if (removido) {
      notificacoesAtivas.delete(id)
      this.emitirNotificacao(null)
    }
    return removido
  },

  // Mantido para compatibilidade com código anterior caso chamado como fábrica
  createControladorDeItem() {
    return this
  },

  // Suporte a métodos anteriores
  createItem(nome: string, tipo: string, qtd = 0) {
    return Item(nome, tipo, 0, qtd)
  },

  guardarItem(item: { nome: string; tipo: string; qtd?: number; preco?: number; qtdMinima?: number }) {
    return this.criarItem({
      nome: item.nome,
      categoria: item.tipo,
      preco: item.preco || 0,
      qtdMinima: item.qtdMinima || 1,
      qtdAtual: item.qtd || 0
    })
  }
}

export function createControladorDeItem() {
  return ControladorDeItem
}

export type ControladorDeItem = typeof ControladorDeItem
