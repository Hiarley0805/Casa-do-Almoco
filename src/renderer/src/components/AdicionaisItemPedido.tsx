import { useState } from 'react'
import { validarCasasDecimaisQtd } from '../../../models/Unidade'
import type { AdicionalItemPedido } from '../../../models/Pedido'
import type { ComponenteCadastradoData } from '../../../preload/index.d'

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
    const qtd = adicional.unidade
      ? `${adicional.quantidade} ${adicional.unidade}`
      : `${adicional.quantidade}`
    return `+ ${adicional.descricao} (${qtd} · ${formatarMoeda(adicional.valor)})`
  }
  if (adicional.tipo === 'componente')
    return `+ ${adicional.descricao} (${adicional.quantidade} porção · ${formatarMoeda(adicional.valor)})`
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
  const [componentesCadastrados, setComponentesCadastrados] = useState<ComponenteCadastradoData[]>(
    []
  )
  const [componenteSelecionadoId, setComponenteSelecionadoId] = useState('')
  const [quantidade, setQuantidade] = useState('1')
  const [descricao, setDescricao] = useState('')
  const [valor, setValor] = useState('')
  const [erro, setErro] = useState('')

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
      // Falha silenciosa: o usuário ainda pode digitar o adicional manualmente.
    }
  }

  function alternarPainel(): void {
    const proximo = !aberto
    setAberto(proximo)
    setErro('')
    if (proximo) {
      void carregarComponentesCadastrados()
    }
  }

  function adicionar(): void {
    if (!onAlterar) return
    setErro('')

    try {
      const desc = descricao.trim().replace(/\s+/g, ' ')
      if (!desc) throw new Error('Informe a descrição do adicional.')
      const preco = valor.trim() === '' ? NaN : Number(valor)
      if (!Number.isFinite(preco) || preco < 0) {
        throw new Error('Informe um preço adicional válido (>= 0).')
      }

      const porcoes = Number(quantidade)
      if (componenteSelecionadoId && (!Number.isFinite(porcoes) || porcoes <= 0))
        throw new Error('Informe uma quantidade de porções positiva.')
      if (componenteSelecionadoId) validarCasasDecimaisQtd(porcoes)
      const novo: AdicionalItemPedido = componenteSelecionadoId
        ? {
            tipo: 'componente',
            componenteCadastradoId: Number(componenteSelecionadoId),
            descricao: desc,
            quantidade: porcoes,
            valor: Math.round(preco * 100) / 100
          }
        : {
            tipo: 'livre',
            descricao: desc,
            quantidade: 1,
            valor: Math.round(preco * 100) / 100
          }

      onAlterar([...adicionais, novo])
      setQuantidade('1')
      setDescricao('')
      setValor('')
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
              className="inline-flex items-center gap-1 rounded bg-[#5b9e31]/10 px-1.5 py-0.5 text-[10px] font-medium text-[#4a8527]"
            >
              <span>{rotuloAdicional(adicional)}</span>
              {editavel && (
                <button
                  type="button"
                  disabled={desabilitado}
                  onClick={() => remover(indice)}
                  aria-label={`Remover adicional ${adicional.descricao}`}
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
            {aberto ? 'Fechar adicionais' : '+ Adicional'}
          </button>

          {aberto && (
            <div className="mt-1.5 rounded-md border border-gray-200 bg-gray-50 p-2 text-[11px]">
              <div className="space-y-1.5">
                {componentesCadastrados.length > 0 && (
                  <select
                    value={componenteSelecionadoId}
                    disabled={desabilitado}
                    onChange={(event) => {
                      const selecionadoId = event.target.value
                      setComponenteSelecionadoId(selecionadoId)
                      const comp = componentesCadastrados.find(
                        (c) => String(c.id) === selecionadoId
                      )
                      if (!comp) {
                        setDescricao('')
                        setValor('')
                      }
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
                      <option key={comp.id} value={comp.id} disabled={!comp.receitaConfigurada}>
                        {comp.nome} —{' '}
                        {comp.receitaConfigurada
                          ? formatarMoeda(comp.valor)
                          : 'configure a receita'}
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

              {erro && <p className="mt-1 text-[10px] text-red-600">{erro}</p>}

              {componenteSelecionadoId && (
                <label className="block text-gray-700">
                  Porções do componente
                  <input
                    aria-label="Porções do componente"
                    type="number"
                    min="0.001"
                    step="0.001"
                    value={quantidade}
                    onChange={(e) => setQuantidade(e.target.value)}
                    className="w-full rounded border border-gray-300 p-1 text-gray-800"
                  />
                </label>
              )}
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
