import { useMemo, useState } from 'react';
import CadastroPratoModal, { type DadosNovoPrato } from '../components/CadastroPratoModal';
import DetalhesPratoModal from '../components/DetalhesPratoModal';
import type { UnidadeComponente } from '../../../models/Prato';
import type { ItemData } from '../../../preload/index.d';

export interface ComponentePrato {
  id?: string;
  itemId?: number;
  nome: string;
  quantidade: number;
  unidade: UnidadeComponente;
  preco?: number;
}

export interface Prato {
  id: number | string;
  nome: string;
  preco: number;
  componentes: ComponentePrato[];
  criadoPor: string;
  editadoPor?: string;
  atualizadoPor?: string;
}

interface Props {
  pratos?: Prato[];
  insumos?: ItemData[];
  usuarioId?: string;
  /** Opcional: mantém integração com a ação antiga de abrir cadastro. */
  onAbrirCadastro?: () => void;
  /** Opcional: mantém integração com a ação antiga de selecionar prato. */
  onSelecionarPrato?: (prato: Prato) => void;
  /** Persistência de cadastro. Retorne false se não salvar. */
  onCadastrarPrato?: (prato: Prato) => Promise<boolean | void>;
  /** Persistência de edição. Retorne false se não salvar. */
  onAtualizarPrato?: (prato: Prato) => Promise<boolean | void | Prato> | boolean | void | Prato;
  /** Persistência de exclusão. Retorne false se não excluir. */
  onExcluirPrato?: (id: number | string) => Promise<boolean | void>;
}

const moeda = (valor: number) =>
  valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const normalizar = (valor: string) =>
  valor.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');

export default function Cardapio({
  pratos: pratosRecebidos = [],
  insumos = [],
  usuarioId = '',
  onAbrirCadastro,
  onSelecionarPrato,
  onCadastrarPrato,
  onAtualizarPrato,
  onExcluirPrato,
}: Props) {
  const [pesquisa, setPesquisa] = useState('');
  const [cadastroAberto, setCadastroAberto] = useState(false);
  const [pratoSelecionado, setPratoSelecionado] = useState<Prato | null>(null);
  const pratoDetalhes = useMemo(() => pratoSelecionado && ({
    ...pratoSelecionado,
    id: String(pratoSelecionado.id),
    atualizadoPor: pratoSelecionado.atualizadoPor ?? pratoSelecionado.editadoPor,
  }), [pratoSelecionado]);
  const [pratosLocais, setPratosLocais] = useState<Prato[]>(pratosRecebidos);
  const controlado = Boolean(onCadastrarPrato || onAtualizarPrato || onExcluirPrato);
  const pratos = controlado ? pratosRecebidos : pratosLocais;

  const pratosFiltrados = useMemo(() => {
    const termo = normalizar(pesquisa);
    return pratos.filter((prato) => normalizar(prato.nome).includes(termo));
  }, [pratos, pesquisa]);

  const abrirCadastro = () => {
    onAbrirCadastro?.();
    setCadastroAberto(true);
  };

  const cadastrarPrato = async (dados: DadosNovoPrato): Promise<boolean> => {
    const novoPrato: Prato = {
      id: `prato-${Date.now()}`,
      nome: dados.nome,
      preco: dados.preco,
      componentes: (dados.componentes ?? []).map((item: ComponentePrato, index: number) => ({
        ...item,
        id: item.id ?? `componente-${Date.now()}-${index}`,
      })),
      criadoPor: dados.criadoPor ?? usuarioId,
    };

    if (onCadastrarPrato) {
      const salvo = await onCadastrarPrato(novoPrato);
      if (salvo === false) return false;
    } else {
      setPratosLocais((atuais) => [...atuais, novoPrato]);
    }

    setCadastroAberto(false);
    return true;
  };

  const salvarEdicao = async (pratoAtualizado: Prato): Promise<boolean> => {
    const id = pratoAtualizado.id;
    const atualizado: Prato = {
      ...pratoAtualizado,
      id,
      editadoPor: usuarioId,
      atualizadoPor: usuarioId,
      componentes: pratoAtualizado.componentes ?? [],
    };

    if (onAtualizarPrato) {
      const salvo = await onAtualizarPrato(atualizado);
      if (salvo === false) return false;
      if (salvo && typeof salvo === 'object') {
        setPratoSelecionado(salvo);
        return true;
      }
    } else {
      setPratosLocais((atuais) =>
        atuais.map((item) => String(item.id) === String(id) ? atualizado : item),
      );
    }

    setPratoSelecionado(atualizado);
    return true;
  };

  const excluirPrato = async (idModal: string): Promise<boolean> => {
    const idOriginal = pratoSelecionado?.id ?? idModal;

    if (onExcluirPrato) {
      const excluido = await onExcluirPrato(idOriginal);
      if (excluido === false) return false;
    } else {
      setPratosLocais((atuais) =>
        atuais.filter((item) => String(item.id) !== String(idOriginal)),
      );
    }

    setPratoSelecionado(null);
    return true;
  };

  const selecionarPrato = (prato: Prato) => {
    onSelecionarPrato?.(prato);
    setPratoSelecionado(prato);
  };

  return (
    <>
      <div className="relative min-h-screen w-full select-none overflow-y-auto bg-gray-50 p-8">
        <div>
          <h1 className="font-serif text-3xl font-bold tracking-wide text-gray-900">
            Cardápio
          </h1>
        </div>

        <div className="h-6 w-full" />

        <div className="flex max-w-2xl flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-gray-400">
              <svg
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M21 21l-6-6m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0z"
                />
              </svg>
            </span>
            <input
              type="text"
              placeholder="Buscar prato pelo nome"
              value={pesquisa}
              onChange={(e) => setPesquisa(e.target.value)}
              className="w-full rounded-lg border border-gray-200 bg-white py-2 pl-10 pr-4 text-sm text-gray-700 focus:outline-none focus:ring-1 focus:ring-[#5b9e31]"
            />
          </div>
        </div>

        <div className="h-8 w-full" />

        <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 px-6 py-6">
            <div>
              <h2 className="text-sm font-bold text-gray-700">
                Lista de pratos do cardápio
              </h2>
              <p className="mt-1 text-[11px] text-gray-400">
                Os resultados abaixo mostram os pratos cadastrados.
              </p>
            </div>

            <button
              type="button"
              onClick={abrirCadastro}
              className="flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#5b9e31] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#4a8527]"
            >
              <span className="text-sm font-normal">+</span> Cadastrar Novo Prato
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="h-14 border-b border-gray-100 bg-gray-50/50 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                  <th className="px-6">Nome do prato</th>
                  <th className="px-4">Componentes</th>
                  <th className="px-4">Preço</th>
                  <th className="px-6">Criado por</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {pratosFiltrados.length > 0 ? (
                  pratosFiltrados.map((prato) => (
                    <tr
                      key={prato.id}
                      onClick={() => selecionarPrato(prato)}
                      className="h-[88px] cursor-pointer align-middle text-xs font-medium text-gray-700 transition-colors hover:bg-green-50/30"
                      title="Clique para visualizar os detalhes do prato"
                    >
                      <td className="px-6">
                        <div className="flex items-center gap-4">
                          <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center overflow-hidden rounded-xl border border-amber-200 bg-amber-50 text-xl">
                            🍽️
                          </div>
                          <span className="whitespace-nowrap font-semibold text-gray-800">
                            {prato.nome}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 text-gray-500">
                        <div className="max-w-[360px] truncate">
                          {prato.componentes.map((item) => item.nome).join(', ')}
                        </div>
                        <span className="mt-1 block text-[10px] text-gray-400">
                          {prato.componentes.length} componente(s)
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 text-gray-600">
                        {moeda(prato.preco)}
                      </td>
                      <td className="whitespace-nowrap px-6 text-gray-500">
                        {prato.criadoPor}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} className="py-12 text-center text-sm text-gray-400">
                      {pesquisa
                        ? 'Nenhum prato encontrado no cardápio.'
                        : 'Nenhum prato cadastrado no cardápio.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-gray-100 p-4 text-xs font-medium text-gray-400">
            <div>
              Mostrando {pratosFiltrados.length} de {pratos.length} pratos
            </div>
          </div>
        </div>
      </div>

      <CadastroPratoModal
        isOpen={cadastroAberto}
        insumos={insumos}
        usuarioId={usuarioId}
        onClose={() => setCadastroAberto(false)}
        onSave={cadastrarPrato}
      />

      <DetalhesPratoModal
        isOpen={!!pratoSelecionado}
        prato={pratoDetalhes}
        insumos={insumos}
        usuarioId={usuarioId}
        onClose={() => setPratoSelecionado(null)}
        onSave={(prato) => salvarEdicao({
          ...prato,
          criadoPor: prato.criadoPor ?? usuarioId,
        })}
        onDelete={excluirPrato}
      />
      </>
  );
}
