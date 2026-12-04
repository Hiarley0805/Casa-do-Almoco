import type { AtorAuditoria } from '../../Prato'
import { QueryUsuario } from '../../queryUser/queryUsuario'
import type { IValidador } from './IValidador'

export class ValidadorDeAtor implements IValidador<unknown, AtorAuditoria> {
  validar(usuarioId: unknown): AtorAuditoria {
    if (typeof usuarioId !== 'number' || !Number.isInteger(usuarioId) || usuarioId <= 0) {
      throw new Error('Usuário não identificado.')
    }
    const usuario = QueryUsuario.buscarPorId(usuarioId) as { nome?: string } | null | undefined
    if (!usuario || !usuario.nome) {
      throw new Error('Usuário não identificado.')
    }
    return { id: usuarioId, nome: usuario.nome }
  }
}