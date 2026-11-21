import { Router, Request, Response } from 'express'
import { ControladorDeItem } from '../controllers/itemControllers/ControladorDeItem'

const router = Router()

/**
 * @swagger
 * /api/itens:
 *   get:
 *     summary: Lista todos os itens do estoque
 *     tags: [Itens]
 *     responses:
 *       200:
 *         description: Lista de itens retornada com sucesso
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Item'
 */
router.get('/', (_req: Request, res: Response) => {
  try {
    const itens = ControladorDeItem.listarItens()
    res.json(itens)
  } catch (erro: any) {
    res.status(500).json({ message: erro.message || 'Erro ao listar itens.' })
  }
})

/**
 * @swagger
 * /api/itens/notificacoes:
 *   get:
 *     summary: Lista todos os itens em estado de alerta (quantidade atual menor ou igual à mínima)
 *     tags: [Itens]
 *     responses:
 *       200:
 *         description: Lista de notificações de itens abaixo ou igual ao estoque mínimo
 */
router.get('/notificacoes', (_req: Request, res: Response) => {
  try {
    const notificacoes = ControladorDeItem.listarNotificacoes()
    res.json(notificacoes)
  } catch (erro: any) {
    res.status(500).json({ message: erro.message || 'Erro ao listar notificações.' })
  }
})

/**
 * @swagger
 * /api/itens/{id}:
 *   get:
 *     summary: Busca um item pelo ID
 *     tags: [Itens]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID numérico do item
 *     responses:
 *       200:
 *         description: Item encontrado
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Item'
 *       400:
 *         description: ID inválido
 *       404:
 *         description: Item não encontrado
 */
router.get('/:id', (req: Request, res: Response) => {
  const id = Number(req.params.id)
  if (Number.isNaN(id)) {
    return res.status(400).json({ message: 'id inválido' })
  }

  const item = ControladorDeItem.buscarPorId(id)
  if (!item) {
    return res.status(404).json({ message: 'Item não encontrado' })
  }
  return res.json(item)
})

/**
 * @swagger
 * /api/itens:
 *   post:
 *     summary: Cadastra um novo item no estoque
 *     tags: [Itens]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/NovoItemInput'
 *     responses:
 *       201:
 *         description: Item criado com sucesso
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Item'
 *       400:
 *         description: Campos obrigatórios ausentes ou inválidos
 *       409:
 *         description: Item já existente (duplicidade impedida)
 */
router.post('/', (req: Request, res: Response) => {
  const { nome, categoria, tipo, unidade, preco, qtd, qtdAtual, qtdMinima } = req.body

  const cat = categoria || tipo
  if (!nome || !cat) {
    return res.status(400).json({ message: 'nome e categoria (ou tipo) são obrigatórios' })
  }

  const precoNum = preco !== undefined ? Number(preco) : 0
  const qtdAtualNum = qtdAtual !== undefined ? Number(qtdAtual) : (qtd !== undefined ? Number(qtd) : 0)
  const qtdMinNum = qtdMinima !== undefined ? Number(qtdMinima) : 1

  try {
    const item = ControladorDeItem.criarItem({
      nome: String(nome),
      categoria: String(cat),
      unidade,
      preco: precoNum,
      qtdAtual: qtdAtualNum,
      qtdMinima: qtdMinNum
    })
    return res.status(201).json(item)
  } catch (erro: any) {
    return res.status(409).json({ message: erro.message })
  }
})

/**
 * @swagger
 * /api/itens/{id}/quantidade:
 *   patch:
 *     summary: Atualiza a quantidade em estoque de um item
 *     tags: [Itens]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID numérico do item
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/AtualizarQuantidadeInput'
 *     responses:
 *       200:
 *         description: Quantidade atualizada com sucesso
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Item'
 *       400:
 *         description: Quantidade inválida ou ID inválido
 *       404:
 *         description: Item não encontrado
 */
router.patch('/:id/quantidade', (req: Request, res: Response) => {
  const id = Number(req.params.id)
  if (Number.isNaN(id)) {
    return res.status(400).json({ message: 'id inválido' })
  }

  const { novaQtd, qtd } = req.body
  const quantidade = novaQtd !== undefined ? Number(novaQtd) : (qtd !== undefined ? Number(qtd) : NaN)

  if (Number.isNaN(quantidade) || quantidade < 0) {
    return res.status(400).json({ message: 'A quantidade é obrigatória e não pode ser negativa' })
  }

  try {
    const itemAtualizado = ControladorDeItem.atualizarQuantidade(id, quantidade)
    return res.json(itemAtualizado)
  } catch (erro: any) {
    return res.status(400).json({ message: erro.message })
  }
})

/**
 * @swagger
 * /api/itens/{id}:
 *   delete:
 *     summary: Remove um item pelo ID
 *     tags: [Itens]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID numérico do item a ser removido
 *     responses:
 *       200:
 *         description: Item removido com sucesso
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/MensagemSucesso'
 *       400:
 *         description: ID inválido
 *       404:
 *         description: Item não encontrado
 */
router.delete('/:id', (req: Request, res: Response) => {
  const id = Number(req.params.id)
  if (Number.isNaN(id)) {
    return res.status(400).json({ message: 'id inválido' })
  }

  try {
    ControladorDeItem.removerItem(id)
    return res.json({ message: 'Item removido com sucesso' })
  } catch (erro: any) {
    if (erro.message === 'Item não encontrado.') {
      return res.status(404).json({ message: 'Item não encontrado' })
    }
    return res.status(400).json({ message: erro.message })
  }
})

export default router
