import { describe, expect, it } from 'vitest'
import {
  arrayIpc,
  componenteCardapioIpc,
  idIpc,
  itensPedidoIpc,
  novoItemIpc,
  novoUsuarioIpc,
  numeroIpc,
  numeroPositivoIpc,
  pratoIpc,
  primeiroUsuarioIpc,
  registroIpc,
  textoIpc
} from './validacaoIpc'

describe('registroIpc', () => {
  it('aceita um objeto', () => {
    const dados = { id: 1 }
    expect(registroIpc(dados)).toBe(dados)
  })

  it.each([{ valor: null }, { valor: [] }, { valor: 'texto' }, { valor: 1 }])(
    'rejeita $valor como registro',
    ({ valor }) => expect(() => registroIpc(valor)).toThrow('Dados da operação inválidos.')
  )
})

describe('idIpc', () => {
  it('aceita um inteiro positivo', () => {
    expect(idIpc(1)).toBe(1)
  })

  it.each([0, -1, '1', 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
    'rejeita %s como identificador',
    (valor) => expect(() => idIpc(valor, 'Número da mesa')).toThrow('Número da mesa inválido.')
  )
})

describe('textoIpc', () => {
  it.each(['texto', ''])('aceita a string "%s"', (valor) => {
    expect(textoIpc(valor, 'O nome')).toBe(valor)
  })

  it.each([null, 1, { nome: 'texto' }])('rejeita %s como texto', (valor) => {
    expect(() => textoIpc(valor, 'O nome')).toThrow('O nome deve ser informado como texto.')
  })
})

describe('numeroPositivoIpc', () => {
  it.each([1, 1.5])('aceita %s', (valor) => {
    expect(numeroPositivoIpc(valor, 'A quantidade')).toBe(valor)
  })

  it.each([0, -1, '1', null, NaN, Infinity, -Infinity])('rejeita %s', (valor) => {
    expect(() => numeroPositivoIpc(valor, 'A quantidade'))
      .toThrow('A quantidade deve ser um número finito maior que zero.')
  })
})

describe('numeroIpc', () => {
  it.each([0, 1, 1.5])('aceita %s', (valor) => {
    expect(numeroIpc(valor, 'O preço')).toBe(valor)
  })

  it.each([-1, '1', null, NaN, Infinity, -Infinity])('rejeita %s', (valor) => {
    expect(() => numeroIpc(valor, 'O preço'))
      .toThrow('O preço deve ser um número finito maior ou igual a zero.')
  })
})

describe('arrayIpc', () => {
  it('aceita uma lista não vazia e deixa a validação dos elementos ao chamador', () => {
    const lista = [null]
    expect(arrayIpc(lista, 'A lista')).toBe(lista)
  })

  it.each([{ valor: [] }, { valor: null }, { valor: {} }, { valor: 'texto' }, { valor: 1 }])(
    'rejeita $valor como lista',
    ({ valor }) => expect(() => arrayIpc(valor, 'A lista')).toThrow('A lista deve ser uma lista não vazia.')
  )
})

describe('dados de estoque e usuários', () => {
  it('valida os campos do cadastro de estoque, incluindo os opcionais', () => {
    const dados = { nome: 'Arroz', categoria: 'Alimentos', preco: 0, qtdMinima: 0.5 }
    expect(novoItemIpc(dados)).toEqual(dados)
    expect(novoItemIpc({ ...dados, unidade: 'kg', qtdAtual: 0 })).toMatchObject({ unidade: 'kg', qtdAtual: 0 })
    expect(() => novoItemIpc({ ...dados, unidade: 'litros' })).toThrow('unidade de estoque é inválida')
    expect(() => novoItemIpc({ ...dados, qtdAtual: -1 })).toThrow('A quantidade atual')
    expect(() => novoItemIpc({ ...dados, preco: '0' })).toThrow('O preço')
  })

  it('valida os campos e só aceita perfis reconhecidos no cadastro de usuários', () => {
    const dados = { nome: 'Ana', email: 'ana@example.com', senha: '1234' }
    expect(primeiroUsuarioIpc({ ...dados, perfil: 'Funcionário' })).toEqual(dados)
    expect(novoUsuarioIpc({ ...dados, perfil: 'Dono' })).toEqual({ ...dados, perfil: 'Dono' })
    expect(() => primeiroUsuarioIpc({ ...dados, senha: 1234 }))
      .toThrow('O campo de senha deve ser informado como texto.')
    expect(() => novoUsuarioIpc({ ...dados, perfil: 'Administrador' })).toThrow('Perfil inválido.')
  })
})

describe('dados de pedidos', () => {
  it('aceita itens do cardápio e avulsos, inclusive preço zero e pratoId omitido', () => {
    const itens = [
      { pratoId: 1, quantidade: 2 },
      { pratoId: null, itemId: 2, quantidade: 1, nome: 'Cortesia', precoUnitario: 0 },
      { quantidade: 1.5, nome: 'Porção extra', precoUnitario: 10.5 }
    ]
    expect(itensPedidoIpc(itens)).toEqual(itens)
  })

  it('encaminha o ID e o nome curto do avulso vinculado para a consulta do cadastro', () => {
    const item = { pratoId: null, itemId: 2, nome: 'Pó', quantidade: 0.125, precoUnitario: 10 }
    expect(itensPedidoIpc([item])).toEqual([item])
  })

  it('valida adicionais de estoque, livre e desconto em itens do pedido', () => {
    const itens = [
      {
        pratoId: 1,
        quantidade: 1,
        adicionais: [
          { tipo: 'estoque' as const, itemId: 3, quantidade: 0.2, unidade: 'kg' as const, precoAdicional: 5, descricao: 'Bacon' },
          { tipo: 'livre' as const, descricao: 'Molho Especial', precoAdicional: 2.5 },
          { tipo: 'desconto' as const, percentual: 10, descricao: 'Fidelidade' }
        ]
      }
    ]
    expect(itensPedidoIpc(itens)).toEqual(itens)
    expect(() =>
      itensPedidoIpc([{ pratoId: 1, quantidade: 1, adicionais: [{ tipo: 'invalido' }] }])
    ).toThrow('Tipo de adicional inválido')
    expect(() =>
      itensPedidoIpc([{ pratoId: 1, quantidade: 1, adicionais: [{ tipo: 'desconto', percentual: 120 }] }])
    ).toThrow('percentual de desconto')
  })

  it.each([
    { itens: [], mensagem: 'lista não vazia' },
    { itens: [null], mensagem: 'Dados da operação inválidos' },
    { itens: Array(1), mensagem: 'Dados da operação inválidos' },
    { itens: [{ itemId: '2', quantidade: 1, nome: 'Extra', precoUnitario: 5 }], mensagem: 'Item do estoque inválido' },
    { itens: [{ pratoId: '1', quantidade: 1 }], mensagem: 'Identificador de prato inválido' },
    { itens: [{ pratoId: 1, quantidade: '2' }], mensagem: 'A quantidade do item' },
    { itens: [{ quantidade: 1, precoUnitario: 0 }], mensagem: 'O nome do item avulso' },
    { itens: [{ quantidade: 1, nome: 'Porção extra', precoUnitario: -1 }], mensagem: 'O preço unitário' }
  ])('rejeita dados inválidos de um item ($mensagem)', ({ itens, mensagem }) => {
    expect(() => itensPedidoIpc(itens)).toThrow(mensagem)
  })
})

describe('dados de cardápio', () => {
  const ingrediente = { itemId: 1, nome: 'Feijão', quantidade: 100, unidade: 'g' }
  const prato = { nome: 'Feijoada', preco: 30, componentes: [ingrediente] }

  it('ignora o custo enviado para ingrediente vinculado e preserva zero explícito no legado', () => {
    expect(pratoIpc({ ...prato, componentes: [{ ...ingrediente, preco: 99 }] }).componentes)
      .toEqual([ingrediente])
    const legado = { nome: 'Feijão', quantidade: 100, unidade: 'g', preco: 0 }
    expect(pratoIpc({ ...prato, componentes: [legado] }).componentes).toEqual([legado])
  })

  it('aceita prato sem componentes (lista vazia ou omitida)', () => {
    expect(pratoIpc({ nome: 'Feijoada', preco: 30, componentes: [] })).toEqual({
      nome: 'Feijoada',
      preco: 30,
      componentes: []
    })
    expect(pratoIpc({ nome: 'Feijoada', preco: 30 })).toEqual({
      nome: 'Feijoada',
      preco: 30,
      componentes: []
    })
  })

  it.each([
    { dados: null, mensagem: 'Dados da operação inválidos' },
    { dados: { ...prato, preco: '30' }, mensagem: 'O preço do prato' },
    { dados: { ...prato, componentes: {} }, mensagem: 'A lista de componentes é inválida' },
    { dados: { ...prato, componentes: [null] }, mensagem: 'Dados da operação inválidos' },
    { dados: { ...prato, componentes: [{ ...ingrediente, itemId: '1' }] }, mensagem: 'Identificador de ingrediente inválido' },
    { dados: { ...prato, componentes: [{ ...ingrediente, quantidade: 0 }] }, mensagem: 'A quantidade do componente' },
    { dados: { ...prato, componentes: [{ ...ingrediente, unidade: 3 }] }, mensagem: 'O campo de unidade do componente' },
    { dados: { ...prato, componentes: [{ ...ingrediente, itemId: undefined, preco: -1 }] }, mensagem: 'O preço do componente' }
  ])('rejeita campos inválidos do prato ($mensagem)', ({ dados, mensagem }) => {
    expect(() => pratoIpc(dados)).toThrow(mensagem)
  })

  it('valida nome e valor no cadastro de componente do cardápio', () => {
    const ingredientes = [{ itemId: 1, quantidade: 100, unidade: 'g' }]
    expect(componenteCardapioIpc({ ingredientes, nome: 'Bacon Extra', valor: 5.5 })).toEqual({
      nome: 'Bacon Extra',
      valor: 5.5,
      ingredientes
    })
    expect(componenteCardapioIpc({ nome: 'Cortesia', valor: 0, ingredientes })).toEqual({
      nome: 'Cortesia',
      valor: 0,
      ingredientes
    })
    expect(() => componenteCardapioIpc({ nome: 123, valor: 5 })).toThrow('O nome do componente')
    expect(() => componenteCardapioIpc({ nome: 'Bacon', valor: -2 })).toThrow('O valor do componente')
  })
})
