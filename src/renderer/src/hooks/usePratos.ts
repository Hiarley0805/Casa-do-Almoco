import { useCallback, useEffect, useState } from 'react'
import type { PratoData } from '../../../preload/index.d'
import { extrairMensagemErro } from '../utils/erroIpc'

export function usePratos(): {
  pratos: PratoData[]
  carregando: boolean
  erro: string | null
  recarregar: () => Promise<void>
} {
  const [pratos, setPratos] = useState<PratoData[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)

  const recarregar = useCallback(async () => {
    try {
      const lista = await window.api.listarPratos()
      setPratos(lista)
      setErro(null)
    } catch (e) {
      setErro(extrairMensagemErro(e, 'Não foi possível carregar o cardápio.'))
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    void recarregar()
  }, [recarregar])

  return { pratos, carregando, erro, recarregar }
}
