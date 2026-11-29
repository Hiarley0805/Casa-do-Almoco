import type { ItemData } from '../../../preload/index.d'
import type { ComponenteFormulario } from '../utils/componentesPrato'

interface Props {
  componente: ComponenteFormulario
  insumos: ItemData[]
  desabilitado?: boolean
  onSelecionar: (insumo: ItemData) => void
}

export default function SeletorIngredientePrato({
  componente,
  insumos,
  desabilitado,
  onSelecionar
}: Props) {
  const selecionado = insumos.find((insumo) => insumo.id === componente.itemId)
  const semVinculo = componente.itemId === undefined && componente.nome.trim() !== ''

  if (semVinculo && desabilitado) {
    return (
      <span className="mt-1.5 block rounded-md border border-gray-200 bg-gray-50 px-2 py-2">
        <span className="block text-xs font-normal text-gray-800 [overflow-wrap:anywhere]">
          {componente.nome}
        </span>
        <span className="mt-1 block text-[11px] font-normal text-gray-600">
          Sem vínculo com o estoque
        </span>
      </span>
    )
  }

  return (
    <>
      <select
        value={componente.itemId ?? ''}
        disabled={desabilitado}
        title={selecionado ? `${selecionado.nome} · ${selecionado.categoria}` : componente.nome || undefined}
        onChange={(event) => {
          const insumo = insumos.find((item) => item.id === Number(event.target.value))
          if (insumo) onSelecionar(insumo)
        }}
        className="mt-1.5 block h-9 w-full min-w-0 rounded-md border border-gray-200 bg-white px-2 text-xs font-normal text-gray-800 outline-none focus:ring-1 focus:ring-[#5b9e31] disabled:bg-gray-50"
      >
        <option value="" disabled>
          {semVinculo ? 'Vincular ao estoque' : 'Selecione do estoque'}
        </option>
        {componente.itemId !== undefined && !selecionado && (
          <option value={componente.itemId}>{componente.nome}</option>
        )}
        {insumos.map((insumo) => (
          <option key={insumo.id} value={insumo.id}>
            {insumo.nome} · {insumo.categoria}
          </option>
        ))}
      </select>
      {semVinculo && (
        <span className="mt-1 block text-[11px] font-normal text-gray-600 [overflow-wrap:anywhere]">
          {componente.nome} · sem vínculo com o estoque
        </span>
      )}
    </>
  )
}
