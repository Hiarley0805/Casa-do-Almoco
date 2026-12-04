import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CustomApi, ItemData, MovimentacaoEstoqueData, UsuarioData } from '../../../preload/index.d'
import DetalhesItemModal from '../components/DetalhesItemModal'
import Estoque from './Estoque'
import Dashboard from './Dashboard'
import HistoricoEstoque from './HistoricoEstoque'

const estado = vi.hoisted(() => ({
  usuario: null as UsuarioData | null,
  valor: undefined as unknown
}))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ usuario: estado.usuario }) }))
vi.mock('../hooks/useLeituraIpc', () => ({
  useLeituraIpc: () => ({
    valor: estado.valor, aplicarValor: vi.fn(), carregando: false, erro: null, recarregar: vi.fn()
  })
}))
vi.mock('../components/DetalhesItemModal', () => ({ default: vi.fn(() => null) }))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe.each([
  { nome: 'Estoque', Tela: Estoque, valor: [] },
  { nome: 'Dashboard', Tela: Dashboard, valor: { itens: [], notificacoes: [], ultimaAtualizacao: null } }
])('$nome — responsável da movimentação', ({ Tela, valor }) => {
  it.each([
    { id: 1, nome: 'Ana' },
    { id: 2, nome: 'Beto' }
  ])('encaminha o ID da sessão de $nome nas entradas e saídas', async (usuario) => {
    estado.usuario = { ...usuario, email: 'usuario@example.com', perfil: 'Funcionário' }
    estado.valor = valor
    const item: ItemData = {
      id: 10, nome: 'Farinha', categoria: 'Alimentos', unidade: 'kg',
      preco: 10, qtdMinima: 1, qtdAtual: 3
    }
    const registrarEntrada = vi.fn<CustomApi['registrarEntrada']>().mockResolvedValue(item)
    const registrarSaida = vi.fn<CustomApi['registrarSaida']>().mockResolvedValue(item)
    vi.stubGlobal('window', { api: { registrarEntrada, registrarSaida } })

    renderToStaticMarkup(createElement(Tela))
    const props = vi.mocked(DetalhesItemModal).mock.lastCall?.[0]
    expect(props).toBeDefined()
    await props!.onEntrada(item.id, 2)
    await props!.onSaida(item.id, 1)

    expect(registrarEntrada).toHaveBeenCalledExactlyOnceWith(item.id, 2, usuario.id)
    expect(registrarSaida).toHaveBeenCalledExactlyOnceWith(item.id, 1, usuario.id)
  })

  it('recusa movimentar sem sessão antes de chamar o IPC', async () => {
    estado.usuario = null
    estado.valor = valor
    const registrarEntrada = vi.fn()
    const registrarSaida = vi.fn()
    vi.stubGlobal('window', { api: { registrarEntrada, registrarSaida } })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    renderToStaticMarkup(createElement(Tela))
    const props = vi.mocked(DetalhesItemModal).mock.lastCall?.[0]
    expect(props).toBeDefined()

    await expect(props!.onEntrada(10, 2)).rejects.toThrow('Entre novamente')
    await expect(props!.onSaida(10, 1)).rejects.toThrow('Entre novamente')
    expect(registrarEntrada).not.toHaveBeenCalled()
    expect(registrarSaida).not.toHaveBeenCalled()
  })
})

it('mostra os responsáveis novos e mantém o rótulo dos registros antigos no histórico', () => {
  const base = {
    itemId: 10, itemNome: 'Farinha', unidade: 'kg' as const,
    quantidade: 1, dataHora: '2026-12-04T12:00:00Z'
  }
  const movimentacoes: MovimentacaoEstoqueData[] = [
    { ...base, id: 3, tipo: 'SAIDA', responsavel: 'Beto', userId: 2 },
    { ...base, id: 2, tipo: 'ENTRADA', responsavel: 'Ana', userId: 1 },
    { ...base, id: 1, tipo: 'ENTRADA', responsavel: 'Estoque', userId: null }
  ]
  estado.valor = movimentacoes
  const html = renderToStaticMarkup(createElement(HistoricoEstoque))
  expect(html).toMatch(/<td[^>]*>Beto<\/td>/)
  expect(html).toMatch(/<td[^>]*>Ana<\/td>/)
  expect(html).toMatch(/<td[^>]*>Estoque<\/td>/)
})
