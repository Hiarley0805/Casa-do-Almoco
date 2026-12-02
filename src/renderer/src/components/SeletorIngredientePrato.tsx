import { normalizarNomeCardapio } from '../../../models/Prato'
import type { ItemData } from '../../../preload/index.d'
import type { ComponenteFormulario } from '../utils/componentesPrato'
import type { ComponenteCadastrado } from '../views/Cardapio'

interface Props {
  componente: ComponenteFormulario
  insumos: ItemData[]
  componentesCadastrados?: ComponenteCadastrado[]
  desabilitado?: boolean
  onSelecionar: (insumo: ItemData) => void
  onSelecionarComponenteCadastrado?: (componente: ComponenteCadastrado) => void
}

const formatarMoeda = (valor: number): string =>
  valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export default function SeletorIngredientePrato({
  componente,
  insumos,
  componentesCadastrados = [],
  desabilitado,
  onSelecionar,
  onSelecionarComponenteCadastrado
}: Props): React.JSX.Element {
  const selecionadoEstoque = insumos.find((insumo) => insumo.id === componente.itemId)
  const selecionadoCadastrado =
    componente.itemId === undefined
      ? componentesCadastrados.find((c) =>
          componente.componenteCadastradoId !== undefined
            ? String(c.id) === String(componente.componenteCadastradoId)
            : componente.nome.trim() !== '' &&
              normalizarNomeCardapio(c.nome) === normalizarNomeCardapio(componente.nome)
        )
      : undefined

  const valorAtual =
    componente.itemId !== undefined
      ? `item:${componente.itemId}`
      : selecionadoCadastrado !== undefined
        ? `comp:${selecionadoCadastrado.id}`
        : ''

  const semVinculo =
    componente.itemId === undefined &&
    selecionadoCadastrado === undefined &&
    componente.nome.trim() !== ''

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

  const titulo = selecionadoEstoque
    ? `${selecionadoEstoque.nome} · ${selecionadoEstoque.categoria}`
    : selecionadoCadastrado
      ? `${selecionadoCadastrado.nome} · ${formatarMoeda(selecionadoCadastrado.valor)}`
      : componente.nome || undefined

  return (
    <>
      <select
        value={valorAtual}
        disabled={desabilitado}
        title={titulo}
        onChange={(event) => {
          const valor = event.target.value
          if (valor.startsWith('comp:')) {
            const idComp = valor.slice(5)
            const encontrado = componentesCadastrados.find((c) => String(c.id) === idComp)
            if (encontrado && onSelecionarComponenteCadastrado) {
              onSelecionarComponenteCadastrado(encontrado)
            }
            return
          }
          if (valor.startsWith('item:')) {
            const idItem = Number(valor.slice(5))
            const insumo = insumos.find((item) => item.id === idItem)
            if (insumo) onSelecionar(insumo)
          }
        }}
        className="mt-1.5 block h-9 w-full min-w-0 rounded-md border border-gray-200 bg-white px-2 text-xs font-normal text-gray-800 outline-none focus:ring-1 focus:ring-[#5b9e31] disabled:bg-gray-50"
      >
        <option value="" disabled>
          {semVinculo
            ? 'Selecionar componente ou ingrediente'
            : componentesCadastrados.length > 0
              ? 'Selecione um componente ou do estoque'
              : 'Selecione do estoque'}
        </option>
        {componente.itemId !== undefined && !selecionadoEstoque && (
          <option value={`item:${componente.itemId}`}>{componente.nome}</option>
        )}
        {componentesCadastrados.length > 0 && (
          <optgroup label="Componentes cadastrados">
            {componentesCadastrados.map((comp) => (
              <option key={`comp-${comp.id}`} value={`comp:${comp.id}`}>
                {comp.nome} — {formatarMoeda(comp.valor)}
              </option>
            ))}
          </optgroup>
        )}
        {insumos.length > 0 && (
          <optgroup label="Ingredientes do estoque">
            {insumos.map((insumo) => (
              <option key={`item-${insumo.id}`} value={`item:${insumo.id}`}>
                {insumo.nome} · {insumo.categoria}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      {semVinculo && (
        <span className="mt-1 block text-[11px] font-normal text-gray-600 [overflow-wrap:anywhere]">
          {componente.nome} · sem vínculo com o estoque
        </span>
      )}
    </>
  )
}
