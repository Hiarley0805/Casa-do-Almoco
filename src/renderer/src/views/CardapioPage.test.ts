import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'
import type { CustomApi } from '../../../preload/index.d'
import CadastroComponenteModal from '../components/CadastroComponenteModal'
import CadastroPratoModal from '../components/CadastroPratoModal'
import Cardapio, { type Prato } from './Cardapio'
import CardapioPage from './CardapioPage'

vi.mock('./Cardapio', () => ({ default: vi.fn(() => null) }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ usuario: { id: 7 } }) }))
vi.mock('../hooks/useLeituraIpc', () => ({
  useLeituraIpc: () => ({ valor: [], carregando: false, erro: null, recarregar: vi.fn() })
}))

afterEach(() => vi.unstubAllGlobals())

it('encaminha o custo explícito do componente e preserva a ausência de custo na edição', async () => {
  const prato: Prato = {
    id: '1',
    nome: 'Feijoada',
    preco: 30,
    criadoPor: 'Ana',
    componentes: [
      { nome: 'Feijão', quantidade: 200, unidade: 'g', preco: 15.5, componenteCadastradoId: 12 },
      { nome: 'Arroz', quantidade: 100, unidade: 'g' }
    ]
  }
  const atualizarPrato = vi.fn<CustomApi['atualizarPrato']>().mockResolvedValue({
    id: 1,
    nome: prato.nome,
    preco: prato.preco,
    componentes: [],
    criadoPorId: 7,
    criadoPorNome: 'Ana',
    atualizadoPorId: 7,
    atualizadoPorNome: 'Ana',
    criadoEm: '2026-01-01T00:00:00.000Z',
    atualizadoEm: '2026-01-01T00:00:00.000Z'
  })
  vi.stubGlobal('window', { api: { atualizarPrato } })

  renderToStaticMarkup(createElement(CardapioPage))
  const atualizar = vi.mocked(Cardapio).mock.lastCall?.[0].onAtualizarPrato
  expect(atualizar).toBeTypeOf('function')
  await atualizar?.(prato)

  expect(atualizarPrato).toHaveBeenCalledExactlyOnceWith(1, {
    nome: 'Feijoada',
    preco: 30,
    componentes: [
        { nome: 'Feijão', quantidade: 200, unidade: 'g', preco: 15.5, componenteCadastradoId: 12 },
      { nome: 'Arroz', quantidade: 100, unidade: 'g', preco: undefined }
    ]
  }, 7)
})

it('encaminha cadastro e remoção de componente do cardápio via IPC', async () => {
  const criarComponenteCardapio = vi.fn<CustomApi['criarComponenteCardapio']>().mockResolvedValue({
    id: 10,
    nome: 'Bacon Extra',
    valor: 6.5,
    criadoEm: '2026-01-01T00:00:00.000Z',
    ingredientes: [{ itemId: 1, nome: 'Bacon', quantidade: 100, unidade: 'g' }],
    receitaConfigurada: true,
    custo: 4
  })
  const atualizarComponenteCardapio = vi
    .fn<CustomApi['atualizarComponenteCardapio']>()
    .mockImplementation(async (_id, dados) => ({
      ...dados,
      id: 10,
      ingredientes: [],
      receitaConfigurada: true,
      custo: 4,
      criadoEm: ''
    }))
  const removerComponenteCardapio = vi.fn<CustomApi['removerComponenteCardapio']>().mockResolvedValue(true)
  vi.stubGlobal('window', {
    api: { criarComponenteCardapio, atualizarComponenteCardapio, removerComponenteCardapio }
  })

  renderToStaticMarkup(createElement(CardapioPage))
  const props = vi.mocked(Cardapio).mock.lastCall?.[0]
  expect(props?.onCadastrarComponente).toBeTypeOf('function')
  expect(props?.onRemoverComponente).toBeTypeOf('function')

  await props?.onCadastrarComponente?.({
    nome: 'Bacon Extra',
    valor: 6.5,
    ingredientes: [{ itemId: 1, quantidade: 100, unidade: 'g' }]
  })
  expect(criarComponenteCardapio).toHaveBeenCalledExactlyOnceWith({
    nome: 'Bacon Extra',
    valor: 6.5,
    ingredientes: [{ itemId: 1, quantidade: 100, unidade: 'g' }]
  })

  const novosDados = {
    nome: 'Bacon Extra',
    valor: 6.5,
    ingredientes: [{ itemId: 1, quantidade: 200, unidade: 'g' }]
  }
  await props?.onAtualizarComponente?.(10, novosDados)
  expect(atualizarComponenteCardapio).toHaveBeenCalledExactlyOnceWith(10, novosDados)
  await props?.onRemoverComponente?.(10)
  expect(removerComponenteCardapio).toHaveBeenCalledExactlyOnceWith(10)
})

it('renderiza o modal de cadastro de componentes com campos de nome e valor', () => {
  const html = renderToStaticMarkup(
    createElement(CadastroComponenteModal, {
      isOpen: true,
      onClose: vi.fn(),
      onSave: vi.fn()
    })
  )
  expect(html).toContain('Cadastrar componente do prato')
  expect(html).toContain('id="cadastro-componente-nome"')
  expect(html).toContain('id="cadastro-componente-valor"')
  expect(html).toContain('Ingredientes por porção')
  expect(html).toContain('Adicionar ingrediente')
  expect(html).toContain('Custo por porção')
})

it('renderiza o cadastro de prato com nome, preço e opção de adicionar componentes', () => {
  const html = renderToStaticMarkup(
    createElement(CadastroPratoModal, {
      isOpen: true,
      usuarioId: '7',
      onClose: vi.fn(),
      onSave: vi.fn()
    })
  )
  expect(html).toContain('Nome do prato')
  expect(html).toContain('Preço do prato')
  expect(html).toContain('Adicionar componente')
  expect(html).toContain('Componentes do prato')
})
