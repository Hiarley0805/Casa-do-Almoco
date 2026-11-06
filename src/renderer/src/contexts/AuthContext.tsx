import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import type { UsuarioData } from '../../../preload/index.d'

interface AuthContextValue {
  usuario: UsuarioData | null
  entrar: (usuario: UsuarioData) => void
  sair: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [usuario, setUsuario] = useState<UsuarioData | null>(null)

  const entrar = useCallback((u: UsuarioData) => setUsuario(u), [])
  const sair = useCallback(() => setUsuario(null), [])

  const valor = useMemo(() => ({ usuario, entrar, sair }), [usuario, entrar, sair])

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth deve ser usado dentro de <AuthProvider>.')
  }
  return ctx
}
