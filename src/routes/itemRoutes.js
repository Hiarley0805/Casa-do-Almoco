import { Router } from 'express'
import { createControladorDeItem } from '../controllers/ControladorDeItem.js'

const router = Router()

const controlador = createControladorDeItem()

router.get('/', (req, res) => {
    res.json(controlador.listarItens())
})

router.get('/:id', (req, res) => {
    const id = Number(req.params.id)
    if (Number.isNaN(id)) {
        return res.status(400).json({ message: 'id inválido' })
    }

    const item = controlador.buscarPorId(id)
    if (!item) {
        return res.status(404).json({ message: 'Item não encontrado' })
    }
    res.json(item)
})

router.post('/', (req, res) => {
    const { nome, tipo, qtd } = req.body

    if (!nome || !tipo) {
        return res.status(400).json({ message: 'nome e tipo são obrigatórios' })
    }

    try {
        const item = controlador.createItem(nome, tipo, qtd)
        controlador.guardarItem(item)
        res.status(201).json(item)
    } catch (erro) {
        res.status(409).json({ message: erro.message })
    }
})

router.delete('/:id', (req, res) => {
    const id = Number(req.params.id)
    if (Number.isNaN(id)) {
        return res.status(400).json({ message: 'id inválido' })
    }

    const removido = controlador.removerItem(id)
    if (!removido) {
        return res.status(404).json({ message: 'Item não encontrado' })
    }
    res.json({ message: 'Item removido com sucesso' })
})

export default router
