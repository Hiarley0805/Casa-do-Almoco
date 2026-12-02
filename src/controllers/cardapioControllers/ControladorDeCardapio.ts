import { QueryCardapio } from '../../models/queryCardapio/queryCardapio'
import { unidadeEstoqueValida, validarPrecisaoQtd, validarCasasDecimaisQtd } from '../../models/Unidade'
import { QueryUsuario } from '../../models/queryUser/queryUsuario'
import {
  UNIDADES_PERMITIDAS,
  mensagemComponenteDuplicado,
  normalizarNomeCardapio,
  type AtorAuditoria,
  type ComponenteCadastradoModel,
  type NovoComponenteCadastradoInput,
  type NovoPratoInput,
  type PratoModel,
  type PratoPersistir
} from '../../models/Prato'

const NOME_MAX = 100
const MENSAGEM_PRATO_DUPLICADO = 'Já existe um prato com este nome. Edite o prato existente.'

/** Nome para exibição: trim + colapsa espaços, preservando caixa e acentos. */
function limparNome(texto: unknown): string {
  return typeof texto === 'string' ? texto.trim().replace(/\s+/g, ' ') : ''
}

function temNoMaximoDuasCasas(valor: number): boolean {
  return Math.abs(valor * 100 - Math.round(valor * 100)) < 1e-9
}

function arredondar2(valor: number): number {
  return Math.round(valor * 100) / 100
}

function validarAtor(usuarioId: unknown): AtorAuditoria {
  if (typeof usuarioId !== 'number' || !Number.isInteger(usuarioId) || usuarioId <= 0) {
    throw new Error('Usuário não identificado.')
  }
  const usuario = QueryUsuario.buscarPorId(usuarioId) as { nome?: string } | null | undefined
  if (!usuario || !usuario.nome) {
    throw new Error('Usuário não identificado.')
  }
  return { id: usuarioId, nome: usuario.nome }
}

function validarId(id: unknown): number {
  if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) {
    throw new Error('Prato não encontrado.')
  }
  return id
}

function validarEMontar(dados: NovoPratoInput): PratoPersistir {
  if (!dados || typeof dados !== 'object') {
    throw new Error('Dados do prato inválidos.')
  }

  // Nome
  const nome = limparNome(dados.nome)
  if (!nome) throw new Error('O nome do prato é obrigatório.')
  if (nome.length > NOME_MAX) {
    throw new Error(`O nome do prato deve ter no máximo ${NOME_MAX} caracteres.`)
  }

  // Preço
  if (typeof dados.preco !== 'number' || !Number.isFinite(dados.preco)) {
    throw new Error('O preço do prato é obrigatório.')
  }
  if (dados.preco <= 0) throw new Error('O preço do prato deve ser maior que zero.')
  if (!temNoMaximoDuasCasas(dados.preco)) {
    throw new Error('O preço do prato deve ter no máximo 2 casas decimais.')
  }

  if (!Array.isArray(dados.componentes)) {
    throw new Error('A lista de componentes é inválida.')
  }
  const componentesEntrada = dados.componentes
  const vistos = new Set<string>()
  const componentes: PratoPersistir['componentes'] = []

  for (const c of componentesEntrada) {
    const nomeComp = limparNome(c?.nome)
    if (!nomeComp) throw new Error('O nome do componente é obrigatório.')
    if (nomeComp.length > NOME_MAX) {
      throw new Error(`O nome do componente deve ter no máximo ${NOME_MAX} caracteres.`)
    }

    if (typeof c.quantidade !== 'number' || !Number.isFinite(c.quantidade) || c.quantidade <= 0) {
      throw new Error(`A quantidade do componente "${nomeComp}" deve ser maior que zero.`)
    }

    if (!(UNIDADES_PERMITIDAS as readonly string[]).includes(c.unidade)) {
      throw new Error(`A unidade do componente "${nomeComp}" é inválida.`)
    }
    validarCasasDecimaisQtd(c.quantidade)
    if (unidadeEstoqueValida(c.unidade)) validarPrecisaoQtd(c.quantidade, c.unidade)
    if (c.itemId !== undefined && (!Number.isSafeInteger(c.itemId) || c.itemId <= 0)) {
      throw new Error(`O ingrediente "${nomeComp}" não foi encontrado no estoque.`)
    }

    const precoComp = c.itemId === undefined ? c.preco : undefined
    if (precoComp !== undefined &&
        (typeof precoComp !== 'number' || !Number.isFinite(precoComp) || precoComp < 0)) {
      throw new Error(`O preço do componente "${nomeComp}" é inválido.`)
    }

    const chave = normalizarNomeCardapio(nomeComp)
    if (vistos.has(chave)) {
      throw new Error(mensagemComponenteDuplicado(nomeComp))
    }
    vistos.add(chave)

    componentes.push({
      itemId: c.itemId,
      nome: nomeComp,
      nomeNormalizado: chave,
      quantidade: c.quantidade,
      unidade: c.unidade,
      preco: precoComp === undefined ? undefined : arredondar2(precoComp)
    })
  }

  return {
    nome,
    nomeNormalizado: normalizarNomeCardapio(nome),
    preco: arredondar2(dados.preco),
    componentes
  }
}

/** Converte violação de UNIQUE (corrida entre duas chamadas) na mesma mensagem de duplicidade. */
function traduzirErroUnico(error: unknown): never {
  const codigo = (error as { code?: string } | null)?.code
  if (codigo === 'SQLITE_CONSTRAINT_UNIQUE') {
    throw new Error(MENSAGEM_PRATO_DUPLICADO)
  }
  throw error
}

export const ControladorDeCardapio = {
  listarPratos(): PratoModel[] {
    return QueryCardapio.listarPratos()
  },

  buscarPorId(id: number): PratoModel | null {
    return QueryCardapio.buscarPratoPorId(validarId(id))
  },

  criarPrato(dados: NovoPratoInput, usuarioId: number): PratoModel {
    const ator = validarAtor(usuarioId)
    const prato = validarEMontar(dados)

    if (QueryCardapio.nomeEmUso(prato.nomeNormalizado)) {
      throw new Error(MENSAGEM_PRATO_DUPLICADO)
    }

    try {
      return QueryCardapio.inserirPrato(prato, ator)
    } catch (error) {
      return traduzirErroUnico(error)
    }
  },

  atualizarPrato(id: number, dados: NovoPratoInput, usuarioId: number): PratoModel {
    const pratoId = validarId(id)
    const ator = validarAtor(usuarioId)

    if (!QueryCardapio.buscarPratoPorId(pratoId)) {
      throw new Error('Prato não encontrado.')
    }

    const prato = validarEMontar(dados)
    if (QueryCardapio.nomeEmUso(prato.nomeNormalizado, pratoId)) {
      throw new Error(MENSAGEM_PRATO_DUPLICADO)
    }

    try {
      const atualizado = QueryCardapio.substituirPrato(pratoId, prato, ator)
      if (!atualizado) throw new Error('Prato não encontrado.')
      return atualizado
    } catch (error) {
      return traduzirErroUnico(error)
    }
  },

  removerPrato(id: number): boolean {
    const pratoId = validarId(id)
    if (!QueryCardapio.buscarPratoPorId(pratoId)) {
      throw new Error('Prato não encontrado.')
    }
    try {
      return QueryCardapio.removerPrato(pratoId)
    } catch (error) {
      if ((error as { code?: string } | null)?.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
        throw new Error('Não é possível remover o prato, pois está em uso em um pedido aberto ou no histórico.')
      }
      throw error
    }
  },

  listarComponentesCadastrados(): ComponenteCadastradoModel[] {
    return QueryCardapio.listarComponentesCadastrados()
  },

  criarComponenteCadastrado(dados: NovoComponenteCadastradoInput): ComponenteCadastradoModel {
    if (!dados || typeof dados !== 'object') {
      throw new Error('Dados do componente inválidos.')
    }

    const nome = limparNome(dados.nome)
    if (!nome) throw new Error('O nome do componente é obrigatório.')
    if (nome.length > NOME_MAX) {
      throw new Error(`O nome do componente deve ter no máximo ${NOME_MAX} caracteres.`)
    }

    if (typeof dados.valor !== 'number' || !Number.isFinite(dados.valor)) {
      throw new Error('O valor do componente é obrigatório.')
    }
    if (dados.valor < 0) {
      throw new Error('O valor do componente não pode ser negativo.')
    }
    if (!temNoMaximoDuasCasas(dados.valor)) {
      throw new Error('O valor do componente deve ter no máximo 2 casas decimais.')
    }

    const nomeNormalizado = normalizarNomeCardapio(nome)
    if (QueryCardapio.nomeComponenteCadastradoEmUso(nomeNormalizado)) {
      throw new Error('Já existe um componente cadastrado com este nome.')
    }

    try {
      return QueryCardapio.inserirComponenteCadastrado(nome, nomeNormalizado, arredondar2(dados.valor))
    } catch (error) {
      if ((error as { code?: string } | null)?.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        throw new Error('Já existe um componente cadastrado com este nome.')
      }
      throw error
    }
  },

  removerComponenteCadastrado(id: number): boolean {
    if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) {
      throw new Error('Componente não encontrado.')
    }
    if (!QueryCardapio.buscarComponenteCadastradoPorId(id)) {
      throw new Error('Componente não encontrado.')
    }
    return QueryCardapio.removerComponenteCadastrado(id)
  }
}
