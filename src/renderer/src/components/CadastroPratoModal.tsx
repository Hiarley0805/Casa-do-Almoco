import { useEffect, useState } from 'react';

export type UnidadeComponente = 'kg' | 'g' | 'L' | 'ml' | 'unid.';

export interface ComponentePrato {
  id: string;
  nome: string;
  quantidade: number;
  unidade: UnidadeComponente | '';
  preco: number;
}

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

const UNIDADES: UnidadeComponente[] = [
  'kg',
  'g',
  'L',
  'ml',
  'unid.',
];

const MENSAGEM_LIMITE_SUPERADO =
  'Valor dos itens supera o valor do prato, verifique se os valores estão corretos';

const parseNumero = (valor: string): number => {
  const normalizado = valor.trim().replace(/\s/g, '').replace(',', '.');
  return normalizado === '' ? NaN : Number(normalizado);
};

const arredondar2 = (valor: number): number =>
  Math.round(valor * 100) / 100;

const formatarDecimalPtBr = (valor: number): string =>
  arredondar2(valor).toFixed(2).replace('.', ',');

const subtotalComponente = (item: ComponentePrato): number => {
  const qtd = Number.isFinite(item.quantidade) ? item.quantidade : 0;
  const preco = Number.isFinite(item.preco) ? item.preco : 0;
  return arredondar2(qtd * preco);
};

const somarComponentes = (lista: ComponentePrato[]): number =>
  arredondar2(
    lista.reduce((total, item) => total + subtotalComponente(item), 0),
  );

const normalizar = (valor: string) =>
  valor.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');

const novoComponente = (): ComponentePrato => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
  nome: '',
  quantidade: 0,
  unidade: '',
  preco: 0,
});

export default function CadastroPratoModal({
  isOpen,
  usuarioId,
  onClose,
  onSave,
}: Props) {
  const [nome, setNome] = useState('');
  const [precoTexto, setPrecoTexto] = useState('');
  const [componentes, setComponentes] = useState<ComponentePrato[]>([]);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!erro) return;

    const timer = window.setTimeout(() => {
      setErro('');
    }, 5000);

    return () => window.clearTimeout(timer);
  }, [erro]);

  if (!isOpen) return null;

  const limpar = () => {
    setNome('');
    setPrecoTexto('');
    setComponentes([]);
    setErro('');
    setSalvando(false);
  };

  const fechar = () => {
    if (salvando) return;

    limpar();
    onClose();
  };

  const obterPrecoPratoAtual = (): number | null => {
    const precoNormalizado = precoTexto
      .trim()
      .replace(/\s/g, '')
      .replace(',', '.');

    if (!/^\d+(?:\.\d{1,2})?$/.test(precoNormalizado)) {
      return null;
    }

    const valor = Number(precoNormalizado);
    return Number.isFinite(valor) && valor > 0 ? arredondar2(valor) : null;
  };

  const adicionarComponente = () => {
    setErro('');

    const precoPrato = obterPrecoPratoAtual();
    if (precoPrato === null) {
      setErro(
        'Informe um preço válido para o prato antes de adicionar componentes.',
      );
      return;
    }

    const candidato = novoComponente();
    const somaComNovo = somarComponentes([...componentes, candidato]);

    if (somaComNovo > precoPrato) {
      setErro(MENSAGEM_LIMITE_SUPERADO);
      return;
    }

    setComponentes((items) => [...items, candidato]);
  };

  const atualizarComponente = (
    id: string,
    campo: 'nome' | 'quantidade' | 'unidade' | 'preco',
    valor: string,
  ) => {
    setErro('');

    setComponentes((atuais) => {
      const proximos = atuais.map((item) => {
        if (item.id !== id) return item;

        if (campo === 'nome') {
          return {
            ...item,
            nome: valor,
          };
        }

        if (campo === 'unidade') {
          return {
            ...item,
            unidade: valor as UnidadeComponente | '',
          };
        }

        const numero = parseNumero(valor);

        return {
          ...item,
          [campo]: Number.isFinite(numero) ? numero : 0,
        };
      });

      if (campo === 'quantidade' || campo === 'preco') {
        const precoPrato = obterPrecoPratoAtual();
        if (precoPrato !== null && somarComponentes(proximos) > precoPrato) {
          setErro(MENSAGEM_LIMITE_SUPERADO);
        }
      }

      return proximos;
    });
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

    if (componentes.length === 0) {
      setErro('Adicione pelo menos um componente ao prato.');
      return null;
    }

    if (componentes.some((item) => !item.nome.trim())) {
      setErro('Informe o nome de todos os componentes.');
      return null;
    }

    const nomes = componentes.map((item) =>
      normalizar(item.nome),
    );

    if (new Set(nomes).size !== nomes.length) {
      setErro('Não é permitido repetir componentes no mesmo prato.');
      return null;
    }

    if (
      componentes.some(
        (item) =>
          !Number.isFinite(item.quantidade) ||
          item.quantidade <= 0,
      )
    ) {
      setErro('A quantidade de cada componente deve ser maior que zero.');
      return null;
    }

    if (
      componentes.some(
        (item) =>
          !item.unidade ||
          !UNIDADES.includes(item.unidade as UnidadeComponente),
      )
    ) {
      setErro('Selecione a unidade de todos os componentes.');
      return null;
    }

    if (
      componentes.some(
        (item) =>
          !Number.isFinite(item.preco) ||
          item.preco <= 0,
      )
    ) {
      setErro('O preço de cada componente deve ser maior que zero.');
      return null;
    }

    if (somarComponentes(componentes) > arredondar2(preco)) {
      setErro(MENSAGEM_LIMITE_SUPERADO);
      return null;
    }

    setErro('');

    return {
      nome: nomeLimpo,
      preco,
      componentes: componentes.map((item) => ({
        ...item,
        nome: item.nome.trim().replace(/\s+/g, ' '),
        unidade: item.unidade as UnidadeComponente,
      })),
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
          'Não foi possível cadastrar. Verifique se já existe um prato com esse nome.',
        );
        return;
      }

      limpar();
      onClose();
    } catch (e) {
      console.error('Erro ao cadastrar prato:', e);

      setErro(
        e instanceof Error && e.message
          ? e.message
          : 'Ocorreu um erro ao salvar o prato. Tente novamente.',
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
        className="bg-white w-[620px] max-w-[calc(100vw-2rem)] rounded-xl shadow-2xl flex flex-col overflow-hidden h-[80vh] max-h-[85vh] animate-fadeIn"
      >
        <form
          onSubmit={salvar}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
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
                Preencha os dados do prato e adicione seus componentes.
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

          {/* CONTEÚDO COM ROLAGEM */}
          <div className="p-4 flex-1 min-h-0 overflow-y-auto space-y-4">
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
                  className="mt-1 w-full px-3 py-2 bg-gray-50/50 border border-gray-200 rounded-lg text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all"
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
                  onChange={(event) => {
                    setPrecoTexto(event.target.value);
                    setErro('');
                  }}
                  onBlur={() => {
                    const numero = parseNumero(precoTexto);

                    if (Number.isFinite(numero)) {
                      setPrecoTexto(formatarDecimalPtBr(numero));
                    }
                  }}
                  placeholder="0,00"
                  className="mt-1 w-full px-3 py-2 bg-gray-50/50 border border-gray-200 rounded-lg text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all"
                />
              </label>
            </div>

            {/* COMPONENTES */}
            <section>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-bold text-gray-700">
                    Componentes do prato *
                  </h3>

                  <p className="mt-1 text-[11px] text-gray-400">
                    Nome, quantidade, unidade e preço de cada item.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={adicionarComponente}
                  className="cursor-pointer whitespace-nowrap rounded-lg border border-[#5b9e31]/30 bg-white px-3 py-2 text-xs font-semibold text-[#4a8527] hover:bg-green-50"
                >
                  + Adicionar componente
                </button>
              </div>

              {componentes.length === 0 ? (
                <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50 py-8 text-center text-[10px] text-gray-400">
                  Nenhum componente adicionado.
                </div>
              ) : (
                <div className="space-y-3">
                  {componentes.map((item, index) => (
                    <div
                      key={item.id}
                      className="grid gap-3 rounded-lg border border-gray-200 bg-gray-50/50 p-3 md:grid-cols-[minmax(120px,1.5fr)_minmax(70px,.7fr)_80px_minmax(90px,.8fr)_auto]"
                    >
                      {/* NOME */}
                      <label className="text-[10px] font-semibold text-gray-500">
                        Componente {index + 1}

                        <input
                          value={item.nome}
                          onChange={(event) =>
                            atualizarComponente(
                              item.id,
                              'nome',
                              event.target.value,
                            )
                          }
                          placeholder="Nome do item"
                          className="mt-1.5 w-full px-2.5 py-2 bg-gray-50/50 border border-gray-200 rounded-lg text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all"
                        />
                      </label>

                      {/* QUANTIDADE */}
                      <label className="text-[10px] font-semibold text-gray-500">
                        Quantidade

                        <input
                          inputMode="decimal"
                          value={item.quantidade || ''}
                          onChange={(event) =>
                            atualizarComponente(
                              item.id,
                              'quantidade',
                              event.target.value,
                            )
                          }
                          placeholder="0"
                          className="mt-1.5 w-full px-2.5 py-2 bg-gray-50/50 border border-gray-200 rounded-lg text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all"
                        />
                      </label>

                      {/* UNIDADE */}
                      <label className="text-[10px] font-semibold text-gray-500">
                        Unidade *

                        <select
                          required
                          value={item.unidade}
                          onChange={(event) =>
                            atualizarComponente(
                              item.id,
                              'unidade',
                              event.target.value,
                            )
                          }
                          className="mt-1.5 w-full rounded-md border border-gray-200 bg-white px-2 py-2 text-xs font-normal text-gray-800 outline-none focus:ring-1 focus:ring-[#5b9e31]"
                        >
                          <option value="" disabled>
                            Selecione
                          </option>
                          {UNIDADES.map((unidade) => (
                            <option key={unidade} value={unidade}>
                              {unidade}
                            </option>
                          ))}
                        </select>
                      </label>

                      {/* PREÇO */}
                      <label className="text-[10px] font-semibold text-gray-500">
                        Preço (R$)

                        <input
                          inputMode="decimal"
                          value={item.preco || ''}
                          onChange={(event) =>
                            atualizarComponente(
                              item.id,
                              'preco',
                              event.target.value,
                            )
                          }
                          placeholder="0,00"
                          className="mt-1.5 w-full px-2.5 py-2 bg-gray-50/50 border border-gray-200 rounded-lg text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all"
                        />
                      </label>

                      {/* REMOVER */}
                      <button
                        type="button"
                        onClick={() => {
                          setErro('');
                          setComponentes((items) =>
                            items.filter(
                              (componente) =>
                                componente.id !== item.id,
                            ),
                          );
                        }}
                        aria-label={`Remover componente ${index + 1}`}
                        className="cursor-pointer self-end rounded-md px-2 py-2 text-xs font-semibold text-red-500 hover:bg-red-50"
                      >
                        Remover
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* RODAPÉ FIXO */}
          <div className="sticky bottom-0 z-10 shrink-0 p-4 bg-gray-50 border-t border-gray-100 flex items-center justify-end gap-3">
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