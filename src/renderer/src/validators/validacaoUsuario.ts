export interface UsuarioExistente {
  id: number
  nome: string
  email?: string
}

export type CampoDuplicado = 'nome' | 'email'

export interface ResultadoDuplicidade {
  duplicado: boolean
  campos: CampoDuplicado[]
  mensagem: string
}

/** "  João   ALVES " -> "joao alves" (sem acento, minúsculo, espaços colapsados) */
export function normalizarNome(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase()
}

/**
 * Verifica se nome e/ou e-mail já existem na lista de usuários.
 * Vale pelos dois campos: basta um colidir para ser duplicado.
 * `ignorarId` serve para edição (o próprio usuário não conta).
 */
export function validarDuplicidade(
  existentes: UsuarioExistente[],
  candidato: { nome?: string; email?: string },
  ignorarId?: number
): ResultadoDuplicidade {
  const nome = candidato.nome ? normalizarNome(candidato.nome) : ''
  const email = candidato.email ? normalizarEmail(candidato.email) : ''
  const campos = new Set<CampoDuplicado>()

  for (const u of existentes) {
    if (u.id === ignorarId) continue
    if (nome && normalizarNome(u.nome ?? '') === nome) campos.add('nome')
    if (email && u.email && normalizarEmail(u.email) === email) campos.add('email')
  }

  const lista = [...campos]
  let mensagem = ''
  if (lista.length === 2) mensagem = 'Já existe um usuário com este nome e este e-mail.'
  else if (lista[0] === 'nome') mensagem = 'Já existe um usuário com este nome.'
  else if (lista[0] === 'email') mensagem = 'Já existe um usuário com este e-mail.'

  return { duplicado: lista.length > 0, campos: lista, mensagem }
}