import type { ReactNode } from 'react';
import { createHashRouter, RouterProvider, Navigate } from 'react-router-dom';

// Importação das estruturas e telas
import AppLayout from './layouts/AppLayout';
import Login from './views/Login';
import Estoque from './views/Estoque';
import Dashboard from './views/Dashboard';
import Usuarios from './views/Usuarios';
import Cardapio from './views/Cardapio';
import Pedidos from './views/Pedidos';



// Telas temporárias para teste visual de navegação
const Historico = () => <div className="p-8"><h2 className="text-xl font-bold">Histórico de Estoque</h2></div>;
const Financeiro = () => <div className="p-8"><h2 className="text-xl font-bold">Histórico Financeiro</h2></div>;

// Variável global simples para controlar se a sessão já foi iniciada na inicialização do sistema
let usuarioJaLogou = false;

// Componente de Proteção: se o usuário não logou, manda ele de volta para a tela de login
interface RotaProtegidaProps {
  children: ReactNode;
}
function RotaProtegida({ children }: RotaProtegidaProps) {
  if (!usuarioJaLogou) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

export default function App() {
  
  // Configuração das rotas usando o HASH router para Electron
  const router = createHashRouter([
    {
      path: '/login',
      element: <Login onLoginSucesso={() => {
        usuarioJaLogou = true;             // Libera o acesso definitivo ao sistema
        window.location.hash = '#/';       // Redireciona o usuário para o Dashboard automaticamente
      }} />,
    },
    {
      path: '/',
      element: (
        <RotaProtegida>
          <AppLayout />
        </RotaProtegida>
      ), // Protege a moldura e todas as telas internas
      children: [
        {
          path: '/',
          element: <Dashboard />,
        },
        {
          path: '/cardapio',
          element: <Cardapio />,
        },
        {
          path: '/pedidos',
          element: <Pedidos />,
        },
        {
          path: '/estoque',
          element: <Estoque />,
        },
        {
          path: '/historico',
          element: <Historico />,
        },
        {
          path: '/financeiro',
          element: <Financeiro />,
        },
        {
          path: '/usuarios',
          element: <Usuarios />,
        },
      ],
    },
    {
      path: '*',
      element: <Navigate to="/login" replace />, // Qualquer rota inválida joga o usuário para o login
    }
  ]);

  return <RouterProvider router={router} />;
}
