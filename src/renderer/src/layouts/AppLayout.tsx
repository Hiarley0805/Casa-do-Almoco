import React from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from '../components/SideBar';

export default function AppLayout() {
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-gray-50 font-sans">
      
      {/* Sidebar na esquerda */}
      <Sidebar />

      {/* Onde as telas mudam na direita */}
      {/* CORREÇÃO: Removeu flex flex-col h-full e manteve apenas a rolagem vertical livre */}
      <main className="flex-1 overflow-y-auto">
        <Outlet /> 
      </main>

    </div>
  );
}
