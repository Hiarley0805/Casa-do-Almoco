/** Extrai a mensagem do controller de "Error invoking remote method '...': Error: <mensagem>". */
export function extrairMensagemErro(error: unknown, padrao: string): string {
  const texto = error instanceof Error ? error.message : String(error ?? '')
  const match = texto.match(/Error: (.+)$/)
  return match ? match[1] : padrao
}
