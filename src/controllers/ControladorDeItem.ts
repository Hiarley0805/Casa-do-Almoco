import { getDatabase } from '../main/database'
import { ItemModel, NovoItemDTO, Item } from '../models/Item'

interface ItemDbRow {
  id: number
  nome: string
  categoria: string
  preco: number
  qtd_atual: number
  qtd_minima: number
  criado_em: string
  atualizado_em: string
}

function mapRowToItem(row: ItemDbRow | undefined | null): ItemModel | null {
  if (!row) return null
  return {
    id: row.id,
    nome: row.nome,
    categoria: row.categoria,
    tipo: row.categoria, // alias de compatibilidade com versões antigas
    preco: Number(row.preco),
    qtdAtual: Number(row.qtd_atual),
    qtd: Number(row.qtd_atual), // alias de compatibilidade
    qtdMinima: Number(row.qtd_minima),
    criadoEm: row.criado_em,
    atualizadoEm: row.atualizado_em
  }
}

function arredondarQtd(valor: number, casas = 3): number {
  const fator = Math.pow(10, casas)
  return Math.round(valor * fator) / fator
}

function categoriaAceitaDecimal(categoria: string): boolean {
  return categoria === 'Carnes' || categoria === 'Vegetais';
}

export const ControladorDeItem = {
  listarItens(): ItemModel[] {
    const db = getDatabase()
    const rows = db.prepare('SELECT * FROM itens ORDER BY id DESC').all() as ItemDbRow[]
    return rows.map((r) => mapRowToItem(r)!)
  },

  buscarPorId(id: number): ItemModel | null {
    const db = getDatabase()
    const row = db.prepare('SELECT * FROM itens WHERE id = ?').get(id) as ItemDbRow | undefined
    return mapRowToItem(row)
  },

  buscarPorNome(nome: string): ItemModel | null {
    const db = getDatabase()
    const row = db
      .prepare('SELECT * FROM itens WHERE LOWER(TRIM(nome)) = LOWER(TRIM(?))')
      .get(nome) as ItemDbRow | undefined
    return mapRowToItem(row)
  },

  jaExiste(
    nomeOuItem: string | { nome: string; categoria?: string; tipo?: string },
    categoria?: string
  ): boolean {
    const db = getDatabase()
    let nome: string
    let cat: string | undefined = categoria

    if (typeof nomeOuItem === 'object' && nomeOuItem !== null) {
      nome = nomeOuItem.nome
      cat = cat || nomeOuItem.categoria || nomeOuItem.tipo
    } else {
      nome = String(nomeOuItem)
    }

    if (cat) {
      const row = db
        .prepare(
          'SELECT id FROM itens WHERE LOWER(TRIM(nome)) = LOWER(TRIM(?)) AND LOWER(TRIM(categoria)) = LOWER(TRIM(?))'
        )
        .get(nome, cat)
      return !!row
    }

    const row = db
      .prepare('SELECT id FROM itens WHERE LOWER(TRIM(nome)) = LOWER(TRIM(?))')
      .get(nome)
    return !!row
  },

  getItem(item: { nome: string; tipo?: string; categoria?: string }): ItemModel | null {
    const cat = item.categoria || item.tipo
    if (cat) {
      const db = getDatabase()
      const row = db
        .prepare(
          'SELECT * FROM itens WHERE LOWER(TRIM(nome)) = LOWER(TRIM(?)) AND LOWER(TRIM(categoria)) = LOWER(TRIM(?))'
        )
        .get(item.nome, cat) as ItemDbRow | undefined
      return mapRowToItem(row)
    }
    return this.buscarPorNome(item.nome)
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

    const db = getDatabase()
    const stmt = db.prepare(`
      INSERT INTO itens (nome, categoria, preco, qtd_atual, qtd_minima)
      VALUES (?, ?, ?, ?, ?)
    `)

    const result = stmt.run(nome.trim(), categoria.trim(), preco || 0, qtdAtual || 0, qtdMinima)
    const novoItem = this.buscarPorId(Number(result.lastInsertRowid))
    if (!novoItem) {
      throw new Error('Erro ao recuperar o item recém-criado.')
    }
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

    const db = getDatabase()
    db.prepare('UPDATE itens SET qtd_atual = ? WHERE id = ?').run(novaQtd, id)

    const itemAtualizado = this.buscarPorId(id)
    return itemAtualizado!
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
    const db = getDatabase()
    const result = db.prepare('DELETE FROM itens WHERE id = ?').run(id)
    return result.changes > 0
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
