import { app } from 'electron'
import { join } from 'path'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { Item, NovoItem, ResultadoCadastro } from '../models/Item'

const ITENS_INICIAIS: Item[] = [
  { id: 1, nome: 'Arroz Agulhinha Tipo 1 (Saco 5kg)', preco: 82.0, categoria: 'Alimentos Não Perecíveis', qtdAtual: 12, qtdMinima: 15 },
  { id: 2, nome: 'Filé de Salmão Fresco (Gros/Kg)', preco: 69.5, categoria: 'Carnes', qtdAtual: 42.6, qtdMinima: 10 },
  { id: 3, nome: 'Feijão Carioca (Saco 1kg)', preco: 9.5, categoria: 'Alimentos Não Perecíveis', qtdAtual: 8, qtdMinima: 20 },
  { id: 4, nome: 'Coca-Cola Lata 350ml', preco: 5.0, categoria: 'Bebidas', qtdAtual: 24, qtdMinima: 12 },
  { id: 5, nome: 'Alface Crespa Hidropônica', preco: 3.5, categoria: 'Vegetais', qtdAtual: 15, qtdMinima: 10 }
]

export class ControladorDeItem {
  private arquivo = join(app.getPath('userData'), 'estoque.json')
  private itens: Item[]

  constructor() {
    this.itens = this.carregar()
  }

  private carregar(): Item[] {
    try {
      if (existsSync(this.arquivo)) {
        return JSON.parse(readFileSync(this.arquivo, 'utf-8')) as Item[]
      }
    } catch (erro) {
      console.error('Falha ao ler estoque.json:', erro)
    }
    // Primeira execução: começa com os itens de exemplo
    writeFileSync(this.arquivo, JSON.stringify(ITENS_INICIAIS, null, 2))
    return [...ITENS_INICIAIS]
  }

  private salvar(): void {
    writeFileSync(this.arquivo, JSON.stringify(this.itens, null, 2))
  }

  listar(): Item[] {
    return this.itens
  }

  cadastrar(dados: NovoItem): ResultadoCadastro {
    const nome = String(dados.nome ?? '').trim()
    const preco = Number(dados.preco)
    const qtdAtual = Number(dados.qtdAtual)
    const qtdMinima = Number(dados.qtdMinima)

    if (!nome) return { ok: false, erro: 'Informe o nome do item.' }
    if ([preco, qtdAtual, qtdMinima].some((n) => Number.isNaN(n) || n < 0)) {
      return { ok: false, erro: 'Preço e quantidades devem ser números maiores ou iguais a zero.' }
    }
    if (this.itens.some((i) => i.nome.trim().toLowerCase() === nome.toLowerCase())) {
      return { ok: false, erro: 'Já existe um item com esse nome.' }
    }

    const id = this.itens.reduce((max, i) => Math.max(max, i.id), 0) + 1
    const item: Item = { id, nome, preco, categoria: dados.categoria, qtdAtual, qtdMinima }
    this.itens = [item, ...this.itens]
    this.salvar()
    return { ok: true, item }
  }

  atualizarQuantidade(id: number, novaQuantidade: number): Item | null {
    const qtd = Number(novaQuantidade)
    if (Number.isNaN(qtd) || qtd < 0) return null
    const alvo = this.itens.find((i) => i.id === id)
    if (!alvo) return null
    alvo.qtdAtual = qtd
    this.salvar()
    return alvo
  }
}