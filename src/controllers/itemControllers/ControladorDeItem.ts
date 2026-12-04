import { ItemModel, NovoItemDTO, Item } from '../../models/Item'
import { getDatabase } from '../../main/database'
import { QueryFinanceiro } from '../../models/queryFinanceiro/queryFinanceiro'
import {
  QueryHistoricoEstoque,
  type MovimentacaoEstoqueModel
} from '../../models/queryItems/queryHistoricoEstoque'
import { QueryItem } from '../../models/queryItems/queryItem'
import { QueryUsuario } from '../../models/queryUser/queryUsuario'
import { arredondarQtd, unidadeEstoqueValida, unidadeLegada, validarPrecisaoQtd, type UnidadeEstoque } from '../../models/Unidade'
import { NotificacaoItemDTO } from './itemControllersDto/ItemDTO'

export type { NotificacaoItemDTO }

type OuvinteNotificacao = (
  notificacao: NotificacaoItemDTO | null,
  notificacoes: NotificacaoItemDTO[]
) => void

const notificacoesAtivas = new Map<number, NotificacaoItemDTO>()
const ouvintesNotificacao = new Set<OuvinteNotificacao>()

function identificarResponsavel(responsavel: string | number): { responsavel: string; userId?: number } {
  // Mantém os rótulos dos chamadores internos anteriores; o IPC exige o ID da sessão.
  if (typeof responsavel === 'string') return { responsavel }
  if (!Number.isSafeInteger(responsavel) || responsavel <= 0) {
    throw new Error('Identificador de usuário inválido.')
  }
  const usuario = QueryUsuario.buscarPorId(responsavel)
  if (!usuario) throw new Error('Usuário não encontrado.')
  return { responsavel: usuario.nome, userId: usuario.id }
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

  listarMovimentacoes(): MovimentacaoEstoqueModel[] {
    return QueryHistoricoEstoque.listarMovimentacoes()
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

    if (typeof nome !== 'string' || !nome.trim()) {
      throw new Error('O nome do item é obrigatório.')
    }
    if (typeof categoria !== 'string' || !categoria.trim()) {
      throw new Error('A categoria é obrigatória.')
    }
    const { unidade = unidadeLegada(categoria.trim()) } = dados
    if (!unidadeEstoqueValida(unidade)) throw new Error('A unidade de estoque é inválida.')

    const minima = Number.isFinite(qtdMinima) ? arredondarQtd(qtdMinima) : NaN
    const atual = Number.isFinite(qtdAtual) ? arredondarQtd(qtdAtual) : NaN
    if (!Number.isFinite(qtdMinima) || !Number.isFinite(minima) || minima <= 0) {
      throw new Error('A quantidade mínima deve ser maior que zero.')
    }
    if (!Number.isFinite(preco) || preco < 0) {
      throw new Error('O preço não pode ser negativo.')
    }
    if (!Number.isFinite(qtdAtual) || !Number.isFinite(atual) || qtdAtual < 0) {
      throw new Error('A quantidade atual deve ser um número maior ou igual a zero.')
    }
    validarPrecisaoQtd(qtdMinima, unidade)
    validarPrecisaoQtd(qtdAtual, unidade)
    if (this.jaExiste(nome.trim(), categoria.trim())) {
      throw new Error(`ITEM JÁ EXISTENTE! IMPEDIDO DUPLICIDADE. POR FAVOR, EDITE O ITEM EXISTENTE.`)
    }

    const novoItem = QueryItem.inserirItem({
      nome: nome.trim(),
      categoria: categoria.trim(),
      unidade,
      preco: preco || 0,
      qtdAtual: atual,
      qtdMinima: minima
    })
    if (!novoItem) {
      throw new Error('Erro ao recuperar o item recém-criado.')
    }
    if (novoItem.qtdAtual > 0) {
      QueryHistoricoEstoque.registrar({
        itemId: novoItem.id,
        itemNome: novoItem.nome,
        tipo: 'ENTRADA',
        quantidade: novoItem.qtdAtual,
        unidade: novoItem.unidade,
        responsavel: 'Cadastro Inicial'
      })
    }
    this.notificacao(novoItem)
    return novoItem
  },

  atualizarQuantidade(id: number, novaQtd: number, responsavel = 'Ajuste Manual'): ItemModel {
    const qtd = Number.isFinite(novaQtd) ? arredondarQtd(novaQtd) : NaN
    if (!Number.isFinite(novaQtd) || !Number.isFinite(qtd) || novaQtd < 0) {
      throw new Error('A quantidade não pode ser negativa.')
    }

    const anterior = QueryItem.buscarPorId(id)
    const itemAtualizado = QueryItem.atualizarQuantidade(id, novaQtd)
    if (!itemAtualizado) {
      throw new Error('Item não encontrado.')
    }
    if (anterior) {
      const variacao = arredondarQtd(itemAtualizado.qtdAtual - anterior.qtdAtual)
      if (variacao !== 0) {
        QueryHistoricoEstoque.registrar({
          itemId: itemAtualizado.id,
          itemNome: itemAtualizado.nome,
          tipo: variacao > 0 ? 'ENTRADA' : 'SAIDA',
          quantidade: Math.abs(variacao),
          unidade: itemAtualizado.unidade,
          responsavel
        })
      }
    }
    this.notificacao(itemAtualizado)
    return itemAtualizado
  },

  atualizarUnidade(id: number, unidade: UnidadeEstoque): ItemModel {
    if (!unidadeEstoqueValida(unidade)) throw new Error('A unidade de estoque é inválida.')
    const atualizado = QueryItem.atualizarUnidade(id, unidade)
    if (!atualizado) throw new Error('Item não encontrado.')
    this.notificacao(atualizado)
    return atualizado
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

  registrarEntrada(id: number, quantidade: number, responsavel: string | number = 'Estoque'): ItemModel {
    const qtd = typeof quantidade === 'number' ? arredondarQtd(quantidade) : NaN
    if (!Number.isFinite(qtd) || qtd <= 0) {
      throw new Error('A quantidade deve ser maior que zero.')
    }

    const item = getDatabase().transaction(() => {
      const autor = identificarResponsavel(responsavel)
      const atualizado = QueryItem.movimentarQuantidade(id, quantidade)
      if (!atualizado) throw new Error('Item não encontrado.')
      QueryHistoricoEstoque.registrar({
        itemId: atualizado.id,
        itemNome: atualizado.nome,
        tipo: 'ENTRADA',
        quantidade: qtd,
        unidade: atualizado.unidade,
        ...autor
      })
      if (atualizado.preco > 0) {
        QueryFinanceiro.registrarDespesa(
          qtd * atualizado.preco,
          atualizado.categoria,
          `Entrada de estoque: ${atualizado.nome} (${qtd} ${atualizado.unidade})`,
          atualizado.id
        )
      }
      return atualizado
    }).immediate()
    this.notificacao(item)
    return item
  },

  registrarSaida(id: number, quantidade: number, responsavel: string | number = 'Estoque'): ItemModel {
    const qtd = typeof quantidade === 'number' ? arredondarQtd(quantidade) : NaN
    if (!Number.isFinite(qtd) || qtd <= 0) {
      throw new Error('A quantidade deve ser maior que zero.')
    }

    const item = getDatabase().transaction(() => {
      const autor = identificarResponsavel(responsavel)
      const atualizado = QueryItem.movimentarQuantidade(id, -quantidade)
      if (!atualizado) throw new Error('Item não encontrado.')
      QueryHistoricoEstoque.registrar({
        itemId: atualizado.id,
        itemNome: atualizado.nome,
        tipo: 'SAIDA',
        quantidade: qtd,
        unidade: atualizado.unidade,
        ...autor
      })
      return atualizado
    }).immediate()
    this.notificacao(item)
    return item
  },

  removerItem(id: number): boolean {
    try {
      if (!QueryItem.removerItem(id)) throw new Error('Item não encontrado.')
    } catch (error) {
      if ((error as { code?: string } | null)?.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
        throw new Error('Não é possível remover o item, pois está em uso.')
      }
      throw error
    }
    notificacoesAtivas.delete(id)
    this.emitirNotificacao(null)
    return true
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
