import { useState } from 'react'
import Pedidos from './Pedidos'
import type { ItemPedido, Pedido, PratoCardapio } from './Pedidos'
import type { DadosNovoPedido } from '../components/CadastroPedidoModal'
import { useAuth } from '../contexts/AuthContext'
import { usePratos } from '../hooks/usePratos'
import { comPrazoDeLeitura } from '../utils/erroIpc'
import { useLeituraIpc } from '../hooks/useLeituraIpc'
import AvisoFalhaLeitura from '../components/AvisoFalhaLeitura'
import type { ItemPedidoEntrada, PedidoData, PratoData } from '../../../preload/index.d'

function paraPratoCardapio(p: PratoData): PratoCardapio {
  return {
    id: String(p.id),
    nome: p.nome,
    preco: p.preco,
    componentes: p.componentes.map((componente) => ({
      id: String(componente.id),
      nome: componente.nome,
      quantidade: componente.quantidade,
      unidade: componente.unidade,
      preco: componente.preco
    })),
    criadoPor: p.criadoPorNome
  }
}

function paraData(valor: Date | string | null | undefined): string | null {
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? null : valor.toISOString()
  return valor ?? null
}

function paraPedido(dados: PedidoData): Pedido {
  return {
    id: dados.id,
    mesa: dados.mesa,
    status: dados.status,
    criadoEm: paraData(dados.criadoEm) ?? '',
    fechadoEm: paraData(dados.fechadoEm),
    fechadoPor: dados.fechadoPor ?? undefined,
    usuarioNome: dados.usuarioNome,
    total: dados.valor,
    itens: dados.itens.map((item) => ({
      id: item.id,
      pratoId: item.pratoId,
      itemId: item.itemId,
      tipo: item.pratoId === null ? 'avulso' : 'prato',
      nome: item.nome,
      quantidade: item.quantidade,
      precoUnitario: item.precoUnitario,
      subtotal: item.subTotal
    }))
  }
}

function paraItensDeEntrada(itens: ItemPedido[]): ItemPedidoEntrada[] {
  return itens.map(({ pratoId, itemId, quantidade, nome, precoUnitario }) => {
    if (pratoId === null) return { pratoId: null, itemId, nome, precoUnitario, quantidade }
    const id = Number(pratoId)
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new Error(`Selecione um prato do cardápio para "${nome}".`)
    }
    return { pratoId: id, quantidade }
  })
}

async function listarPedidos(): Promise<Pedido[]> {
  const [abertos, fechados] = await Promise.all([
    window.api.listarPedidosAbertos(), window.api.listarPedidosFechados()
  ])
  return [...abertos, ...fechados].map(paraPedido)
}

export default function PedidosPage(): React.JSX.Element {
  const { usuario } = useAuth()
  const { pratos, carregando, erro, recarregar: recarregarPratos } = usePratos()
  const {
    valor: pedidos, aplicarValor: setPedidos, carregando: carregandoPedidos,
    erro: erroPedidos, recarregar: recarregarPedidos
  } = useLeituraIpc<Pedido[]>(listarPedidos, [], 'Não foi possível carregar os pedidos.')
  const [fechamento, setFechamento] = useState<{ id: number; alertas: string[] } | null>(null)

  function aplicarPedido(dados: PedidoData): Pedido {
    const pedido = paraPedido(dados)
    setPedidos((atuais) => [...atuais.filter((atual) => atual.id !== pedido.id), pedido])
    void recarregarPedidos()
    return pedido
  }

  async function criarPedido(dados: DadosNovoPedido): Promise<void> {
    if (!usuario) throw new Error('Entre na sua sessão para criar o pedido.')
    const criado = await window.api.criarPedido(dados.mesa, paraItensDeEntrada(dados.itens), usuario.id)
    aplicarPedido(criado)
  }

  async function buscarPedidoExistente(id: number): Promise<Pedido | null> {
    const pedido = await comPrazoDeLeitura(() => window.api.buscarPedidoPorId(id))
    if (pedido?.status !== 'aberto') {
      void recarregarPedidos()
      return null
    }
    return aplicarPedido(pedido)
  }

  async function atualizarPedido(pedido: Pedido): Promise<Pedido> {
    const atualizado = await window.api.atualizarPedido(
      Number(pedido.id),
      paraItensDeEntrada(pedido.itens)
    )
    return aplicarPedido(atualizado)
  }

  async function fecharPedido(id: Pedido['id']): Promise<void> {
    if (!usuario) throw new Error('Entre na sua sessão para fechar o pedido.')
    const { pedido, itensEmAlerta } = await window.api.fecharPedido(Number(id), usuario.id)
    aplicarPedido(pedido)
    setFechamento({
      id: pedido.id,
      alertas: itensEmAlerta.map((item) => item.nome)
    })
  }

  if (!usuario) return <></>
  if (carregando || carregandoPedidos) {
    return <p role="status" className="p-6 text-sm text-gray-500">Carregando pedidos e cardápio...</p>
  }

  return (
    <div>
      {erro && <AvisoFalhaLeitura mensagem={erro} onTentarNovamente={recarregarPratos} />}
      {erroPedidos && <AvisoFalhaLeitura mensagem={erroPedidos} onTentarNovamente={recarregarPedidos} />}
      {fechamento && (
        <div role="status" className="mx-6 mt-4 rounded-md bg-green-50 px-4 py-2 text-sm text-green-800">
          <p>Pedido #{fechamento.id} fechado com sucesso.</p>
          {fechamento.alertas.length > 0 && (
            <p>Itens no estoque mínimo ou abaixo dele: {fechamento.alertas.join(', ')}.</p>
          )}
        </div>
      )}
      <Pedidos
        pedidos={pedidos}
        pratos={pratos.map(paraPratoCardapio)}
        usuarioNome={usuario.nome}
        onCadastrarPedido={criarPedido}
        onBuscarPedidoExistente={buscarPedidoExistente}
        onAtualizarPedido={atualizarPedido}
        onFecharPedido={fecharPedido}
        onAtualizar={recarregarPedidos}
      />
    </div>
  )
}
