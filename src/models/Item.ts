
export interface ItemModel {
  id: number
  nome: string
  categoria: string
  tipo?: string
  preco: number
  qtdAtual: number
  qtd?: number
  qtdMinima: number
  criadoEm?: string
  atualizadoEm?: string
}

export interface NovoItemDTO {
  nome: string
  categoria: string
  preco: number
  qtdMinima: number
  qtdAtual?: number
}

// Função de compatibilidade com o modelo original
export function Item(nome: string, tipo: string, id: number, qtd = 0, preco = 0, qtdMinima = 0) {
  return {
    id,
    nome,
    tipo,
    categoria: tipo,
    preco,
    qtd,
    qtdAtual: qtd,
    qtdMinima,

    getNome() {
      return this.nome
    },
    getTipo() {
      return this.tipo
    },
    getId() {
      return this.id
    },
    getQtd() {
      return this.qtd
    },
    adicionarQtd(quantidade: number) {
      this.qtd += quantidade
      this.qtdAtual = this.qtd
      return this.qtd
    },
    removerQtd(quantidade: number) {
      if (quantidade > this.qtd) {
        throw new Error('Quantidade insuficiente em estoque')
      }
      this.qtd -= quantidade
      this.qtdAtual = this.qtd
      return this.qtd
    },
    toString() {
      return `Item:{id: ${this.id}, nome: ${this.nome}, categoria: ${this.categoria}, qtd: ${this.qtd}}`
    }
  }
}
export interface Item {
    nome: string
    tipo: string
    id: number
    qtd: number

    getNome(): string
    getTipo(): string
    getId(): number
    getQtd(): number
    adicionarQtd(quantidade: number): number
    removerQtd(quantidade: number): number
    toString(): string
}

export function Item(nome: string, tipo: string, id: number, qtd: number = 0): Item {
    return {
        nome,
        tipo,
        id,
        qtd,

        getNome() {
            return this.nome
        },
        getTipo() {
            return this.tipo
        },
        getId() {
            return this.id
        },
        getQtd() {
            return this.qtd
        },
        adicionarQtd(quantidade: number) {
            this.qtd += quantidade
            return this.qtd
        },
        removerQtd(quantidade: number) {
            if (quantidade > this.qtd) {
                throw new Error('Quantidade insuficiente em estoque')
            }
            this.qtd -= quantidade
            return this.qtd
        },
        toString() {
            return `Item:{nome: ${this.nome}, tipo: ${this.tipo}, qtd: ${this.qtd}}`
        }
    }
}
>>>>>>> 810052b (fix/Corrigindo arquivos)
