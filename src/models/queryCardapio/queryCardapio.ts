import { getDatabase } from '../../main/database'

interface ComponentePrato {
  id: number
  nome: string
  quantidade: number
}

interface Prato {
  id: number
  nome: string
  preco: number
  componentes: ComponentePrato[]
}

export const QueryCardapio = {
  buscarPratoPorId(id: number): Prato | null {
    const db = getDatabase()
    const prato = db.prepare('SELECT id, nome, preco FROM cardapio_pratos WHERE id = ?').get(id) as
      | Omit<Prato, 'componentes'>
      | undefined
    if (!prato) return null

    const componentes = db
      .prepare(
        `SELECT itens.id, itens.nome, componentes.quantidade
         FROM cardapio_componentes AS componentes
         JOIN itens ON itens.id = componentes.item_id
         WHERE componentes.prato_id = ?
         ORDER BY componentes.id`
      )
      .all(id) as ComponentePrato[]

    return { ...prato, componentes }
  }
}
