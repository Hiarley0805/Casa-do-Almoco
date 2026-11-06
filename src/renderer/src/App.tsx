import { createHashRouter, RouterProvider, Navigate, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';

// Importação das estruturas e telas
import AppLayout from './layouts/AppLayout';
import Login from './views/Login';
import Estoque from './views/Estoque';
import Dashboard from './views/Dashboard';
import Usuarios from './views/Usuarios';
import CardapioPage from './views/CardapioPage';
import PedidosPage from './views/PedidosPage';



// Telas temporárias para teste visual de navegação
const Historico = () => <div className="p-8"><h2 className="text-xl font-bold">Histórico de Estoque</h2></div>;
const Financeiro = () => <div className="p-8"><h2 className="text-xl font-bold">Histórico Financeiro</h2></div>;


// Componente de Proteção: se o usuário não logou, manda ele de volta para a tela de login
function RotaProtegida({ children }: { children: React.JSX.Element }): React.JSX.Element {
  const { usuario } = useAuth();
  if (!usuario) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function LoginRoute(): React.JSX.Element {
  const { entrar } = useAuth();
  const navigate = useNavigate();
  return (
    <Login
      onLoginSucesso={(usuario) => {
        entrar(usuario);
        navigate('/', { replace: true });
      }}
    />
  );
}

export default function App() {
  
  // Configuração das rotas usando o HASH router para Electron
  const router = createHashRouter([
    {
      path: '/login',
      element: <LoginRoute />,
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
          element: <CardapioPage />,
        },
        {
          path: '/pedidos',
          element: <PedidosPage />,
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

  return (
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  );
}
