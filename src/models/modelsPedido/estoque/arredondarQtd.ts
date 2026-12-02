export function arredondarQtd(valor: number, casas = 3): number {
  const fator = Math.pow(10, casas)
  return Math.round(valor * fator) / fator
}