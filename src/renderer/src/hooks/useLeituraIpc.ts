import { useCallback, useEffect, useRef, useState, type SetStateAction } from 'react'
import { comPrazoDeLeitura, extrairMensagemErro, PrazoDeLeituraIpc } from '../utils/erroIpc'

export function useLeituraIpc<T>(ler: () => Promise<T>, inicial: T, mensagem: string) {
  const [valor, setValor] = useState(inicial)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const ativo = useRef(false)
  const requisicaoAtual = useRef(0)

  const recarregar = useCallback(async () => {
    if (!ativo.current) return
    const requisicao = ++requisicaoAtual.current
    const atual = () => ativo.current && requisicao === requisicaoAtual.current
    try {
      const dados = await comPrazoDeLeitura(ler)
      if (!atual()) return
      setValor(dados)
      setErro(null)
    } catch (error) {
      if (!atual()) return
      setErro(error instanceof PrazoDeLeituraIpc
        ? `${mensagem} ${error.message}`
        : extrairMensagemErro(error, mensagem))
    } finally {
      if (atual()) setCarregando(false)
    }
  }, [ler, mensagem])

  const aplicarValor = useCallback((atualizar: SetStateAction<T>) => {
    if (!ativo.current) return
    requisicaoAtual.current += 1
    setValor(atualizar)
    setCarregando(false)
    setErro(null)
  }, [])

  useEffect(() => {
    ativo.current = true
    void recarregar()
    return () => {
      ativo.current = false
      requisicaoAtual.current += 1
    }
  }, [recarregar])

  return { valor, aplicarValor, carregando, erro, recarregar }
}
