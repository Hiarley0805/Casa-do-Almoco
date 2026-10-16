import { useState, type FormEvent } from 'react';

// Tipagem baseada no seu payload original acrescida da propriedade obrigatória de senha
export interface NovoUsuarioPayload {
  nome: string;
  email: string;
  perfil: 'Dono' | 'Funcionário';
  senha: string;
}

interface CadastroUsuarioModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (dados: NovoUsuarioPayload) => Promise<boolean> | boolean;
  isPrimeiroAcesso?: boolean;
}

export default function CadastroUsuarioModal({
  isOpen,
  onClose,
  onSave,
  isPrimeiroAcesso = false
}: CadastroUsuarioModalProps) {
  // --- ESTADOS DO FORMULÁRIO ---
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [perfil, setPerfil] = useState<'Dono' | 'Funcionário'>('Funcionário'); 
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');

  // Se a prop 'isOpen' for falsa, o modal não renderiza nada na árvore do React
  if (!isOpen) return null;

  // --- SUBMISSÃO E VALIDAÇÕES DE NEGÓCIO ---
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErro('');

    const nomeLimpo = nome.trim();
    const emailLimpo = email.trim().toLowerCase();
    const senhaLimpa = senha.trim();

    if (!nomeLimpo || !emailLimpo || !senhaLimpa) {
      setErro('OS CAMPOS NOME, EMAIL E SENHA SÃO OBRIGATÓRIOS');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLimpo)) {
      setErro('REJEITADO: INSIRA UM EMAIL VÁLIDO');
      return;
    }

    // Validação 2: Tamanho mínimo de senha seguro para o sistema
    if (senhaLimpa.length < 4) {
      setErro('REJEITADO: A SENHA DEVE CONTER NO MÍNIMO 4 CARACTERES');
      return;
    }

    // Estrutura o payload correspondente unindo os campos anteriores com a nova senha
    const dadosNovoUsuario: NovoUsuarioPayload = {
      nome: nomeLimpo,
      email: emailLimpo,
      perfil: isPrimeiroAcesso ? 'Dono' : perfil,
      senha: senhaLimpa
    };

    // Dispara a validação no componente pai (verificação de duplicidade no SQLite/Estado)
    const sucesso = await onSave(dadosNovoUsuario);

    // Se houver duplicidade ou erro na persistência, o modal barra e exibe o alerta
    if (!sucesso) {
      setErro('USUÁRIO JÁ EXISTENTE! IMPEDIDA DUPLICIDADE. POR FAVOR, INSIRA OUTRO NOME.');
      return;
    }

    // Caso tudo corra bem, reseta os estados locais e fecha a janela de forma limpa
    handleCloseLimpo();
  };

  // Garante que o formulário estará completamente resetado ao fechar
  const handleCloseLimpo = () => {
    setNome('');
    setEmail('');
    setPerfil('Funcionário');
    setSenha('');
    setErro('');
    onClose();
  };

  return (
    // Fundo escurecido (Backdrop Blur) ideal para focar a atenção em fluxos desktop (Electron)
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs select-none">
      
      {/* Container Central do Modal */}
      <div className="bg-white w-[420px] rounded-xl shadow-2xl flex flex-col overflow-hidden max-h-[90vh] animate-fadeIn">
        
        {/* Cabeçalho do Modal */}
        <div className="p-5 flex items-center justify-between border-b border-gray-100">
          <h2 className="text-sm font-bold text-gray-800">
            {isPrimeiroAcesso ? 'Primeiro acesso — criar Dono' : 'Cadastrar Usuário'}
          </h2>
          {/* Botão de fechar '✕' */}
          <button
            type="button"
            onClick={handleCloseLimpo}
            className="w-5 h-5 flex items-center justify-center rounded-full border border-gray-300 text-gray-400 hover:text-gray-600 hover:border-gray-400 transition-colors text-xs font-semibold cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Corpo do Formulário */}
        <form onSubmit={handleSubmit} className="p-5 flex-1 overflow-y-auto space-y-4">
          
          {/* Input: Nome do Usuário */}
          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wide">
              Nome do usuário
            </label>
            <input
              type="text"
              placeholder="Ex: Carlos Eduardo Lima"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50/50 border border-gray-200 rounded-lg text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all"
              required
            />
          </div>

          {/* Input: Email do Usuário */}
          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wide">
              Email de acesso
            </label>
            <input
              type="email"
              placeholder="Ex: carlos@casadoalmoco.com.br"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50/50 border border-gray-200 rounded-lg text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all"
              required
            />
          </div>

          {/* Select: Perfil / Nível de Acesso */}
        {!isPrimeiroAcesso && (
          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wide">
              Perfil
            </label>
            <select
              value={perfil}
              onChange={(e) => setPerfil(e.target.value as 'Dono' | 'Funcionário')}
              className="w-full px-3 py-2 bg-gray-50/50 border border-gray-200 rounded-lg text-xs text-gray-600 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all cursor-pointer"
            >
              <option value="Funcionário">Funcionário</option>
              <option value="Dono">Dono</option>
            </select>
          </div>
        )}

          {/* NOVO Input: Senha do Usuário */}
          <div className="space-y-1">
            <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wide">
              Senha de acesso
            </label>
            <input
              type="password"
              placeholder="Digite a senha inicial"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50/50 border border-gray-200 rounded-lg text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all"
              required
            />
          </div>

          {/* Alerta de Erro Dinâmico */}
          {erro && (
            <div className="mt-4 flex items-center justify-between bg-red-50 border border-red-200 rounded-lg p-3 text-red-600 text-[10px] font-bold uppercase tracking-wider animate-shake">
              <span>{erro}</span>
              <span className="text-xs">⚠️</span>
            </div>
          )}
        </form>

        {/* Rodapé de Ações */}
        <div className="p-4 bg-gray-50/50 border-t border-gray-100 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={handleCloseLimpo}
            className="text-xs font-semibold text-gray-400 hover:text-gray-600 transition-colors px-3 py-2 cursor-pointer"
          >
            Cancelar
          </button>
          
          <button
            type="submit"
            onClick={handleSubmit}
            className="bg-[#5b9e31] hover:bg-[#4a8527] text-white px-4 py-2 rounded-lg text-xs font-semibold shadow-sm transition-colors cursor-pointer"
          >
            Confirmar Cadastro
          </button>
        </div>

      </div>
    </div>
  );
}
