import Pedidos from './Pedidos'
import type { PratoCardapio } from './Pedidos'
import { useAuth } from '../contexts/AuthContext'
import { usePratos } from '../hooks/usePratos'
import type { PratoData } from '../../../preload/index.d'

function paraPratoCardapio(p: PratoData): PratoCardapio {
  return {
    id: String(p.id),
    nome: p.nome,
    preco: p.preco,
    componentes: p.componentes.map((componente) => ({
      id: String(componente.id),
      nome: componente.nome,
      quantidade: componente.quantidade,
      unidade: componente.unidade,
      preco: componente.preco
    })),
    criadoPor: p.criadoPorNome
  }
}

export default function PedidosPage(): React.JSX.Element {
  const { usuario } = useAuth()
  const { pratos, carregando, erro } = usePratos()

  if (!usuario) return <></>
  if (carregando) return <p className="p-6 text-sm text-gray-500">Carregando pratos...</p>

  return (
    <div>
      {erro && (
        <div role="alert" className="mx-6 mt-4 rounded-md bg-red-100 px-4 py-2 text-sm text-red-700">
          {erro}
        </div>
      )}
      <Pedidos
        pratos={pratos.map(paraPratoCardapio)}
        usuarioId={String(usuario.id)}
        usuarioNome={usuario.nome}
      />
    </div>
  )
}
