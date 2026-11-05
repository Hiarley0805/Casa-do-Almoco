import { Link, useLocation } from 'react-router-dom'

interface SidebarProps {
  totalAlertas?: number
}

export default function Sidebar({ totalAlertas = 0 }: SidebarProps) {
  // O useLocation serve para sabermos em qual página o usuário está no momento
  const location = useLocation();

  // Mapeamento das rotas (paths) de cada tela do Casa do Almoço
  const menuItems = [
    { path: '/', label: 'Dashboard', icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
      </svg>
    )},
    { path: '/cardapio', label: 'Cardápio', icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 5h16v15H4zM8 9h8M8 13h8M8 17h4M8 5V3m8 2V3" />
      </svg>
    )},
    { path: '/pedidos', label: 'Pedidos', icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="7" />
        <circle cx="12" cy="12" r="4" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 4v6m2-6v6M4 10v10M3 4h2M19 4v16m0-16c2 2 2 5 0 7" />
      </svg>
    )},
    { path: '/estoque', label: 'Estoque', icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
      </svg>
    )},
    // { path: '/historico', label: 'Histórico de Estoque', icon: (
    //   <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
    //     <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
    //   </svg>
    // )},
    // { path: '/financeiro', label: 'Histórico Financeiro', icon: (
    //   <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
    //     <path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    //   </svg>
    // )},
    { path: '/usuarios', label: 'Gerenciamento de Usuários', icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2m16-10a4 4 0 11-8 0 4 4 0 018 0z" />
      </svg>
    )},
  ];

  return (
    <aside className="w-64 h-screen bg-white border-r border-gray-200 flex flex-col select-none">
      
      <div className="h-16 flex items-center px-6 border-b border-gray-100 bg-white [app-region:drag] md:[--drag:drag]">
  <div className="flex items-center gap-3 [app-region:no-drag] select-none">
    
    {/* QUADRADO DA LOGO COM GARFO E FACA */}
    <div className="w-10 h-10 bg-[#5b9e31] rounded-xl flex items-center justify-center text-white shadow-xs">
      <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
        <path d="M7 2v5c0 .93.64 1.71 1.5 1.93V21a1 1 0 102 0V8.93c.86-.22 1.5-1 1.5-1.93V2h-1v4h-1V2h-1v4h-1V2H7z" />
        <path d="M15.5 2c-1.66 0-3 2.1-3 4.71v6.79a1 1 0 001 1h1.5V21a1 1 0 102 0V3C17 2.45 16.33 2 15.5 2z" />
      </svg>
    </div>

    {/* TEXTO DA LOGO AJUSTADO */}
    <div className="flex flex-col justify-center select-none">
      {/* Alterado para font-medium ou font-semibold para dar a elegância exata da logo original */}
      <h1 className="text-[20px] text-[#5b9e31] font-bold font-logo leading-none tracking-tight antialiased">
        Casa do Almoço
      </h1>
      {/* Subtítulo com o espaçamento e cor idênticos ao modelo */}
      <span className="text-[8px] font-bold text-gray-400 tracking-[0.22em] uppercase block mt-1.5 leading-none">
        Gestor Operacional
      </span>
    </div>

  </div>
</div>



      {/* LINKS DE NAVEGAÇÃO USANDO <Link> */}
      <nav className="flex-1 px-4 py-6 space-y-1 overflow-y-auto">
        {menuItems.map((item) => {
          // Verifica se a URL atual bate com o caminho do botão
          const isActive = location.pathname === item.path;
          
          return (
            <Link
              key={item.path}
              to={item.path}
              className={`w-full flex items-center justify-between px-4 py-3 text-sm font-medium rounded-xl transition-all duration-200 group ${
                isActive
                  ? 'bg-[#5b9e31]/10 text-[#5b9e31] font-semibold' // Fundo claro (10% opacidade) e texto na cor exata
                  : 'text-gray-500 hover:bg-gray-50 hover:text-gray-800'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className={`${isActive ? 'text-[#5b9e31]' : 'text-gray-400 group-hover:text-gray-600'}`}>
                  {item.icon}
                </div>
                <span>{item.label}</span>
              </div>

              <div className="flex items-center gap-2">
                {item.path === '/' && totalAlertas > 0 && (
                  <span
                    title={`${totalAlertas} ${totalAlertas === 1 ? 'item em alerta' : 'itens em alerta'}`}
                    className="inline-flex items-center gap-1 rounded-full bg-red-500 px-2 py-0.5 text-[11px] font-bold text-white shadow-xs"
                  >
                    <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M5 3a1 1 0 0 1 1 1v1h12.5a1 1 0 0 1 .8 1.6L16.75 10l2.55 3.4a1 1 0 0 1-.8 1.6H6v6a1 1 0 1 1-2 0V4a1 1 0 0 1 1-1z" />
                    </svg>
                    {totalAlertas}
                  </span>
                )}

                {isActive && (
                  <div className="w-1 h-5 bg-[#5b9e31] rounded-full" /> // Indicador lateral na cor exata
                )}
              </div>
            </Link>
          );
        })}
      </nav>

      {/* RODAPÉ */}
      <div className="p-4 border-t border-gray-100 text-center">
        <p className="text-xs text-gray-400 font-medium">v0.1.0 (Casa do Almoço)</p>
      </div>
    </aside>
  )
}
