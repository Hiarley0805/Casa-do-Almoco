import { useState, useEffect, useMemo } from 'react';
import type { UnidadeEstoque } from '../../../models/Unidade';
import AvisoFalhaLeitura from '../components/AvisoFalhaLeitura';
import { useLeituraIpc } from '../hooks/useLeituraIpc';

export interface MovimentacaoData {
  id: number;
  itemId: number;
  itemNome: string;
  tipo: 'ENTRADA' | 'SAIDA';
  quantidade: number;
  unidade: UnidadeEstoque;
  dataHora: string;
  responsavel: string;
}

type PeriodoFiltro = 'TODOS' | 'HOJE' | 'ULTIMA_SEMANA' | 'ULTIMO_MES';

const listarMovimentacoes = () => window.api.listarMovimentacoes();

export default function HistoricoMovimentacoes() {
  // --- ESTADOS DE FILTRO ---
  const [buscaItem, setBuscaItem] = useState('');
  const [periodoFiltro, setPeriodoFiltro] = useState<PeriodoFiltro>('TODOS');
  const [tipoFiltro, setTipoFiltro] = useState<'TODOS' | 'ENTRADA' | 'SAIDA'>('TODOS');

  // --- LEITURA DO BANCO SQLITE VIA IPC ---
  const {
    valor: movimentacoes,
    carregando,
    erro: erroLista,
    recarregar: carregarMovimentacoes,
  } = useLeituraIpc<MovimentacaoData[]>(
    listarMovimentacoes,
    [],
    'Não foi possível carregar o histórico de movimentações.'
  );

  // --- PAGINAÇÃO ---
  const [paginaAtual, setPaginaAtual] = useState(1);
  const itensPorPagina = 8;

  useEffect(() => {
    setPaginaAtual(1);
  }, [buscaItem, periodoFiltro, tipoFiltro]);

  // --- FILTRAGEM ---
  const movimentacoesFiltradas = useMemo(() => {
    const agora = new Date();
    const termo = buscaItem.trim().toLowerCase();

    return movimentacoes.filter((mov) => {
      const bateNome = termo === '' || mov.itemNome.toLowerCase().includes(termo);
      const bateTipo = tipoFiltro === 'TODOS' || mov.tipo === tipoFiltro;

      let batePeriodo = true;
      if (periodoFiltro !== 'TODOS') {
        const dataMov = new Date(mov.dataHora);
        const diffMs = agora.getTime() - dataMov.getTime();
        const diffDias = diffMs / (1000 * 60 * 60 * 24);

        if (periodoFiltro === 'HOJE') {
          batePeriodo = dataMov.toDateString() === agora.toDateString();
        } else if (periodoFiltro === 'ULTIMA_SEMANA') {
          batePeriodo = diffDias <= 7;
        } else if (periodoFiltro === 'ULTIMO_MES') {
          batePeriodo = diffDias <= 30;
        }
      }

      return bateNome && bateTipo && batePeriodo;
    });
  }, [movimentacoes, buscaItem, periodoFiltro, tipoFiltro]);

  // --- CÁLCULOS DA PAGINAÇÃO ---
  const totalItens = movimentacoesFiltradas.length;
  const totalPaginas = Math.ceil(totalItens / itensPorPagina);
  const indiceUltimo = paginaAtual * itensPorPagina;
  const indicePrimeiro = indiceUltimo - itensPorPagina;
  const movimentacoesPaginadas = movimentacoesFiltradas.slice(indicePrimeiro, indiceUltimo);

  const primeiroExibido = totalItens === 0 ? 0 : indicePrimeiro + 1;
  const ultimoExibido = Math.min(indiceUltimo, totalItens);

  useEffect(() => {
    if (paginaAtual > 1 && paginaAtual > totalPaginas) {
      setPaginaAtual(Math.max(totalPaginas, 1));
    }
  }, [paginaAtual, totalPaginas]);

  const formatarDataHora = (isoString: string) => {
    const data = new Date(isoString);
    if (Number.isNaN(data.getTime())) return isoString;
    return data.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };
  if (carregando) {
    return <p role="status" className="p-8 text-gray-600">Carregando histórico…</p>;
  }

  return (
    <div className="p-8 w-full min-h-screen bg-gray-50 select-none relative overflow-y-auto">
      {erroLista && (
        <AvisoFalhaLeitura mensagem={erroLista} onTentarNovamente={carregarMovimentacoes} />
      )}

      {/* TÍTULO DA TELA */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900 font-serif tracking-wide">
          Histórico de movimentações
        </h1>
      </div>

      <div className="h-6 w-full block"></div>

      {/* BARRA DE FERRAMENTAS */}
      <div className="flex flex-col md:flex-row md:items-center gap-3 max-w-3xl">
        <div className="relative flex-1">
          <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-gray-400">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </span>
          <input
            type="text"
            placeholder="Buscar por nome do item"
            value={buscaItem}
            onChange={(e) => setBuscaItem(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-1 focus:ring-[#5b9e31]"
          />
        </div>

        <select
          aria-label="Filtrar por período"
          value={periodoFiltro}
          onChange={(e) => setPeriodoFiltro(e.target.value as PeriodoFiltro)}
          className="px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-600 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] cursor-pointer"
        >
          <option value="TODOS">Todo o período</option>
          <option value="HOJE">Hoje</option>
          <option value="ULTIMA_SEMANA">Última semana</option>
          <option value="ULTIMO_MES">Último mês</option>
        </select>

        <select
          aria-label="Filtrar por tipo"
          value={tipoFiltro}
          onChange={(e) => setTipoFiltro(e.target.value as 'TODOS' | 'ENTRADA' | 'SAIDA')}
          className="px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-600 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] cursor-pointer"
        >
          <option value="TODOS">Entradas e Saídas</option>
          <option value="ENTRADA">Somente Entradas</option>
          <option value="SAIDA">Somente Saídas</option>
        </select>
      </div>

      <div className="h-8 w-full block"></div>

      {/* BOX DA TABELA BRANCA */}
      <div className="bg-white border border-gray-100 rounded-xl shadow-sm overflow-hidden">
        <div className="py-6 px-6 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-gray-700">Registro de entradas e saídas</h2>
            <p className="text-[11px] text-gray-400 mt-1">
              Acompanhe todas as alterações de quantidade realizadas no estoque.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-100 text-[10px] font-bold text-gray-400 uppercase tracking-wider bg-gray-50/50 h-14">
                <th className="px-6">Data e Hora</th>
                <th className="px-4">Item</th>
                <th className="px-4">Movimentação</th>
                <th className="px-4">Quantidade</th>
                <th className="px-6">Responsável</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm text-gray-700">
              {movimentacoesPaginadas.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-xs text-gray-400">
                    Nenhuma movimentação encontrada para os filtros selecionados.
                  </td>
                </tr>
              ) : (
                movimentacoesPaginadas.map((mov) => {
                  const isEntrada = mov.tipo === 'ENTRADA';
                  return (
                    <tr key={mov.id} className="hover:bg-gray-50/70 transition-colors h-14">
                      <td className="px-6 text-xs text-gray-500 whitespace-nowrap">
                        {formatarDataHora(mov.dataHora)}
                      </td>
                      <td className="px-4 font-medium text-gray-800">{mov.itemNome}</td>
                      <td className="px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            isEntrada
                              ? 'bg-green-50 text-[#5b9e31] border border-green-200'
                              : 'bg-red-50 text-red-600 border border-red-200'
                          }`}
                        >
                          {isEntrada ? 'Entrada' : 'Saída'}
                        </span>
                      </td>
                      <td className="px-4 font-semibold text-gray-700">
                        {isEntrada ? `+${mov.quantidade}` : `-${mov.quantidade}`} {mov.unidade}
                      </td>
                      <td className="px-6 text-xs text-gray-600">{mov.responsavel}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* RODAPÉ DE PAGINAÇÃO */}
        <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
          <span>
            Mostrando {primeiroExibido} a {ultimoExibido} de {totalItens} registros
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPaginaAtual((p) => Math.max(1, p - 1))}
              disabled={paginaAtual === 1}
              className="px-3 py-1.5 border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              Anterior
            </button>
            <span className="px-2 font-medium text-gray-700">
              Página {paginaAtual} de {Math.max(totalPaginas, 1)}
            </span>
            <button
              type="button"
              onClick={() => setPaginaAtual((p) => Math.min(totalPaginas, p + 1))}
              disabled={paginaAtual >= totalPaginas}
              className="px-3 py-1.5 border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              Próxima
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
