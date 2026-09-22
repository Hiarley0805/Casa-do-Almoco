import { Item } from '../models/Item.js'

export function createControladorDeItem() {
    let proximoId = 1 

    return {
        itensList: [],

        gerarId() {
            return proximoId++
        },

        listarItens() {
            return this.itensList
        },

        createItem(nome, tipo, qtd = 0) {
            return Item(nome, tipo, this.gerarId(), qtd)
        },

        guardarItem(item) {
            if (this.jaExiste(item) == true) {
                throw new Error(`Já existe um item "${item.nome}" do tipo "${item.tipo}"`)
            }
            this.itensList.push(item)
            return item
        },

        buscarPorId(id) {
            for (let i = 0; i < this.itensList.length; i++) {
                if (this.itensList[i].id === id) {
                    return this.itensList[i]
                }
            }
            return null
        },

        removerItem(id) {
            for (let i = 0; i < this.itensList.length; i++) {
                if (this.itensList[i].id === id) {
                    this.itensList.splice(i, 1)
                    return true
                }
            }
            return false
        },

        jaExiste(item) {
            for (let i = 0; i < this.itensList.length; i++) {
                if (this.compareItem(item, this.itensList[i]) == true) {
                    return true
                }
            }
            return false
        },

        getItem(item) {
            for (let i = 0; i < this.itensList.length; i++) {
                if (this.compareItem(item, this.itensList[i]) == true) {
                    return this.itensList[i]
                }
            }
            return null
        },

        compareItem(item1, item2) {
            if (item1.nome == item2.nome && item1.tipo == item2.tipo) {
                return true
            }
            return false
        }
    }
}
