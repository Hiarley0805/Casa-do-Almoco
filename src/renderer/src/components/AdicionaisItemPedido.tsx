import { useState } from 'react'
import type { AdicionalItemPedido, TipoAdicionalPedido } from '../../../models/Pedido'
import {
  unidadeAceitaDecimal,
  unidadesCompativeis,
  validarPrecisaoQtd,
  type UnidadeEstoque
} from '../../../models/Unidade'
import type { ComponenteCadastradoData, ItemData } from '../../../preload/index.d'

interface Props {
  adicionais?: AdicionalItemPedido[]
  editavel: boolean
  desabilitado?: boolean
  onAlterar?: (novos: AdicionalItemPedido[]) => void
}

const formatarMoeda = (valor: number): string =>
  valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

function rotuloAdicional(adicional: AdicionalItemPedido): string {
  if (adicional.tipo === 'estoque') {
    const qtd = adicional.unidade ? `${adicional.quantidade} ${adicional.unidade}` : `${adicional.quantidade}`
    return `+ ${adicional.descricao} (${qtd} · ${formatarMoeda(adicional.valor)})`
  }
  if (adicional.tipo === 'livre') {
    return `+ ${adicional.descricao} (${formatarMoeda(adicional.valor)})`
  }
  return `${adicional.descricao ? `${adicional.descricao} ` : ''}-${adicional.valor}%`
}

export default function AdicionaisItemPedido({
  adicionais = [],
  editavel,
  desabilitado = false,
  onAlterar
}: Props): React.JSX.Element | null {
  const [aberto, setAberto] = useState(false)
  const [tipo, setTipo] = useState<TipoAdicionalPedido>('livre')
  const [estoque, setEstoque] = useState<ItemData[]>([])
  const [carregandoEstoque, setCarregandoEstoque] = useState(false)
  const [componentesCadastrados, setComponentesCadastrados] = useState<ComponenteCadastradoData[]>([])
  const [componenteSelecionadoId, setComponenteSelecionadoId] = useState('')
  const [itemEstoqueId, setItemEstoqueId] = useState('')
  const [unidade, setUnidade] = useState<UnidadeEstoque>('unid.')
  const [quantidade, setQuantidade] = useState('1')
  const [descricao, setDescricao] = useState('')
  const [valor, setValor] = useState('')
  const [erro, setErro] = useState('')

  const itemSelecionado = estoque.find((item) => String(item.id) === itemEstoqueId)
  const unidadesDisponiveis = itemSelecionado ? unidadesCompativeis(itemSelecionado.unidade) : []

  async function carregarEstoque(): Promise<void> {
    if (estoque.length > 0 || carregandoEstoque || typeof window === 'undefined' || !window.api?.listarItens) {
      return
    }
    setCarregandoEstoque(true)
    try {
      const lista = await window.api.listarItens()
      setEstoque(lista)
    } catch {
      setErro('Não foi possível carregar os itens do estoque.')
    } finally {
      setCarregandoEstoque(false)
    }
  }

  async function carregarComponentesCadastrados(): Promise<void> {
    if (
      componentesCadastrados.length > 0 ||
      typeof window === 'undefined' ||
      !window.api?.listarComponentesCardapio
    ) {
      return
    }
    try {
      const lista = await window.api.listarComponentesCardapio()
      setComponentesCadastrados(lista)
    } catch {
      // Falha silenciosa: o usuário ainda pode digitar um adicional livre manualmente.
    }
  }

  function alternarPainel(): void {
    const proximo = !aberto
    setAberto(proximo)
    setErro('')
    if (proximo && tipo === 'estoque') {
      void carregarEstoque()
    } else if (proximo && tipo === 'livre') {
      void carregarComponentesCadastrados()
    }
  }

  function trocarTipo(novoTipo: TipoAdicionalPedido): void {
    setTipo(novoTipo)
    setErro('')
    setDescricao('')
    setValor('')
    setQuantidade('1')
    setItemEstoqueId('')
    setComponenteSelecionadoId('')
    if (novoTipo === 'estoque') {
      void carregarEstoque()
    } else if (novoTipo === 'livre') {
      void carregarComponentesCadastrados()
    }
  }

  function adicionar(): void {
    if (!onAlterar) return
    setErro('')

    try {
      let novo: AdicionalItemPedido

      if (tipo === 'estoque') {
        if (!itemSelecionado) throw new Error('Selecione um item do estoque.')
        const qtd = Number(quantidade)
        if (!Number.isFinite(qtd) || qtd <= 0) throw new Error('Informe uma quantidade maior que zero.')
        validarPrecisaoQtd(qtd, unidade)
        const preco = valor.trim() === '' ? NaN : Number(valor)
        if (!Number.isFinite(preco) || preco < 0) throw new Error('Informe um preço adicional válido (>= 0).')
        novo = {
          tipo: 'estoque',
          itemId: itemSelecionado.id,
          descricao: descricao.trim() || itemSelecionado.nome,
          quantidade: qtd,
          unidade,
          valor: Math.round(preco * 100) / 100
        }
      } else if (tipo === 'livre') {
        const desc = descricao.trim().replace(/\s+/g, ' ')
        if (!desc) throw new Error('Informe a descrição do adicional.')
        const preco = valor.trim() === '' ? NaN : Number(valor)
        if (!Number.isFinite(preco) || preco < 0) throw new Error('Informe um preço adicional válido (>= 0).')
        novo = {
          tipo: 'livre',
          descricao: desc,
          quantidade: 1,
          valor: Math.round(preco * 100) / 100
        }
      } else {
        const percentual = valor.trim() === '' ? NaN : Number(valor)
        if (!Number.isFinite(percentual) || percentual <= 0 || percentual > 100) {
          throw new Error('Informe um percentual entre 0,01 e 100.')
        }
        novo = {
          tipo: 'desconto',
          descricao: descricao.trim().replace(/\s+/g, ' '),
          quantidade: 1,
          valor: Math.round(percentual * 100) / 100
        }
      }

      onAlterar([...adicionais, novo])
      setDescricao('')
      setValor('')
      setQuantidade('1')
      setItemEstoqueId('')
      setComponenteSelecionadoId('')
      setAberto(false)
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Não foi possível adicionar o adicional.')
    }
  }

  function remover(indice: number): void {
    if (!onAlterar) return
    onAlterar(adicionais.filter((_, i) => i !== indice))
  }

  if (!editavel && adicionais.length === 0) {
    return null
  }

  return (
    <div className="mt-1.5 space-y-1.5">
      {adicionais.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {adicionais.map((adicional, indice) => (
            <span
              key={`${adicional.tipo}-${adicional.descricao}-${indice}`}
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                adicional.tipo === 'desconto'
                  ? 'bg-amber-50 text-amber-700'
                  : 'bg-[#5b9e31]/10 text-[#4a8527]'
              }`}
            >
              <span>{rotuloAdicional(adicional)}</span>
              {editavel && (
                <button
                  type="button"
                  disabled={desabilitado}
                  onClick={() => remover(indice)}
                  aria-label={`Remover adicional ${adicional.descricao || 'desconto'}`}
                  className="ml-0.5 rounded px-0.5 hover:bg-black/10 disabled:opacity-40"
                >
                  ×
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      {editavel && (
        <div>
          <button
            type="button"
            disabled={desabilitado}
            onClick={alternarPainel}
            className="text-[10px] font-semibold text-[#5b9e31] hover:underline disabled:opacity-40"
          >
            {aberto ? 'Fechar adicionais' : '+ Adicional / Desconto'}
          </button>

          {aberto && (
            <div className="mt-1.5 rounded-md border border-gray-200 bg-gray-50 p-2 text-[11px]">
              <div className="mb-2 flex gap-1">
                {(
                  [
                    ['livre', 'Livre'],
                    ['estoque', 'Do Estoque'],
                    ['desconto', 'Desconto (%)']
                  ] as const
                ).map(([chave, label]) => (
                  <button
                    key={chave}
                    type="button"
                    onClick={() => trocarTipo(chave)}
                    className={`rounded px-2 py-1 text-[10px] font-medium ${
                      tipo === chave
                        ? 'bg-[#5b9e31] text-white'
                        : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {tipo === 'estoque' && (
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  <select
                    value={itemEstoqueId}
                    disabled={desabilitado || carregandoEstoque}
                    onChange={(event) => {
                      setItemEstoqueId(event.target.value)
                      const encontrado = estoque.find((i) => String(i.id) === event.target.value)
                      if (encontrado) {
                        setUnidade(encontrado.unidade)
                        setValor(String(encontrado.preco))
                        setQuantidade('1')
                      }
                      setErro('')
                    }}
                    className="rounded border border-gray-300 bg-white px-2 py-1 text-[11px] text-gray-800 sm:col-span-2"
                  >
                    <option value="">
                      {carregandoEstoque ? 'Carregando estoque...' : 'Selecione o insumo adicional'}
                    </option>
                    {estoque.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.nome} ({item.unidade})
                      </option>
                    ))}
                  </select>

                  <div className="flex gap-1">
                    <input
                      type="number"
                      min={unidadeAceitaDecimal(unidade) ? '0.001' : '1'}
                      step={unidadeAceitaDecimal(unidade) ? '0.001' : '1'}
                      value={quantidade}
                      onChange={(event) => setQuantidade(event.target.value)}
                      placeholder="Qtd."
                      className="w-full rounded border border-gray-300 bg-white px-2 py-1 text-[11px] text-gray-800"
                    />
                    <select
                      value={unidade}
                      disabled={!itemSelecionado}
                      onChange={(event) => setUnidade(event.target.value as UnidadeEstoque)}
                      className="rounded border border-gray-300 bg-white px-1.5 py-1 text-[11px] text-gray-800"
                    >
                      {unidadesDisponiveis.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>

                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={valor}
                    onChange={(event) => setValor(event.target.value)}
                    placeholder="Preço extra (R$)"
                    className="rounded border border-gray-300 bg-white px-2 py-1 text-[11px] text-gray-800"
                  />
                </div>
              )}

              {tipo === 'livre' && (
                <div className="space-y-1.5">
                  {componentesCadastrados.length > 0 && (
                    <select
                      value={componenteSelecionadoId}
                      disabled={desabilitado}
                      onChange={(event) => {
                        const selecionadoId = event.target.value
                        setComponenteSelecionadoId(selecionadoId)
                        const comp = componentesCadastrados.find((c) => String(c.id) === selecionadoId)
                        if (comp) {
                          setDescricao(comp.nome)
                          setValor(String(comp.valor))
                          setErro('')
                        }
                      }}
                      className="w-full rounded border border-gray-300 bg-white px-2 py-1 text-[11px] text-gray-800"
                    >
                      <option value="">Selecionar componente cadastrado (opcional)</option>
                      {componentesCadastrados.map((comp) => (
                        <option key={comp.id} value={comp.id}>
                          {comp.nome} — {formatarMoeda(comp.valor)}
                        </option>
                      ))}
                    </select>
                  )}

                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[1fr_100px]">
                    <input
                      type="text"
                      value={descricao}
                      onChange={(event) => {
                        setDescricao(event.target.value)
                        setComponenteSelecionadoId('')
                      }}
                      placeholder="Ex.: Molho especial, Borda recheada"
                      className="rounded border border-gray-300 bg-white px-2 py-1 text-[11px] text-gray-800"
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={valor}
                      onChange={(event) => setValor(event.target.value)}
                      placeholder="Valor (R$)"
                      className="rounded border border-gray-300 bg-white px-2 py-1 text-[11px] text-gray-800"
                    />
                  </div>
                </div>
              )}

              {tipo === 'desconto' && (
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[1fr_90px]">
                  <input
                    type="text"
                    value={descricao}
                    onChange={(event) => setDescricao(event.target.value)}
                    placeholder="Motivo (opcional)"
                    className="rounded border border-gray-300 bg-white px-2 py-1 text-[11px] text-gray-800"
                  />
                  <input
                    type="number"
                    min="0.01"
                    max="100"
                    step="0.01"
                    value={valor}
                    onChange={(event) => setValor(event.target.value)}
                    placeholder="Desc. %"
                    className="rounded border border-gray-300 bg-white px-2 py-1 text-[11px] text-gray-800"
                  />
                </div>
              )}

              {erro && <p className="mt-1 text-[10px] text-red-600">{erro}</p>}

              <div className="mt-2 flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setAberto(false)}
                  className="rounded border border-gray-300 bg-white px-2 py-1 text-[10px] font-medium text-gray-600 hover:bg-gray-100"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={adicionar}
                  disabled={desabilitado}
                  className="rounded bg-[#5b9e31] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-[#4a8527] disabled:opacity-40"
                >
                  Aplicar
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
