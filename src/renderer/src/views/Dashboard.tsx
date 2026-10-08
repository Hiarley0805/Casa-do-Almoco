import { useMemo, useState, useEffect, useCallback } from 'react';
import type { ItemData } from '../../../preload/index.d';
import DetalhesItemModal from '../components/DetalhesItemModal';

type StatusItem = 'critico' | 'atencao' | 'normal';

export default function Dashboard() {
  const [itens, setItens] = useState<ItemData[]>([]);
  const [itemSelecionado, setItemSelecionado] = useState<ItemData | null>(null);

  // Carrega os itens reais do banco de dados SQLite.
  const carregarItens = useCallback(async () => {
    try {
      if (window.api?.listarItens) {
        const dados = await window.api.listarItens();
        setItens(dados);
      }
    } catch (erro) {
      console.error('Erro ao carregar itens do Dashboard:', erro);
    }
  }, []);

  useEffect(() => {
    carregarItens();
  }, [carregarItens]);

  // Considera em alerta todo item cuja quantidade atual seja
  // menor ou igual à quantidade mínima cadastrada.
  const itensEmAlerta = useMemo(() => {
    return itens.filter((item) => item.qtdAtual <= item.qtdMinima);
  }, [itens]);

  // O total agora corresponde à quantidade real de itens cadastrados.
  const totalItensCadastrados = itens.length;

  // Atualiza o item no banco e sincroniza a lista do Dashboard.
  const handleRegistrarEntrada = async (id: number, quantidade: number) => {
    try {
      const itemAtualizado = await window.api.registrarEntrada(id, quantidade);

      setItens((itensAtuais) =>
        itensAtuais.map((item) =>
          item.id === id ? itemAtualizado : item
        )
      );

      setItemSelecionado(itemAtualizado);
    } catch (erro) {
      console.error('Erro ao registrar entrada:', erro);
      throw erro;
    }
  };

  const handleRegistrarSaida = async (id: number, quantidade: number) => {
    try {
      const itemAtualizado = await window.api.registrarSaida(id, quantidade);

      setItens((itensAtuais) =>
        itensAtuais.map((item) =>
          item.id === id ? itemAtualizado : item
        )
      );

      setItemSelecionado(itemAtualizado);
    } catch (erro) {
      console.error('Erro ao registrar saída:', erro);
      throw erro;
    }
  };

  const getStatus = (item: ItemData): StatusItem => {
    if (item.qtdAtual > item.qtdMinima) {
      return 'normal';
    }

    // Mantém a distinção visual entre crítico e atenção.
    // Ambos contam como alertas para a regra de negócio.
    if (item.qtdAtual <= item.qtdMinima * 0.6) {
      return 'critico';
    }

    return 'atencao';
  };

  return (
    <div className="min-h-screen w-full bg-gray-50 p-8 select-none">
      {/* CABEÇALHO */}
      <div className="w-full">
        <h1 className="font-serif text-3xl font-bold tracking-wide text-gray-900">
          Dashboard
        </h1>

        <p className="mt-1 text-sm text-gray-400">
          Monitore a integridade do estoque e as operações de suprimentos em tempo real.
        </p>
      </div>

      <div className="h-6 w-full" />

      {/* CARDS SUPERIORES */}
      <div className="grid w-full grid-cols-1 gap-4 md:grid-cols-3">
        {/* ITENS ABAIXO DO MÍNIMO */}
        <div
          className={`relative rounded-xl border bg-white px-5 py-4 shadow-sm ${
            itensEmAlerta.length > 0
              ? 'border-[#ef6b5e]'
              : 'border-gray-100'
          }`}
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-[#ef6255]">
                Itens abaixo do mínimo
              </p>

              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-serif text-4xl font-bold leading-none text-[#ef5c4f]">
                  {itensEmAlerta.length}
                </span>

                <span className="text-sm font-medium text-[#ef5c4f]">
                  {itensEmAlerta.length === 1 ? 'item' : 'itens'}
                </span>
              </div>

              <p className="mt-2 text-xs text-gray-400">
                {itensEmAlerta.length > 0
                  ? 'Atenção necessária para evitar falta de estoque'
                  : 'Nenhum item precisa de reposição'}
              </p>
            </div>

            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-red-50 text-[#ef6255]">
              <span className="text-xl font-bold">△</span>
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
                  Hoje
                </span>

                <span className="text-xs text-gray-500">
                  {new Date().toLocaleTimeString('pt-BR', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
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

      {/* BOX PRINCIPAL */}
      <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
        {/* CABEÇALHO DO BOX */}
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-5">
          <div>
            <h2 className="text-base font-bold text-gray-700">
              Estado de Insumos Críticos
            </h2>

            <p className="mt-1 text-xs text-gray-400">
              Monitore os principais itens que necessitam reposição imediata.
            </p>
          </div>

        </div>

        {/* TABELA */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="h-12 border-b border-gray-100 bg-gray-50/50 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                <th className="px-6">Nome do Item</th>
                <th className="px-4">Quantidade Atual</th>
                <th className="px-4">Quantidade Mínima</th>
                <th className="px-4">Status</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {itens.length > 0 ? (
                itens.map((item) => {
                  const status = getStatus(item);

                  const unidade =
                    item.categoria === 'Carnes' ||
                    item.categoria === 'Vegetais'
                      ? 'kg'
                      : item.categoria === 'Bebidas'
                        ? 'unid.'
                        : 'sacos';

                  return (
                    <tr
                      key={item.id}
                      onClick={() => setItemSelecionado(item)}
                      title="Clique para ver detalhes e alterar a quantidade"
                      className="h-[64px] cursor-pointer text-sm font-medium text-gray-700 transition-colors hover:bg-green-50/50"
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

                          <span className="whitespace-nowrap text-sm font-semibold text-gray-800">
                            {item.nome}
                          </span>
                        </div>
                      </td>

                      {/* QUANTIDADE ATUAL */}
                      <td className="whitespace-nowrap px-4">
                        <span
                          className={
                            item.qtdAtual <= item.qtdMinima
                              ? 'font-bold text-red-600'
                              : 'text-gray-600'
                          }
                        >
                          {item.qtdAtual} {unidade}
                        </span>
                      </td>

                      {/* QUANTIDADE MÍNIMA */}
                      <td className="whitespace-nowrap px-4 text-gray-500">
                        {item.qtdMinima} {unidade}
                      </td>

                      {/* STATUS */}
                      <td className="px-4">
                        {status === 'critico' && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1.5 text-xs font-bold text-red-500">
                            <span className="text-sm">⊗</span>
                            Crítico
                          </span>
                        )}

                        {status === 'atencao' && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-600">
                            <span className="text-sm">!</span>
                            Atenção
                          </span>
                        )}

                        {status === 'normal' && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-green-50 px-3 py-1.5 text-xs font-bold text-green-600">
                            <span className="text-sm">✓</span>
                            Normal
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
                    Nenhum item cadastrado no estoque.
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