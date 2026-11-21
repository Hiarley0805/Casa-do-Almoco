import type { PratoData } from '../../../preload/index.d'
import { useLeituraIpc } from './useLeituraIpc'

const listarPratos = () => window.api.listarPratos()

export function usePratos() {
  const { valor: pratos, carregando, erro, recarregar } = useLeituraIpc<PratoData[]>(
    listarPratos, [], 'Não foi possível carregar o cardápio.'
  )
  return { pratos, carregando, erro, recarregar }
}
