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