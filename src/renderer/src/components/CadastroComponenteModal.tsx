import { useState } from 'react'
import type { ItemData, NovoComponenteCadastradoInput } from '../../../preload/index.d'
import type { ComponenteCadastrado } from '../views/Cardapio'
import {
  converterQuantidade,
  validarPrecisaoQtd,
  unidadeEstoqueValida
} from '../../../models/Unidade'
import {
  normalizarPrecoDigitado,
  opcoesUnidade,
  parseDecimal,
  selecionarInsumo,
  type ComponenteFormulario
} from '../utils/componentesPrato'
import SeletorIngredientePrato from './SeletorIngredientePrato'
import { extrairMensagemErro } from '../utils/erroIpc'

export type DadosNovoComponente = NovoComponenteCadastradoInput
interface Props {
  isOpen: boolean
  insumos?: ItemData[]
  componente?: ComponenteCadastrado | null
  onClose: () => void
  onSave: (dados: DadosNovoComponente) => Promise<boolean | void>
}
const campo =
  'mt-1 w-full rounded-md border border-gray-300 bg-white px-2 py-2 text-xs text-gray-800 focus:border-[#5b9e31] disabled:bg-gray-100'

export default function CadastroComponenteModal({
  isOpen,
  insumos = [],
  componente,
  onClose,
  onSave
}: Props): React.JSX.Element | null {
  const [nome, setNome] = useState(componente?.nome ?? '')
  const [valor, setValor] = useState(componente ? String(componente.valor).replace('.', ',') : '')
  const [ingredientes, setIngredientes] = useState<ComponenteFormulario[]>(() =>
    (componente?.ingredientes ?? []).map((i) => ({
      ...i,
      quantidade: String(i.quantidade),
      unidade: i.unidade as ComponenteFormulario['unidade']
    }))
  )
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  if (!isOpen) return null
  const alterar = (index: number, dados: Partial<ComponenteFormulario>): void => {
    setIngredientes((atuais) => atuais.map((i, n) => (n === index ? { ...i, ...dados } : i)))
    setErro('')
  }
  const custo = ingredientes.reduce((total, i) => {
    const item = insumos.find((s) => s.id === i.itemId)
    const quantidade = parseDecimal(i.quantidade)
    return (
      total +
      (item && Number.isFinite(quantidade)
        ? (converterQuantidade(quantidade, i.unidade, item.unidade) ?? 0) * item.preco
        : 0)
    )
  }, 0)
  const salvar = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    if (salvando) return
    try {
      if (!nome.trim()) throw new Error('Informe o nome do componente.')
      if (nome.trim().length > 100)
        throw new Error('O nome do componente deve ter no máximo 100 caracteres.')
      const preco = parseDecimal(valor)
      if (!/^\d+(?:[.,]\d{1,2})?$/.test(valor.trim()) || !Number.isFinite(preco) || preco < 0)
        throw new Error('Informe um preço de adicional válido, com até duas casas decimais.')
      if (!ingredientes.length) throw new Error('Adicione pelo menos um ingrediente do estoque.')
      const vistos = new Set<number>()
      const receita = ingredientes.map((i) => {
        const item = insumos.find((s) => s.id === i.itemId)
        if (!item) throw new Error('Selecione um item de estoque para cada ingrediente.')
        if (vistos.has(item.id))
          throw new Error(
            `O ingrediente "${item.nome}" já foi adicionado. Ajuste a quantidade existente.`
          )
        vistos.add(item.id)
        const quantidade = parseDecimal(i.quantidade)
        if (!Number.isFinite(quantidade) || quantidade <= 0)
          throw new Error('Informe uma quantidade positiva para cada ingrediente.')
        if (
          !unidadeEstoqueValida(i.unidade) ||
          converterQuantidade(quantidade, i.unidade, item.unidade) === null
        )
          throw new Error(
            `A unidade de "${item.nome}" é incompatível com o estoque (${item.unidade}).`
          )
        validarPrecisaoQtd(quantidade, i.unidade)
        return { itemId: item.id, quantidade, unidade: i.unidade }
      })
      setErro('')
      setSalvando(true)
      if ((await onSave({ nome: nome.trim(), valor: preco, ingredientes: receita })) !== false)
        onClose()
      else setErro('Não foi possível salvar o componente. Verifique os dados informados.')
    } catch (error) {
      setErro(extrairMensagemErro(error, 'Não foi possível salvar o componente.'))
    } finally {
      setSalvando(false)
    }
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3">
      <form
        onSubmit={salvar}
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-componente"
        className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-xl"
      >
        <div className="border-b p-5">
          <h2 id="titulo-componente" className="text-sm font-bold text-gray-800">
            {componente ? 'Configurar componente do prato' : 'Cadastrar componente do prato'}
          </h2>
          <p className="mt-1 text-xs text-gray-500">
            Informe os ingredientes consumidos em uma porção. O preço do adicional é cobrado ao
            cliente; o custo vem do estoque.
          </p>
        </div>
        <div className="space-y-4 overflow-y-auto p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-xs text-gray-700">
              Nome do componente *
              <input
                id="cadastro-componente-nome"
                className={campo}
                value={nome}
                maxLength={100}
                onChange={(e) => setNome(e.target.value)}
                disabled={salvando}
              />
            </label>
            <label className="text-xs text-gray-700">
              Preço do adicional (R$) *
              <input
                id="cadastro-componente-valor"
                className={campo}
                inputMode="decimal"
                value={valor}
                onChange={(e) => setValor(normalizarPrecoDigitado(e.target.value))}
                disabled={salvando}
              />
            </label>
          </div>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-gray-700">Ingredientes por porção *</h3>
            <button
              type="button"
              disabled={salvando}
              className="text-xs font-semibold text-[#5b9e31]"
              onClick={() =>
                setIngredientes((i) => [...i, { nome: '', quantidade: '', unidade: 'unid.' }])
              }
            >
              + Adicionar ingrediente
            </button>
          </div>
          {ingredientes.map((i, index) => (
            <div
              key={index}
              className="grid items-end gap-3 rounded-lg border border-gray-200 p-3 sm:grid-cols-[2fr_1fr_1fr_auto]"
            >
              <label className="min-w-0 text-xs text-gray-600">
                Item do estoque
                <SeletorIngredientePrato
                  componente={i}
                  insumos={insumos}
                  desabilitado={salvando}
                  onSelecionar={(item) => alterar(index, selecionarInsumo(i, item))}
                />
              </label>
              <label className="text-xs text-gray-600">
                Quantidade
                <input
                  aria-label={`Quantidade do ingrediente ${index + 1}`}
                  className={campo}
                  inputMode="decimal"
                  value={i.quantidade}
                  onChange={(e) => alterar(index, { quantidade: e.target.value })}
                  disabled={salvando}
                />
              </label>
              <label className="text-xs text-gray-600">
                Unidade
                <select
                  aria-label={`Unidade do ingrediente ${index + 1}`}
                  className={campo}
                  value={i.unidade}
                  disabled={salvando}
                  onChange={(e) =>
                    alterar(index, { unidade: e.target.value as ComponenteFormulario['unidade'] })
                  }
                >
                  {opcoesUnidade(insumos.find((s) => s.id === i.itemId)).map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                disabled={salvando}
                className="h-9 text-xs text-red-700"
                onClick={() => setIngredientes((atuais) => atuais.filter((_, n) => n !== index))}
              >
                Remover
              </button>
            </div>
          ))}
          {!ingredientes.length && (
            <p className="text-xs text-gray-500">
              Nenhum ingrediente adicionado. Componentes antigos precisam ter a receita configurada.
            </p>
          )}
          <p className="text-xs font-semibold text-gray-700">
            Custo por porção:{' '}
            {custo.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
          </p>
          {erro && (
            <p role="alert" className="text-xs text-red-700">
              {erro}
            </p>
          )}
        </div>
        <div className="flex justify-end gap-3 border-t p-4">
          <button
            type="button"
            disabled={salvando}
            onClick={onClose}
            className="text-xs text-gray-600"
          >
            Cancelar
          </button>
          <button
            disabled={salvando}
            type="submit"
            className="rounded-md bg-[#5b9e31] px-4 py-2 text-xs text-white"
          >
            {salvando ? 'Salvando...' : 'Salvar componente'}
          </button>
        </div>
      </form>
    </div>
  )
}
