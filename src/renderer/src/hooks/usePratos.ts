import { useCallback, useEffect, useRef, useState } from 'react'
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
  const ativo = useRef(false)
  const requisicaoAtual = useRef(0)

  const recarregar = useCallback(async () => {
    const requisicao = ++requisicaoAtual.current
    try {
      const lista = await window.api.listarPratos()
      if (!ativo.current || requisicao !== requisicaoAtual.current) return
      setPratos(lista)
      setErro(null)
    } catch (e) {
      if (!ativo.current || requisicao !== requisicaoAtual.current) return
      setErro(extrairMensagemErro(e, 'Não foi possível carregar o cardápio.'))
    } finally {
      if (ativo.current && requisicao === requisicaoAtual.current) {
        setCarregando(false)
      }
    }
  }, [])

  useEffect(() => {
    ativo.current = true
    void recarregar()
    return () => {
      ativo.current = false
      requisicaoAtual.current += 1
    }
  }, [recarregar])

  return { pratos, carregando, erro, recarregar }
}
