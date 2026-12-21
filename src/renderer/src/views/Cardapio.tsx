import { useMemo, useState } from 'react';
import CadastroComponenteModal, { type DadosNovoComponente } from '../components/CadastroComponenteModal';
import CadastroPratoModal, { type DadosNovoPrato } from '../components/CadastroPratoModal';
import DetalhesPratoModal from '../components/DetalhesPratoModal';
import type { UnidadeComponente } from '../../../models/Prato';
import type { ComponenteCadastradoData, ItemData } from '../../../preload/index.d';

export type ComponenteCadastrado = Pick<ComponenteCadastradoData, 'nome' | 'valor'> &
  Partial<Pick<ComponenteCadastradoData, 'ingredientes' | 'custo' | 'receitaConfigurada'>> & {
  id: number | string;
};

export interface ComponentePrato {
  id?: string;
  itemId?: number;
  componenteCadastradoId?: number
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
  componentesCadastrados?: ComponenteCadastrado[];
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
  /** Persistência de cadastro de componente adicional do prato. */
  onCadastrarComponente?: (dados: DadosNovoComponente) => Promise<boolean | void>;
  /** Persistência de remoção de componente adicional do prato. */
  onAtualizarComponente?: (
    id: number | string,
    dados: DadosNovoComponente
  ) => Promise<boolean | void>
  onRemoverComponente?: (id: number | string) => Promise<boolean | void>;
}

const moeda = (valor: number) =>
  valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const normalizar = (valor: string) =>
  valor.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');

export default function Cardapio({
  pratos: pratosRecebidos = [],
  insumos = [],
  componentesCadastrados: componentesRecebidos = [],
  usuarioId = '',
  onAbrirCadastro,
  onSelecionarPrato,
  onCadastrarPrato,
  onAtualizarPrato,
  onExcluirPrato,
  onCadastrarComponente,
  onRemoverComponente,
  onAtualizarComponente
}: Props) {
  const [pesquisa, setPesquisa] = useState('');
  const [cadastroAberto, setCadastroAberto] = useState(false);
  const [componenteEmEdicao, setComponenteEmEdicao] = useState<ComponenteCadastrado | null>(null)
  const [cadastroComponenteAberto, setCadastroComponenteAberto] = useState(false);
  const [pratoSelecionado, setPratoSelecionado] = useState<Prato | null>(null);
  const pratoDetalhes = useMemo(() => pratoSelecionado && ({
    ...pratoSelecionado,
    id: String(pratoSelecionado.id),
    atualizadoPor: pratoSelecionado.atualizadoPor ?? pratoSelecionado.editadoPor,
  }), [pratoSelecionado]);
  const [pratosLocais, setPratosLocais] = useState<Prato[]>(pratosRecebidos);
  const [componentesLocais, setComponentesLocais] = useState<ComponenteCadastrado[]>(componentesRecebidos);
  const controlado = Boolean(onCadastrarPrato || onAtualizarPrato || onExcluirPrato);
  const componentesControlados = Boolean(onCadastrarComponente || onRemoverComponente);
  const pratos = controlado ? pratosRecebidos : pratosLocais;
  const componentesCadastrados = componentesControlados ? componentesRecebidos : componentesLocais;

  const pratosFiltrados = useMemo(() => {
    const termo = normalizar(pesquisa);
    return pratos.filter((prato) => normalizar(prato.nome).includes(termo));
  }, [pratos, pesquisa]);

  const componentesFiltrados = useMemo(() => {
    const termo = normalizar(pesquisa);
    return componentesCadastrados.filter((componente) => normalizar(componente.nome).includes(termo));
  }, [componentesCadastrados, pesquisa]);

  const abrirCadastro = () => {
    onAbrirCadastro?.();
    setCadastroAberto(true);
  };

  const cadastrarComponente = async (dados: DadosNovoComponente): Promise<boolean> => {
    if (onCadastrarComponente) {
      const salvo = await onCadastrarComponente(dados);
      if (salvo === false) return false;
    } else {
      setComponentesLocais((atuais) => [
        ...atuais,
        { id: `comp-${Date.now()}`, nome: dados.nome, valor: dados.valor },
      ]);
    }
    setCadastroComponenteAberto(false);
    return true;
  };

  const removerComponente = async (id: number | string): Promise<void> => {
    if (onRemoverComponente) {
      await onRemoverComponente(id);
    } else {
      setComponentesLocais((atuais) => atuais.filter((item) => String(item.id) !== String(id)));
    }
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

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={abrirCadastro}
                className="flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#5b9e31] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#4a8527]"
              >
                <span className="text-sm font-normal">+</span> Cadastrar Novo Prato
              </button>

              <button
                type="button"
                onClick={() => {
                  setComponenteEmEdicao(null)
                  setCadastroComponenteAberto(true)
                }}
                className="flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[#5b9e31] bg-white px-4 py-2 text-xs font-semibold text-[#4a8527] shadow-sm transition-colors hover:bg-green-50"
              >
                <span className="text-sm font-normal">+</span> Cadastrar Componentes
              </button>
            </div>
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
                          {prato.componentes.length > 0
                            ? prato.componentes.map((item) => item.nome).join(', ')
                            : '—'}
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

        <div className="h-8 w-full" />

        {/* SEÇÃO DE COMPONENTES CADASTRADOS */}
        <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 px-6 py-5">
            <div>
              <h2 className="text-sm font-bold text-gray-700">
                Componentes do prato cadastrados
              </h2>
              <p className="mt-1 text-[11px] text-gray-400">
                Receitas por porção e preço cobrado como adicional. Configure os componentes legados
                antes de utilizá-los.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="h-12 border-b border-gray-100 bg-gray-50/50 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                  <th className="px-6">Nome do componente</th>
                  <th className="px-4">Valor</th>
                  <th className="px-6 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {componentesFiltrados.length > 0 ? (
                  componentesFiltrados.map((componente) => (
                    <tr
                      key={componente.id}
                      className="h-14 align-middle text-xs font-medium text-gray-700 transition-colors hover:bg-green-50/30"
                    >
                      <td className="px-6 font-semibold text-gray-800">
                        {componente.nome}
                        {componente.receitaConfigurada === false && (
                          <span className="block text-[10px] text-amber-700">Receita pendente</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 text-gray-600">
                        {moeda(componente.valor)}
                      </td>
                      <td className="whitespace-nowrap px-6 text-right">
                        <button
                          type="button"
                          className="mr-3 text-xs font-semibold text-[#5b9e31]"
                          onClick={() => {
                            setComponenteEmEdicao(componente)
                            setCadastroComponenteAberto(true)
                          }}
                        >
                          {componente.receitaConfigurada === false ? 'Configurar' : 'Editar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void removerComponente(componente.id)}
                          aria-label={`Remover componente ${componente.nome}`}
                          className="cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-semibold text-red-500 transition-colors hover:bg-red-50 hover:text-red-700"
                        >
                          Remover
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={3} className="py-10 text-center text-sm text-gray-400">
                      {pesquisa
                        ? 'Nenhum componente encontrado.'
                        : 'Nenhum componente cadastrado. Clique em "+ Cadastrar Componentes" para adicionar.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-gray-100 p-4 text-xs font-medium text-gray-400">
            <div>
              Mostrando {componentesFiltrados.length} de {componentesCadastrados.length} componentes
            </div>
          </div>
        </div>
      </div>

      <CadastroPratoModal
        isOpen={cadastroAberto}
        usuarioId={usuarioId}
        insumos={insumos}
        componentesCadastrados={componentesCadastrados}
        onClose={() => setCadastroAberto(false)}
        onSave={cadastrarPrato}
      />

      <CadastroComponenteModal
        key={`${cadastroComponenteAberto}-${componenteEmEdicao?.id ?? 'novo'}`}
        isOpen={cadastroComponenteAberto}
        onClose={() => setCadastroComponenteAberto(false)}
        insumos={insumos}
        componente={componenteEmEdicao}
        onSave={(dados) =>
          componenteEmEdicao && onAtualizarComponente
            ? onAtualizarComponente(componenteEmEdicao.id, dados)
            : cadastrarComponente(dados)
        }
      />

      <DetalhesPratoModal
        isOpen={!!pratoSelecionado}
        prato={pratoDetalhes}
        insumos={insumos}
        componentesCadastrados={componentesCadastrados}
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