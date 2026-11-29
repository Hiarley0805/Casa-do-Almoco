import { useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import type { NotificacaoItemData } from '../../../preload/index.d';
import Sidebar from '../components/SideBar';

import AvisoFalhaLeitura from '../components/AvisoFalhaLeitura';
import { useLeituraIpc } from '../hooks/useLeituraIpc';

const listarNotificacoes = () => window.api.listarNotificacoes();

export default function AppLayout() {
  const { valor: notificacoes, aplicarValor: setNotificacoes, erro, recarregar } =
    useLeituraIpc<NotificacaoItemData[]>(listarNotificacoes, [], 'Não foi possível carregar os alertas de estoque.');
  const [alertaRecente, setAlertaRecente] = useState<NotificacaoItemData | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!window.api?.onNotificacaoItem) return;

    const cancelarInscricao = window.api.onNotificacaoItem((evento) => {
      setNotificacoes(evento.notificacoes);

      if (evento.notificacao && evento.notificacao.flag === 'vermelha') {
        setAlertaRecente(evento.notificacao);
      } else {
        setAlertaRecente((atual) => {
          if (!atual) return null;
          const aindaEmAlerta = evento.notificacoes.some((n) => n.id === atual.id);
          return aindaEmAlerta ? atual : null;
        });
      }
    });

    return cancelarInscricao;
  }, [setNotificacoes]);

  useEffect(() => {
    if (!alertaRecente) return;
    const timer = setTimeout(() => {
      setAlertaRecente(null);
    }, 6000);
    return () => clearTimeout(timer);
  }, [alertaRecente]);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-gray-50 font-sans">
      {/* Sidebar na esquerda */}
      <Sidebar totalAlertas={notificacoes.length} />

      {/* Onde as telas mudam na direita */}
      {/* CORREÇÃO: Removeu flex flex-col h-full e manteve apenas a rolagem vertical livre */}
      <main className="relative flex-1 overflow-y-auto">
        {alertaRecente && (
          <div className="fixed top-5 right-6 z-50 flex max-w-md items-start gap-3 rounded-xl border border-red-200 bg-white p-4 shadow-lg select-none">
            <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
              <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M5 3a1 1 0 0 1 1 1v1h12.5a1 1 0 0 1 .8 1.6L16.75 10l2.55 3.4a1 1 0 0 1-.8 1.6H6v6a1 1 0 1 1-2 0V4a1 1 0 0 1 1-1z" />
              </svg>
            </div>

            <div className="flex-1 text-xs">
              <p className="font-bold uppercase tracking-wide text-red-600">
                Alerta de Estoque Mínimo
              </p>
              <p className="mt-1 font-medium text-gray-700">
                {alertaRecente.mensagem}
              </p>

              {location.pathname !== '/' && (
                <button
                  type="button"
                  onClick={() => {
                    setAlertaRecente(null);
                    navigate('/');
                  }}
                  className="mt-2 inline-flex cursor-pointer items-center gap-1 rounded-md bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-red-700"
                >
                  Ver na Dashboard →
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setAlertaRecente(null)}
              className="cursor-pointer text-xs font-bold text-gray-400 hover:text-gray-600"
              aria-label="Fechar alerta"
            >
              ✕
            </button>
          </div>
        )}

        {erro && <AvisoFalhaLeitura mensagem={erro} onTentarNovamente={recarregar} />}
        <Outlet />
      </main>
    </div>
  );
}
