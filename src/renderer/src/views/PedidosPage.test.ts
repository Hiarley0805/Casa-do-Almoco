import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'
import type { PedidoData } from '../../../preload/index.d'
import Pedidos, { type Pedido } from './Pedidos'
import { useLeituraIpc } from '../hooks/useLeituraIpc'
import PedidosPage from './PedidosPage'

const estado = vi.hoisted(() => ({ pedidos: [] as Pedido[] }))
vi.mock('./Pedidos', () => ({ default: vi.fn(() => null) }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ usuario: { id: 7, nome: 'Ana' } }) }))
vi.mock('../hooks/usePratos', () => ({ usePratos: () => ({ pratos: [], carregando: false, erro: null }) }))
vi.mock('../hooks/useLeituraIpc', () => ({
  useLeituraIpc: vi.fn(() => ({
    valor: estado.pedidos, aplicarValor: vi.fn(), carregando: false, erro: null, recarregar: vi.fn()
  }))
}))

afterEach(() => {
  estado.pedidos = []
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

const pedido: PedidoData = {
  id: 1, mesa: 2, status: 'fechado', usuarioNome: 'Ana', valor: 15,
  criadoEm: '2026-01-01T12:00:00Z', fechadoEm: '2026-01-01T13:00:00Z', fechadoPor: 'Caixa',
  itens: [{ id: 1, pratoId: null, itemId: 42, nome: 'Suco', quantidade: 3, precoUnitario: 5, subTotal: 15 }]
}

it('envia o atendente da sessão e o vínculo do avulso para a criação via IPC', async () => {
  const criarPedido = vi.fn().mockResolvedValue(pedido)
  vi.stubGlobal('window', { api: { criarPedido } })
  renderToStaticMarkup(createElement(PedidosPage))
  const props = vi.mocked(Pedidos).mock.lastCall![0]
  await props.onCadastrarPedido({
    mesa: 2, itens: [{
      id: 'local', pratoId: null, itemId: 42, tipo: 'avulso', nome: 'Suco',
      quantidade: 3, precoUnitario: 5, subtotal: 15
    }]
  })
  expect(criarPedido).toHaveBeenCalledExactlyOnceWith(2, [
    { pratoId: null, itemId: 42, nome: 'Suco', quantidade: 3, precoUnitario: 5 }
  ], 7)
})

it('recupera o atendente persistido e o vínculo do avulso ao exibir um pedido fechado', async () => {
  vi.stubGlobal('window', { api: {
    listarPedidosAbertos: vi.fn().mockResolvedValue([]),
    listarPedidosFechados: vi.fn().mockResolvedValue([pedido])
  } })
  renderToStaticMarkup(createElement(PedidosPage))
  const ler = vi.mocked(useLeituraIpc).mock.lastCall![0]
  estado.pedidos = await ler() as Pedido[]
  renderToStaticMarkup(createElement(PedidosPage))
  const exibido = vi.mocked(Pedidos).mock.lastCall![0].pedidos![0]
  expect(exibido).toMatchObject({ usuarioNome: 'Ana', status: 'fechado', total: 15 })
  expect(exibido.itens[0]).toMatchObject({ itemId: 42, tipo: 'avulso', subtotal: 15 })
})


it('preserva o nome legado do atendente quando o pedido migrado não identifica o criador', async () => {
  const migrado = { ...pedido, criadoPorId: null, criadoPorNome: 'Não informado', usuarioNome: 'Ana' }
  vi.stubGlobal('window', { api: {
    listarPedidosAbertos: vi.fn().mockResolvedValue([]),
    listarPedidosFechados: vi.fn().mockResolvedValue([migrado])
  } })
  renderToStaticMarkup(createElement(PedidosPage))
  const ler = vi.mocked(useLeituraIpc).mock.lastCall![0]
  estado.pedidos = await ler() as Pedido[]
  renderToStaticMarkup(createElement(PedidosPage))
  expect(vi.mocked(Pedidos).mock.lastCall![0].pedidos![0].usuarioNome).toBe('Ana')
})

it('mantém o ID, porções e preço do adicional composto ao criar e editar pelo mapeador da tela', async () => {
  const salvo = { ...pedido, status: 'aberto' as const }
  const criarPedido = vi.fn().mockResolvedValue(salvo)
  const atualizarPedido = vi.fn().mockResolvedValue(salvo)
  vi.stubGlobal('window', { api: { criarPedido, atualizarPedido } })
  renderToStaticMarkup(createElement(PedidosPage))
  const props = vi.mocked(Pedidos).mock.lastCall![0]
  const adicional = {
    tipo: 'componente' as const,
    componenteCadastradoId: 42,
    descricao: 'Baião',
    quantidade: 2,
    valor: 7
  }
  const itens = [
    {
      id: 'local',
      pratoId: 1,
      tipo: 'prato' as const,
      nome: 'Executivo',
      quantidade: 3,
      precoUnitario: 34,
      subtotal: 102,
      adicionais: [adicional]
    }
  ]
  await props.onCadastrarPedido({ mesa: 2, itens })
  await props.onAtualizarPedido({
    id: 1,
    mesa: 2,
    status: 'aberto',
    criadoEm: String(pedido.criadoEm),
    total: 102,
    itens
  })
  const entrada = [
    {
      pratoId: 1,
      quantidade: 3,
      adicionais: [
        {
          tipo: 'componente',
          componenteCadastradoId: 42,
          descricao: 'Baião',
          quantidade: 2,
          precoAdicional: 7
        }
      ]
    }
  ]
  expect(criarPedido).toHaveBeenCalledExactlyOnceWith(2, entrada, 7)
  expect(atualizarPedido).toHaveBeenCalledExactlyOnceWith(1, entrada)
})
