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

interface CamposFormulario {
  nome: string;
  preco: string;
  qtdMinima: string;
}


const CATEGORIA_PADRAO = 'Bebidas';

const CATEGORIAS = ['Bebidas', 'Carnes', 'Vegetais', 'Alimentos Não Perecíveis'];

// Mensagens de erro centralizadas
const ERROS = {
  NOME_OBRIGATORIO: 'O CAMPO NOME DO ITEM É OBRIGATÓRIO',
  PRECO_INVALIDO: 'O CAMPO PREÇO É OBRIGATÓRIO E DEVE SER MAIOR QUE ZERO',
  QTD_MINIMA_OBRIGATORIA: 'O CAMPO QUANTIDADE MÍNIMA É OBRIGATÓRIO',
  QTD_MINIMA_INVALIDA: 'REJEITADO: INSIRA UM VALOR DE QUANTIDADE MÍNIMA VÁLIDO E MAIOR QUE ZERO',
  ITEM_DUPLICADO: 'ITEM JÁ EXISTENTE! IMPEDIDO DUPLICIDADE. POR FAVOR, EDITE O ITEM EXISTENTE.',
  SO_NUMEROS: 'O NOME NÃO PODE CONTER SÓ NÚMEROS E SINAIS!'
};

 //Verifica se os campos obrigatórios (nome, preço e quantidade mínima) foram preenchidos.
 // Retorna a mensagem de erro do primeiro campo que estiver faltando, ou null se estiver tudo preenchido.

function validarCamposPreenchidos({ nome, preco, qtdMinima }: CamposFormulario): string | null {
  if (nome.trim() === '') return ERROS.NOME_OBRIGATORIO;
  if (preco.trim() === '') {
    return ERROS.PRECO_INVALIDO;
  }
  if (qtdMinima.trim() === '') {
    return ERROS.QTD_MINIMA_OBRIGATORIA
  }
  return null;
}


//Verifica se os valores numéricos informados são válidos (números maiores que zero).
//Retorna a mensagem de erro correspondente, ou null se estiver tudo válido.

function validarValoresNumericos({ preco, qtdMinima }: CamposFormulario): string | null {
  const precoNum = parseFloat(preco);
  if (isNaN(precoNum) || precoNum <= 0) return ERROS.PRECO_INVALIDO;

  const qtdMinimaNum = parseFloat(qtdMinima);
  if (isNaN(qtdMinimaNum) || qtdMinimaNum <= 0) return ERROS.QTD_MINIMA_INVALIDA;

  return null;
}

/**
 * Verifica se o nome contém pelo menos uma letra (inclui acentuadas).
 * Rejeita nomes só com números, símbolos ou espaços, como "123", "###" ou "12-34".
 * Aceita "Coca 2L" e "Arroz 5kg".
 */
function validarNome(nome: string): string | null {
  if (!/\p{L}/u.test(nome)) return ERROS.SO_NUMEROS;
  return null;
}

//Executa todas as validações na ordem: preenchido, nome válido e valores numéricos válidos.

function validarFormulario(campos: CamposFormulario): string | null {
  return (
    validarCamposPreenchidos(campos) ?? validarNome(campos.nome) ?? validarValoresNumericos(campos)
  );
}

export default function CadastroItemModal({ isOpen, onClose, onSave }: CadastroItemModalProps) {
  // Estados para capturar os dados informados nos campos do formulário
  const [nome, setNome] = useState('');
  const [preco, setPreco] = useState('');
  const [categoria, setCategoria] = useState(CATEGORIA_PADRAO);
  const [qtdMinima, setQtdMinima] = useState('');
  const [erro, setErro] = useState('');

  // Se a prop 'isOpen' for falsa, o componente não renderiza nada na tela
  if (!isOpen) return null;

  const limparFormulario = () => {
    setNome('');
    setPreco('');
    setCategoria(CATEGORIA_PADRAO);
    setQtdMinima('');
    setErro('');
  };

  const handleCloseLimpo = () => {
    limparFormulario();
    onClose();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErro('');

    const erroValidacao = validarFormulario({ nome, preco, qtdMinima });
    if (erroValidacao) {
      setErro(erroValidacao);
      return;
    }

    const dadosNovoItem: NovoItemPayload = {
      nome: nome.trim(),
      preco: parseFloat(preco),
      categoria,
      qtdAtual: 0,
      qtdMinima: parseFloat(qtdMinima),
    };

    const sucesso = await onSave(dadosNovoItem);

    if (!sucesso) {
      setErro(ERROS.ITEM_DUPLICADO);
      return;
    }

    handleCloseLimpo();
  };

  const handleQtdMinimaChange = (valor: string) => {
    if (valor === '') {
      setQtdMinima('');
      return;
    }

    if (parseFloat(valor) > 0 || valor === '0' || valor.endsWith('.')) {
      setQtdMinima(valor);
      setErro('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs select-none">
      <div className="bg-white w-[420px] rounded-xl shadow-2xl flex flex-col overflow-hidden max-h-[90vh] animate-fadeIn">
        {/* Cabeçalho */}
        <div className="p-5 flex items-center justify-between border-b border-gray-100">
          <h2 className="text-sm font-bold text-gray-800">Cadastrar Item</h2>
          <button
            type="button"
            onClick={handleCloseLimpo}
            className="w-5 h-5 flex items-center justify-center rounded-full border border-gray-300 text-gray-400 hover:text-gray-600 hover:border-gray-400 transition-colors text-xs font-semibold cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Corpo do Formulário */}
        <form
          id="form-cadastro-item"
          onSubmit={handleSubmit}
          noValidate
          className="p-5 flex-1 overflow-y-auto space-y-4"
        >
          {/* Input: Nome */}
          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wide">Nome do item</label>
            <input
              type="text"
              placeholder="Ex: Arroz Agulhinha Tipo 1"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50/50 border border-gray-200 rounded-lg text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all"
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
            />
          </div>

          {/* Select: Categoria */}
          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wide">
              Categoria
            </label>
            <select
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50/50 border border-gray-200 rounded-lg text-xs text-gray-600 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all cursor-pointer"
            >
              {CATEGORIAS.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Input: Quantidade Mínima */}
          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wide">
              Quantidade mínima
            </label>
            {/* step="any" para aceitar KG (ex: 0.5kg ou 10.5kg) */}
            <input
              type="number"
              step="any"
              placeholder="Ex: 15 ou 10.5"
              value={qtdMinima}
              onChange={(e) => handleQtdMinimaChange(e.target.value)}
              className={`w-full px-3 py-2 bg-gray-50/50 border rounded-lg text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:ring-1 focus:bg-white transition-all ${
                erro ? 'border-red-300 focus:ring-red-500' : 'border-gray-200 focus:ring-[#5b9e31]'
              }`}
            />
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
          {/* Botão associado ao form via atributo "form" (fica fora da tag <form>) */}
          <button
            type="submit"
            form="form-cadastro-item"
            className="bg-[#5b9e31] hover:bg-[#4a8527] text-white text-xs font-semibold px-4 py-2 rounded-lg shadow-xs transition-colors cursor-pointer"
          >
            Salvar Alteração
          </button>
        </div>
      </div>
    </div>
  );
}
