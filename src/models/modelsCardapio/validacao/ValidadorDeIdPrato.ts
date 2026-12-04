import type { IValidador } from './IValidador'

export class ValidadorDeIdPrato implements IValidador<unknown, number> {
  validar(id: unknown): number {
    if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) {
      throw new Error('Prato não encontrado.')
    }
    return id
  }
}