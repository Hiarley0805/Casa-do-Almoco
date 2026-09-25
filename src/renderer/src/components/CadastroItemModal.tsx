import { useState, type FormEvent } from 'react';

interface NovoItemPayload {
  nome: string;
  preco: number;
  categoria: string;
  qtdAtual: number;
  qtdMinima: number;
}

interface CadastroItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (dados: NovoItemPayload) => Promise<boolean> | boolean;
}

export default function CadastroItemModal({ isOpen, onClose, onSave }: CadastroItemModalProps) {
  // Estados para capturar os dados informados nos campos do formulário
  const [nome, setNome] = useState('');
  const [preco, setPreco] = useState('');
  // CORREÇÃO 1: Alterado de 'Mantimento' para 'Bebidas' (primeira categoria válida do select)
  const [categoria, setCategoria] = useState('Bebidas');
  const [qtdMinima, setQtdMinima] = useState('');
  const [erro, setErro] = useState('');

  // Se a prop 'isOpen' for falsa, o componente não renderiza nada na tela
  if (!isOpen) return null

  // Função responsável pelas validações de negócio da US1 antes de submeter
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErro('');

    // Critério 2: Validação de campo obrigatório
    if (!qtdMinima || qtdMinima.trim() === '') {
      setErro('O CAMPO QUANTIDADE MÍNIMA É OBRIGATÓRIO')
      return
    }

    const qtdMinimaNum = parseFloat(qtdMinima)

    // Critério 3: Validação de quantidade menor ou igual a zero
    if (qtdMinimaNum <= 0 || isNaN(qtdMinimaNum)) {
      setErro('REJEITADO: INSIRA UM VALOR DE QUANTIDADE MÍNIMA VÁLIDO E MAIOR QUE ZERO')
      return
    }

    // Estrutura o objeto que representa o novo item
    const dadosNovoItem: NovoItemPayload = {
      nome: nome.trim() || 'Item sem nome',
      preco: parseFloat(preco) || 0,
      categoria: categoria,
      qtdAtual: 0, // Regra do fluxo: todo item começa com saldo zerado
      qtdMinima: qtdMinimaNum
    }

    // Dispara a função enviada pelo componente pai para validar duplicados e salvar
    const sucesso = await onSave(dadosNovoItem);

    // Se houver algum erro de duplicidade retornado do pai, o modal exibe o alerta
    if (!sucesso) {
      setErro('ITEM JÁ EXISTENTE! IMPEDIDO DUPLICIDADE. POR FAVOR, EDITE O ITEM EXISTENTE.')
      return
    }

    // Caso tudo dê certo, limpa o formulário e fecha o modal
    handleCloseLimpo()
    return
  }

  const handleCloseLimpo = () => {
    setNome('')
    setPreco('')
    // CORREÇÃO 1: Sincronizado também no reset do modal
    setCategoria('Bebidas')
    setQtdMinima('')
    setErro('')
    onClose()
  }

  return (
    // Fundo escurecido (Backdrop Blur) ideal para focar a atenção em aplicativos desktop
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs select-none">
      {/* Container Central do Modal */}
      <div className="bg-white w-[420px] rounded-xl shadow-2xl flex flex-col overflow-hidden max-h-[90vh] animate-fadeIn">
        {/* Cabeçalho */}
        <div className="p-5 flex items-center justify-between border-b border-gray-100">
          <h2 className="text-sm font-bold text-gray-800">Cadastrar Item</h2>
          {/* Botão redondo de fechar 'X' */}
          <button
            type="button"
            onClick={handleCloseLimpo}
            className="w-5 h-5 flex items-center justify-center rounded-full border border-gray-300 text-gray-400 hover:text-gray-600 hover:border-gray-400 transition-colors text-xs font-semibold cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Corpo do Formulário */}
        <form onSubmit={handleSubmit} className="p-5 flex-1 overflow-y-auto space-y-4">
          {/* Input: Nome */}
          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wide">Nome do item</label>
            <input
              type="text"
              placeholder="Ex: Arroz Agulhinha Tipo 1"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50/50 border border-gray-200 rounded-lg text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all"
              required
            />
          </div>

          {/* Input: Preço */}
          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wide">Preço por unidade</label>
            <input
              type="number"
              step="0.01"
              placeholder="Ex: 82.00"
              value={preco}
              onChange={(e) => setPreco(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50/50 border border-gray-200 rounded-lg text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all"
              required
            />
          </div>

          {/* Select: Categoria */}
          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wide">
              Categoria
            </label>
            {/* CORREÇÃO 2: Substituído pelas categorias exatas da imagem do protótipo */}
            <select
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50/50 border border-gray-200 rounded-lg text-xs text-gray-600 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all cursor-pointer"
            >
              <option value="Bebidas">Bebidas</option>
              <option value="Carnes">Carnes</option>
              <option value="Vegetais">Vegetais</option>
              <option value="Alimentos Não Perecíveis">Alimentos Não Perecíveis</option>
            </select>
          </div>

          {/* Input: Quantidade Mínima */}
          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wide">
              Quantidade mínima
            </label>
            {/* CORREÇÃO 3: Removido o min="1" e step="1" rígidos. Mudou para step="any" para aceitar KG (ex: 0.5kg ou 10.5kg) */}
            <input
              type="number"
              step="any"
              placeholder="Ex: 15 ou 10.5"
              value={qtdMinima}
              onChange={(e) => {
                const valor = e.target.value

                if (valor === '') {
                  setQtdMinima('')
                  return
                }

                // Aceita qualquer número positivo (incluindo decimais como 0.5)
                if (parseFloat(valor) > 0 || valor === '0' || valor.endsWith('.')) {
                  setQtdMinima(valor)
                  setErro('')
                }
              }}
              className={`w-full px-3 py-2 bg-gray-50/50 border rounded-lg text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:ring-1 focus:bg-white transition-all ${
                erro ? 'border-red-300 focus:ring-red-500' : 'border-gray-200 focus:ring-[#5b9e31]'
              }`}
            />
          </div>

          {/* Botão Secundário: Variante */}
          <div className="pt-1">
            <button
              type="button"
              className="px-3 py-1.5 border border-gray-200 hover:border-gray-300 text-[11px] font-semibold text-gray-600 rounded-lg bg-white transition-colors cursor-pointer"
            >
              Adicionar variante
            </button>
          </div>

          {/* Alerta de Erro */}
          {erro && (
            <div className="mt-4 flex items-center justify-between bg-red-50 border border-red-200 rounded-lg p-3 text-red-600 text-[10px] font-bold uppercase tracking-wider animate-shake">
              <span>{erro}</span>
              <span className="text-xs">⚠️</span>
            </div>
          )}
        </form>

        {/* Rodapé de Ações do Form */}
        <div className="p-4 bg-gray-50/50 border-t border-gray-100 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={handleCloseLimpo}
            className="text-xs font-semibold text-gray-400 hover:text-gray-600 transition-colors px-3 py-2 cursor-pointer"
          >
            Cancelar
          </button>
          {/* CORREÇÃO 4: Atualizada a cor do botão para o verde padrão do projeto #5b9e31 */}
          <button
            type="button"
            onClick={handleSubmit}
            className="bg-[#5b9e31] hover:bg-[#4a8527] text-white text-xs font-semibold px-4 py-2 rounded-lg shadow-xs transition-colors cursor-pointer"
          >
            Salvar Alteração
          </button>
        </div>
      </div>
    </div>
  )
}
