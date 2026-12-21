import { getDatabase } from '../../main/database'
import { ErroEstoque } from '../Item'
import type { IngredienteComponenteInput } from '../Prato'
import {
  converterQuantidade,
  validarCasasDecimaisQtd,
  validarPrecisaoQtd,
  unidadeEstoqueValida
} from '../Unidade'
import { QueryItem } from '../queryItems/queryItem'
import type { ConsumoInsumo } from '../decorators'

/** Uma única conversão para validação, custo e baixa. Custo só é arredondado no total. */
export function resolverIngredientes(
  ingredientes: readonly IngredienteComponenteInput[],
  porcoes = 1
): {
  consumos: ConsumoInsumo[]
  custo: number
} {
  if (!Array.isArray(ingredientes) || ingredientes.length === 0) {
    throw new ErroEstoque('Cadastre pelo menos um ingrediente do estoque na receita do componente.')
  }
  if (!Number.isFinite(porcoes) || porcoes <= 0)
    throw new Error('A quantidade de porções deve ser maior que zero.')
  validarCasasDecimaisQtd(porcoes)
  const vistos = new Set<number>()
  let custo = 0
  const consumos = ingredientes.map((ingrediente): ConsumoInsumo => {
    if (!ingrediente || !Number.isSafeInteger(ingrediente.itemId) || ingrediente.itemId <= 0) {
      throw new Error('Ingrediente do estoque inválido.')
    }
    const insumo = QueryItem.buscarPorId(ingrediente.itemId)
    if (!insumo) throw new ErroEstoque('Ingrediente não encontrado no estoque.')
    if (vistos.has(insumo.id))
      throw new Error(
        `O ingrediente "${insumo.nome}" já foi adicionado. Ajuste a quantidade existente.`
      )
    vistos.add(insumo.id)
    if (!Number.isFinite(ingrediente.quantidade) || ingrediente.quantidade <= 0) {
      throw new Error('A quantidade do ingrediente deve ser finita e maior que zero.')
    }
    if (!unidadeEstoqueValida(ingrediente.unidade))
      throw new Error('A unidade do ingrediente é inválida.')
    validarPrecisaoQtd(ingrediente.quantidade, ingrediente.unidade)
    const convertido = converterQuantidade(
      ingrediente.quantidade,
      ingrediente.unidade,
      insumo.unidade
    )
    if (convertido === null)
      throw new ErroEstoque(
        `A unidade "${ingrediente.unidade}" de "${insumo.nome}" é incompatível com o estoque (${insumo.unidade}).`
      )
    const quantidade = convertido * porcoes
    custo += quantidade * insumo.preco
    return { itemId: insumo.id, nome: insumo.nome, unidade: insumo.unidade, quantidade }
  })
  if (!Number.isFinite(custo)) throw new Error('O custo da receita é inválido.')
  return { consumos, custo }
}

export function resolverReceitaComponente(
  id: number,
  porcoes = 1
): ReturnType<typeof resolverIngredientes> {
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('Componente cadastrado inválido.')
  const db = getDatabase()
  const componente = db
    .prepare('SELECT nome FROM cardapio_componentes_cadastro WHERE id = ?')
    .get(id) as { nome: string } | undefined
  if (!componente) throw new Error('Componente cadastrado não encontrado.')
  const ingredientes = db
    .prepare(
      'SELECT item_id AS itemId, quantidade, unidade FROM cardapio_componente_ingredientes WHERE componente_id = ? ORDER BY id'
    )
    .all(id) as IngredienteComponenteInput[]
  if (!ingredientes.length)
    throw new ErroEstoque(
      `Configure os ingredientes do componente "${componente.nome}" antes de utilizá-lo.`
    )
  return resolverIngredientes(ingredientes, porcoes)
}
