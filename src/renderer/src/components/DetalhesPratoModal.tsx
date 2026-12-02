import { useEffect, useState } from "react";

export type UnidadeComponente = "kg" | "g" | "L" | "ml" | "unid.";

export interface ComponentePrato {
  id?: string;
  nome: string;
  quantidade: number;
  unidade: UnidadeComponente | "";
  preco: number;
}

export interface Prato {
  id: string;
  nome: string;
  componentes: ComponentePrato[];
  preco: number;
  criadoPor?: string;
  atualizadoPor?: string;
}

interface Props {
  isOpen: boolean;
  prato: Prato | null;
  usuarioId: string;
  onClose: () => void;
  onSave: (prato: Prato) => Promise<boolean | void>;
  onDelete: (id: string) => Promise<boolean | void>;
}

const unidades: UnidadeComponente[] = ["kg", "g", "L", "ml", "unid."];

const moeda = (valor: number) =>
  valor.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });

const decimal = (valor: string) =>
  Number(valor.trim().replace(",", "."));

const normalizar = (valor: string) =>
  valor.trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");

export default function DetalhesPratoModal({
  isOpen,
  prato,
  usuarioId,
  onClose,
  onSave,
  onDelete,
}: Props) {
  const [editando, setEditando] = useState(false);
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);

  const [nome, setNome] = useState("");
  const [preco, setPreco] = useState("");

  const [componentes, setComponentes] = useState<ComponentePrato[]>([]);

  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [excluindo, setExcluindo] = useState(false);

  useEffect(() => {
    if (!isOpen || !prato) return;

    setNome(prato.nome);
    setPreco(String(prato.preco).replace(".", ","));

    setComponentes(
      prato.componentes.map((item) => ({
        ...item,
      }))
    );

    setEditando(false);
    setConfirmarExclusao(false);
    setErro("");
  }, [isOpen, prato]);

  useEffect(() => {
    if (!erro) return;

    const timer = window.setTimeout(() => {
      setErro("");
    }, 5000);

    return () => window.clearTimeout(timer);
  }, [erro]);

  if (!isOpen || !prato) return null;

  const atualizarComponente = (
    index: number,
    campo: keyof ComponentePrato,
    valor: string | number
  ) => {
    setErro("");
    setComponentes((atuais) =>
      atuais.map((item, i) =>
        i === index
          ? {
              ...item,
              [campo]: valor,
            }
          : item
      )
    );
  };

  const adicionarComponente = () => {
    setErro("");
    setComponentes((atuais) => [
      ...atuais,
      {
        nome: "",
        quantidade: 0,
        unidade: "",
        preco: 0,
      },
    ]);
  };

  const removerComponente = (index: number) => {
    setErro("");
    setComponentes((atuais) =>
      atuais.filter((_, i) => i !== index)
    );
  };

  const cancelarEdicao = () => {
    setNome(prato.nome);
    setPreco(String(prato.preco).replace(".", ","));

    setComponentes(
      prato.componentes.map((item) => ({
        ...item,
      }))
    );

    setEditando(false);
    setErro("");
  };

  const salvar = async () => {
    setErro("");

    const nomeFinal = nome.trim().replace(/\s+/g, " ");
    const precoFinal = decimal(preco);

    if (!nomeFinal) {
      setErro("Informe o nome do prato.");
      return;
    }

    if (nomeFinal.length > 100) {
      setErro("O nome deve ter no máximo 100 caracteres.");
      return;
    }

    if (
      !preco.trim() ||
      !Number.isFinite(precoFinal) ||
      precoFinal <= 0
    ) {
      setErro("Informe um preço válido maior que zero.");
      return;
    }

    if (!/^\d+(?:[.,]\d{1,2})?$/.test(preco.trim())) {
      setErro("O preço deve ter no máximo duas casas decimais.");
      return;
    }

    if (componentes.length === 0) {
      setErro("Adicione pelo menos um componente.");
      return;
    }

    const nomes = componentes.map((item) =>
      normalizar(item.nome)
    );

    if (nomes.some((item) => !item)) {
      setErro("Preencha o nome de todos os componentes.");
      return;
    }

    if (new Set(nomes).size !== nomes.length) {
      setErro("Não é permitido repetir componentes.");
      return;
    }

    if (
      componentes.some(
        (item) =>
          !Number.isFinite(item.quantidade) ||
          item.quantidade <= 0
      )
    ) {
      setErro(
        "A quantidade de cada componente deve ser maior que zero."
      );
      return;
    }

    if (
      componentes.some(
        (item) =>
          !item.unidade ||
          !unidades.includes(item.unidade as UnidadeComponente)
      )
    ) {
      setErro("Selecione a unidade de cada componente.");
      return;
    }

    if (
      componentes.some(
        (item) =>
          !Number.isFinite(item.preco) ||
          item.preco <= 0
      )
    ) {
      setErro(
        "Informe um preço válido para cada componente."
      );
      return;
    }

    setSalvando(true);

    try {
      const resultado = await onSave({
        ...prato,
        nome: nomeFinal,
        preco: precoFinal,
        componentes: componentes.map((item) => ({
          ...item,
          unidade: item.unidade as UnidadeComponente,
        })),
        atualizadoPor: usuarioId,
      });

      if (resultado !== false) {
        setEditando(false);
      }
    } catch (error) {
      setErro(
        error instanceof Error && error.message
          ? error.message
          : "Não foi possível salvar as alterações. Tente novamente."
      );
    } finally {
      setSalvando(false);
    }
  };

  const excluir = async () => {
    setExcluindo(true);
    setErro("");

    try {
      const resultado = await onDelete(prato.id);

      if (resultado !== false) {
        setConfirmarExclusao(false);
        onClose();
      }
    } catch (error) {
      setErro(
        error instanceof Error && error.message
          ? error.message
          : "Não foi possível excluir o prato. Tente novamente."
      );
    } finally {
      setExcluindo(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs select-none">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="detalhes-prato-titulo"
        className="bg-white w-[560px] max-w-[calc(100vw-2rem)] rounded-xl shadow-2xl flex flex-col overflow-hidden max-h-[90vh] animate-fadeIn"
      >
        {/* Cabeçalho */}
        <div className="p-5 flex items-center justify-between border-b border-gray-100">
          <div>
            <h2
              id="detalhes-prato-titulo"
              className="text-sm font-bold text-gray-800"
            >
              {editando
                ? "Editar prato"
                : "Detalhes do prato"}
            </h2>

            <p className="mt-1 text-[10px] text-gray-400">
              Consulte os componentes ou atualize as informações
              do cardápio.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="w-5 h-5 flex items-center justify-center rounded-full border border-gray-300 text-gray-400 hover:text-gray-600 hover:border-gray-400 transition-colors text-xs font-semibold cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Conteúdo */}
        <div className="p-5 flex-1 overflow-y-auto space-y-4">
          {erro && (
            <div
              role="alert"
              className="mt-4 flex items-center justify-between bg-red-50 border border-red-200 rounded-lg p-3 text-red-600 text-[10px] font-bold uppercase tracking-wider"
            >
              {erro}
            </div>
          )}

          {/* Confirmação de exclusão */}
          {confirmarExclusao ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wide text-red-700">
                Excluir este prato?
              </h3>

              <p className="mt-1 text-[10px] font-medium text-red-600">
                “{prato.nome}” será removido do cardápio.
                Essa ação não pode ser desfeita.
              </p>

              <div className="mt-4 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setConfirmarExclusao(false)
                  }
                  disabled={excluindo}
                  className="text-xs font-semibold text-gray-400 hover:text-gray-600 transition-colors px-3 py-2 cursor-pointer"
                >
                  Cancelar
                </button>

                <button
                  type="button"
                  onClick={excluir}
                  disabled={excluindo}
                  className="bg-red-600 hover:bg-red-700 text-white text-xs font-semibold px-4 py-2 rounded-lg shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                >
                  {excluindo
                    ? "Excluindo..."
                    : "Confirmar exclusão"}
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Nome e preço */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="block text-[10px] font-bold text-gray-400 uppercase tracking-wide">
                    Nome do prato
                  </span>

                  <input
                    value={nome}
                    onChange={(e) =>
                      setNome(e.target.value)
                    }
                    disabled={!editando || salvando}
                    maxLength={100}
                    className="w-full px-3 py-2 bg-gray-50/50 border border-gray-200 rounded-lg text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all disabled:bg-gray-50 disabled:text-gray-400"
                  />
                </label>

                <label className="block">
                  <span className="block text-[10px] font-bold text-gray-400 uppercase tracking-wide">
                    Preço de venda (R$)
                  </span>

                  <input
                    value={preco}
                    onChange={(e) =>
                      setPreco(e.target.value)
                    }
                    disabled={!editando || salvando}
                    inputMode="decimal"
                    placeholder="0,00"
                    className="w-full px-3 py-2 bg-gray-50/50 border border-gray-200 rounded-lg text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all disabled:bg-gray-50 disabled:text-gray-400"
                  />

                  {!editando && (
                    <p className="mt-1 block text-[10px] font-normal text-gray-400">
                      {moeda(prato.preco)}
                    </p>
                  )}
                </label>
              </div>

              {/* Componentes */}
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-xs font-bold text-gray-700">
                    Componentes do prato
                  </h3>

                  {editando && (
                    <button
                      type="button"
                      onClick={adicionarComponente}
                      className="cursor-pointer whitespace-nowrap rounded-lg border border-[#5b9e31]/30 bg-white px-3 py-2 text-xs font-semibold text-[#4a8527] hover:bg-green-50"
                    >
                      + Adicionar componente
                    </button>
                  )}
                </div>

                {componentes.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-gray-300 bg-gray-50 py-8 text-center text-xs text-gray-400">
                    Nenhum componente cadastrado.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {componentes.map((item, index) => (
                      <div
                        key={item.id ?? index}
                        className="rounded-lg border border-gray-200 bg-gray-50/50 p-3"
                      >
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(140px,1.5fr)_minmax(85px,.7fr)_90px_minmax(100px,.8fr)_auto]">
                          {/* Nome do componente */}
                          <label className="block">
                            <span className="block text-[10px] font-semibold text-gray-400">
                              Componente
                            </span>

                            <input
                              value={item.nome}
                              onChange={(e) =>
                                atualizarComponente(
                                  index,
                                  "nome",
                                  e.target.value
                                )
                              }
                              disabled={!editando || salvando}
                              placeholder="Ex.: arroz"
                              className="mt-1.5 w-full px-2.5 py-2 bg-gray-50/50 border border-gray-200 rounded-lg text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all disabled:bg-gray-50"
                            />
                          </label>

                          {/* Quantidade */}
                          <label className="block">
                            <span className="block text-[10px] font-semibold text-gray-400">
                              Quantidade
                            </span>

                            <input
                              type="number"
                              min="0.01"
                              step="any"
                              value={item.quantidade}
                              onChange={(e) =>
                                atualizarComponente(
                                  index,
                                  "quantidade",
                                  Number(e.target.value)
                                )
                              }
                              disabled={!editando || salvando}
                              className="mt-1.5 w-full px-2.5 py-2 bg-gray-50/50 border border-gray-200 rounded-lg text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all disabled:bg-gray-50"
                            />
                          </label>

                          {/* Unidade */}
                          <label className="block">
                            <span className="block text-[10px] font-semibold text-gray-400">
                              Unidade *
                            </span>

                            <select
                              required
                              value={item.unidade}
                              onChange={(e) =>
                                atualizarComponente(
                                  index,
                                  "unidade",
                                  e.target.value
                                )
                              }
                              disabled={!editando || salvando}
                              className="mt-1.5 w-full px-2.5 py-2 bg-gray-50/50 border border-gray-200 rounded-lg text-xs text-gray-700 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all disabled:bg-gray-50"
                            >
                              <option value="" disabled>
                                Selecione
                              </option>
                              {unidades.map((unidade) => (
                                <option
                                  key={unidade}
                                  value={unidade}
                                >
                                  {unidade}
                                </option>
                              ))}
                            </select>
                          </label>

                          {/* Preço do componente */}
                          <label className="block">
                            <span className="block text-[10px] font-semibold text-gray-400">
                              Preço (R$)
                            </span>

                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={item.preco}
                              onChange={(e) =>
                                atualizarComponente(
                                  index,
                                  "preco",
                                  Number(e.target.value)
                                )
                              }
                              disabled={!editando || salvando}
                              className="mt-1.5 w-full px-2.5 py-2 bg-gray-50/50 border border-gray-200 rounded-lg text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all disabled:bg-gray-50"
                            />
                          </label>

                          {/* Remover componente */}
                          {editando && (
                            <button
                              type="button"
                              onClick={() =>
                                removerComponente(index)
                              }
                              disabled={salvando}
                              aria-label={`Remover ${
                                item.nome || "componente"
                              }`}
                              className="cursor-pointer self-end rounded-md px-2 py-2 text-xs font-semibold text-red-500 hover:bg-red-50"
                            >
                              Remover
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Informações de auditoria */}
              {!editando && (
                <div className="grid grid-cols-1 gap-3 rounded-lg bg-gray-50 p-3 text-[10px] sm:grid-cols-2">
                  <p>
                    <span className="text-gray-400">
                      Cadastrado por:
                    </span>{" "}
                    <span className="font-semibold text-gray-700">
                      {prato.criadoPor || "—"}
                    </span>
                  </p>

                  <p>
                    <span className="text-gray-400">
                      Última edição:
                    </span>{" "}
                    <span className="font-semibold text-gray-700">
                      {prato.atualizadoPor || "—"}
                    </span>
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        {/* Rodapé */}
        <div className="p-4 bg-gray-50/50 border-t border-gray-100 flex items-center justify-end gap-3">
          <div>
            {!editando && !confirmarExclusao && (
              <button
                type="button"
                onClick={() => {
                  setErro("");
                  setConfirmarExclusao(true);
                }}
                className="text-xs font-semibold text-red-500 hover:text-red-700 transition-colors px-3 py-2 cursor-pointer"
              >
                Excluir prato
              </button>
            )}
          </div>

          <div className="ml-auto flex flex-wrap justify-end gap-3">
            {editando ? (
              <>
                <button
                  type="button"
                  onClick={cancelarEdicao}
                  disabled={salvando}
                  className="text-xs font-semibold text-gray-400 hover:text-gray-600 transition-colors px-3 py-2 cursor-pointer disabled:opacity-60"
                >
                  Cancelar edição
                </button>

                <button
                  type="button"
                  onClick={salvar}
                  disabled={salvando}
                  className="bg-[#5b9e31] hover:bg-[#4a8527] text-white text-xs font-semibold px-4 py-2 rounded-lg shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                >
                  {salvando
                    ? "Salvando..."
                    : "Salvar alterações"}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                >
                  Fechar
                </button>

                {!confirmarExclusao && (
                  <button
                    type="button"
                    onClick={() => {
                      setErro("");
                      setEditando(true);
                    }}
                    className="rounded-lg bg-[#5b9e31] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#4e8929]"
                  >
                    Editar prato
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}