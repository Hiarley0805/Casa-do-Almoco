import { useState, useEffect, useCallback } from 'react';
import CadastroUsuarioModal, { NovoUsuarioPayload } from '../components/CadastroUsuarioModal';
import DetalhesUsuarioModal from '../components/DetalhesUsuarioModal';
import { validarDuplicidade } from '../validator/validacaoUsuario';

// Interface unificada e segura para evitar conflitos de propriedades na tabela e nos modais
export interface UsuarioData {
  id: number;
  nome: string;
  perfil: 'Dono' | 'Funcionário';
  email?: string;
  senha?: string;
}

export default function Usuarios() {
  // --- ESTADOS DA TELA ---
  const [pesquisa, setPesquisa] = useState('');
  const [perfilFiltro, setPerfilFiltro] = useState('Todos os perfis');
  const [usuarios, setUsuarios] = useState<UsuarioData[]>([]);
  
  // Estados reativos para controle de abertura e foco dos Modais
  const [isCadastroAberto, setIsCadastroAberto] = useState(false);
  const [usuarioSelecionado, setUsuarioSelecionado] = useState<UsuarioData | null>(null);

  // Carrega a listagem do banco via IPC ou Fallback Local flexível para os testes
  const carregarUsuarios = useCallback(async () => {
    try {
      if (window.api?.listarUsuarios) {
        const dados = await window.api.listarUsuarios();
        setUsuarios(dados);
      } else {
        // Mock inicial contendo a lista completa de propriedades para evitar erros de renderização
        setUsuarios([
          { id: 1, nome: 'Maria Silva', perfil: 'Dono', email: 'maria@empresa.com', senha: '123' },
          { id: 2, nome: 'João Alves', perfil: 'Funcionário', email: 'joao@empresa.com', senha: '456' }
        ]);
      }
    } catch (err) {
      console.error('Erro ao carregar usuários:', err);
    }
  }, []);

  useEffect(() => {
    carregarUsuarios();
  }, [carregarUsuarios]);

  // --- LÓGICA DE PERSISTÊNCIA TOTALMENTE DESTRANCADA PARA TESTES ---
  const handleCadastrarUsuario = async (dadosNovoUsuario: NovoUsuarioPayload): Promise<boolean> => {
      
  const verificacao = validarDuplicidade(usuarios, {
    nome: dadosNovoUsuario.nome,
    email: (dadosNovoUsuario as { email?: string }).email
  });
  if (verificacao.duplicado) {
    window.alert(verificacao.mensagem);
    return false; // o modal permanece aberto para o usuário corrigir
  }
    
  try {
      if (window.api?.criarUsuario) {
        await window.api.criarUsuario(dadosNovoUsuario);
        await carregarUsuarios();
        return true;
      } else {
        // Fallback local destrancado: Adiciona diretamente no estado sem travar ou acusar falsos duplicados
        const novo: UsuarioData = { 
          id: Date.now(), 
          nome: dadosNovoUsuario.nome,
          perfil: dadosNovoUsuario.perfil,
          email: dadosNovoUsuario.nome.toLowerCase().replace(/\s+/g, '') + '@empresa.com', // fallback de email inferido
          senha: dadosNovoUsuario.senha
        };
        
        setUsuarios((usuariosAtuais) => [novo, ...usuariosAtuais]);
        return true;
      }
    } catch (erro) {
      console.error('Erro ao cadastrar novo usuário:', erro);
      return false;
    }
  };

  const handleAtualizarCredenciais = async (
    id: number, 
    dadosAtualizados: { email: string; senha: string }
  ): Promise<void> => {
    try {
      if (window.api?.atualizarCredenciaisUsuario) {
        await window.api.atualizarCredenciaisUsuario(id, dadosAtualizados);
        await carregarUsuarios();
      } else {
        // Fallback local reativo para refletir alterações instantaneamente nos testes de tela
        setUsuarios((prev) =>
          prev.map((u) => (u.id === id ? { ...u, email: dadosAtualizados.email, senha: dadosAtualizados.senha } : u))
        );
      }
    } catch (erro) {
      console.error('Erro ao alterar credenciais:', erro);
      throw erro;
    }
  };
  // --- LÓGICA DE PAGINAÇÃO ---
  const [paginaAtual, setPaginaAtual] = useState(1);
  const itensPorPagina = 5;

  // Reseta para a página 1 sempre que houver alteração nos filtros
  useEffect(() => {
    setPaginaAtual(1);
  }, [pesquisa, perfilFiltro]);

  // --- FILTRAGEM TRATADA E SEGURA POR NOME E PERFIL ---
  const usuariosFiltrados = usuarios.filter((usuario) => {
    const nomeUsuario = usuario.nome || '';
    const bateuPesquisa = nomeUsuario.toLowerCase().includes(pesquisa.toLowerCase());
    
    const filtroNormalizado = perfilFiltro.trim().toLowerCase();
    const perfilUsuarioNormalizado = usuario.perfil ? usuario.perfil.trim().toLowerCase() : '';

    const bateuPerfil = 
      filtroNormalizado === 'todos os perfis' || 
      perfilUsuarioNormalizado === filtroNormalizado;

    return bateuPesquisa && bateuPerfil;
  });

  // --- CÁLCULOS DINÂMICOS DA PAGINAÇÃO ---
  const totalItens = usuariosFiltrados.length;
  const totalPaginas = Math.ceil(totalItens / itensPorPagina);
  const indiceUltimoItem = paginaAtual * itensPorPagina;
  const indicePrimeiroItem = indiceUltimoItem - itensPorPagina;
  const usuariosPaginados = usuariosFiltrados.slice(indicePrimeiroItem, indiceUltimoItem);
  const primeiroItemExibido = totalItens === 0 ? 0 : indicePrimeiroItem + 1;
  const ultimoItemExibido = Math.min(indiceUltimoItem, totalItens);

  return (
    <div className="p-8 w-full min-h-screen bg-gray-50 select-none relative overflow-y-auto">
      
      {/* TÍTULO DA TELA (Isolado no topo para não haver corte) */}
      <div className="mb-4">
        <h1 className="text-3xl font-bold text-gray-900 font-serif tracking-wide">Lista de usuários</h1>
      </div>

      {/* ESPAÇO VAZIO FÍSICO ENTRE O TÍTULO E A BUSCA */}
      <div className="h-6 w-full block"></div>

      {/* BARRA DE FERRAMENTAS (Abaixo do título conforme o protótipo corrigido) */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 max-w-2xl mb-6">
        {/* Input de Busca */}
        <div className="relative flex-1">
          <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-gray-400">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </span>
          <input
            type="text"
            placeholder="Buscar por Nome ou Categoria"
            value={pesquisa}
            onChange={(e) => setPesquisa(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-1 focus:ring-[#5b9e31]"
          />
        </div>

        {/* Select de Filtro por Perfil */}
        <select
          value={perfilFiltro}
          onChange={(e) => setPerfilFiltro(e.target.value)}
          className="px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-600 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] cursor-pointer"
        >
          <option value="Todos os perfis">Todos os perfis</option>
          <option value="Dono">Dono</option>
          <option value="Funcionário">Funcionário</option>
        </select>

        {/* Botão Novo Usuário */}
        <button 
          onClick={() => setIsCadastroAberto(true)}
          className="flex items-center justify-center gap-2 bg-[#5b9e31] hover:bg-[#4a8527] text-white px-4 py-2 rounded-lg text-xs font-semibold shadow-sm transition-colors cursor-pointer whitespace-nowrap"
        >
          <span className="text-sm font-normal">+</span> Novo usuário
        </button>
      </div>

      {/* ESPAÇO VAZIO FÍSICO ENTRE O TÍTULO E A BUSCA */}
      <div className="h-6 w-full block"></div>

      {/* BOX DA TABELA BRANCA */}
      <div className="bg-white border border-gray-100 rounded-xl shadow-sm overflow-hidden flex flex-col justify-between min-h-[400px]">
        
        {/* TABELA DE USUÁRIOS (Fiel à imagem: Nome e Perfil) */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-100 text-[10px] font-bold text-gray-400 uppercase tracking-wider bg-gray-50/50 h-14">
                <th className="px-6 w-1/2">Nome do Usuário</th>
                <th className="px-6 w-1/2">Perfil</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {usuariosPaginados.length > 0 ? (
                usuariosPaginados.map((usuario) => (
                  <tr 
                    key={usuario.id} 
                    onClick={() => setUsuarioSelecionado(usuario)}
                    className="hover:bg-gray-50/80 transition-colors cursor-pointer h-14 text-xs text-gray-700 font-medium"
                  >
                    <td className="px-6 font-semibold text-gray-900">{usuario.nome}</td>
                    <td className="px-6 text-gray-500">{usuario.perfil}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={2} className="px-6 py-10 text-center text-sm text-gray-400">
                    Nenhum usuário encontrado para os filtros aplicados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* RODAPÉ DA TABELA (Controles e Informações de Paginação) */}
        <div className="py-4 px-6 border-t border-gray-100 flex items-center justify-between bg-white mt-auto">
          <span className="text-[11px] text-gray-400">
            Mostrando {primeiroItemExibido}-{ultimoItemExibido} de {totalItens} usuários
          </span>

          {/* CONTROLES DE PAGINAÇÃO */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => setPaginaAtual((prev) => Math.max(prev - 1, 1))}
              disabled={paginaAtual === 1}
              className="w-7 h-7 flex items-center justify-center rounded-lg border border-gray-200 text-gray-500 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:hover:bg-white transition-colors cursor-pointer disabled:cursor-not-allowed text-xs"
            >
              ‹
            </button>
            
            {Array.from({ length: totalPaginas }, (_, i) => i + 1).map((pagina) => (
              <button
                key={pagina}
                onClick={() => setPaginaAtual(pagina)}
                className={`w-7 h-7 flex items-center justify-center rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  paginaAtual === pagina
                    ? 'bg-[#5b9e31] text-white'
                    : 'border border-gray-200 text-gray-600 bg-white hover:bg-gray-50'
                }`}
              >
                {pagina}
              </button>
            ))}

            <button
              onClick={() => setPaginaAtual((prev) => Math.min(prev + 1, totalPaginas))}
              disabled={paginaAtual === totalPaginas || totalPaginas === 0}
              className="w-7 h-7 flex items-center justify-center rounded-lg border border-gray-200 text-gray-500 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:hover:bg-white transition-colors cursor-pointer disabled:cursor-not-allowed text-xs"
            >
              ›
            </button>
          </div>
        </div>

      </div>

      {/* --- INJEÇÃO DOS MODAIS CONECTADOS --- */}
      <CadastroUsuarioModal
        isOpen={isCadastroAberto}
        onClose={() => setIsCadastroAberto(false)}
        onSave={handleCadastrarUsuario}
      />

      {/* Como o Modal 2 espera o formato 'onAtualizarCredenciais', repassamos a nossa função unificada */}
      <DetalhesUsuarioModal
        usuario={usuarioSelecionado}
        onClose={() => setUsuarioSelecionado(null)}
        onAtualizarCredenciais={handleAtualizarCredenciais}
      />

    </div>
  );
}
