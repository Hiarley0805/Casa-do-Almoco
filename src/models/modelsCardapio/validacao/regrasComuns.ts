export const NOME_MAX = 100

/** Nome para exibição: trim + colapsa espaços, preservando caixa e acentos. */
export function limparNome(texto: unknown): string {
  return typeof texto === 'string' ? texto.trim().replace(/\s+/g, ' ') : ''
}

export function temNoMaximoDuasCasas(valor: number): boolean {
  return Math.abs(valor * 100 - Math.round(valor * 100)) < 1e-9
}

export function arredondar2(valor: number): number {
  return Math.round(valor * 100) / 100
}