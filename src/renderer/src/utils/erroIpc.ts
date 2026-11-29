/** Extrai a mensagem do controller de "Error invoking remote method '...': Error: <mensagem>". */
export function extrairMensagemErro(error: unknown, padrao: string): string {
  const texto = error instanceof Error ? error.message : String(error ?? '')
  const match = texto.match(/Error: (.+)$/)
  return match ? match[1] : padrao
}

export class PrazoDeLeituraIpc extends Error {
  constructor() {
    super('A consulta demorou mais que o esperado. Tente novamente.')
  }
}

export async function comPrazoDeLeitura<T>(ler: () => Promise<T>, prazoMs = 10000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      ler(),
      new Promise<never>((_, rejeitar) => {
        timer = setTimeout(() => rejeitar(new PrazoDeLeituraIpc()), prazoMs)
      })
    ])
  } finally {
    clearTimeout(timer)
  }
}
