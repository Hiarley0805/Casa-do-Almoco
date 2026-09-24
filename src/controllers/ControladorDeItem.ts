import { Item, Item as ItemFactory } from '../models/Item.js'

export interface ControladorDeItem {
    itensList: Item[]

    gerarId(): number
    listarItens(): Item[]
    createItem(nome: string, tipo: string, qtd?: number): Item
    guardarItem(item: Item): Item
    buscarPorId(id: number): Item | null
    removerItem(id: number): boolean
    jaExiste(item: Item): boolean
    getItem(item: Item): Item | null
    compareItem(item1: Item, item2: Item): boolean
}

export function createControladorDeItem(): ControladorDeItem {
    let proximoId = 1

    return {
        itensList: [],

        gerarId() {
            return proximoId++
        },

        listarItens() {
            return this.itensList
        },

        createItem(nome: string, tipo: string, qtd: number = 0) {
            return ItemFactory(nome, tipo, this.gerarId(), qtd)
        },

        guardarItem(item: Item) {
            if (this.jaExiste(item) == true) {
                throw new Error(`Já existe um item "${item.nome}" do tipo "${item.tipo}"`)
            }
            this.itensList.push(item)
            return item
        },

        buscarPorId(id: number) {
            for (let i = 0; i < this.itensList.length; i++) {
                if (this.itensList[i].id === id) {
                    return this.itensList[i]
                }
            }
            return null
        },

        removerItem(id: number) {
            for (let i = 0; i < this.itensList.length; i++) {
                if (this.itensList[i].id === id) {
                    this.itensList.splice(i, 1)
                    return true
                }
            }
            return false
        },

        jaExiste(item: Item) {
            for (let i = 0; i < this.itensList.length; i++) {
                if (this.compareItem(item, this.itensList[i]) == true) {
                    return true
                }
            }
            return false
        },

        getItem(item: Item) {
            for (let i = 0; i < this.itensList.length; i++) {
                if (this.compareItem(item, this.itensList[i]) == true) {
                    return this.itensList[i]
                }
            }
            return null
        },

        compareItem(item1: Item, item2: Item) {
            if (item1.nome == item2.nome && item1.tipo == item2.tipo) {
                return true
            }
            return false
        }
    }
}