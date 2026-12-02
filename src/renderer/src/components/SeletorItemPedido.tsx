import { useId, useState, type ReactNode } from 'react'
import { normalizarItemAvulso } from '../../../models/Pedido'
import type { NovoItemFormulario } from '../utils/itensPedido'

interface Props {
  children: ReactNode
  desabilitado: boolean
  onAdicionarAvulso: (item: NovoItemFormulario) => void
}

const campo =
  'w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-[#5b9e31] focus:ring-2 focus:ring-[#5b9e31]/20 disabled:bg-gray-100 disabled:text-gray-500'

export default function SeletorItemPedido({ children, desabilitado, onAdicionarAvulso }: Props) {
  const id = useId()
  const [tipo, setTipo] = useState<'prato' | 'avulso'>('prato')
  const [nome, setNome] = useState('')
  const [quantidade, setQuantidade] = useState('1')
  const [preco, setPreco] = useState('')
  const [erro, setErro] = useState('')

  function parseNumeroDecimal(valor: string): number {
    const normalizado = valor.trim().replace(',', '.')
    if (normalizado === '') return NaN
    return Number(normalizado)
  }

  function adicionarAvulso(): void {
    try {
      const precoNumerico = parseNumeroDecimal(preco)
      const item = normalizarItemAvulso(nome, precoNumerico)
      const qtdNumerica = parseNumeroDecimal(quantidade)
      const qtd = Math.round(qtdNumerica * 1000) / 1000

      if (!Number.isFinite(qtd) || qtd <= 0) {
        throw new Error('Informe uma quantidade maior que zero.')
      }

      onAdicionarAvulso({ ...item, tipo: 'avulso', quantidade: String(qtd) })
      setNome('')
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
        <div className="rounded-lg border border-gray-200 bg-white p-3">
          <div className="grid gap-3 sm:grid-cols-[1fr_100px_125px]">
            <div>
              <label
                htmlFor={`${id}-nome`}
                className="mb-1.5 block text-xs font-medium text-gray-700"
              >
                Nome do Item
              </label>
              <input
                id={`${id}-nome`}
                type="text"
                value={nome}
                placeholder="Ex.: Água mineral"
                disabled={desabilitado}
                className={campo}
                onChange={(event) => {
                  setNome(event.target.value)
                  setErro('')
                }}
              />
            </div>

            <div>
              <label
                htmlFor={`${id}-qtd`}
                className="mb-1.5 block text-xs font-medium text-gray-700"
              >
                Quantidade
              </label>
              <input
                id={`${id}-qtd`}
                type="text"
                inputMode="decimal"
                value={quantidade}
                placeholder="1"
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
                type="text"
                inputMode="decimal"
                value={preco}
                placeholder="0,00"
                disabled={desabilitado}
                className={campo}
                onChange={(event) => {
                  setPreco(event.target.value)
                  setErro('')
                }}
              />
            </div>
          </div>

          {erro && (
            <p role="alert" className="mt-2 text-xs text-red-700">
              {erro}
            </p>
          )}

          <button
            type="button"
            onClick={adicionarAvulso}
            disabled={desabilitado}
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