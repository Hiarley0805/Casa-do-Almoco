import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import CustoIngredientePrato from './CustoIngredientePrato'
import SeletorIngredientePrato from './SeletorIngredientePrato'
import {
  selecionarComponenteCadastrado,
  selecionarInsumo,
  validarComponentes
} from '../utils/componentesPrato'
import type { ItemData } from '../../../preload/index.d'

describe('componentes nos modais do Cardápio', () => {
  const insumo: ItemData = {
    id: 1, nome: 'Feijão', categoria: 'Alimentos Não Perecíveis',
    unidade: 'kg', preco: 0, qtdAtual: 5, qtdMinima: 1
  }

  it('valida o cadastro com ingrediente selecionado sem preço manual', () => {
    const novo = selecionarInsumo({ nome: '', quantidade: '', unidade: 'unid.' }, insumo)
    expect(validarComponentes([{ ...novo, quantidade: '250', unidade: 'g' }], true)).toEqual([
      { id: undefined, itemId: 1, nome: 'Feijão', quantidade: 250, unidade: 'g' }
    ])
    expect(() => validarComponentes([{ ...novo, quantidade: '0' }], true)).toThrow('maior que zero')
  })

  it('orienta a ajustar a quantidade quando o componente já está no formulário', () => {
    const ingrediente = { itemId: 1, nome: 'Feijão', quantidade: '1', unidade: 'kg' } as const
    expect(() => validarComponentes([ingrediente, { ...ingrediente, quantidade: '2' }]))
      .toThrow(new Error('O componente "Feijão" já foi adicionado ao prato. Ajuste a quantidade do componente existente.'))
  })

  it('bloqueia meio ovo no formulário antes do envio', () => {
    const ovo = { itemId: 2, nome: 'Ovo', quantidade: '0,5', unidade: 'unid.' } as const
    expect(() => validarComponentes([ovo])).toThrow('inteiro')
  })

  it('edita a quantidade de um ingrediente legado sem reenviar o custo cadastrado', () => {
    const [componente] = validarComponentes([
      { id: '42', nome: 'Feijão', quantidade: '1,25', unidade: 'kg', preco: 12.5 }
    ])
    expect(componente.quantidade).toBe(1.25)
    expect(componente).not.toHaveProperty('preco')
  })

  it('exibe o custo por unidade do estoque e o custo legado em modo somente leitura', () => {
    const vinculado = renderToStaticMarkup(createElement(CustoIngredientePrato, { insumo }))
    expect(vinculado).toContain('Custo no estoque')
    expect(vinculado).toContain('0,00')
    expect(vinculado).toContain('/ kg')
    expect(vinculado).not.toContain('<input')

    const legado = renderToStaticMarkup(createElement(CustoIngredientePrato, { precoRegistrado: 12.5 }))
    expect(legado).toContain('Custo registrado')
    expect(legado).toContain('12,50')
  })

  it('exibe componentes cadastrados no seletor ao adicionar componente ao prato e valida o cadastro', () => {
    const cadastrado = {
      id: 9,
      nome: 'Bacon Extra',
      valor: 9,
      custo: 6.5,
      receitaConfigurada: true
    }
    const html = renderToStaticMarkup(
      createElement(SeletorIngredientePrato, {
        componente: { nome: '', quantidade: '', unidade: 'unid.' },
        insumos: [insumo],
        componentesCadastrados: [cadastrado],
        onSelecionar: () => undefined,
        onSelecionarComponenteCadastrado: () => undefined
      })
    )
    expect(html).toContain('Componentes cadastrados')
    expect(html).toContain('Bacon Extra')
    expect(html).toContain('6,50')

    const selecionado = selecionarComponenteCadastrado(
      { nome: '', quantidade: '', unidade: 'unid.' },
      cadastrado
    )
    expect(validarComponentes([selecionado], true)).toEqual([
      {
        id: undefined,
        itemId: undefined,
        componenteCadastradoId: 9,
        nome: 'Bacon Extra',
        quantidade: 1,
        unidade: 'unid.',
        preco: 6.5
      }
    ])
  })
})

it('preserva ID do componente na edição e não infere vínculo pelo nome de um legado', () => {
  const legado = { nome: 'Baião', quantidade: '2', unidade: 'unid.' as const, preco: 7 }
  const cadastrado = { id: 42, nome: 'Baião', valor: 7, custo: 5, receitaConfigurada: true }
  const html = renderToStaticMarkup(
    createElement(SeletorIngredientePrato, {
      componente: legado,
      insumos: [],
      componentesCadastrados: [cadastrado],
      onSelecionar: () => undefined
    })
  )
  expect(html).toContain('sem vínculo com o estoque')
  expect(
    validarComponentes([selecionarComponenteCadastrado(legado, cadastrado)], true)[0]
  ).toMatchObject({ componenteCadastradoId: 42, quantidade: 2, preco: 5, unidade: 'unid.' })
})

it('mostra componente antigo como pendente e desabilitado, sem esconder o registro', () => {
  const html = renderToStaticMarkup(
    createElement(SeletorIngredientePrato, {
      componente: { nome: '', quantidade: '', unidade: 'unid.' },
      insumos: [],
      componentesCadastrados: [{ id: 99, nome: 'Legado', valor: 7, receitaConfigurada: false }],
      onSelecionar: () => undefined
    })
  )
  expect(html).toContain('value="comp:99" disabled=""')
  expect(html).toContain('configure a receita')
})
