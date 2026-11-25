import { useId, useState, type ReactNode } from 'react'
import { normalizarItemAvulso } from '../../../models/Pedido'
import { unidadeAceitaDecimal, validarPrecisaoQtd } from '../../../models/Unidade'
import type { ItemData } from '../../../preload/index.d'
import { useLeituraIpc } from '../hooks/useLeituraIpc'
import AvisoFalhaLeitura from './AvisoFalhaLeitura'
import type { NovoItemFormulario } from '../utils/itensPedido'

const listarEstoque = (): Promise<ItemData[]> => window.api.listarItens()

interface Props {
  children: ReactNode
  desabilitado: boolean
  onAdicionarAvulso: (item: NovoItemFormulario) => void
}

const campo =
  'w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 outline-none focus:border-[#5b9e31] focus:ring-2 focus:ring-[#5b9e31]/20 disabled:bg-gray-100 placeholder:text-gray-500'

export default function SeletorItemPedido({ children, desabilitado, onAdicionarAvulso }: Props) {
  const id = useId()
  const [tipo, setTipo] = useState<'prato' | 'avulso'>('prato')
  const [itemId, setItemId] = useState('')
  const { valor: estoque, carregando, erro: erroEstoque, recarregar } = useLeituraIpc<ItemData[]>(
    listarEstoque, [], 'Não foi possível carregar os itens do estoque.'
  )
  const selecionado = estoque.find((item) => String(item.id) === itemId)
  const [quantidade, setQuantidade] = useState('1')
  const [preco, setPreco] = useState('')
  const [erro, setErro] = useState('')

  function adicionarAvulso(): void {
    try {
      if (!selecionado) throw new Error('Selecione um item do estoque.')
      const item = normalizarItemAvulso(selecionado.nome, preco.trim() === '' ? NaN : Number(preco), selecionado.id)
      const qtd = Number(quantidade)
      if (!Number.isFinite(qtd) || qtd <= 0) {
        throw new Error('Informe uma quantidade maior que zero.')
      }

      validarPrecisaoQtd(qtd, selecionado.unidade)
      onAdicionarAvulso({ ...item, itemId: selecionado.id, tipo: 'avulso', quantidade: String(qtd) })
      setItemId('')
      setQuantidade('1')
      setPreco('')
      setErro('')
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Não foi possível adicionar o item avulso.')
    }
  }

  return (
    <>
      <div role="group" aria-label="Tipo de item" className="mb-3 flex rounded-lg bg-gray-100 p-1">
        {(
          [
            ['prato', 'Prato do cardápio'],
            ['avulso', 'Item Avulso']
          ] as const
        ).map(([valor, rotulo]) => (
          <button
            key={valor}
            type="button"
            aria-pressed={tipo === valor}
            disabled={desabilitado}
            onClick={() => {
              setTipo(valor)
              setErro('')
            }}
            className={`flex-1 rounded-md px-3 py-2 text-xs font-medium ${
              tipo === valor
                ? 'bg-white text-[#5b9e31] shadow-sm'
                : 'text-gray-600 hover:text-gray-800'
            }`}
          >
            {rotulo}
          </button>
        ))}
      </div>

      {tipo === 'prato' ? (
        children
      ) : (
        <div className="rounded-lg border border-gray-200 p-3">
          <div className="grid gap-3 sm:grid-cols-[1fr_100px_125px]">
            <div>
              <label
                htmlFor={`${id}-nome`}
                className="mb-1.5 block text-xs font-medium text-gray-700"
              >
                Item do estoque
              </label>
              <select
                id={`${id}-nome`}
                value={itemId}
                disabled={desabilitado || carregando}
                className={campo}
                onChange={(event) => {
                  setItemId(event.target.value)
                  const item = estoque.find((opcao) => String(opcao.id) === event.target.value)
                  setPreco(item ? String(item.preco) : '')
                  setQuantidade('1')
                  setErro('')
                }}
              >
                <option value="">{carregando ? 'Carregando estoque...' : 'Selecione um item do estoque'}</option>
                {estoque.map((item) => (
                  <option key={item.id} value={item.id}>{item.nome} — {item.categoria} ({item.unidade})</option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor={`${id}-qtd`}
                className="mb-1.5 block text-xs font-medium text-gray-700"
              >
                Quantidade {selecionado && `(${selecionado.unidade})`}
              </label>
              <input
                id={`${id}-qtd`}
                type="number"
                min={selecionado && !unidadeAceitaDecimal(selecionado.unidade) ? '1' : '0.001'}
                step={selecionado && !unidadeAceitaDecimal(selecionado.unidade) ? '1' : '0.001'}
                value={quantidade}
                disabled={desabilitado}
                className={campo}
                onChange={(event) => {
                  setQuantidade(event.target.value)
                  setErro('')
                }}
              />
            </div>

            <div>
              <label
                htmlFor={`${id}-preco`}
                className="mb-1.5 block text-xs font-medium text-gray-700"
              >
                Preço Unitário
              </label>
              <input
                id={`${id}-preco`}
                type="number"
                min="0"
                step="0.01"
                value={preco}
                disabled={desabilitado}
                className={campo}
                onChange={(event) => {
                  setPreco(event.target.value)
                  setErro('')
                }}
              />
            </div>
          </div>

          {erroEstoque && <AvisoFalhaLeitura mensagem={erroEstoque} onTentarNovamente={recarregar} />}

          {erro && (
            <p role="alert" className="mt-2 text-xs text-red-700">
              {erro}
            </p>
          )}

          <button
            type="button"
            onClick={adicionarAvulso}
            disabled={desabilitado || !selecionado || carregando || !!erroEstoque}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-md bg-[#5b9e31] px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-[#4a8527] disabled:cursor-not-allowed disabled:bg-gray-300"
          >
            <span aria-hidden="true" className="text-base leading-none">
              +
            </span>
            Adicionar item avulso
          </button>
        </div>
      )}
    </>
  )
}
