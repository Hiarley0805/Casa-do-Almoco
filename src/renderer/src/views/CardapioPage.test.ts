import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'
import type { CustomApi } from '../../../preload/index.d'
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
      { nome: 'Feijão', quantidade: 200, unidade: 'g', preco: 15.50 },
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
      { nome: 'Feijão', quantidade: 200, unidade: 'g', preco: 15.50 },
      { nome: 'Arroz', quantidade: 100, unidade: 'g', preco: undefined }
    ]
  }, 7)
})
