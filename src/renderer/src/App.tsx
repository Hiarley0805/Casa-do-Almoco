import React from 'react';
import { createHashRouter, RouterProvider } from 'react-router-dom';

// Importação das estruturas e telas
import AppLayout from './layouts/AppLayout';
import Estoque from './views/Estoque';

// Telas temporárias simples apenas para teste visual de navegação
const Dashboard = () => <div className="p-8"><h2 className="text-xl font-bold">Painel de Dashboard</h2></div>;
const Historico = () => <div className="p-8"><h2 className="text-xl font-bold">Histórico de Estoque</h2></div>;
const Financeiro = () => <div className="p-8"><h2 className="text-xl font-bold">Histórico Financeiro</h2></div>;
const Usuarios = () => <div className="p-8"><h2 className="text-xl font-bold">Gerenciamento de Usuários</h2></div>;

// Configuração das rotas usando o HASH router para Electron
const router = createHashRouter([
  {
    path: '/',
    element: <AppLayout />, // A moldura do app carrega primeiro
    children: [
      {
        path: '/', // Página inicial por padrão
        element: <Dashboard />,
      },
      {
        path: '/estoque',
        element: <Estoque />, // A tela principal da sua imagem original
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
]);

export default function App() {
  return <RouterProvider router={router} />;
}
