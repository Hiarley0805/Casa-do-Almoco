import type { ItemData } from '../../../preload/index.d'

export default function CustoIngredientePrato({
  insumo,
  precoRegistrado
}: {
  insumo?: ItemData
  precoRegistrado?: number
}): React.JSX.Element {
  const valor = insumo?.preco ?? precoRegistrado
  return (
    <div className="min-w-0">
      <span className="block text-[10px] font-semibold text-gray-500">
        {insumo ? 'Custo no estoque' : 'Custo registrado'}
      </span>
      <p className="mt-1.5 flex min-h-9 flex-wrap items-center gap-x-1 rounded-md bg-gray-100 px-2.5 py-1 text-xs text-gray-800">
        {valor === undefined
          ? '—'
          : valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
        {insumo && <span className="text-gray-500">/ {insumo.unidade}</span>}
      </p>
    </div>
  )
}
