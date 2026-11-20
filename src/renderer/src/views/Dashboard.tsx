import { useState, useEffect, useCallback } from 'react';
import type { ItemData, NotificacaoItemData } from '../../../preload/index.d';
import DetalhesItemModal from '../components/DetalhesItemModal';

function converterParaNotificacao(item: ItemData): NotificacaoItemData {
  return {
    ...item,
    emAlerta: true,
    flag: 'vermelha',
    mensagem: `Alerta: "${item.nome}" está com estoque mínimo/crítico (${item.qtdAtual}/${item.qtdMinima}).`,
  };
}

type StatusAtualizacao = 'carregando' | 'ok' | 'erro';

function mesmoDiaLocal(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

// Converte o ISO UTC vindo do backend no texto exibido no card "Última atualização de estoque".
function descreverUltimaAtualizacao(
  iso: string | null,
  status: StatusAtualizacao
): { principal: string; horario: string } {
  if (status === 'carregando') return { principal: 'Carregando...', horario: '' };
  if (status === 'erro') return { principal: 'Indisponível', horario: '' };
  if (!iso) return { principal: 'Sem registros', horario: '' };

  const data = new Date(iso);
  return {
    principal: mesmoDiaLocal(data, new Date()) ? 'Hoje' : data.toLocaleDateString('pt-BR'),
    horario: data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
  };
}

export default function Dashboard() {
  const [itens, setItens] = useState<ItemData[]>([]);
  const [notificacoes, setNotificacoes] = useState<NotificacaoItemData[]>([]);
  const [itemSelecionado, setItemSelecionado] = useState<ItemData | null>(null);
  const [ultimaAtualizacao, setUltimaAtualizacao] = useState<string | null>(null);
  const [statusAtualizacao, setStatusAtualizacao] = useState<StatusAtualizacao>('carregando');

  // Busca no banco a data/hora real da última alteração do estoque (MAX(atualizado_em)).
  const carregarUltimaAtualizacao = useCallback(async () => {
    if (!window.api?.obterUltimaAtualizacaoEstoque) {
      setStatusAtualizacao((atual) => (atual === 'ok' ? atual : 'erro'));
      return;
    }
    try {
      const valor = await window.api.obterUltimaAtualizacaoEstoque();
      setUltimaAtualizacao(valor);
      setStatusAtualizacao('ok');
    } catch (erro) {
      console.error('Erro ao carregar a última atualização do estoque:', erro);
      setStatusAtualizacao((atual) => (atual === 'ok' ? atual : 'erro'));
    }
  }, []);

  // Carrega os itens e as notificações de alerta do controlador via IPC.
  const carregarDados = useCallback(async () => {
    try {
      let listaItens: ItemData[] = [];
      if (window.api?.listarItens) {
        listaItens = await window.api.listarItens();
        setItens(listaItens);
      }

      if (window.api?.listarNotificacoes) {
        const alertas = await window.api.listarNotificacoes();
        setNotificacoes(alertas);
      } else {
        setNotificacoes(
          listaItens
            .filter((item) => item.qtdAtual <= item.qtdMinima)
            .map(converterParaNotificacao)
        );
      }

      await carregarUltimaAtualizacao();
    } catch (erro) {
      console.error('Erro ao carregar dados do Dashboard:', erro);
      // R1: se a carga falhar antes de buscar a data, não deixar o card preso em "Carregando..."
      setStatusAtualizacao((atual) => (atual === 'carregando' ? 'erro' : atual));
    }
  }, [carregarUltimaAtualizacao]);

  useEffect(() => {
    carregarDados();
  }, [carregarDados]);

  // Escuta em tempo real toda notificação redirecionada para a Dashboard
  // quando ocorre alteração em algum item.
  useEffect(() => {
    if (!window.api?.onNotificacaoItem) return;

    const cancelarInscricao = window.api.onNotificacaoItem((evento) => {
      setNotificacoes(evento.notificacoes);
      void carregarUltimaAtualizacao();
      if (window.api?.listarItens) {
        window.api.listarItens().then(setItens).catch(console.error);
      }
    });

    return cancelarInscricao;
  }, [carregarUltimaAtualizacao]);

  const totalItensCadastrados = itens.length;
  const descricaoAtualizacao = descreverUltimaAtualizacao(ultimaAtualizacao, statusAtualizacao);

  // Atualiza o item no banco e sincroniza automaticamente os alertas do Dashboard.
  const handleRegistrarEntrada = async (id: number, quantidade: number) => {
    try {
      const itemAtualizado = await window.api.registrarEntrada(id, quantidade);
      await carregarDados();

      // Se foi reabastecido acima do mínimo, o alerta sai automaticamente da lista
      if (itemAtualizado.qtdAtual > itemAtualizado.qtdMinima) {
        setItemSelecionado(null);
      } else {
        setItemSelecionado(itemAtualizado);
      }
    } catch (erro) {
      console.error('Erro ao registrar entrada:', erro);
      throw erro;
    }
  };

  const handleRegistrarSaida = async (id: number, quantidade: number) => {
    try {
      const itemAtualizado = await window.api.registrarSaida(id, quantidade);
      await carregarDados();
      setItemSelecionado(itemAtualizado);
    } catch (erro) {
      console.error('Erro ao registrar saída:', erro);
      throw erro;
    }
  };

  return (
    <div className="min-h-screen w-full bg-gray-50 p-8 select-none">
      {/* CABEÇALHO */}
      <div className="w-full">
        <h1 className="font-serif text-3xl font-bold tracking-wide text-gray-900">
          Dashboard
        </h1>

        <p className="mt-1 text-sm text-gray-400">
          Monitore a integridade do estoque e os alertas de quantidade mínima em tempo real.
        </p>
      </div>

      <div className="h-6 w-full" />

      {/* CARDS SUPERIORES */}
      <div className="grid w-full grid-cols-1 gap-4 md:grid-cols-3">
        {/* ITENS ABAIXO OU IGUAL AO MÍNIMO */}
        <div
          className={`relative rounded-xl border bg-white px-5 py-4 shadow-sm ${
            notificacoes.length > 0
              ? 'border-[#ef6b5e]'
              : 'border-gray-100'
          }`}
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-[#ef6255]">
                Itens em alerta (≤ mínimo)
              </p>

              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-serif text-4xl font-bold leading-none text-[#ef5c4f]">
                  {notificacoes.length}
                </span>

                <span className="text-sm font-medium text-[#ef5c4f]">
                  {notificacoes.length === 1 ? 'item' : 'itens'}
                </span>
              </div>

              <p className="mt-2 text-xs text-gray-400">
                {notificacoes.length > 0
                  ? 'Atenção necessária para evitar falta de estoque'
                  : 'Nenhum item precisa de reposição'}
              </p>
            </div>

            <div
              className="flex h-9 w-9 items-center justify-center rounded-md bg-red-50 text-red-600"
              title="Flag vermelha de alerta de estoque mínimo"
            >
              <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M5 3a1 1 0 0 1 1 1v1h12.5a1 1 0 0 1 .8 1.6L16.75 10l2.55 3.4a1 1 0 0 1-.8 1.6H6v6a1 1 0 1 1-2 0V4a1 1 0 0 1 1-1z" />
              </svg>
            </div>
          </div>
        </div>

        {/* TOTAL DE ITENS */}
        <div className="rounded-xl border border-gray-100 bg-white px-5 py-4 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-gray-400">
                Total de itens cadastrados
              </p>

              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-serif text-4xl font-bold leading-none text-gray-800">
                  {totalItensCadastrados}
                </span>

                <span className="text-sm font-medium text-gray-500">
                  ativos
                </span>
              </div>

              <p className="mt-2 text-xs text-gray-400">
                Ingredientes e insumos em estoque operacional
              </p>
            </div>

            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-green-50 text-[#5b9e31]">
              <span className="text-lg font-bold">✓</span>
            </div>
          </div>
        </div>

        {/* ÚLTIMA ATUALIZAÇÃO */}
        <div className="rounded-xl border border-gray-100 bg-white px-5 py-4 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-gray-400">
                Última atualização de estoque
              </p>

              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-serif text-3xl font-bold leading-none text-gray-800">
                  {descricaoAtualizacao.principal}
                </span>

                {descricaoAtualizacao.horario && (
                  <span className="text-xs text-gray-500">
                    {descricaoAtualizacao.horario}
                  </span>
                )}
              </div>

              <p className="mt-2 text-xs text-gray-400">
                Sincronizado com o estoque cadastrado
              </p>
            </div>

            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-green-50 text-[#5b9e31]">
              <span className="text-lg font-bold">↻</span>
            </div>
          </div>
        </div>
      </div>

      <div className="h-5 w-full" />

      {/* BOX PRINCIPAL DE NOTIFICAÇÕES / ALERTAS */}
      <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
        {/* CABEÇALHO DO BOX */}
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-5">
          <div>
            <h2 className="text-base font-bold text-gray-700">
              Estado de Insumos Críticos
            </h2>

            <p className="mt-1 text-xs text-gray-400">
              Todos os itens que atingiram ou ficaram abaixo da quantidade mínima aparecem listados abaixo.
            </p>
          </div>

          {notificacoes.length > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-bold text-red-600">
              <svg className="h-3.5 w-3.5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M5 3a1 1 0 0 1 1 1v1h12.5a1 1 0 0 1 .8 1.6L16.75 10l2.55 3.4a1 1 0 0 1-.8 1.6H6v6a1 1 0 1 1-2 0V4a1 1 0 0 1 1-1z" />
              </svg>
              {notificacoes.length} {notificacoes.length === 1 ? 'alerta ativo' : 'alertas ativos'}
            </span>
          )}
        </div>

        {/* TABELA DE ITENS EM ALERTA */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="h-12 border-b border-gray-100 bg-gray-50/50 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                <th className="px-6">Nome do Item</th>
                <th className="px-4">Quantidade Atual</th>
                <th className="px-4">Quantidade Mínima</th>
                <th className="px-4">Notificação</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {notificacoes.length > 0 ? (
                notificacoes.map((item) => {
                  const unidade =
                    item.categoria === 'Carnes' ||
                    item.categoria === 'Vegetais'
                      ? 'kg'
                      : item.categoria === 'Bebidas'
                        ? 'unid.'
                        : 'sacos';

                  const rotuloAlerta =
                    item.qtdAtual === 0
                      ? 'Sem Estoque'
                      : item.qtdAtual < item.qtdMinima
                        ? 'Abaixo do Mínimo'
                        : 'No Limite Mínimo';

                  return (
                    <tr
                      key={item.id}
                      onClick={() => setItemSelecionado(item)}
                      title="Clique para reabastecer ou movimentar este item"
                      className="h-[64px] cursor-pointer border-l-4 border-l-red-500 text-sm font-medium text-gray-700 transition-colors hover:bg-red-50/40"
                    >
                      {/* NOME DO ITEM */}
                      <td className="px-6">
                        <div className="flex items-center gap-3">
                          <div
                            className={`flex h-10 w-10 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg border text-xl ${
                              item.categoria === 'Carnes'
                                ? 'border-red-200 bg-red-50'
                                : item.categoria === 'Bebidas'
                                  ? 'border-blue-200 bg-blue-50'
                                  : item.categoria === 'Vegetais'
                                    ? 'border-green-200 bg-green-50'
                                    : 'border-amber-200 bg-amber-50'
                            }`}
                          >
                            {item.categoria === 'Carnes'
                              ? '🥩'
                              : item.categoria === 'Bebidas'
                                ? '🥤'
                                : item.categoria === 'Vegetais'
                                  ? '🥦'
                                  : '🌾'}
                          </div>

                          <div className="flex flex-col">
                            <span className="whitespace-nowrap text-sm font-semibold text-gray-800">
                              {item.nome}
                            </span>
                            <span className="text-[11px] text-gray-400">
                              {item.categoria}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* QUANTIDADE ATUAL */}
                      <td className="whitespace-nowrap px-4">
                        <span className="rounded bg-red-50 px-2 py-1 font-bold text-red-600">
                          {item.qtdAtual} {unidade}
                        </span>
                      </td>

                      {/* QUANTIDADE MÍNIMA */}
                      <td className="whitespace-nowrap px-4 text-gray-500">
                        {item.qtdMinima} {unidade}
                      </td>

                      {/* FLAG VERMELHA DE NOTIFICAÇÃO */}
                      <td className="px-4">
                        {item.flag === 'vermelha' && (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-600">
                            <svg className="h-3.5 w-3.5 flex-shrink-0 text-red-600" fill="currentColor" viewBox="0 0 24 24">
                              <path d="M5 3a1 1 0 0 1 1 1v1h12.5a1 1 0 0 1 .8 1.6L16.75 10l2.55 3.4a1 1 0 0 1-.8 1.6H6v6a1 1 0 1 1-2 0V4a1 1 0 0 1 1-1z" />
                            </svg>
                            {rotuloAlerta}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan={4}
                    className="py-12 text-center text-sm text-gray-400"
                  >
                    {itens.length === 0
                      ? 'Nenhum item cadastrado no estoque.'
                      : 'Nenhum item em estado de alerta. Todos os itens estão acima da quantidade mínima.'}
                  </td>
                </tr>
              )}

              {/* ESPAÇO VAZIO ABAIXO DA TABELA */}
              <tr>
                <td colSpan={4} className="h-[185px]" />
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL DE DETALHES E MOVIMENTAÇÃO */}
      <DetalhesItemModal
        item={itemSelecionado}
        onClose={() => setItemSelecionado(null)}
        onEntrada={handleRegistrarEntrada}
        onSaida={handleRegistrarSaida}
      />
    </div>
  );
}
