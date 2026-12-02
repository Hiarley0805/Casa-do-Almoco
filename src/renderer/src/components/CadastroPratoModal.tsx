import { useState } from 'react';

import type { ComponentePrato } from '../views/Cardapio';
import {
  normalizarPrecoDigitado,
  parseDecimal,
} from '../utils/componentesPrato';

export interface DadosNovoPrato {
  nome: string;
  preco: number;
  componentes: ComponentePrato[];
  criadoPor: string;
}

interface Props {
  isOpen: boolean;
  usuarioId: string;
  onClose: () => void;
  onSave: (dados: DadosNovoPrato) => Promise<boolean | void>;
}

export default function CadastroPratoModal({
  isOpen,
  usuarioId,
  onClose,
  onSave,
}: Props) {
  const [nome, setNome] = useState('');
  const [precoTexto, setPrecoTexto] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  if (!isOpen) return null;

  const limpar = () => {
    setNome('');
    setPrecoTexto('');
    setErro('');
    setSalvando(false);
  };

  const fechar = () => {
    if (salvando) return;

    limpar();
    onClose();
  };

  const validar = (): DadosNovoPrato | null => {
    const nomeLimpo = nome.trim().replace(/\s+/g, ' ');

    if (!nomeLimpo) {
      setErro('Informe o nome do prato.');
      return null;
    }

    if (nomeLimpo.length > 100) {
      setErro('O nome do prato deve ter no máximo 100 caracteres.');
      return null;
    }

    const precoNormalizado = precoTexto
      .trim()
      .replace(/\s/g, '')
      .replace(',', '.');

    if (!/^\d+(?:\.\d{1,2})?$/.test(precoNormalizado)) {
      setErro('Informe um preço válido, com até 2 casas decimais.');
      return null;
    }

    const preco = Number(precoNormalizado);

    if (!Number.isFinite(preco) || preco <= 0) {
      setErro('O preço do prato deve ser maior que zero.');
      return null;
    }

    setErro('');

    return {
      nome: nomeLimpo,
      preco,
      componentes: [],
      criadoPor: usuarioId,
    };
  };

  const salvar = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    const dados = validar();

    if (!dados) return;

    setSalvando(true);
    setErro('');

    try {
      const resultado = await onSave(dados);

      if (resultado === false) {
        setErro(
          'Não foi possível cadastrar o prato.',
        );
        return;
      }

      limpar();
      onClose();
    } catch (e) {
      console.error('Erro ao cadastrar prato:', e);

      setErro(
        'Ocorreu um erro ao salvar o prato. Tente novamente.',
      );
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs select-none p-3"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) fechar();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cadastro-prato-titulo"
        className="bg-white w-[520px] max-w-[calc(100vw-2rem)] rounded-xl shadow-2xl flex flex-col overflow-hidden animate-fadeIn"
      >
        <form
          onSubmit={salvar}
          className="flex flex-col"
        >
          {/* CABEÇALHO */}
          <div className="shrink-0 p-5 flex items-center justify-between border-b border-gray-100">
            <div>
              <h2
                id="cadastro-prato-titulo"
                className="text-sm font-bold text-gray-800"
              >
                Cadastrar prato
              </h2>

              <p className="mt-1 text-[10px] text-gray-400">
                Preencha o nome e o preço do prato.
              </p>
            </div>

            <button
              type="button"
              onClick={fechar}
              disabled={salvando}
              aria-label="Fechar modal"
              className="w-5 h-5 flex items-center justify-center rounded-full border border-gray-300 text-gray-400 hover:text-gray-600 hover:border-gray-400 transition-colors text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              ×
            </button>
          </div>

          {/* CONTEÚDO */}
          <div className="p-5 space-y-4">
            {erro && (
              <div
                role="alert"
                className="rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {erro}
              </div>
            )}

            {/* NOME E PREÇO */}
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wide">
                Nome do prato *

                <input
                  autoFocus
                  value={nome}
                  maxLength={100}
                  onChange={(event) => setNome(event.target.value)}
                  placeholder="Ex.: Carne com legumes"
                  className="mt-1 w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-xs text-gray-700 placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all"
                />

                <span className="mt-1 block text-[10px] font-normal text-gray-400">
                  {nome.length}/100 caracteres
                </span>
              </label>

              <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wide">
                Preço do prato (R$) *

                <input
                  inputMode="decimal"
                  value={precoTexto}
                  onChange={(event) =>
                    setPrecoTexto(normalizarPrecoDigitado(event.target.value))
                  }
                  onBlur={() => {
                    const numero = parseDecimal(precoTexto);

                    if (Number.isFinite(numero)) {
                      setPrecoTexto(
                        numero.toLocaleString('pt-BR', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        }),
                      );
                    }
                  }}
                  placeholder="0,00"
                  className="mt-1 w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-xs text-gray-700 placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all"
                />
              </label>
            </div>
          </div>

          {/* RODAPÉ FIXO */}
          <div className="shrink-0 p-4 bg-gray-50 border-t border-gray-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={fechar}
              disabled={salvando}
              className="text-xs font-semibold text-gray-400 hover:text-gray-600 transition-colors px-3 py-2 cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={salvando}
              className="bg-[#5b9e31] hover:bg-[#4a8527] text-white text-xs font-semibold px-4 py-2 rounded-lg shadow-xs transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
            >
              {salvando ? 'Salvando...' : 'Cadastrar prato'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
