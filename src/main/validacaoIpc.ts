export function registroIpc(valor: unknown): Record<string, unknown> {
  if (valor === null || typeof valor !== 'object' || Array.isArray(valor)) {
    throw new Error('Dados da operação inválidos.')
  }
  return valor as Record<string, unknown>
}

export function idIpc(valor: unknown, campo = 'Identificador'): number {
  if (typeof valor !== 'number' || !Number.isSafeInteger(valor) || valor <= 0) {
    throw new Error(`${campo} inválido.`)
  }
  return valor
}

export function textoIpc(valor: unknown, campo: string): string {
  if (typeof valor !== 'string') throw new Error(`${campo} deve ser informado como texto.`)
  return valor
}
