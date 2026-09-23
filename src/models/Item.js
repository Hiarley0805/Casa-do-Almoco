
export function Item(nome, tipo, id, qtd = 0) {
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
        adicionarQtd(quantidade) {
            this.qtd += quantidade
            return this.qtd
        },
        removerQtd(quantidade) {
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
