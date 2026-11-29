import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import CadastroPedidoModal from './CadastroPedidoModal'
import DetalhesPedidoModal from './DetalhesPedidoModal'

it('exibe o campo de quantidade do novo pedido com fundo, texto, borda e placeholder contrastantes', () => {
  const html = renderToStaticMarkup(createElement(CadastroPedidoModal, {
    isOpen: true, usuarioNome: 'Ana', pratos: [], onClose: vi.fn(),
    onSave: vi.fn(), onAbrirPedidoExistente: vi.fn()
  }))
  const campo = html.match(/<input[^>]*id="pedido-quantidade-prato"[^>]*>/)?.[0]
  expect(campo).toBeDefined()
  for (const classe of ['bg-white', 'text-gray-800', 'border-gray-300', 'placeholder:text-gray-500']) {
    expect(campo).toContain(classe)
  }
})

it('apresenta o atendente persistido nos detalhes do pedido fechado', () => {
  const html = renderToStaticMarkup(createElement(DetalhesPedidoModal, {
    isOpen: true,
    pedido: { id: 1, mesa: 2, usuarioNome: 'Ana Atendente', status: 'fechado', itens: [], total: 15, criadoEm: '' },
    onClose: vi.fn(), onSave: vi.fn(), onFecharPedido: vi.fn()
  }))
  expect(html).toContain('Ana Atendente')
})
