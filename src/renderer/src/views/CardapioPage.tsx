import { useState } from 'react'
import Cardapio from './Cardapio'
import type { ComponentePrato, Prato } from './Cardapio'
import type { DadosNovoComponente } from '../components/CadastroComponenteModal'
import { useAuth } from '../contexts/AuthContext'
import AvisoFalhaLeitura from '../components/AvisoFalhaLeitura'
import { useLeituraIpc } from '../hooks/useLeituraIpc'
import { usePratos } from '../hooks/usePratos'
import { extrairMensagemErro } from '../utils/erroIpc'
import type {
  ComponenteCadastradoData,
  ItemData,
  NovoPratoInput,
  PratoData
} from '../../../preload/index.d'

function paraUnidade(unidade: string): ComponentePrato['unidade'] {
  switch (unidade) {
    case 'kg':
    case 'g':
    case 'L':
    case 'ml':
    case 'unid.':
    case 'sacos':
    case 'caixas':
    case 'colher':
    case 'xícara':
      return unidade
    default:
      throw new Error('Unidade de componente inválida: ' + unidade)
  }
}

function paraPrato(p: PratoData): Prato {
  return {
    id: String(p.id),
    nome: p.nome,
    preco: p.preco,
    componentes: p.componentes.map((c) => ({
      id: String(c.id),
      itemId: c.itemId,
      componenteCadastradoId: c.componenteCadastradoId,
      nome: c.nome,
      quantidade: c.quantidade,
      unidade: paraUnidade(c.unidade),
      preco: c.preco
    })),
    criadoPor: p.criadoPorNome,
    editadoPor: p.atualizadoPorNome ?? undefined,
    atualizadoPor: p.atualizadoPorNome ?? undefined
  }
}

function paraEntrada(prato: Prato): NovoPratoInput {
  return {
    nome: prato.nome,
    preco: prato.preco,
    componentes: prato.componentes.map((c) => ({
      itemId: c.itemId,
      componenteCadastradoId: c.componenteCadastradoId,
      nome: c.nome,
      quantidade: c.quantidade,
      unidade: c.unidade,
      preco: c.preco
    }))
  }
}

const listarInsumos = () => window.api.listarItens()
const listarComponentesCadastrados = () => window.api.listarComponentesCardapio()

export default function CardapioPage(): React.JSX.Element {
  const { usuario } = useAuth()
  const { pratos, carregando, erro, recarregar } = usePratos()
  const [erroOperacao, setErroOperacao] = useState<string | null>(null)
  const {
    valor: insumos, erro: erroEstoque, carregando: carregandoEstoque, recarregar: recarregarEstoque
  } = useLeituraIpc<ItemData[]>(listarInsumos, [], 'Não foi possível carregar os ingredientes do estoque.')
  const {
    valor: componentesCadastrados,
    erro: erroComponentes,
    recarregar: recarregarComponentes
  } = useLeituraIpc<ComponenteCadastradoData[]>(
    listarComponentesCadastrados,
    [],
    'Não foi possível carregar os componentes cadastrados.'
  )

  if (!usuario) return <></> // RotaProtegida já impede; guarda de tipo

  const cadastrar = async (prato: Prato): Promise<boolean> => {
    setErroOperacao(null)
    try {
      await window.api.criarPrato(paraEntrada(prato), usuario.id)
      await recarregar()
      return true
    } catch (e) {
      setErroOperacao(extrairMensagemErro(e, 'Não foi possível cadastrar o prato.'))
      return false
    }
  }

  const atualizar = async (prato: Prato): Promise<boolean | Prato> => {
    setErroOperacao(null)
    try {
      const salvo = await window.api.atualizarPrato(Number(prato.id), paraEntrada(prato), usuario.id)
      await recarregar()
      return paraPrato(salvo)
    } catch (e) {
      setErroOperacao(extrairMensagemErro(e, 'Não foi possível atualizar o prato.'))
      return false
    }
  }

  const excluir = async (id: number | string): Promise<boolean> => {
    setErroOperacao(null)
    try {
      const ok = await window.api.removerPrato(Number(id))
      await recarregar()
      return ok
    } catch (e) {
      setErroOperacao(extrairMensagemErro(e, 'Não foi possível excluir o prato.'))
      return false
    }
  }

  const cadastrarComponente = async (dados: DadosNovoComponente): Promise<boolean> => {
    setErroOperacao(null)
    try {
      await window.api.criarComponenteCardapio(dados)
      await recarregarComponentes()
      return true
    } catch (e) {
      setErroOperacao(extrairMensagemErro(e, 'Não foi possível cadastrar o componente.'))
      return false
    }
  }

  const atualizarComponente = async (
    id: number | string,
    dados: DadosNovoComponente
  ): Promise<boolean> => {
    await window.api.atualizarComponenteCardapio(Number(id), dados)
    await recarregarComponentes()
    await recarregar()
    return true
  }

  const removerComponente = async (id: number | string): Promise<boolean> => {
    setErroOperacao(null)
    try {
      const ok = await window.api.removerComponenteCardapio(Number(id))
      await recarregarComponentes()
      return ok
    } catch (e) {
      setErroOperacao(extrairMensagemErro(e, 'Não foi possível remover o componente.'))
      return false
    }
  }

  return (
    <div>
      {/* R2: fixo e acima do overlay dos modais (z-[100]), para o erro de duplicidade ser visível */}
      {erroOperacao && (
        <div
          role="alert"
          className="fixed left-1/2 top-4 z-[100] flex w-full max-w-lg -translate-x-1/2 items-start justify-between gap-3 rounded-md bg-red-100 px-4 py-2 text-sm text-red-700 shadow-lg"
        >
          <span>{erroOperacao}</span>
          <button
            type="button"
            aria-label="Fechar aviso"
            onClick={() => setErroOperacao(null)}
            className="font-bold"
          >
            ×
          </button>
        </div>
      )}
      {erro && <AvisoFalhaLeitura mensagem={erro} onTentarNovamente={recarregar} />}
      {erroEstoque && <AvisoFalhaLeitura mensagem={erroEstoque} onTentarNovamente={recarregarEstoque} />}
      {erroComponentes && (
        <AvisoFalhaLeitura mensagem={erroComponentes} onTentarNovamente={recarregarComponentes} />
      )}
      {carregando || carregandoEstoque ? (
        <p className="p-6 text-sm text-gray-500">Carregando cardápio...</p>
      ) : (
        <Cardapio
          pratos={pratos.map(paraPrato)}
          insumos={insumos}
          componentesCadastrados={componentesCadastrados}
          usuarioId={String(usuario.id)}
          onCadastrarPrato={cadastrar}
          onAtualizarPrato={atualizar}
          onExcluirPrato={excluir}
          onCadastrarComponente={cadastrarComponente}
          onAtualizarComponente={atualizarComponente}
          onRemoverComponente={removerComponente}
        />
      )}
    </div>
  )
}
