import {
  mensagemComponenteDuplicado,
  normalizarNomeCardapio,
  UNIDADES_PERMITIDAS,
  type UnidadeComponente
} from '../../../models/Prato'
import {
  unidadeEstoqueValida,
  unidadesCompativeis,
  validarPrecisaoQtd,
  validarCasasDecimaisQtd
} from '../../../models/Unidade'
import type { ItemData } from '../../../preload/index.d'
import type { ComponenteCadastrado, ComponentePrato } from '../views/Cardapio'

export type ComponenteFormulario = Omit<ComponentePrato, 'quantidade'> & {
  quantidade: string
  componenteCadastradoId?: number | string
}

export function parseDecimal(texto: string): number {
  const valor = texto.trim().replace(',', '.')
  return /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(valor) ? Number(valor) : NaN
}

export function normalizarPrecoDigitado(texto: string): string {
  return texto.replace(/^0+(?=\d)/, '')
}

export function selecionarInsumo(
  componente: ComponenteFormulario,
  insumo: ItemData
): ComponenteFormulario {
  return {
    ...componente,
    itemId: insumo.id,
    componenteCadastradoId: undefined,
    nome: insumo.nome,
    unidade: insumo.unidade,
    quantidade: '',
    preco: undefined
  }
}

export function selecionarComponenteCadastrado(
  componente: ComponenteFormulario,
  cadastrado: ComponenteCadastrado
): ComponenteFormulario {
  return {
    ...componente,
    itemId: undefined,
    componenteCadastradoId: Number(cadastrado.id),
    nome: cadastrado.nome,
    unidade: 'unid.',
    quantidade: componente.quantidade || '1',
    preco: cadastrado.custo ?? cadastrado.valor
  }
}

export function validarComponentes(
  componentes: ComponenteFormulario[],
  exigirVinculo = false
): ComponentePrato[] {
  const nomes = new Set<string>()
  return componentes.map(
    ({ nome, quantidade, unidade, itemId, id, componenteCadastradoId, preco }) => {
      const nomeLimpo = nome.trim().replace(/\s+/g, ' ')
      if (
        !nomeLimpo ||
        (exigirVinculo && itemId === undefined && componenteCadastradoId === undefined)
      ) {
        throw new Error(
          'Selecione um componente cadastrado ou ingrediente do estoque para cada item.'
        )
      }
      const chave = normalizarNomeCardapio(nomeLimpo)
      if (nomes.has(chave)) throw new Error(mensagemComponenteDuplicado(nomeLimpo))
      nomes.add(chave)
      const qtd = parseDecimal(quantidade)
      if (!Number.isFinite(qtd) || qtd <= 0) {
        throw new Error('A quantidade de cada componente deve ser maior que zero.')
      }
      if (!unidade) throw new Error('Selecione a unidade de cada componente.')
      if (componenteCadastradoId !== undefined && unidade !== 'unid.')
        throw new Error('Informe o componente em porções (unid.).')
      validarCasasDecimaisQtd(qtd)
      if (unidadeEstoqueValida(unidade)) validarPrecisaoQtd(qtd, unidade)
      return componenteCadastradoId !== undefined
        ? {
            id,
            itemId: undefined,
            componenteCadastradoId: Number(componenteCadastradoId),
            nome: nomeLimpo,
            quantidade: qtd,
            unidade,
            preco
          }
        : { id, itemId, nome: nomeLimpo, quantidade: qtd, unidade }
    }
  )
}

export function opcoesUnidade(insumo: ItemData | undefined): readonly UnidadeComponente[] {
  return insumo ? unidadesCompativeis(insumo.unidade) : UNIDADES_PERMITIDAS
}
