import { useState, useEffect, type FormEvent } from 'react';

// Tipagem de usuário atualizada com foco em credenciais de acesso
export interface UsuarioData {
  id: number;
  email: string;
  senha: string;
}

interface DetalhesUsuarioModalProps {
  usuario: UsuarioData | null;
  onClose: () => void;
  onAtualizarCredenciais: (id: number, dadosAtualizados: { email: string; senha: string }) => Promise<void>;
}

export default function DetalhesUsuarioModal({ 
  usuario, 
  onClose, 
  onAtualizarCredenciais 
}: DetalhesUsuarioModalProps) {
  // --- ESTADOS LOCAIS ---
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState(false);

  // Sincroniza os inputs com os dados do usuário focado toda vez que o modal abre
  useEffect(() => {
    if (usuario) {
      setEmail(usuario.email);
      setSenha(usuario.senha);
    }
    setErro('');
    setSucesso(false);
  }, [usuario]);

  // Se nenhum usuário estiver focado, o componente não renderiza nada na tela
  if (!usuario) return null;

  // --- SUBMISSÃO E ATUALIZAÇÃO ---
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErro('');
    setSucesso(false);

    const emailLimpo = email.trim();
    const senhaLimpa = senha.trim();

    // Validação 1: Bloqueio de campos vazios
    if (!emailLimpo || !senhaLimpa) {
      setErro('OS CAMPOS DE E-MAIL E SENHA NÃO PODEM FICAR VAZIOS.');
      return;
    }

    // Validação 2: Tamanho mínimo de senha seguro
    if (senhaLimpa.length < 4) {
      setErro('REJEITADO: A SENHA DEVE CONTER NO MÍNIMO 4 CARACTERES.');
      return;
    }

    // Validação 3: Evita requisições ao banco caso nada tenha sido modificado
    if (emailLimpo === usuario.email && senhaLimpa === usuario.senha) {
      setErro('REJEITADO: NENHUM DADO FOI ALTERADO.');
      return;
    }

    try {
      // Dispara a alteração para o componente pai salvar via IPC no SQLite
      await onAtualizarCredenciais(usuario.id, { email: emailLimpo, senha: senhaLimpa });
      setSucesso(true);
      
      // Fecha o modal suavemente após exibir o feedback positivo
      setTimeout(() => {
        onClose();
      }, 800);
    } catch (err) {
      let mensagem = err instanceof Error ? err.message : 'Erro ao atualizar credenciais.';
      const match = mensagem.match(/Error: (.+)\$/);
      if (match) mensagem = match[1];
      setErro(mensagem.toUpperCase());
    }
  };

  return (
    // Fundo escurecido e desfocado com bloqueio de seleção nativa desktop (Padrão do Projeto)
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs select-none">
      
      {/* Caixa Central do Modal */}
      <div className="bg-white w-[420px] rounded-xl shadow-2xl flex flex-col overflow-hidden max-h-[90vh] animate-fadeIn">
        
        {/* Cabeçalho do Modal */}
        <div className="p-5 flex items-center justify-between border-b border-gray-100">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-gray-400">Credenciais de Acesso</span>
            <span className="bg-green-100 text-green-700 text-[10px] font-bold px-2 py-0.5 rounded-full">
              Ativo
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-5 h-5 flex items-center justify-center rounded-full border border-gray-300 text-gray-400 hover:text-gray-600 text-xs font-semibold cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Corpo do Formulário Modificável */}
        <form onSubmit={handleSubmit} className="p-5 flex-1 overflow-y-auto space-y-4">
          
          {/* Informação Estática de Cabeçalho do Usuário */}
          <div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded uppercase bg-blue-50 text-blue-600 tracking-wider">
              Funcionário
            </span>
            <h2 className="text-base font-bold text-gray-400 mt-1 truncate">{usuario.email}</h2>
          </div>

          {/* Painel Interno de Edição de Dados */}
          <div className="border border-gray-200 rounded-xl p-4 bg-white space-y-4">
            <div className="flex items-center gap-2 border-b border-gray-50 pb-2">
              <span className="text-xs font-bold text-gray-700">⚙️ Alterar Informações</span>
            </div>

            {/* Input: Alterar E-mail */}
            <div className="space-y-1">
              <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wide">
                E-mail de Acesso
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50/50 border border-gray-200 rounded-lg text-xs text-gray-700 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all"
                required
              />
            </div>

            {/* Input: Alterar Senha */}
            <div className="space-y-1">
              <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wide">
                Senha de Acesso
              </label>
              <input
                type="text" // 'text' para que o dono possa visualizar e conferir a senha atual do colaborador
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50/50 border border-gray-200 rounded-lg text-xs text-gray-700 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all"
                required
              />
            </div>
          </div>

          {/* Alerta Operacional Reativo */}
          <div className="bg-orange-50 border border-orange-200 rounded-lg p-3 text-orange-700 text-[10px] font-bold uppercase tracking-wider">
            QUALQUER ALTERAÇÃO REALIZADA ENTRARÁ EM VIGOR NO PRÓXIMO LOGIN DO USUÁRIO.
          </div>

          {/* Caixa de Erro Dinâmica */}
          {erro && (
            <div className="flex items-center justify-between bg-red-50 border border-red-200 rounded-lg p-3 text-red-600 text-[10px] font-bold uppercase tracking-wider animate-shake">
              <span>{erro}</span>
              <span className="text-xs">⚠️</span>
            </div>
          )}

          {/* Caixa de Sucesso Dinâmica */}
          {sucesso && (
            <div className="flex items-center justify-between bg-green-50 border border-green-200 rounded-lg p-3 text-green-600 text-[10px] font-bold uppercase tracking-wider">
              <span>CREDENCIAIS ATUALIZADAS COM SUCESSO!</span>
              <span className="text-xs">✓</span>
            </div>
          )}
        </form>

        {/* Rodapé de Ações do Modal */}
        <div className="p-4 bg-gray-50/50 border-t border-gray-100 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold text-gray-400 hover:text-gray-600 transition-colors px-3 py-2 cursor-pointer"
          >
            Fechar
          </button>
          
          <button
            type="submit"
            onClick={handleSubmit}
            className="bg-[#5b9e31] hover:bg-[#4a8527] text-white px-4 py-2 rounded-lg text-xs font-semibold shadow-sm transition-colors cursor-pointer"
          >
            Salvar Alterações
          </button>
        </div>

      </div>
    </div>
  );
}
