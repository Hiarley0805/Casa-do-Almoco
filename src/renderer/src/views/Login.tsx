import { useState, type FormEvent } from 'react';
import type { UsuarioData } from '../../../preload/index.d';

// Importação da imagem de fundo conforme sua especificação de pasta e nome
import fotoRestaurante from '../assets/foto-restaurante.png';
import CadastroUsuarioModal from '../components/CadastroUsuarioModal';
import AvisoFalhaLeitura from '../components/AvisoFalhaLeitura';
import { useLeituraIpc } from '../hooks/useLeituraIpc';

const verificarPrimeiroAcesso = () => window.api.precisaPrimeiroAcesso();

interface LoginProps {
  onLoginSucesso: (usuario: UsuarioData) => void;
}

export default function Login({ onLoginSucesso }: LoginProps) {
  // --- VARIÁVEIS DE ESTADO (CREDENCIAIS E AUXILIARES) ---
  const [email, setEmail] = useState(() => localStorage.getItem('casa-do-almoco:email') ?? '');
  const [senha, setSenha] = useState('');
  const [verSenha, setVerSenha] = useState(false);
  const [lembrarMim, setLembrarMim] = useState(
    () => localStorage.getItem('casa-do-almoco:email') !== null
  );
  const [erro, setErro] = useState('');
  const [isPrimeiroAcessoAberto, setIsPrimeiroAcessoAberto] = useState(false);
  const {
    valor: precisaPrimeiroAcesso, aplicarValor: setPrecisaPrimeiroAcesso,
    erro: erroPrimeiroAcesso, recarregar: recarregarPrimeiroAcesso
  } = useLeituraIpc(verificarPrimeiroAcesso, false, 'Não foi possível verificar o primeiro acesso.');
  const [entrando, setEntrando] = useState(false);

  // --- COMPORTAMENTO DO BOTÃO ENTRAR ---
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (entrando) return;
    setErro('');

    if (!email.trim() || !senha.trim()) {
      setErro('PREENCHA E-MAIL E SENHA.');
      return;
    }

    setEntrando(true);
    try {
      const usuario = await window.api.autenticarUsuario(email.trim(), senha.trim());

      if (lembrarMim) {
        localStorage.setItem('casa-do-almoco:email', email.trim());
      } else {
        localStorage.removeItem('casa-do-almoco:email');
      }

      onLoginSucesso(usuario);
    } catch (err) { 
      const mensagem = err instanceof Error ? err.message : 'Erro ao autenticar.';
      const match = mensagem.match(/Error: (.+)$/);
      setErro((match ? match[1] : mensagem).toUpperCase());
    } finally {
      setEntrando(false);
    }
  };

  const handlePrimeiroAcessoSalvo = async (dados: { nome: string; email: string; senha: string }): Promise<string | null> => {
    try {
      await window.api.criarPrimeiroUsuario(dados);
      setPrecisaPrimeiroAcesso(false);
      setEmail(dados.email);
      return null;
    } catch (err) {
      const texto = err instanceof Error ? err.message : '';
      const match = texto.match(/Error: (.+)$/);
      return match ? match[1] : 'Erro ao criar usuário.';
    }
  };
  return (
    // "fixed inset-0 w-screen h-screen" garante o preenchimento absoluto eliminando qualquer borda ou gap do app
    <div className="fixed inset-0 w-screen h-screen bg-gray-50 select-none overflow-hidden font-sans flex m-0 p-0">
      
      {/* ================= COLUNA ESQUERDA (BANNER INSTITUCIONAL) ================= */}
      <div className="flex w-[42%] relative bg-gray-950 p-8 flex-col justify-between overflow-hidden border-r border-gray-100 h-full">
        
        {/* Imagem de Fundo em Assets configurada com opacidade suave de ambiente */}
        <img 
          src={fotoRestaurante} 
          alt="Ambiente Casa do Almoço" 
          className="absolute inset-0 w-full h-full object-cover opacity-45 pointer-events-none"
        />
        
        {/* NOVA LOGO APLICADA NA COLUNA DA ESQUERDA */}
        <div className="relative z-10 flex items-center gap-3">
          {/* QUADRADO DA LOGO COM GARFO E FACA */}
          <div className="w-10 h-10 bg-[#5b9e31] rounded-xl flex items-center justify-center text-white shadow-xs shrink-0">
            <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
              <path d="M7 2v5c0 .93.64 1.71 1.5 1.93V21a1 1 0 102 0V8.93c.86-.22 1.5-1 1.5-1.93V2h-1v4h-1V2h-1v4h-1V2H7z" />
              <path d="M15.5 2c-1.66 0-3 2.1-3 4.71v6.79a1 1 0 001 1h1.5V21a1 1 0 102 0V3C17 2.45 16.33 2 15.5 2z" />
            </svg>
          </div>

          {/* TEXTO DA LOGO AJUSTADO */}
          <div className="flex flex-col justify-center select-none">
            <h1 className="text-[20px] text-white font-bold font-logo leading-none tracking-tight antialiased">
              Casa do Almoço
            </h1>
            <span className="text-[8px] font-bold text-gray-300 tracking-[0.22em] uppercase block mt-1.5 leading-none">
              Gestor Operacional
            </span>
          </div>
        </div>

        {/* "my-auto" força o container da frase a ficar exatamente centralizado no meio vertical da foto */}
        <div className="relative z-10 bg-black/15 border border-white/10 backdrop-blur-md p-6 rounded-2xl max-w-sm shadow-xl my-auto">
          <p className="text-white font-serif text-lg lg:text-[22px] font-bold leading-snug tracking-wide">
            "A nossa dedicação diária e a organização constante são os pilares que sustentam o nosso sucesso." 
          </p>
          
          {/* Assinatura e Perfil do Fundador */}
          <div className="flex items-center gap-3 mt-4">
            <div className="w-8 h-8 rounded-full bg-gray-600 border border-white/20 overflow-hidden flex items-center justify-center text-white font-bold text-xs shrink-0">
              AS
            </div>
            <div>
              <h4 className="text-white text-[11px] font-bold">Adalberto Silva</h4>
              <p className="text-gray-400 text-[9px] mt-0.5">Fundador, Casa do Almoço</p>
            </div>
          </div>
        </div>

        {/* Bloco invisível apenas para manter a distribuição estável do flexbox original */}
        <div className="w-full h-2 relative z-0 pointer-events-none" />
      </div>
      {/* ================= COLUNA DIREITA (ÁREA DO FORMULÁRIO BRANCO) ================= */}
      <div className="flex-1 flex flex-col justify-between items-center p-6 relative bg-gray-50/50 h-full">
        
        {/* Centralizador Vertical do Formulário */}
        <div className="flex-1 flex flex-col justify-center w-full max-w-[400px]">
          
          {/* CARD CENTRAL DE ACESSO */}
          <div className="bg-white border border-gray-100 rounded-2xl shadow-xl p-8 flex flex-col items-center relative">
            
            {/* NOVA LOGO APLICADA ACIMA DO FORMULÁRIO DE LOGIN */}
            <div className="flex items-center gap-3 w-full justify-center">
              {/* QUADRADO DA LOGO COM GARFO E FACA */}
              <div className="w-10 h-10 bg-[#5b9e31] rounded-xl flex items-center justify-center text-white shadow-xs shrink-0">
                <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M7 2v5c0 .93.64 1.71 1.5 1.93V21a1 1 0 102 0V8.93c.86-.22 1.5-1 1.5-1.93V2h-1v4h-1V2h-1v4h-1V2H7z" />
                  <path d="M15.5 2c-1.66 0-3 2.1-3 4.71v6.79a1 1 0 001 1h1.5V21a1 1 0 102 0V3C17 2.45 16.33 2 15.5 2z" />
                </svg>
              </div>

              {/* TEXTO DA LOGO AJUSTADO */}
              <div className="flex flex-col justify-center select-none text-left">
                <h1 className="text-[20px] text-[#5b9e31] font-bold font-logo leading-none tracking-tight antialiased">
                  Casa do Almoço
                </h1>
                <span className="text-[8px] font-bold text-gray-400 tracking-[0.22em] uppercase block mt-1.5 leading-none">
                  Gestor Operacional
                </span>
              </div>
            </div>

            {/* ESPAÇO FÍSICO ABAIXO DA LOGO */}
            <div className="h-6 w-full block"></div>

            {/* Títulos Principais do Login */}
            <h1 className="text-2xl font-serif font-bold text-gray-900 tracking-wide text-center">
              Bem-vindo de volta
            </h1>
            
            {/* ESPAÇO FÍSICO MINIMALISTA */}
            <div className="h-2 w-full block"></div>

            <p className="text-xs text-gray-400 text-center font-medium">
              Acesse o painel do Gestor Operacional
            </p>

            {/* ESPAÇO FÍSICO ANTES DO FORMULÁRIO */}
            <div className="h-8 w-full block"></div>

            {/* Formulário de Credenciais */}
            <form onSubmit={handleSubmit} className="w-full">
              
              {/* Campo: E-mail Profissional */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wide">
                  E-mail profissional
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-gray-300 text-sm pointer-events-none">
                    ✉
                  </span>
                  <input
                    type="email"
                    placeholder="exemplo@casadoalmoco.com.br"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-9 pr-4 py-2.5 bg-white border border-gray-200 rounded-lg text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all"
                    required
                  />
                </div>
              </div>

              {/* ESPAÇO FÍSICO ENTRE INPUTS */}
              <div className="h-4 w-full block"></div>

              {/* Campo: Senha de Acesso */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wide">
                  Senha de acesso
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-gray-300 text-sm pointer-events-none">
                    🔒
                  </span>
                  <input
                    type={verSenha ? 'text' : 'password'}
                    placeholder="Digite sua senha"
                    value={senha}
                    onChange={(e) => setSenha(e.target.value)}
                    className="w-full pl-9 pr-10 py-2.5 bg-white border border-gray-200 rounded-lg text-xs text-gray-700 placeholder-gray-300 focus:outline-none focus:ring-1 focus:ring-[#5b9e31] focus:bg-white transition-all"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setVerSenha(!verSenha)}
                    className="absolute right-3 text-gray-400 hover:text-gray-600 cursor-pointer text-xs select-none"
                  >
                    {verSenha ? '👁' : '👁‍🗨'}
                  </button>
                </div>
              </div>

              {/* ESPAÇO FÍSICO ANTES DAS AÇÕES SECUNDÁRIAS */}
              <div className="h-4 w-full block"></div>

              {/* Ações Secundárias */}
              <div className="flex items-center justify-between text-[11px] font-bold pt-1">
                <label className="flex items-center gap-2 text-gray-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={lembrarMim}
                    onChange={(e) => setLembrarMim(e.target.checked)}
                    className="w-3.5 h-3.5 border-gray-200 rounded text-[#5b9e31] focus:ring-[#5b9e31] cursor-pointer transition-colors"
                  />
                  Lembrar de mim
                </label>
                
                <button
                  type="button"
                  className="text-[#5b9e31] hover:text-[#4a8527] transition-colors cursor-pointer"
                >
                  Esqueci minha senha
                </button>
              </div>

              {/* ESPAÇO FÍSICO ANTES DO BOTÃO PRINCIPAL */}
              <div className="h-6 w-full block"></div>

              {/* Botão de Primeiro Acesso */}
              {erroPrimeiroAcesso && (
                <AvisoFalhaLeitura mensagem={erroPrimeiroAcesso} onTentarNovamente={recarregarPrimeiroAcesso} />
              )}
              {precisaPrimeiroAcesso && (
                <button
                  type="button"
                  onClick={() => setIsPrimeiroAcessoAberto(true)}
                  className="w-full mb-3 bg-white border border-[#5b9e31] text-[#5b9e31] py-3 rounded-lg text-xs font-bold hover:bg-green-50 transition-colors cursor-pointer"
                >
                  Primeiro acesso — criar usuário
                </button>
              )}

              {/* Botão de Submissão Verde Padrão */}
              <button
                type="submit"
                disabled={entrando}
                className="w-full bg-[#5b9e31] hover:bg-[#4a8527] text-white py-3 rounded-lg text-xs font-bold shadow-sm transition-colors cursor-pointer"
              >
                Entrar no Sistema
              </button>
              
              {/* Erro Visual */}
              {erro && (
                <div className="mt-3 bg-red-50 border border-red-200 rounded-lg p-3 text-red-600 text-[10px] font-bold uppercase tracking-wider">
                  {erro}
                </div>
              )}
            </form>

            {/* ESPAÇO FÍSICO ANTES DO SUPORTE */}
            <div className="h-6 w-full block"></div>

            {/* Suporte Técnico */}
            <p className="text-[10px] text-gray-400 font-semibold">
              Dúvidas ou problemas com seu login?{' '}
              <button type="button" className="text-[#5b9e31] font-bold hover:underline cursor-pointer">
                Fale com o suporte
              </button>
            </p>

          </div>
        </div>

        {/* ================= BASE INFERIOR (DIREITOS AUTORAIS) ================= */}
        <div className="w-full max-w-2xl flex flex-col items-center gap-3 mt-auto">
          <p className="text-[10px] text-gray-300 font-bold tracking-wider">
            © 2026 Casa do Almoço. Todos os direitos reservados. • v1.0.0
          </p>
        </div>

      </div>
      <CadastroUsuarioModal
        isOpen={isPrimeiroAcessoAberto}
        onClose={() => setIsPrimeiroAcessoAberto(false)}
        onSave={handlePrimeiroAcessoSalvo}
        isPrimeiroAcesso
      />
    </div>
  );
}
