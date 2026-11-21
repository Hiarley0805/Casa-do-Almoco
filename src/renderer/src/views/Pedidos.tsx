
import { useMemo, useState } from 'react';

import CadastroPedidoModal from '../components/CadastroPedidoModal';
import DetalhesPedidoModal from '../components/DetalhesPedidoModal';

export type StatusPedido = 'aberto' | 'fechado';

export interface ItemPedido {
  id: string | number;
  pratoId?: string | number | null;
  nome: string;
  quantidade: number;
  unidade?: string;
  precoUnitario: number;
  subtotal: number;
  tipo: 'prato' | 'avulso';
}

export interface Pedido {
  id: string | number;
  mesa: number | string;
  usuarioId?: string;
  usuarioNome?: string;
  status: StatusPedido;
  itens: ItemPedido[];
  total: number;
  criadoEm: string;
  fechadoEm?: string | null;
  fechadoPor?: string;
}

export interface PratoCardapio {
  id: string | number;
  nome: string;
  preco: number;
  componentes: {
    id?: string;
    nome: string;
    quantidade: number;
    unidade: string;
    preco: number;
  }[];
  criadoPor?: string;
}

type FiltroPedido = 'todos' | 'abertos' | 'fechados';

interface Props {
  pedidos?: Pedido[];
  pratos?: PratoCardapio[];
  usuarioId?: string;
  usuarioNome?: string;

  onAbrirCadastro?: () => void;

  onSelecionarPedido?: (pedido: Pedido) => void;

  onCadastrarPedido?: (
    pedido: Omit<Pedido, 'id' | 'criadoEm'>,
  ) => Promise<Pedido | false>;

  onAtualizarPedido?: (
    pedido: Pedido,
  ) => Promise<boolean | void>;

  onFecharPedido?: (
    pedidoId: string | number,
  ) => Promise<boolean | void>;

  onAtualizar?: () => void;
}

const moeda = (valor: number) =>
  Number(valor || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });

const normalizar = (valor: string) =>
  valor
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('pt-BR');

const formatarData = (valor?: string | null) => {
  if (!valor) return '—';

  const data = new Date(valor);

  if (Number.isNaN(data.getTime())) return '—';

  return data.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const calcularTotal = (pedido: Pedido) =>
  pedido.itens.reduce(
    (total, item) =>
      total + Number(item.subtotal || 0),
    0,
  );

const quantidadeItens = (pedido: Pedido) =>
  pedido.itens.reduce(
    (total, item) =>
      total + Number(item.quantidade || 0),
    0,
  );

const nomePedido = (id: string | number) => {
  const texto = String(id);

  if (texto.startsWith('pedido-')) return texto;

  return `PED-${texto.padStart(4, '0')}`;
};

export default function Pedidos({
  pedidos: pedidosRecebidos = [],
  pratos = [],
  usuarioId = '',
  usuarioNome = '',
  onAbrirCadastro,
  onSelecionarPedido,
  onCadastrarPedido,
  onAtualizarPedido,
  onFecharPedido,
  onAtualizar,
}: Props) {
  const [pesquisa, setPesquisa] = useState('');

  const [filtro, setFiltro] =
    useState<FiltroPedido>('todos');

  const [pagina, setPagina] = useState(1);

  const [cadastroAberto, setCadastroAberto] =
    useState(false);

  const [pedidoSelecionado, setPedidoSelecionado] =
    useState<Pedido | null>(null);

  const itensPorPagina = 8;

  // --------------------------------------------------
  // FILTRO E PESQUISA
  // --------------------------------------------------

  const pedidosFiltrados = useMemo(() => {
    const termo = normalizar(pesquisa);

    return pedidosRecebidos.filter((pedido) => {
      const correspondeFiltro =
        filtro === 'todos' ||
        (filtro === 'abertos' &&
          pedido.status === 'aberto') ||
        (filtro === 'fechados' &&
          pedido.status === 'fechado');

      if (!correspondeFiltro) return false;

      const nomesItens = pedido.itens
        .map((item) => item.nome)
        .join(' ');

      const texto = [
        pedido.id,
        pedido.mesa,
        pedido.usuarioNome,
        pedido.usuarioId,
        nomesItens,
      ]
        .filter(Boolean)
        .join(' ');

      return normalizar(texto).includes(termo);
    });
  }, [pedidosRecebidos, pesquisa, filtro]);

  // --------------------------------------------------
  // PAGINAÇÃO
  // --------------------------------------------------

  const totalPaginas = Math.max(
    1,
    Math.ceil(
      pedidosFiltrados.length / itensPorPagina,
    ),
  );

  const paginaAtual = Math.min(pagina, totalPaginas);

  const pedidosPaginados = useMemo(() => {
    const inicio =
      (paginaAtual - 1) * itensPorPagina;

    return pedidosFiltrados.slice(
      inicio,
      inicio + itensPorPagina,
    );
  }, [pedidosFiltrados, paginaAtual]);

  // --------------------------------------------------
  // RESUMO
  // --------------------------------------------------

  const pedidosAbertos = pedidosRecebidos.filter(
    (pedido) => pedido.status === 'aberto',
  );

  const pedidosFechados = pedidosRecebidos.filter(
    (pedido) => pedido.status === 'fechado',
  );

  const valorPedidosAbertos = pedidosAbertos.reduce(
    (total, pedido) =>
      total + calcularTotal(pedido),
    0,
  );

  const valorPedidosFechados = pedidosFechados.reduce(
    (total, pedido) =>
      total + calcularTotal(pedido),
    0,
  );

  // --------------------------------------------------
  // ABRIR MODAIS
  // --------------------------------------------------

  const abrirCadastro = () => {
    onAbrirCadastro?.();

    setCadastroAberto(true);
  };

  const fecharCadastro = () => {
    setCadastroAberto(false);
  };

  const selecionarPedido = (pedido: Pedido) => {
    setPedidoSelecionado(pedido);

    onSelecionarPedido?.(pedido);
  };

  const fecharDetalhes = () => {
    setPedidoSelecionado(null);
  };

  // --------------------------------------------------
  // CADASTRAR PEDIDO
  // --------------------------------------------------

  const cadastrarPedido = async (
    dados: Omit<Pedido, 'id' | 'criadoEm'>,
  ): Promise<boolean> => {
    if (!onCadastrarPedido) {
      return false;
    }

    const resultado = await onCadastrarPedido(dados);

    if (resultado === false) {
      return false;
    }

    fecharCadastro();

    onAtualizar?.();

    return true;
  };

  // --------------------------------------------------
  // ATUALIZAR PEDIDO
  // --------------------------------------------------

  const salvarPedido = async (
    pedidoAtualizado: Pedido,
  ): Promise<boolean> => {
    if (!onAtualizarPedido) {
      return false;
    }

    const resultado = await onAtualizarPedido(
      pedidoAtualizado,
    );

    if (resultado === false) {
      return false;
    }

    setPedidoSelecionado(pedidoAtualizado);

    onAtualizar?.();

    return true;
  };

  // --------------------------------------------------
  // FECHAR PEDIDO
  // --------------------------------------------------

  const fecharPedido = async (
    pedidoId: string | number,
  ): Promise<boolean> => {
    if (!onFecharPedido) {
      return false;
    }

    const resultado = await onFecharPedido(pedidoId);

    if (resultado === false) {
      return false;
    }

    setPedidoSelecionado((atual) =>
      atual && String(atual.id) === String(pedidoId)
        ? {
            ...atual,
            status: 'fechado',
          }
        : atual,
    );

    onAtualizar?.();

    return true;
  };

  // --------------------------------------------------
  // FILTROS
  // --------------------------------------------------

  const mudarFiltro = (novoFiltro: FiltroPedido) => {
    setFiltro(novoFiltro);
    setPagina(1);
  };

  const pesquisar = (valor: string) => {
    setPesquisa(valor);
    setPagina(1);
  };

  const intervaloInicio =
    pedidosFiltrados.length === 0
      ? 0
      : (paginaAtual - 1) * itensPorPagina + 1;

  const intervaloFim = Math.min(
    paginaAtual * itensPorPagina,
    pedidosFiltrados.length,
  );

  return (
    <>
      <div className="relative min-h-screen w-full select-none overflow-y-auto bg-gray-50 p-4 sm:p-6 lg:p-8">

        {/* CABEÇALHO */}
        <div>
          <h1 className="font-serif text-3xl font-bold tracking-wide text-gray-900">
            Pedidos
          </h1>

          <p className="mt-2 text-sm text-gray-400">
            Gerencie os pedidos realizados pelos clientes.
          </p>
        </div>

        {/* ESPAÇO ENTRE CABEÇALHO E RESUMO */}
        <div className="h-6 w-full" />

        {/* --------------------------------------------------
            RESUMO
        -------------------------------------------------- */}

        <div className="mb-0 grid w-full grid-cols-3 gap-3 sm:gap-4">

          {/* TOTAL */}
          <div className="min-w-0 rounded-xl border border-gray-100 bg-white p-3 shadow-sm sm:p-4">
            <span className="block min-h-[28px] text-[9px] font-bold uppercase leading-4 tracking-wide text-gray-400 sm:text-[10px]">
              Total de pedidos
            </span>

            <p className="mt-2 text-xl font-bold text-gray-800 sm:text-2xl">
              {pedidosRecebidos.length}
            </p>

            <p className="mt-1 break-words text-[9px] leading-4 text-gray-400 sm:text-[11px]">
              Pedidos registrados
            </p>
          </div>

          {/* ABERTOS */}
          <div className="min-w-0 rounded-xl border border-gray-100 bg-white p-3 shadow-sm sm:p-4">
            <span className="block min-h-[28px] text-[9px] font-bold uppercase leading-4 tracking-wide text-gray-400 sm:text-[10px]">
              Pedidos abertos
            </span>

            <p className="mt-2 text-xl font-bold text-amber-600 sm:text-2xl">
              {pedidosAbertos.length}
            </p>

            <p className="mt-1 break-words text-[9px] leading-4 text-gray-400 sm:text-[11px]">
              {moeda(valorPedidosAbertos)}
            </p>
          </div>

          {/* FECHADOS */}
          <div className="min-w-0 rounded-xl border border-gray-100 bg-white p-3 shadow-sm sm:p-4">
            <span className="block min-h-[28px] text-[9px] font-bold uppercase leading-4 tracking-wide text-gray-400 sm:text-[10px]">
              Pedidos fechados
            </span>

            <p className="mt-2 text-xl font-bold text-[#5b9e31] sm:text-2xl">
              {pedidosFechados.length}
            </p>

            <p className="mt-1 break-words text-[9px] leading-4 text-gray-400 sm:text-[11px]">
              {moeda(valorPedidosFechados)}
            </p>
          </div>
        </div>

        {/* --------------------------------------------------
            PESQUISA
        -------------------------------------------------- */}

        <div className="mt-6 mb-8 flex w-full flex-col gap-3 md:flex-row md:items-center">
          <div className="relative w-full max-w-2xl">
            <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-gray-400">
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
            <div className="h-8 w-full" />
            <input
              type="text"
              placeholder="Buscar pedido, mesa ou prato"
              value={pesquisa}
              onChange={(event) =>
                pesquisar(event.target.value)
              }
              className="w-full rounded-lg border border-gray-200 bg-white py-2.5 pl-10 pr-4 text-sm text-gray-700 placeholder-gray-300 shadow-sm transition focus:border-[#5b9e31] focus:outline-none focus:ring-2 focus:ring-[#5b9e31]/10"
            />
            <div className="h-8 w-full" />
          </div>
        </div>

        {/* --------------------------------------------------
            LISTA
        -------------------------------------------------- */}

        <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">

          {/* CABEÇALHO */}
          <div className="flex flex-col gap-5 border-b border-gray-100 px-5 py-5 sm:px-6 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h2 className="text-sm font-bold text-gray-700">
                Lista de pedidos
              </h2>

              <p className="mt-1 text-[11px] text-gray-400">
                Consulte os pedidos e acompanhe seus status.
              </p>
            </div>

            <button
              type="button"
              onClick={abrirCadastro}
              className="flex w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#5b9e31] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#4a8527] sm:w-auto"
            >
              <span className="text-sm font-normal">+</span>
              Novo Pedido
            </button>
          </div>

          {/* --------------------------------------------------
              FILTROS
          -------------------------------------------------- */}

          <div className="flex flex-col gap-4 border-b border-gray-100 px-5 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">

            {/* FILTROS E CONTADORES */}
            <div className="flex flex-wrap items-center gap-2">

              {(
                [
                  ['todos', 'Todos', pedidosRecebidos.length],
                  ['abertos', 'Abertos', pedidosAbertos.length],
                  ['fechados', 'Fechados', pedidosFechados.length],
                ] as const
              ).map(([valor, texto, quantidade]) => (
                <button
                  key={valor}
                  type="button"
                  onClick={() =>
                    mudarFiltro(valor as FiltroPedido)
                  }
                  className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                    filtro === valor
                      ? 'bg-[#5b9e31] text-white'
                      : 'border border-gray-200 bg-white text-gray-500 hover:bg-gray-50'
                  }`}
                >
                  <span>{texto}</span>

                  {/* CONTADOR SEPARADO */}
                  <span
                    className={`inline-flex h-5 min-w-[22px] shrink-0 items-center justify-center rounded-md px-1.5 text-[10px] font-bold tabular-nums ${
                      filtro === valor
                        ? 'bg-white/20 text-white'
                        : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {quantidade}
                  </span>
                </button>
              ))}
            </div>

            {/* ATUALIZAR */}
            <button
              type="button"
              onClick={onAtualizar}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-xs font-semibold text-gray-500 transition-colors hover:bg-gray-50 hover:text-gray-700 sm:w-auto"
            >
              <svg
                className="h-3.5 w-3.5 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 4v6h6M20 20v-6h-6M5.5 14a7 7 0 0 0 12 2M18.5 10a7 7 0 0 0-12-2"
                />
              </svg>

              Atualizar
            </button>
          </div>

          {/* --------------------------------------------------
              TABELA
          -------------------------------------------------- */}

          <div className="w-full overflow-x-auto">
            <table className="w-full border-collapse text-left">

              <thead>
                <tr className="h-14 border-b border-gray-100 bg-gray-50/70 text-[10px] font-bold uppercase tracking-wider text-gray-400">

                  <th className="whitespace-nowrap px-5 sm:px-6">
                    Pedido
                  </th>

                  <th className="whitespace-nowrap px-4">
                    Mesa
                  </th>

                  <th className="px-4">
                    Itens
                  </th>

                  <th className="whitespace-nowrap px-4">
                    Total
                  </th>

                  <th className="whitespace-nowrap px-4">
                    Data
                  </th>

                  <th className="whitespace-nowrap px-4">
                    Status
                  </th>

                  <th className="whitespace-nowrap px-5 text-right sm:px-6">
                    Ação
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">

                {pedidosPaginados.length > 0 ? (
                  pedidosPaginados.map((pedido) => {
                    const total = calcularTotal(pedido);

                    const quantidade =
                      quantidadeItens(pedido);

                    const aberto =
                      pedido.status === 'aberto';

                    return (
                      <tr
                        key={pedido.id}
                        onClick={() =>
                          selecionarPedido(pedido)
                        }
                        className="h-[88px] cursor-pointer align-middle text-xs font-medium text-gray-700 transition-colors hover:bg-green-50/40"
                        title="Clique para visualizar os detalhes do pedido"
                      >

                        {/* PEDIDO */}
                        <td className="whitespace-nowrap px-5 align-middle sm:px-6">
                          <div className="flex items-center gap-3">

                            {/* IDENTIFICAÇÃO SEM EMOJI */}
                            <span
                              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-xs font-bold ${
                                aberto
                                  ? 'border-amber-200 bg-amber-50 text-amber-600'
                                  : 'border-green-200 bg-green-50 text-green-600'
                              }`}
                            >
                              {aberto ? 'A' : 'F'}
                            </span>

                            <div className="min-w-0">
                              <span className="block whitespace-nowrap font-bold text-gray-800">
                                {nomePedido(pedido.id)}
                              </span>

                              <span className="mt-1 block max-w-[150px] truncate text-[10px] font-normal text-gray-400">
                                {pedido.usuarioNome ||
                                  pedido.usuarioId ||
                                  'Usuário não informado'}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* MESA */}
                        <td className="whitespace-nowrap px-4 align-middle">
                          <span className="inline-flex items-center justify-center whitespace-nowrap rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-700">
                            Mesa {pedido.mesa}
                          </span>
                        </td>

                        {/* ITENS */}
                        <td className="px-4 align-middle">
                          <div className="max-w-[240px]">
                            <span className="block whitespace-nowrap font-semibold text-gray-700">
                              {quantidade}{' '}
                              {quantidade === 1
                                ? 'item'
                                : 'itens'}
                            </span>

                            <span className="mt-1 block truncate text-[10px] font-normal text-gray-400">
                              {pedido.itens
                                .map((item) => item.nome)
                                .join(', ') || 'Nenhum item'}
                            </span>
                          </div>
                        </td>

                        {/* TOTAL */}
                        <td className="whitespace-nowrap px-4 align-middle">
                          <span className="font-bold text-gray-800">
                            {moeda(total)}
                          </span>
                        </td>

                        {/* DATA */}
                        <td className="whitespace-nowrap px-4 align-middle">
                          <span className="block text-gray-600">
                            {formatarData(
                              aberto
                                ? pedido.criadoEm
                                : pedido.fechadoEm ||
                                    pedido.criadoEm,
                            )}
                          </span>

                          <span className="mt-1 block text-[10px] font-normal text-gray-400">
                            {aberto
                              ? 'Criado em'
                              : 'Fechado em'}
                          </span>
                        </td>

                        {/* STATUS */}
                        <td className="whitespace-nowrap px-4 align-middle">
                          <span
                            className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[10px] font-bold ${
                              aberto
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-green-50 text-green-700'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                aberto
                                  ? 'bg-amber-500'
                                  : 'bg-green-500'
                              }`}
                            />

                            {aberto ? 'Aberto' : 'Fechado'}
                          </span>
                        </td>

                        {/* AÇÃO */}
                        <td className="whitespace-nowrap px-5 text-right align-middle sm:px-6">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();

                              selecionarPedido(pedido);
                            }}
                            className="inline-flex cursor-pointer items-center justify-center whitespace-nowrap rounded-lg border border-gray-200 bg-white px-3 py-2 text-[11px] font-semibold text-gray-500 transition-colors hover:border-[#5b9e31]/30 hover:bg-green-50 hover:text-[#4a8527]"
                          >
                            {aberto
                              ? 'Ver / Editar'
                              : 'Visualizar'}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-16 text-center"
                    >
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-gray-100 bg-gray-50 text-sm font-bold text-gray-400">
                        —
                      </div>

                      <p className="mt-3 text-sm font-semibold text-gray-500">
                        {pesquisa
                          ? 'Nenhum pedido encontrado.'
                          : filtro === 'abertos'
                            ? 'Nenhum pedido aberto.'
                            : filtro === 'fechados'
                              ? 'Nenhum pedido fechado.'
                              : 'Nenhum pedido cadastrado.'}
                      </p>

                      <p className="mt-1 text-[11px] text-gray-400">
                        {pesquisa
                          ? 'Tente buscar por outro pedido, mesa ou prato.'
                          : 'Cadastre um novo pedido para começar.'}
                      </p>

                      {!pesquisa &&
                        filtro !== 'fechados' && (
                          <button
                            type="button"
                            onClick={abrirCadastro}
                            className="mt-4 cursor-pointer rounded-lg bg-[#5b9e31] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4a8527]"
                          >
                            + Novo Pedido
                          </button>
                        )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* --------------------------------------------------
              PAGINAÇÃO
          -------------------------------------------------- */}

          <div className="flex flex-col gap-4 border-t border-gray-100 px-5 py-4 text-xs font-medium text-gray-400 sm:flex-row sm:items-center sm:justify-between sm:px-6">

            <div>
              Mostrando {intervaloInicio}–{intervaloFim} de{' '}
              {pedidosFiltrados.length} pedidos
            </div>

            <div className="flex items-center justify-end gap-2">

              <button
                type="button"
                disabled={paginaAtual <= 1}
                onClick={() =>
                  setPagina((atual) =>
                    Math.max(1, atual - 1),
                  )
                }
                className="inline-flex cursor-pointer items-center justify-center whitespace-nowrap rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-500 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Anterior
              </button>

              <span className="whitespace-nowrap px-2 text-gray-500">
                Página {paginaAtual} de {totalPaginas}
              </span>

              <button
                type="button"
                disabled={paginaAtual >= totalPaginas}
                onClick={() =>
                  setPagina((atual) =>
                    Math.min(totalPaginas, atual + 1),
                  )
                }
                className="inline-flex cursor-pointer items-center justify-center whitespace-nowrap rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-500 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Próxima
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* MODAL DE CADASTRO */}
      <CadastroPedidoModal
        isOpen={cadastroAberto}
        pratos={pratos}
        usuarioId={usuarioId}
        usuarioNome={usuarioNome}
        onClose={fecharCadastro}
        onSave={cadastrarPedido}
      />

      {/* MODAL DE DETALHES */}
      <DetalhesPedidoModal
        isOpen={!!pedidoSelecionado}
        pedido={pedidoSelecionado}
        pratos={pratos}
        usuarioId={usuarioId}
        onClose={fecharDetalhes}
        onSave={salvarPedido}
        onFecharPedido={fecharPedido}
      />
    </>
  );
}
