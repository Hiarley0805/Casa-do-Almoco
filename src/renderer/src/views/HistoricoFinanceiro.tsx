import { useState, useMemo } from 'react';
import AvisoFalhaLeitura from '../components/AvisoFalhaLeitura';
import { useLeituraIpc } from '../hooks/useLeituraIpc';

export interface MovimentacaoFinanceiraData {
  id: number;
  dataHora: string; // ISO string ou YYYY-MM-DD HH:mm:ss
  tipo: 'RECEITA' | 'DESPESA';
  categoria: string;
  descricao?: string;
  valor: number;
}

type PeriodoFinanceiro = 'TODOS' | 'ULTIMA_SEMANA' | 'ULTIMO_MES' | 'MES_ESPECIFICO';

const listarMovimentacoesFinanceiras = () => window.api.listarMovimentacoesFinanceiras();

export default function HistoricoFinanceiro() {
  // --- ESTADOS DE FILTRO ---
  const [periodoFiltro, setPeriodoFiltro] = useState<PeriodoFinanceiro>('TODOS');
  const [mesEspecifico, setMesEspecifico] = useState<string>(() => {
    const hoje = new Date();
    const ano = hoje.getFullYear();
    const mes = String(hoje.getMonth() + 1).padStart(2, '0');
    return `${ano}-${mes}`;
  });
  const [tipoFiltro, setTipoFiltro] = useState<'TODOS' | 'RECEITA' | 'DESPESA'>('TODOS');
  const [categoriaFiltro, setCategoriaFiltro] = useState<string>('TODAS');

  // --- LEITURA DO BANCO SQLITE VIA IPC ---
  const {
    valor: lancamentos,
    carregando,
    erro: erroLista,
    recarregar: carregarLancamentos,
  } = useLeituraIpc<MovimentacaoFinanceiraData[]>(
    listarMovimentacoesFinanceiras,
    [],
    'Não foi possível carregar o histórico financeiro.'
  );

  // --- CATEGORIAS DINÂMICAS A PARTIR DOS REGISTROS ---
  const categoriasDisponiveis = useMemo(() => {
    const unicas = new Set(lancamentos.map((item) => item.categoria).filter(Boolean));
    return Array.from(unicas).sort();
  }, [lancamentos]);

  // --- FILTRAGEM + ORDENAÇÃO CRONOLÓGICA (MAIS RECENTES PRIMEIRO) ---
  const lancamentosFiltrados = useMemo(() => {
    const agora = new Date();

    return lancamentos
      .filter((item) => {
        const bateTipo = tipoFiltro === 'TODOS' || item.tipo === tipoFiltro;
        const bateCategoria =
          categoriaFiltro === 'TODAS' || item.categoria === categoriaFiltro;

        let batePeriodo = true;
        if (periodoFiltro !== 'TODOS') {
          const dataItem = new Date(item.dataHora);
          const diffMs = agora.getTime() - dataItem.getTime();
          const diffDias = diffMs / (1000 * 60 * 60 * 24);

          if (periodoFiltro === 'ULTIMA_SEMANA') {
            batePeriodo = diffDias >= 0 && diffDias <= 7;
          } else if (periodoFiltro === 'ULTIMO_MES') {
            batePeriodo = diffDias >= 0 && diffDias <= 30;
          } else if (periodoFiltro === 'MES_ESPECIFICO' && mesEspecifico) {
            const [anoStr, mesStr] = mesEspecifico.split('-');
            batePeriodo =
              dataItem.getFullYear() === Number(anoStr) &&
              dataItem.getMonth() + 1 === Number(mesStr);
          }
        }

        return bateTipo && bateCategoria && batePeriodo;
      })
      .sort((a, b) => new Date(b.dataHora).getTime() - new Date(a.dataHora).getTime());
  }, [lancamentos, periodoFiltro, mesEspecifico, tipoFiltro, categoriaFiltro]);

  // --- RESUMO DO PERÍODO FILTRADO ---
  const resumo = useMemo(() => {
    return lancamentosFiltrados.reduce(
      (acc, item) => {
        if (item.tipo === 'RECEITA') acc.receitas += item.valor;
        else acc.despesas += item.valor;
        return acc;
      },
      { receitas: 0, despesas: 0 }
    );
  }, [lancamentosFiltrados]);

  const saldo = resumo.receitas - resumo.despesas;

  const formatarMoeda = (valor: number) =>
    valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  const formatarData = (isoString: string) => {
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

  const limparFiltros = () => {
    setPeriodoFiltro('TODOS');
    setTipoFiltro('TODOS');
    setCategoriaFiltro('TODAS');
  };
  if (carregando) {
    return (
      <p role="status" className="p-8 text-gray-600">
        Carregando histórico financeiro…
      </p>
    );
  }

  return (
    <div className="p-8 w-full min-h-screen bg-gray-50 select-none relative overflow-y-auto">
      {erroLista && (
        <AvisoFalhaLeitura mensagem={erroLista} onTentarNovamente={carregarLancamentos} />
      )}

      {/* TÍTULO DA TELA */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900 font-serif tracking-wide">
          Histórico financeiro
        </h1>
      </div>

      <div className="h-6 w-full block"></div>

      {/* CARDS DE RESUMO DO PERÍODO */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-gray-100 rounded-xl p-5 shadow-sm">
          <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">
            Receitas no período
          </p>
          <p className="text-xl font-bold text-[#5b9e31] mt-2">
            {formatarMoeda(resumo.receitas)}
          </p>
        </div>

        <div className="bg-white border border-gray-100 rounded-xl p-5 shadow-sm">
          <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">
            Despesas no período
          </p>
          <p className="text-xl font-bold text-red-600 mt-2">
            {formatarMoeda(resumo.despesas)}
          </p>
        </div>

        <div className="bg-white border border-gray-100 rounded-xl p-5 shadow-sm">
          <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">
            Saldo líquido
          </p>
          <p
            className={`text-xl font-bold mt-2 ${
              saldo >= 0 ? 'text-gray-900' : 'text-red-600'
            }`}
          >
            {formatarMoeda(saldo)}
          </p>
        </div>
      </div>

      <div className="h-6 w-full block"></div>

      {/* BARRA DE FILTROS */}
      <div className="flex flex-col md:flex-row md:items-center gap-3 flex-wrap">
        <select
          aria-label="Filtrar por período"
          value={periodoFiltro}
          onChange={(e) => setPeriodoFiltro(e.target.value as PeriodoFinanceiro)}
          className="px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-600 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] cursor-pointer"
        >
          <option value="TODOS">Todo o período</option>
          <option value="ULTIMA_SEMANA">Última semana</option>
          <option value="ULTIMO_MES">Último mês</option>
          <option value="MES_ESPECIFICO">Mês específico</option>
        </select>

        {periodoFiltro === 'MES_ESPECIFICO' && (
          <input
            type="month"
            aria-label="Selecionar mês específico"
            value={mesEspecifico}
            onChange={(e) => setMesEspecifico(e.target.value)}
            className="px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] cursor-pointer"
          />
        )}

        <select
          aria-label="Filtrar por tipo de movimentação"
          value={tipoFiltro}
          onChange={(e) => setTipoFiltro(e.target.value as 'TODOS' | 'RECEITA' | 'DESPESA')}
          className="px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-600 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] cursor-pointer"
        >
          <option value="TODOS">Receitas e Despesas</option>
          <option value="RECEITA">Somente Receitas</option>
          <option value="DESPESA">Somente Despesas</option>
        </select>

        <select
          aria-label="Filtrar por categoria"
          value={categoriaFiltro}
          onChange={(e) => setCategoriaFiltro(e.target.value)}
          className="px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-600 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] cursor-pointer"
        >
          <option value="TODAS">Todas as categorias</option>
          {categoriasDisponiveis.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      <div className="h-8 w-full block"></div>

      {/* BOX DA TABELA COM ROLAGEM */}
      <div className="bg-white border border-gray-100 rounded-xl shadow-sm overflow-hidden">
        <div className="py-6 px-6 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-gray-700">Lançamentos financeiros</h2>
            <p className="text-[11px] text-gray-400 mt-1">
              Exibidos em ordem cronológica (mais recentes primeiro).
            </p>
          </div>
          <span className="text-xs text-gray-400">
            {lancamentosFiltrados.length}{' '}
            {lancamentosFiltrados.length === 1 ? 'registro' : 'registros'}
          </span>
        </div>

        {/* ÁREA COM ROLAGEM VERTICAL PARA HISTÓRICO EXTENSO */}
        <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-gray-50 z-10">
              <tr className="border-b border-gray-100 text-[10px] font-bold text-gray-400 uppercase tracking-wider h-14">
                <th className="px-6">Data</th>
                <th className="px-4">Tipo</th>
                <th className="px-4">Categoria</th>
                <th className="px-6 text-right">Valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm text-gray-700">
              {lancamentosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-14 text-center">
                    <p className="text-sm font-medium text-gray-600">
                      Nenhuma movimentação financeira encontrada neste intervalo.
                    </p>
                    <p className="text-xs text-gray-400 mt-1">
                      Não há receitas ou despesas registradas para o período e filtros selecionados.
                    </p>
                    {(periodoFiltro !== 'TODOS' ||
                      tipoFiltro !== 'TODOS' ||
                      categoriaFiltro !== 'TODAS') && (
                      <button
                        type="button"
                        onClick={limparFiltros}
                        className="mt-4 px-4 py-2 bg-[#5b9e31] hover:bg-[#4a8527] text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Limpar filtros
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                lancamentosFiltrados.map((item) => {
                  const isReceita = item.tipo === 'RECEITA';
                  return (
                    <tr key={item.id} className="hover:bg-gray-50/70 transition-colors h-14">
                      <td className="px-6 text-xs text-gray-500 whitespace-nowrap">
                        {formatarData(item.dataHora)}
                      </td>
                      <td className="px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            isReceita
                              ? 'bg-green-50 text-[#5b9e31] border border-green-200'
                              : 'bg-red-50 text-red-600 border border-red-200'
                          }`}
                        >
                          {isReceita ? 'Receita' : 'Despesa'}
                        </span>
                      </td>
                      <td className="px-4 font-medium text-gray-800">{item.categoria}</td>
                      <td
                        className={`px-6 text-right font-semibold whitespace-nowrap ${
                          isReceita ? 'text-[#5b9e31]' : 'text-red-600'
                        }`}
                      >
                        {isReceita ? '+' : '-'} {formatarMoeda(item.valor)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
