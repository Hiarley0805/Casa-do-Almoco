import { useEffect, useMemo, useState } from "react";

export type StatusPedido = "aberto" | "fechado";

export type ItemPedido = {
  id: string | number;
  pratoId?: string | number | null;
  nome: string;
  quantidade: number;
  unidade?: string;
  precoUnitario: number;
  subtotal: number;
  tipo: "prato" | "avulso";
};

export type PratoCardapio = {
  id: string | number;
  nome: string;
  preco: number;
  componentes?: {
    id?: string;
    nome: string;
    quantidade: number;
    unidade: string;
    preco: number;
  }[];
  criadoPor?: string;
};

export type Pedido = {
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
};

type ItemFormulario = {
  identificador: string;
  pratoId?: string | number | null;
  nome: string;
  quantidade: string;
  precoUnitario: number;
  unidade?: string;
  tipo: "prato" | "avulso";
};

type DadosPedidoAtualizado = Omit<Pedido, "id" | "criadoEm"> & {
  id: string | number;
  criadoEm: string;
};

interface DetalhesPedidoModalProps {
  isOpen: boolean;
  pedido: Pedido | null;
  pratos?: PratoCardapio[];
  usuarioId?: string;
  onClose: () => void;
  onSave: (pedido: Pedido) => Promise<boolean | void>;
  onFecharPedido: (
    pedidoId: string | number
  ) => Promise<boolean | void>;
}

const formatarMoeda = (valor: number) => {
  return valor.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
};

const formatarData = (data?: string | null) => {
  if (!data) {
    return "Não informado";
  }

  const dataObj = new Date(data);

  if (Number.isNaN(dataObj.getTime())) {
    return data;
  }

  return dataObj.toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });
};

const gerarIdentificador = () => {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
};

export default function DetalhesPedidoModal({
  isOpen,
  pedido,
  pratos = [],
  usuarioId,
  onClose,
  onSave,
  onFecharPedido,
}: DetalhesPedidoModalProps) {
  const [editando, setEditando] = useState(false);

  const [mesa, setMesa] = useState("");

  const [itens, setItens] = useState<ItemFormulario[]>([]);

  const [tipoItem, setTipoItem] = useState<"prato" | "avulso">(
    "prato"
  );

  const [buscaPrato, setBuscaPrato] = useState("");
  const [pratoSelecionado, setPratoSelecionado] = useState("");
  const [quantidadePrato, setQuantidadePrato] = useState("1");

  const [nomeAvulso, setNomeAvulso] = useState("");
  const [quantidadeAvulso, setQuantidadeAvulso] = useState("1");
  const [precoAvulso, setPrecoAvulso] = useState("");

  const [erro, setErro] = useState("");

  const [salvando, setSalvando] = useState(false);
  const [fechandoPedido, setFechandoPedido] = useState(false);

  const [confirmarFechamento, setConfirmarFechamento] =
    useState(false);

  const pedidoFechado = pedido?.status === "fechado";

  const pratosFiltrados = useMemo(() => {
    const termo = buscaPrato.trim().toLowerCase();

    if (!termo) {
      return pratos;
    }

    return pratos.filter((prato) =>
      prato.nome.toLowerCase().includes(termo)
    );
  }, [pratos, buscaPrato]);

  const pratoAtual = useMemo(() => {
    return pratos.find(
      (prato) => String(prato.id) === pratoSelecionado
    );
  }, [pratos, pratoSelecionado]);

  const total = useMemo(() => {
    return itens.reduce((soma, item) => {
      const quantidade = Number(item.quantidade);

      if (!Number.isFinite(quantidade)) {
        return soma;
      }

      return soma + quantidade * item.precoUnitario;
    }, 0);
  }, [itens]);

  useEffect(() => {
    if (!isOpen || !pedido) {
      return;
    }

    setMesa(String(pedido.mesa));

    setItens(
      pedido.itens.map((item) => ({
        identificador: String(item.id),
        pratoId: item.pratoId ?? null,
        nome: item.nome,
        quantidade: String(item.quantidade),
        precoUnitario: Number(item.precoUnitario) || 0,
        unidade: item.unidade,
        tipo: item.tipo ?? "prato",
      }))
    );

    setEditando(false);

    setTipoItem("prato");

    setBuscaPrato("");
    setPratoSelecionado("");
    setQuantidadePrato("1");

    setNomeAvulso("");
    setQuantidadeAvulso("1");
    setPrecoAvulso("");

    setErro("");
    setSalvando(false);
    setFechandoPedido(false);
    setConfirmarFechamento(false);
  }, [isOpen, pedido]);

  if (!isOpen || !pedido) {
    return null;
  }

  const limparErro = () => {
    setErro("");
  };

  const validarQuantidade = (valor: string) => {
    const quantidade = Number(valor);

    return (
      valor.trim() !== "" &&
      Number.isFinite(quantidade) &&
      Number.isInteger(quantidade) &&
      quantidade > 0
    );
  };

  const iniciarEdicao = () => {
    if (pedidoFechado) {
      return;
    }

    setErro("");
    setEditando(true);
  };

  const cancelarEdicao = () => {
    setMesa(String(pedido.mesa));

    setItens(
      pedido.itens.map((item) => ({
        identificador: String(item.id),
        pratoId: item.pratoId ?? null,
        nome: item.nome,
        quantidade: String(item.quantidade),
        precoUnitario: Number(item.precoUnitario) || 0,
        unidade: item.unidade,
        tipo: item.tipo ?? "prato",
      }))
    );

    setBuscaPrato("");
    setPratoSelecionado("");
    setQuantidadePrato("1");

    setNomeAvulso("");
    setQuantidadeAvulso("1");
    setPrecoAvulso("");

    setTipoItem("prato");

    setErro("");
    setEditando(false);
  };

  const adicionarPrato = () => {
    setErro("");

    if (!pratoAtual) {
      setErro("Selecione um prato do cardápio.");
      return;
    }

    if (!validarQuantidade(quantidadePrato)) {
      setErro("A quantidade deve ser um número inteiro maior que zero.");
      return;
    }

    const quantidade = Number(quantidadePrato);

    setItens((anteriores) => {
      const existente = anteriores.find(
        (item) =>
          item.tipo === "prato" &&
          String(item.pratoId) === String(pratoAtual.id)
      );

      if (existente) {
        return anteriores.map((item) =>
          item.identificador === existente.identificador
            ? {
                ...item,
                quantidade: String(
                  Number(item.quantidade) + quantidade
                ),
              }
            : item
        );
      }

      return [
        ...anteriores,
        {
          identificador: gerarIdentificador(),
          pratoId: pratoAtual.id,
          nome: pratoAtual.nome,
          quantidade: String(quantidade),
          precoUnitario: Number(pratoAtual.preco) || 0,
          tipo: "prato",
        },
      ];
    });

    setPratoSelecionado("");
    setBuscaPrato("");
    setQuantidadePrato("1");
  };

  const adicionarAvulso = () => {
    setErro("");

    const nome = nomeAvulso.trim();
    const preco = Number(precoAvulso);

    if (!nome) {
      setErro("Informe o nome do item avulso.");
      return;
    }

    if (!validarQuantidade(quantidadeAvulso)) {
      setErro("A quantidade deve ser um número inteiro maior que zero.");
      return;
    }

    if (
      precoAvulso.trim() === "" ||
      !Number.isFinite(preco) ||
      preco < 0
    ) {
      setErro("Informe um preço válido para o item avulso.");
      return;
    }

    const quantidade = Number(quantidadeAvulso);

    setItens((anteriores) => {
      const existente = anteriores.find(
        (item) =>
          item.tipo === "avulso" &&
          item.nome.toLowerCase() === nome.toLowerCase() &&
          item.precoUnitario === preco
      );

      if (existente) {
        return anteriores.map((item) =>
          item.identificador === existente.identificador
            ? {
                ...item,
                quantidade: String(
                  Number(item.quantidade) + quantidade
                ),
              }
            : item
        );
      }

      return [
        ...anteriores,
        {
          identificador: gerarIdentificador(),
          nome,
          quantidade: String(quantidade),
          precoUnitario: preco,
          tipo: "avulso",
        },
      ];
    });

    setNomeAvulso("");
    setQuantidadeAvulso("1");
    setPrecoAvulso("");
  };

  const alterarQuantidade = (
    identificador: string,
    valor: string
  ) => {
    setErro("");

    setItens((anteriores) =>
      anteriores.map((item) =>
        item.identificador === identificador
          ? {
              ...item,
              quantidade: valor,
            }
          : item
      )
    );
  };

  const removerItem = (identificador: string) => {
    setErro("");

    setItens((anteriores) =>
      anteriores.filter(
        (item) => item.identificador !== identificador
      )
    );
  };

  const salvarAlteracoes = async () => {
    setErro("");

    if (!pedido) {
      return;
    }

    if (pedidoFechado) {
      setErro("Pedidos fechados não podem ser editados.");
      return;
    }

    const mesaNumerica = Number(mesa);

    if (
      mesa.trim() === "" ||
      !Number.isInteger(mesaNumerica) ||
      mesaNumerica <= 0
    ) {
      setErro("Informe um número de mesa válido.");
      return;
    }

    if (itens.length === 0) {
      setErro("O pedido precisa possuir pelo menos um item.");
      return;
    }

    const itensInvalidos = itens.some(
      (item) => !validarQuantidade(item.quantidade)
    );

    if (itensInvalidos) {
      setErro(
        "Todos os itens devem possuir uma quantidade inteira maior que zero."
      );
      return;
    }

    const itensAtualizados: ItemPedido[] = itens.map((item) => {
      const quantidade = Number(item.quantidade);

      return {
        id: item.identificador,
        pratoId: item.pratoId ?? null,
        nome: item.nome,
        quantidade,
        unidade: item.unidade,
        precoUnitario: item.precoUnitario,
        subtotal: quantidade * item.precoUnitario,
        tipo: item.tipo,
      };
    });

    const totalAtualizado = itensAtualizados.reduce(
      (soma, item) => soma + item.subtotal,
      0
    );

    const pedidoAtualizado: Pedido = {
      ...pedido,
      mesa: mesaNumerica,
      usuarioId: pedido.usuarioId ?? usuarioId,
      status: "aberto",
      itens: itensAtualizados,
      total: totalAtualizado,
    };

    try {
      setSalvando(true);

      const resultado = await onSave(pedidoAtualizado);

      if (resultado === false) {
        setErro("Não foi possível salvar as alterações.");
        return;
      }

      setEditando(false);
      setErro("");
    } catch (error) {
      console.error("Erro ao atualizar pedido:", error);

      setErro(
        error instanceof Error
          ? error.message
          : "Ocorreu um erro ao atualizar o pedido."
      );
    } finally {
      setSalvando(false);
    }
  };

  const fecharPedido = async () => {
    if (!pedido) {
      return;
    }

    if (pedidoFechado) {
      setErro("Este pedido já está fechado.");
      return;
    }

    try {
      setFechandoPedido(true);
      setErro("");

      const resultado = await onFecharPedido(pedido.id);

      if (resultado === false) {
        setErro("Não foi possível fechar o pedido.");
        return;
      }

      setConfirmarFechamento(false);
    } catch (error) {
      console.error("Erro ao fechar pedido:", error);

      setErro(
        error instanceof Error
          ? error.message
          : "Ocorreu um erro ao fechar o pedido."
      );
    } finally {
      setFechandoPedido(false);
    }
  };

  const statusLabel = pedidoFechado ? "Fechado" : "Aberto";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="flex w-full max-w-[760px] flex-col overflow-hidden rounded-xl bg-white shadow-2xl"
        style={{
          height: "min(84vh, 760px)",
          maxHeight: "90vh",
        }}
      >
        {/* Cabeçalho */}
        <div className="flex shrink-0 items-center justify-between border-b border-gray-200 px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-gray-800">
                Pedido #{pedido.id}
              </h2>

              <span
                className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                  pedidoFechado
                    ? "bg-gray-100 text-gray-500"
                    : "bg-[#5b9e31]/10 text-[#5b9e31]"
                }`}
              >
                {statusLabel}
              </span>
            </div>

            <p className="mt-0.5 text-xs text-gray-500">
              Mesa {pedido.mesa} · Criado em {formatarData(pedido.criadoEm)}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xl text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
            aria-label="Fechar modal"
          >
            ×
          </button>
        </div>

        {/* Conteúdo */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          <div className="space-y-4">
            {/* Informações do pedido */}
            <section className="rounded-lg border border-gray-200 bg-gray-50 p-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="detalhes-pedido-mesa"
                    className="mb-1.5 block text-xs font-medium text-gray-700"
                  >
                    Mesa
                  </label>

                  {editando ? (
                    <input
                      id="detalhes-pedido-mesa"
                      type="number"
                      min="1"
                      step="1"
                      value={mesa}
                      onChange={(event) => {
                        setMesa(event.target.value);
                        limparErro();
                      }}
                      disabled={salvando}
                      className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-[#5b9e31] focus:ring-2 focus:ring-[#5b9e31]/20 disabled:bg-gray-100"
                    />
                  ) : (
                    <div className="flex min-h-[38px] items-center rounded-md border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-800">
                      Mesa {pedido.mesa}
                    </div>
                  )}
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-gray-700">
                    Atendente
                  </label>

                  <div className="flex min-h-[38px] items-center rounded-md border border-gray-200 bg-white px-3 py-2 text-sm text-gray-600">
                    {pedido.usuarioNome || "Não informado"}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-gray-700">
                    Status
                  </label>

                  <div className="flex min-h-[38px] items-center rounded-md border border-gray-200 bg-white px-3 py-2 text-sm text-gray-600">
                    {statusLabel}
                  </div>
                </div>
              </div>

              {pedidoFechado && (
                <div className="mt-3 grid grid-cols-1 gap-3 border-t border-gray-200 pt-3 sm:grid-cols-2">
                  <div>
                    <span className="block text-[10px] font-medium text-gray-500">
                      Fechado em
                    </span>

                    <span className="mt-0.5 block text-xs text-gray-700">
                      {formatarData(pedido.fechadoEm)}
                    </span>
                  </div>

                  <div>
                    <span className="block text-[10px] font-medium text-gray-500">
                      Fechado por
                    </span>

                    <span className="mt-0.5 block text-xs text-gray-700">
                      {pedido.fechadoPor || "Não informado"}
                    </span>
                  </div>
                </div>
              )}
            </section>

            {/* Adicionar itens */}
            {editando && (
              <section>
                <h3 className="mb-2 text-sm font-semibold text-gray-800">
                  Adicionar itens
                </h3>

                <div className="mb-3 flex rounded-lg bg-gray-100 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setTipoItem("prato");
                      limparErro();
                    }}
                    disabled={salvando}
                    className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition ${
                      tipoItem === "prato"
                        ? "bg-white text-[#5b9e31] shadow-sm"
                        : "text-gray-500 hover:text-gray-700"
                    }`}
                  >
                    Prato do cardápio
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTipoItem("avulso");
                      limparErro();
                    }}
                    disabled={salvando}
                    className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition ${
                      tipoItem === "avulso"
                        ? "bg-white text-[#5b9e31] shadow-sm"
                        : "text-gray-500 hover:text-gray-700"
                    }`}
                  >
                    Item avulso
                  </button>
                </div>

                {tipoItem === "prato" && (
                  <div className="rounded-lg border border-gray-200 p-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_100px]">
                      <div>
                        <label
                          htmlFor="detalhes-busca-prato"
                          className="mb-1.5 block text-xs font-medium text-gray-700"
                        >
                          Buscar prato
                        </label>

                        <input
                          id="detalhes-busca-prato"
                          type="text"
                          value={buscaPrato}
                          onChange={(event) => {
                            setBuscaPrato(event.target.value);
                            setPratoSelecionado("");
                            limparErro();
                          }}
                          placeholder="Digite o nome do prato..."
                          disabled={salvando}
                          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm outline-none transition placeholder:text-gray-400 focus:border-[#5b9e31] focus:ring-2 focus:ring-[#5b9e31]/20 disabled:bg-gray-100"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="detalhes-quantidade-prato"
                          className="mb-1.5 block text-xs font-medium text-gray-700"
                        >
                          Quantidade
                        </label>

                        <input
                          id="detalhes-quantidade-prato"
                          type="number"
                          min="1"
                          step="1"
                          value={quantidadePrato}
                          onChange={(event) => {
                            setQuantidadePrato(event.target.value);
                            limparErro();
                          }}
                          disabled={salvando}
                          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm outline-none transition focus:border-[#5b9e31] focus:ring-2 focus:ring-[#5b9e31]/20 disabled:bg-gray-100"
                        />
                      </div>
                    </div>

                    <div className="mt-2 max-h-36 overflow-y-auto rounded-md border border-gray-200">
                      {pratosFiltrados.length === 0 ? (
                        <div className="px-3 py-4 text-center text-xs text-gray-500">
                          Nenhum prato encontrado.
                        </div>
                      ) : (
                        pratosFiltrados.map((prato) => {
                          const selecionado =
                            String(prato.id) === pratoSelecionado;

                          return (
                            <button
                              key={prato.id}
                              type="button"
                              onClick={() => {
                                setPratoSelecionado(String(prato.id));
                                limparErro();
                              }}
                              disabled={salvando}
                              className={`flex w-full items-center justify-between gap-3 border-b border-gray-100 px-3 py-2.5 text-left last:border-b-0 ${
                                selecionado
                                  ? "bg-[#5b9e31]/10"
                                  : "bg-white hover:bg-gray-50"
                              }`}
                            >
                              <span className="min-w-0 truncate text-xs font-medium text-gray-800">
                                {prato.nome}
                              </span>

                              <span className="shrink-0 text-xs font-semibold text-gray-700">
                                {formatarMoeda(Number(prato.preco) || 0)}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={adicionarPrato}
                      disabled={salvando || !pratoAtual}
                      className="mt-3 flex w-full items-center justify-center gap-2 rounded-md bg-[#5b9e31] px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-[#4a8527] disabled:cursor-not-allowed disabled:bg-gray-300"
                    >
                      <span className="text-base leading-none">+</span>
                      Adicionar prato
                    </button>
                  </div>
                )}

                {tipoItem === "avulso" && (
                  <div className="rounded-lg border border-gray-200 p-3">
                    <div>
                      <label
                        htmlFor="detalhes-nome-avulso"
                        className="mb-1.5 block text-xs font-medium text-gray-700"
                      >
                        Nome do item
                      </label>

                      <input
                        id="detalhes-nome-avulso"
                        type="text"
                        value={nomeAvulso}
                        onChange={(event) => {
                          setNomeAvulso(event.target.value);
                          limparErro();
                        }}
                        placeholder="Ex.: Porção extra de baião"
                        disabled={salvando}
                        className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm outline-none transition placeholder:text-gray-400 focus:border-[#5b9e31] focus:ring-2 focus:ring-[#5b9e31]/20 disabled:bg-gray-100"
                      />
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="detalhes-quantidade-avulso"
                          className="mb-1.5 block text-xs font-medium text-gray-700"
                        >
                          Quantidade
                        </label>

                        <input
                          id="detalhes-quantidade-avulso"
                          type="number"
                          min="1"
                          step="1"
                          value={quantidadeAvulso}
                          onChange={(event) => {
                            setQuantidadeAvulso(event.target.value);
                            limparErro();
                          }}
                          disabled={salvando}
                          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm outline-none transition focus:border-[#5b9e31] focus:ring-2 focus:ring-[#5b9e31]/20 disabled:bg-gray-100"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="detalhes-preco-avulso"
                          className="mb-1.5 block text-xs font-medium text-gray-700"
                        >
                          Preço unitário
                        </label>

                        <input
                          id="detalhes-preco-avulso"
                          type="number"
                          min="0"
                          step="0.01"
                          value={precoAvulso}
                          onChange={(event) => {
                            setPrecoAvulso(event.target.value);
                            limparErro();
                          }}
                          placeholder="0,00"
                          disabled={salvando}
                          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm outline-none transition focus:border-[#5b9e31] focus:ring-2 focus:ring-[#5b9e31]/20 disabled:bg-gray-100"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={adicionarAvulso}
                      disabled={salvando}
                      className="mt-3 flex w-full items-center justify-center gap-2 rounded-md bg-[#5b9e31] px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-[#4a8527] disabled:cursor-not-allowed disabled:bg-gray-300"
                    >
                      <span className="text-base leading-none">+</span>
                      Adicionar item avulso
                    </button>
                  </div>
                )}
              </section>
            )}

            {/* Lista de itens */}
            <section>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-gray-800">
                  Itens do pedido
                </h3>

                <span className="rounded-full bg-gray-100 px-2.5 py-1 text-[10px] font-medium text-gray-600">
                  {itens.length} {itens.length === 1 ? "item" : "itens"}
                </span>
              </div>

              {itens.length === 0 ? (
                <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50 px-4 py-7 text-center">
                  <p className="text-xs font-medium text-gray-600">
                    Nenhum item no pedido
                  </p>
                </div>
              ) : (
                <div className="overflow-hidden rounded-lg border border-gray-200">
                  <div className="max-h-60 overflow-y-auto">
                    <table className="w-full border-collapse text-left">
                      <thead className="sticky top-0 z-10 bg-gray-50">
                        <tr className="border-b border-gray-200">
                          <th className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                            Item
                          </th>

                          <th className="w-[90px] px-2 py-2 text-center text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                            Qtd.
                          </th>

                          <th className="w-[105px] px-2 py-2 text-right text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                            Subtotal
                          </th>

                          {editando && (
                            <th className="w-10 px-2 py-2"></th>
                          )}
                        </tr>
                      </thead>

                      <tbody>
                        {itens.map((item) => {
                          const quantidade = Number(item.quantidade);

                          const subtotal =
                            (Number.isFinite(quantidade) ? quantidade : 0) *
                            item.precoUnitario;

                          return (
                            <tr
                              key={item.identificador}
                              className="border-b border-gray-100 last:border-b-0"
                            >
                              <td className="px-3 py-2.5">
                                <span className="block max-w-[220px] truncate text-xs font-medium text-gray-800">
                                  {item.nome}
                                </span>

                                <span className="mt-0.5 block text-[10px] text-gray-400">
                                  {formatarMoeda(item.precoUnitario)} / un.
                                  {item.tipo === "avulso" && (
                                    <span className="ml-1 text-[#5b9e31]">
                                      Avulso
                                    </span>
                                  )}
                                </span>
                              </td>

                              <td className="px-2 py-2.5">
                                {editando ? (
                                  <input
                                    type="number"
                                    min="1"
                                    step="1"
                                    value={item.quantidade}
                                    onChange={(event) =>
                                      alterarQuantidade(
                                        item.identificador,
                                        event.target.value
                                      )
                                    }
                                    disabled={salvando}
                                    aria-label={`Quantidade de ${item.nome}`}
                                    className="w-full rounded border border-gray-200 px-1.5 py-1 text-center text-xs outline-none focus:border-[#5b9e31] disabled:bg-gray-100"
                                  />
                                ) : (
                                  <div className="text-center text-xs text-gray-700">
                                    {item.quantidade}
                                  </div>
                                )}
                              </td>

                              <td className="px-2 py-2.5 text-right">
                                <span className="text-xs font-semibold text-gray-800">
                                  {formatarMoeda(subtotal)}
                                </span>
                              </td>

                              {editando && (
                                <td className="px-2 py-2.5 text-center">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      removerItem(item.identificador)
                                    }
                                    disabled={salvando}
                                    aria-label={`Remover ${item.nome}`}
                                    title="Remover item"
                                    className="rounded-md px-1.5 py-1 text-sm text-gray-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                                  >
                                    ×
                                  </button>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex items-center justify-between border-t border-gray-200 bg-gray-50 px-3 py-3">
                    <span className="text-xs font-medium text-gray-600">
                      Total do pedido
                    </span>

                    <span className="text-base font-bold text-[#5b9e31]">
                      {formatarMoeda(total)}
                    </span>
                  </div>
                </div>
              )}
            </section>

            {/* Erro */}
            {erro && (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3 py-2.5"
              >
                <p className="text-xs font-medium text-red-700">
                  {erro}
                </p>
              </div>
            )}

            {/* Fechamento */}
            {confirmarFechamento && !pedidoFechado && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                <p className="text-xs font-semibold text-amber-800">
                  Confirmar fechamento?
                </p>

                <p className="mt-1 text-[11px] leading-relaxed text-amber-700">
                  Ao fechar, o pedido será finalizado. O backend deverá
                  atualizar o estoque e registrar o valor no financeiro.
                  Essa operação não deve ser realizada novamente para
                  pedidos já fechados.
                </p>

                <div className="mt-3 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmarFechamento(false)}
                    disabled={fechandoPedido}
                    className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-600 transition hover:bg-gray-50 disabled:opacity-50"
                  >
                    Cancelar
                  </button>

                  <button
                    type="button"
                    onClick={fecharPedido}
                    disabled={fechandoPedido}
                    className="rounded-md bg-[#5b9e31] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#4a8527] disabled:cursor-not-allowed disabled:bg-gray-300"
                  >
                    {fechandoPedido
                      ? "Fechando..."
                      : "Confirmar fechamento"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Rodapé fixo */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-gray-200 bg-white px-5 py-3.5">
          <div className="min-w-0">
            <span className="block text-[10px] text-gray-500">
              Total
            </span>

            <span className="block truncate text-sm font-bold text-gray-800">
              {formatarMoeda(total)}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            {editando ? (
              <>
                <button
                  type="button"
                  onClick={cancelarEdicao}
                  disabled={salvando}
                  className="rounded-md border border-gray-300 px-3 py-2 text-xs font-medium text-gray-600 transition hover:bg-gray-50 disabled:opacity-50"
                >
                  Cancelar edição
                </button>

                <button
                  type="button"
                  onClick={salvarAlteracoes}
                  disabled={salvando || itens.length === 0}
                  className="flex min-w-[125px] items-center justify-center gap-2 rounded-md bg-[#5b9e31] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#4a8527] disabled:cursor-not-allowed disabled:bg-gray-300"
                >
                  {salvando ? "Salvando..." : "Salvar alterações"}
                </button>
              </>
            ) : (
              <>
                {!pedidoFechado && (
                  <>
                    <button
                      type="button"
                      onClick={() => setConfirmarFechamento(true)}
                      disabled={fechandoPedido}
                      className="rounded-md border border-[#5b9e31]/40 px-3 py-2 text-xs font-medium text-[#5b9e31] transition hover:bg-[#5b9e31]/5 disabled:opacity-50"
                    >
                      Fechar pedido
                    </button>

                    <button
                      type="button"
                      onClick={iniciarEdicao}
                      className="rounded-md bg-[#5b9e31] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#4a8527]"
                    >
                      Editar pedido
                    </button>
                  </>
                )}

                {pedidoFechado && (
                  <span className="rounded-md bg-gray-100 px-3 py-2 text-xs font-medium text-gray-500">
                    Pedido somente leitura
                  </span>
                )}
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-gray-300 px-3 py-2 text-xs font-medium text-gray-600 transition hover:bg-gray-50"
            >
              {editando ? "Sair" : "Fechar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}