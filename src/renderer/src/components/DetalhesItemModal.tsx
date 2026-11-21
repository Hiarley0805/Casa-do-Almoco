import { useState, useEffect, useId, type FormEvent } from 'react';
import type { ItemData } from '../../../preload/index.d';
import { UNIDADES_ESTOQUE, unidadeAceitaDecimal, type UnidadeEstoque } from '../../../models/Unidade';
import { extrairMensagemErro } from '../utils/erroIpc';

interface DetalhesItemModalProps {
  item: ItemData | null;
  onClose: () => void;
  onEntrada: (id: number, quantidade: number) => Promise<void>;
  onSaida: (id: number, quantidade: number) => Promise<void>;
  onAtualizarPreco?: (id: number, novoPreco: number) => Promise<void>;
  onAtualizarUnidade?: (id: number, unidade: UnidadeEstoque) => Promise<void>;
  onRemover?: (id: number) => Promise<void>;
}

export default function DetalhesItemModal({ item, onClose, onEntrada, onSaida, onAtualizarPreco, onAtualizarUnidade, onRemover }: DetalhesItemModalProps) {
  // Estados para gerenciar o tipo de ação ('ENTRADA' ou 'SAÍDA'), valor do input e mensagens de erro
  const [tipoMovimentacao, setTipoMovimentacao] = useState<'ENTRADA' | 'SAÍDA'>('ENTRADA'); 
  const [qtdMovimentar, setQtdMovimentar] = useState('');
  const [erro, setErro] = useState('');
  const [movimentando, setMovimentando] = useState(false);

  // Limpa os campos de erro e quantidade sempre que o item focado mudar
  useEffect(() => {
    setQtdMovimentar('')
    setErro('')
  }, [item])

  // Edição de preço
  const [novoPreco, setNovoPreco] = useState('');
  const [erroPreco, setErroPreco] = useState('');
  const [sucessoPreco, setSucessoPreco] = useState(false);

  useEffect(() => {
    setErroPreco('');
    setSucessoPreco(false);
  }, [item?.id]);

  useEffect(() => {
    setNovoPreco(item ? String(item.preco) : '');
  }, [item?.id, item?.preco]);

  const [unidade, setUnidade] = useState<UnidadeEstoque>('unid.');
  const [erroUnidade, setErroUnidade] = useState('');
  const [salvandoUnidade, setSalvandoUnidade] = useState(false);
  const unidadeId = useId();

  useEffect(() => {
    setUnidade(item?.unidade ?? 'unid.');
    setErroUnidade('');
  }, [item?.id, item?.unidade]);

  // Remoção de item
  const [confirmandoRemocao, setConfirmandoRemocao] = useState(false);
  const [erroRemocao, setErroRemocao] = useState('');

  useEffect(() => {
    setConfirmandoRemocao(false);
    setErroRemocao('');
  }, [item?.id]);

  // Se nenhum item foi clicado na tabela, o modal não renderiza nada
  if (!item) return null

  const unidadeAlterada = unidade !== item.unidade;
  const descricaoUnidadeId = `${unidadeId}-descricao`;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (movimentando) return;
    setErro('');

    const valorMovimentar = parseFloat(qtdMovimentar)

    // Validação de formato
    if (!qtdMovimentar || valorMovimentar <= 0 || isNaN(valorMovimentar)) {
      setErro('REJEITADO: POR FAVOR, SOLICITE UM VALOR VÁLIDO E MAIOR QUE ZERO')
      return
    }

    if (!unidadeAceitaDecimal(item.unidade) && !Number.isInteger(valorMovimentar)) {
      setErro('ESSA UNIDADE NÃO ACEITA QUANTIDADE DECIMAL. USE UM NÚMERO INTEIRO.');
      return;
    }

    setMovimentando(true);
    try {
      if (tipoMovimentacao === 'ENTRADA') {
        await onEntrada(item.id, valorMovimentar);
      } else {
        await onSaida(item.id, valorMovimentar);
      }
      setQtdMovimentar('');
    } catch (err) {
      let mensagem = err instanceof Error ? err.message : 'Erro ao registrar movimentação.';
      const match = mensagem.match(/Error: (.+)$/);
      if (match) mensagem = match[1];
      setErro(mensagem.toUpperCase());
    } finally {
      setMovimentando(false);
    }
  };

  const handleSalvarPreco = async () => {
    if (!onAtualizarPreco) return;
    setErroPreco('');
    setSucessoPreco(false);

    if (novoPreco.trim() === '' || !Number.isFinite(Number(novoPreco))) {
      setErroPreco('INFORME UM PREÇO VÁLIDO.');
      return;
    }
    const valor = Number(novoPreco);
    if (valor < 0) {
      setErroPreco('O PREÇO NÃO PODE SER NEGATIVO.');
      return;
    }
    if (Math.round(valor * 100) / 100 === item.preco) {
      setErroPreco('NENHUMA ALTERAÇÃO FOI FEITA.');
      return;
    }

    try {
      await onAtualizarPreco(item.id, valor);
      setSucessoPreco(true);
    } catch (err) {
      let mensagem = err instanceof Error ? err.message : 'Erro ao atualizar preço.';
      const match = mensagem.match(/Error: (.+)$/);
      if (match) mensagem = match[1];
      setErroPreco(mensagem.toUpperCase());
    }
  };

  const handleSalvarUnidade = async () => {
    if (!onAtualizarUnidade || salvandoUnidade || !unidadeAlterada) return;
    setErroUnidade('');
    setSalvandoUnidade(true);
    try {
      await onAtualizarUnidade(item.id, unidade);
    } catch (error) {
      setErroUnidade(extrairMensagemErro(error, error instanceof Error ? error.message : 'Erro ao atualizar a unidade.'));
    } finally {
      setSalvandoUnidade(false);
    }
  };

  const handleRemover = async () => {
    if (!onRemover) return;
    setErroRemocao('');
    try {
      await onRemover(item.id);
    } catch (err) {
      setErroRemocao(extrairMensagemErro(err, err instanceof Error ? err.message : 'Erro ao remover item.'));
    }
  };

  return (
    // Fundo escurecido e desfocado com bloqueio de seleção de texto nativo de desktop
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs select-none">
      {/* Caixa Central do Modal */}
      <div className="bg-white w-105 rounded-xl shadow-2xl flex flex-col overflow-hidden max-h-[90vh] animate-fadeIn">
        {/* Cabeçalho do Modal */}
        <div className="p-5 flex items-center justify-between border-b border-gray-100">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-gray-400">Detalhes do Item</span>
            <span className="bg-green-100 text-green-700 text-[10px] font-bold px-2 py-0.5 rounded-full">
              Ativo
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-5 h-5 flex items-center justify-center rounded-full border border-gray-300 text-gray-400 hover:text-gray-600 text-xs font-semibold cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Corpo de Informações Fiel ao Layout */}
        <form onSubmit={handleSubmit} className="p-5 flex-1 overflow-y-auto space-y-4">
          {/* Categoria e Nome do Produto */}
          <div>
            <span className="text-[10px] font-bold text-green-600 bg-green-50 px-2 py-0.5 rounded uppercase tracking-wider">
              {item.categoria}
            </span>
            <h2 className="text-lg font-bold text-gray-800 mt-1">{item.nome}</h2>
          </div>
          {/* Grid de Valores Atuais (Preço e Quantidade Real) */}
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-gray-50/50 p-3 rounded-lg border border-gray-100">
              <span className="block text-[10px] font-bold text-gray-400 uppercase">
                Preço p/ Unidade
              </span>
              <span className="text-sm font-bold text-gray-700">
                {item.preco.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
              </span>
            </div>
            <div className="bg-gray-50/50 p-3 rounded-lg border border-gray-100">
              <span className="block text-[10px] font-bold text-gray-400 uppercase">
                Quantidade Atual
              </span>
              <span className={`text-sm font-bold ${item.qtdAtual <= item.qtdMinima ? 'text-red-600' : 'text-gray-700'}`}>
                {item.qtdAtual} {item.unidade}
              </span>
            </div>
          </div>

          {/* Painel de Registro de Movimentações */}
          <div className="border border-gray-200 rounded-xl p-4 bg-white space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-gray-700">⚙️ Registrar Movimentação</span>
            </div>

            {/* Alternador Estilizado (Abas de Entrada / Saída) */}
            <div className="grid grid-cols-2 gap-2 bg-gray-100 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setTipoMovimentacao('ENTRADA')
                  setErro('')
                }}
                className={`py-1.5 text-xs font-bold rounded-md transition-all cursor-pointer ${
                  tipoMovimentacao === 'ENTRADA'
                    ? 'bg-[#5b9e31] text-white shadow-xs' // MELHORIA 2: Cor verde oficial integrada
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Entrada
              </button>
              <button
                type="button"
                onClick={() => {
                  setTipoMovimentacao('SAÍDA')
                  setErro('')
                }}
                className={`py-1.5 text-xs font-bold rounded-md transition-all cursor-pointer ${
                  tipoMovimentacao === 'SAÍDA'
                    ? 'bg-red-600 text-white shadow-xs'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Saída
              </button>
            </div>

            {/* Input Numérico de Unidades */}
            <div>
              <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">
                Quantidade a movimentar ({item.unidade})
              </label>
              <input
                type="number"
                step={unidadeAceitaDecimal(item.unidade) ? '0.001' : '1'}
                placeholder={unidadeAceitaDecimal(item.unidade) ? 'Ex: 10 ou 1.5' : 'Ex: 10'}
                value={qtdMovimentar}
                onChange={(e) => setQtdMovimentar(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50/50 border border-gray-200 rounded-lg text-xs text-gray-700 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all"
              />
            </div>
          </div>

          {onAtualizarUnidade && (
            <div className="space-y-2 rounded-xl border border-gray-200 p-4">
              <label htmlFor={unidadeId} className="block text-xs font-bold text-gray-700">
                Unidade do estoque
              </label>
              <div className="flex items-center gap-2">
                <select
                  id={unidadeId}
                  value={unidade}
                  onChange={(e) => {
                    setUnidade(e.target.value as UnidadeEstoque);
                    setErroUnidade('');
                  }}
                  disabled={salvandoUnidade}
                  aria-invalid={Boolean(erroUnidade)}
                  aria-describedby={erroUnidade || unidadeAlterada ? descricaoUnidadeId : undefined}
                  className={`h-9 min-w-0 flex-1 rounded-lg border bg-white px-3 text-sm text-gray-800 ${
                    erroUnidade ? 'border-red-400' : 'border-gray-200'
                  }`}
                >
                  {UNIDADES_ESTOQUE.map((opcao) => <option key={opcao} value={opcao}>{opcao}</option>)}
                </select>
                <button
                  type="button"
                  onClick={handleSalvarUnidade}
                  disabled={salvandoUnidade || !unidadeAlterada}
                  className="h-9 shrink-0 rounded-lg bg-[#5b9e31] px-3 text-xs font-semibold text-white disabled:opacity-50"
                >
                  Salvar unidade
                </button>
              </div>
              {erroUnidade ? (
                <p id={descricaoUnidadeId} role="alert" className="rounded-md bg-red-50 px-3 py-2 text-xs leading-relaxed text-red-800">
                  {erroUnidade}
                </p>
              ) : unidadeAlterada && (
                <p id={descricaoUnidadeId} className="text-xs leading-relaxed text-gray-600">
                  O saldo, o mínimo e o preço mantêm os valores cadastrados. Confira se correspondem à nova unidade.
                </p>
              )}
            </div>
          )}

          {/* Caixa de Erro Dinâmica */}
          {erro && (
            <div className="flex items-center justify-between bg-red-50 border border-red-200 rounded-lg p-3 text-red-600 text-[10px] font-bold uppercase tracking-wider">
              <span>{erro}</span>
              <span className="text-xs">⚠️</span>
            </div>
          )}
        </form>

        {/* Editar preço (fora do <form> para não alterar o Enter da movimentação) */}
        {onAtualizarPreco && (
          <div className="px-5 pb-4">
            <div className="border border-gray-200 rounded-xl p-4 bg-white space-y-3">
              <span className="text-xs font-bold text-gray-700">Editar Preço</span>
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">
                    Novo preço por unidade (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={novoPreco}
                    onChange={(e) => {
                      setNovoPreco(e.target.value);
                      setErroPreco('');
                      setSucessoPreco(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleSalvarPreco();
                      }
                    }}
                    className="w-full px-3 py-2 bg-gray-50/50 border border-gray-200 rounded-lg text-xs text-gray-700 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleSalvarPreco()}
                  className="bg-[#5b9e31] hover:bg-[#4a8527] text-white text-xs font-semibold px-4 py-2 rounded-lg shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  Salvar Preço
                </button>
              </div>

              {erroPreco && (
                <div className="flex items-center justify-between bg-red-50 border border-red-200 rounded-lg p-3 text-red-600 text-[10px] font-bold uppercase tracking-wider">
                  <span>{erroPreco}</span>
                  <span className="text-xs">⚠️</span>
                </div>
              )}

              {sucessoPreco && (
                <div className="flex items-center justify-between bg-green-50 border border-green-200 rounded-lg p-3 text-green-600 text-[10px] font-bold uppercase tracking-wider">
                  <span>PREÇO ATUALIZADO COM SUCESSO!</span>
                  <span className="text-xs">✓</span>
                </div>
              )}
            </div>
          </div>
        )}
        {/* FIM: Editar preço */}

        {/* Confirmação de remoção do item */}
        {onRemover && confirmandoRemocao && (
          <div className="px-5 pb-4">
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 space-y-3">
              <p className="text-red-600 text-[10px] font-bold uppercase tracking-wider">
                TEM CERTEZA? ESTE ITEM SERÁ REMOVIDO DEFINITIVAMENTE DO ESTOQUE.
              </p>
              {erroRemocao && (
                <p className="text-red-700 text-[10px] font-bold uppercase tracking-wider">
                  {erroRemocao}
                </p>
              )}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmandoRemocao(false)}
                  className="text-xs font-semibold text-gray-500 hover:text-gray-700 transition-colors px-3 py-1.5 cursor-pointer"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  onClick={() => void handleRemover()}
                  className="bg-red-600 hover:bg-red-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg shadow-xs transition-colors cursor-pointer"
                >
                  Confirmar remoção
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Rodapé do Modal */}
        <div className="p-4 bg-gray-50/50 border-t border-gray-100 flex items-center justify-end gap-3">
          {onRemover && (
            <button
              type="button"
              onClick={() => {
                setErroRemocao('');
                setConfirmandoRemocao(true);
              }}
              className="mr-auto text-xs font-semibold text-red-600 hover:text-red-700 transition-colors px-3 py-2 cursor-pointer"
            >
              Remover item
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold text-gray-400 hover:text-gray-600 transition-colors px-3 py-2 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={movimentando}
            className="bg-[#5b9e31] hover:bg-[#4a8527] text-white text-xs font-semibold px-4 py-2 rounded-lg shadow-xs transition-colors cursor-pointer"
          >
            Salvar Operação
          </button>
        </div>
      </div>
    </div>
  )
}
