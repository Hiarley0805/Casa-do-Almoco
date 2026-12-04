import type { UnidadeEstoque } from '../../../models/Unidade';
import { useState, useEffect } from 'react';
import type { ItemData } from '../../../preload/index.d';
import CadastroItemModal from '../components/CadastroItemModal';
import DetalhesItemModal from '../components/DetalhesItemModal';
import PesquisaEstoque from '../validators/pesquisaEstoque';

import AvisoFalhaLeitura from '../components/AvisoFalhaLeitura';
import { useLeituraIpc } from '../hooks/useLeituraIpc';
import { useAuth } from '../contexts/AuthContext';

const listarItens = () => window.api.listarItens();

export default function Estoque() {
  const { usuario } = useAuth();
  // --- ESTADOS DA TELA ---
  const [pesquisa, setPesquisa] = useState('');
  const [categoriaFiltro, setCategoriaFiltro] = useState('Todas as Categorias');
  
  // Itens vindos do banco SQLite via IPC
  const { valor: itens, aplicarValor: setItens, carregando, erro: erroLista, recarregar: carregarItens } =
    useLeituraIpc<ItemData[]>(listarItens, [], 'Não foi possível carregar o estoque.');
  const [isCadastroAberto, setIsCadastroAberto] = useState(false);
  const [itemSelecionado, setItemSelecionado] = useState<ItemData | null>(null);

  // --- LOGIC DE PAGINAÇÃO: ESTADOS ---
  const [paginaAtual, setPaginaAtual] = useState(1);
  const itensPorPagina = 5;

  // Reseta para a primeira página toda vez que o usuário digitar ou trocar de categoria
  useEffect(() => {
    setPaginaAtual(1);
  }, [pesquisa, categoriaFiltro]);

  // --- FILTRO TRATADO E TOTALMENTE SEGURO ---
  const itensFiltrados = PesquisaEstoque.filtrar(itens, pesquisa, categoriaFiltro);

  // --- CÁLCULOS DINÂMICOS DA PAGINAÇÃO ---
  const totalItens = itensFiltrados.length;
  const totalPaginas = Math.ceil(totalItens / itensPorPagina);
  
  const indiceUltimoItem = paginaAtual * itensPorPagina;
  const indicePrimeiroItem = indiceUltimoItem - itensPorPagina;
  
  // Array final fatiado que alimenta o .map da sua tabela
  const itensPaginados = itensFiltrados.slice(indicePrimeiroItem, indiceUltimoItem);

  const primeiroItemExibido = totalItens === 0 ? 0 : indicePrimeiroItem + 1;
  const ultimoItemExibido = Math.min(indiceUltimoItem, totalItens);

  // Após remover itens, evita ficar numa página que deixou de existir
  useEffect(() => {
    if (paginaAtual > 1 && paginaAtual > totalPaginas) {
      setPaginaAtual(Math.max(totalPaginas, 1));
    }
  }, [paginaAtual, totalPaginas]);

  // --- LOGIC DE CADASTRO COM PERSISTÊNCIA NO BANCO ---
  const handleCadastrarNovoItem = async (dadosNovoItem: {
    nome: string;
    preco: number;
    categoria: string;
    unidade: UnidadeEstoque;
    qtdAtual: number;
    qtdMinima: number;
  }): Promise<boolean> => {
    const criado = await window.api.criarItem(dadosNovoItem);
    setItens((atuais) => [criado, ...atuais.filter((item) => item.id !== criado.id)]);
    void carregarItens();
    return true;
  };

  // --- LOGIC DE ATUALIZAÇÃO DE QUANTIDADE NO BANCO ---
  const handleRegistrarEntrada = async (id: number, quantidade: number) => {
    try {
      if (!usuario) throw new Error('Entre novamente para movimentar o estoque.');
      const itemAtualizado = await window.api.registrarEntrada(id, quantidade, usuario.id);
      setItens((prev) => prev.map((item) => (item.id === id ? itemAtualizado : item)));
      setItemSelecionado(null);
    } catch (erro) {
      console.error('Erro ao registrar entrada:', erro);
      throw erro;
    }
  };

  const handleRegistrarSaida = async (id: number, quantidade: number) => {
    try {
      if (!usuario) throw new Error('Entre novamente para movimentar o estoque.');
      const itemAtualizado = await window.api.registrarSaida(id, quantidade, usuario.id);
      setItens((prev) => prev.map((item) => (item.id === id ? itemAtualizado : item)));
      setItemSelecionado(null);
    } catch (erro) {
      console.error('Erro ao registrar saída:', erro);
      throw erro;
    }
  };

  // --- LOGIC DE EDIÇÃO DE PREÇO NO BANCO ---
  const handleAtualizarPreco = async (id: number, novoPreco: number) => {
    try {
      const itemAtualizado = await window.api.atualizarPreco(id, novoPreco);
      setItens((prev) => prev.map((item) => (item.id === id ? itemAtualizado : item)));
      setItemSelecionado(itemAtualizado);
    } catch (erro) {
      console.error('Erro ao atualizar preço:', erro);
      throw erro;
    }
  };

  const handleAtualizarUnidade = async (id: number, unidade: UnidadeEstoque) => {
    const atualizado = await window.api.atualizarUnidade(id, unidade);
    setItens((atuais) => atuais.map((item) => item.id === id ? atualizado : item));
    setItemSelecionado(atualizado);
  };

  const handleRemoverItem = async (id: number) => {
    await window.api.removerItem(id);
    await carregarItens();
    setItemSelecionado(null);
  };


  if (carregando) return <p role="status" className="p-8 text-gray-600">Carregando estoque…</p>;

  return (
    <div className="p-8 w-full min-h-screen bg-gray-50 select-none relative overflow-y-auto">
      {erroLista && <AvisoFalhaLeitura mensagem={erroLista} onTentarNovamente={carregarItens} />}
      
      {/* TÍTULO DA TELA */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900 font-serif tracking-wide">Lista de estoque</h1>
      </div>

      {/* ESPAÇO VAZIO FÍSICO */}
      <div className="h-6 w-full block"></div>

      {/* BARRA DE FERRAMENTAS */}
      <div className="flex flex-col md:flex-row md:items-center gap-3 max-w-2xl">
        <div className="relative flex-1">
          <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-gray-400">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </span>
          <input
            type="text"
            placeholder="Buscar por nome"
            value={pesquisa}
            onChange={(e) => setPesquisa(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-1 focus:ring-[#5b9e31]"
          />
        </div>

        {/* SELECT ATUALIZADO E TOTALMENTE CORRESPONDENTE AO FILTRO */}
        <select
          value={categoriaFiltro}
          onChange={(e) => setCategoriaFiltro(e.target.value)}
          className="px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-600 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] cursor-pointer"
        >
          <option value="Todas as Categorias">Todas as Categorias</option>
          <option value="Bebidas">Bebidas</option>
          <option value="Carnes">Carnes</option>
          <option value="Vegetais">Vegetais</option>
          <option value="Alimentos Não Perecíveis">Alimentos Não Perecíveis</option>
        </select>
      </div>

      {/* ESPAÇO VAZIO FÍSICO */}
      <div className="h-8 w-full block"></div>

      {/* BOX DA TABELA BRANCA */}
      <div className="bg-white border border-gray-100 rounded-xl shadow-sm overflow-hidden">
        
        {/* CABEÇALHO DO BOX */}
        <div className="py-6 px-6 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-gray-700">Lista de itens no estoque</h2>
            <p className="text-[11px] text-gray-400 mt-1">Os resultados abaixo mostram os itens do estoque.</p>
          </div>
          
          <button 
            onClick={() => setIsCadastroAberto(true)}
            className="flex items-center justify-center gap-2 bg-[#5b9e31] hover:bg-[#4a8527] text-white px-4 py-2 rounded-lg text-xs font-semibold shadow-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="text-sm font-normal">+</span> Cadastrar Novo Item
          </button>
        </div>

        {/* TABELA DE PRODUTOS */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-100 text-[10px] font-bold text-gray-400 uppercase tracking-wider bg-gray-50/50 h-14">
                <th className="px-6">Nome</th>
                <th className="px-4">Preço por Unid.</th>
                <th className="px-4">Categoria</th>
                <th className="px-4">Quantidade Atual</th>
                <th className="px-4">Quantidade Mínima</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {itensPaginados.length > 0 ? (
                itensPaginados.map((item) => (
                  <tr 
                    key={item.id} 
                    onClick={() => setItemSelecionado(item)}
                    className="hover:bg-green-50/30 transition-colors text-xs font-medium text-gray-700 cursor-pointer h-[88px] align-middle"
                  >
                    <td className="px-6">
                      <div className="flex items-center gap-4">
                        {/* ICONES E CORES CONFIGURADOS POR CATEGORIA */}
                        <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-xl border flex-shrink-0 overflow-hidden ${
                          item.categoria === 'Bebidas' ? 'bg-blue-50 border-blue-200' :
                          item.categoria === 'Carnes' ? 'bg-red-50 border-red-200' :
                          item.categoria === 'Vegetais' ? 'bg-green-50 border-green-200' :
                          'bg-amber-50 border-amber-200'
                        }`}>
                          {item.categoria === 'Bebidas' ? '🥤' :
                           item.categoria === 'Carnes' ? '🥩' :
                           item.categoria === 'Vegetais' ? '🥦' :
                           '🌾'}
                        </div>
                        <span className="font-semibold text-gray-800 whitespace-nowrap">{item.nome}</span>
                      </div>
                    </td>
                    <td className="px-4 text-gray-600 whitespace-nowrap">
                      {item.preco.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                    </td>
                    <td className="px-4 text-gray-500 whitespace-nowrap">{item.categoria}</td>
                    <td className="px-4 whitespace-nowrap">
                      <span className={item.qtdAtual <= item.qtdMinima ? 'text-red-600 font-bold bg-red-50 px-2 py-1 rounded' : 'text-gray-700'}>
                        {item.qtdAtual} {item.unidade}
                      </span>
                    </td>
                    <td className="px-4 text-gray-400 whitespace-nowrap">
                      {item.qtdMinima} {item.unidade}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-sm text-gray-400">
                    Nenhum item encontrado no estoque.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINAÇÃO DINÂMICA INTEGRADA */}
        <div className="p-4 border-t border-gray-100 flex items-center justify-between text-xs text-gray-400 font-medium">
          <div>
            Mostrando {primeiroItemExibido}-{ultimoItemExibido} de {totalItens} itens
          </div>
          
          <div className="flex items-center gap-1">
            <button 
              onClick={() => setPaginaAtual((prev) => Math.max(prev - 1, 1))}
              disabled={paginaAtual === 1}
              className={`w-7 h-7 flex items-center justify-center rounded border border-gray-200 transition-colors ${
                paginaAtual === 1 ? 'opacity-50 cursor-not-allowed text-gray-300' : 'text-gray-500 hover:bg-gray-50 cursor-pointer'
              }`}
            >
              &lt;
            </button>

            {Array.from({ length: totalPaginas }, (_, index) => {
              const numeroPagina = index + 1;
              const isAtiva = paginaAtual === numeroPagina;
              return (
                <button
                  key={numeroPagina}
                  onClick={() => setPaginaAtual(numeroPagina)}
                  className={`w-7 h-7 flex items-center justify-center rounded font-semibold transition-colors cursor-pointer ${
                    isAtiva ? 'bg-[#5b9e31] text-white' : 'border border-gray-200 text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {numeroPagina}
                </button>
              );
            })}

            <button 
              onClick={() => setPaginaAtual((prev) => Math.min(prev + 1, totalPaginas))}
              disabled={paginaAtual === totalPaginas || totalPaginas <= 1}
              className={`w-7 h-7 flex items-center justify-center rounded border border-gray-200 transition-colors ${
                paginaAtual === totalPaginas || totalPaginas <= 1 ? 'opacity-50 cursor-not-allowed text-gray-300' : 'text-gray-500 hover:bg-gray-50 cursor-pointer'
              }`}
            >
              &gt;
            </button>
          </div>
        </div>

      </div>

      {/* MODAIS */}
      <CadastroItemModal 
        isOpen={isCadastroAberto}
        onClose={() => setIsCadastroAberto(false)}
        onSave={handleCadastrarNovoItem}
      />

      <DetalhesItemModal
        item={itemSelecionado}
        onClose={() => setItemSelecionado(null)}
        onEntrada={handleRegistrarEntrada}
        onSaida={handleRegistrarSaida}
        onAtualizarPreco={handleAtualizarPreco}
        onAtualizarUnidade={handleAtualizarUnidade}
        onRemover={handleRemoverItem}
      />

    </div>
  );
}
