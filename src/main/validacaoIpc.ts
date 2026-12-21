import type { NovoItemDTO } from '../models/Item'
import type { AdicionalItemPedidoEntrada, ItemPedidoEntrada } from '../models/Pedido'
import type { ComponentePratoInput, NovoComponenteCadastradoInput, NovoPratoInput } from '../models/Prato'
import { unidadeEstoqueValida, type UnidadeEstoque } from '../models/Unidade'
import { PERFIS, type NovoUsuarioInput, type PrimeiroUsuarioInput } from '../models/Usuario'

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

export function numeroPositivoIpc(valor: unknown, campo: string): number {
  if (typeof valor !== 'number' || !Number.isFinite(valor) || valor <= 0) {
    throw new Error(`${campo} deve ser um número finito maior que zero.`)
  }
  return valor
}

export function numeroIpc(valor: unknown, campo: string): number {
  if (typeof valor !== 'number' || !Number.isFinite(valor) || valor < 0) {
    throw new Error(`${campo} deve ser um número finito maior ou igual a zero.`)
  }
  return valor
}

export function arrayIpc(valor: unknown, campo: string): unknown[] {
  if (!Array.isArray(valor) || valor.length === 0) {
    throw new Error(`${campo} deve ser uma lista não vazia.`)
  }
  return valor
}

export function unidadeIpc(valor: unknown): UnidadeEstoque {
  if (!unidadeEstoqueValida(valor)) throw new Error('A unidade de estoque é inválida.')
  return valor
}

export function novoItemIpc(valor: unknown): NovoItemDTO {
  const { nome, categoria, unidade, preco, qtdMinima, qtdAtual } = registroIpc(valor)
  return {
    nome: textoIpc(nome, 'O nome do item'),
    categoria: textoIpc(categoria, 'O campo de categoria'),
    unidade: unidade === undefined ? undefined : unidadeIpc(unidade),
    preco: numeroIpc(preco, 'O preço'),
    qtdMinima: numeroPositivoIpc(qtdMinima, 'A quantidade mínima'),
    qtdAtual: qtdAtual === undefined ? undefined : numeroIpc(qtdAtual, 'A quantidade atual')
  }
}

export function primeiroUsuarioIpc(valor: unknown): PrimeiroUsuarioInput {
  const { nome, email, senha } = registroIpc(valor)
  return {
    nome: textoIpc(nome, 'O nome do usuário'),
    email: textoIpc(email, 'O e-mail'),
    senha: textoIpc(senha, 'O campo de senha')
  }
}

export function novoUsuarioIpc(valor: unknown): NovoUsuarioInput {
  const dados = registroIpc(valor)
  const perfil = PERFIS.find((opcao) => opcao === dados.perfil)
  if (perfil === undefined) throw new Error('Perfil inválido.')
  return { ...primeiroUsuarioIpc(dados), perfil }
}

export function adicionaisPedidoIpc(valor: unknown): AdicionalItemPedidoEntrada[] {
  if (valor === undefined) return []
  if (!Array.isArray(valor)) {
    throw new Error('A lista de adicionais do item é inválida.')
  }
  return Array.from(valor, (entrada): AdicionalItemPedidoEntrada => {
    const dados = registroIpc(entrada)
    if (dados.tipo === 'componente') {
      return {
        tipo: 'componente',
        componenteCadastradoId: idIpc(dados.componenteCadastradoId, 'Componente'),
        quantidade: numeroPositivoIpc(dados.quantidade, 'A quantidade do adicional'),
        precoAdicional: numeroIpc(dados.precoAdicional, 'O preço do adicional'),
        ...(dados.descricao === undefined
          ? {}
          : { descricao: textoIpc(dados.descricao, 'A descrição') })
      }
    }
    if (dados.tipo === 'estoque') {
      return {
        tipo: 'estoque',
        itemId: idIpc(dados.itemId, 'Item do estoque'),
        quantidade: numeroPositivoIpc(dados.quantidade, 'A quantidade do adicional'),
        ...(dados.unidade === undefined ? {} : { unidade: unidadeIpc(dados.unidade) }),
        precoAdicional: numeroIpc(dados.precoAdicional, 'O preço do adicional'),
        ...(dados.descricao === undefined ? {} : { descricao: textoIpc(dados.descricao, 'A descrição do adicional') })
      }
    }
    if (dados.tipo === 'livre') {
      return {
        tipo: 'livre',
        descricao: textoIpc(dados.descricao, 'A descrição do adicional'),
        precoAdicional: numeroIpc(dados.precoAdicional, 'O preço do adicional')
      }
    }
    if (dados.tipo === 'desconto') {
      const percentual = numeroPositivoIpc(dados.percentual, 'O percentual de desconto')
      if (percentual > 100) {
        throw new Error('O percentual de desconto do item deve ser maior que zero e no máximo 100%.')
      }
      return {
        tipo: 'desconto',
        percentual,
        ...(dados.descricao === undefined ? {} : { descricao: textoIpc(dados.descricao, 'A descrição do desconto') })
      }
    }
    throw new Error('Tipo de adicional inválido.')
  })
}

export function itensPedidoIpc(valor: unknown): ItemPedidoEntrada[] {
  return Array.from(arrayIpc(valor, 'A lista de itens do pedido'), (entrada): ItemPedidoEntrada => {
    const { pratoId, itemId, quantidade, nome, precoUnitario, adicionais } = registroIpc(entrada)
    const qtd = numeroPositivoIpc(quantidade, 'A quantidade do item')
    const adicionaisValidados = adicionaisPedidoIpc(adicionais)
    const campoAdicionais = adicionaisValidados.length > 0 ? { adicionais: adicionaisValidados } : {}
    if (pratoId == null) {
      return {
        pratoId,
        itemId: itemId === undefined ? undefined : idIpc(itemId, 'Item do estoque'),
        quantidade: qtd,
        nome: textoIpc(nome, 'O nome do item avulso'),
        precoUnitario: numeroIpc(precoUnitario, 'O preço unitário do item avulso'),
        ...campoAdicionais
      }
    }
    return { pratoId: idIpc(pratoId, 'Identificador de prato'), quantidade: qtd, ...campoAdicionais }
  })
}

export function pratoIpc(valor: unknown): NovoPratoInput {
  const { nome, preco, componentes } = registroIpc(valor)
  const listaComponentes = componentes === undefined ? [] : componentes
  if (!Array.isArray(listaComponentes)) throw new Error('A lista de componentes é inválida.')

  return {
    nome: textoIpc(nome, 'O nome do prato'),
    preco: numeroPositivoIpc(preco, 'O preço do prato'),
    componentes: Array.from(listaComponentes, (entrada: unknown): ComponentePratoInput => {
      const { itemId, componenteCadastradoId, nome, quantidade, unidade, preco } =
        registroIpc(entrada)
      return {
        itemId: itemId === undefined ? undefined : idIpc(itemId, 'Identificador de ingrediente'),
        componenteCadastradoId:
          componenteCadastradoId === undefined
            ? undefined
            : idIpc(componenteCadastradoId, 'Identificador de componente'),
        nome: textoIpc(nome, 'O nome do componente'),
        quantidade: numeroPositivoIpc(quantidade, 'A quantidade do componente'),
        unidade: textoIpc(unidade, 'O campo de unidade do componente'),
        // Componentes vinculados usam o custo do estoque.
        preco:
          itemId === undefined && componenteCadastradoId === undefined && preco !== undefined
            ? numeroIpc(preco, 'O preço do componente')
            : undefined
      }
    })
  }
}

export function componenteCardapioIpc(valor: unknown): NovoComponenteCadastradoInput {
  const { nome, valor: preco, ingredientes } = registroIpc(valor)
  return {
    nome: textoIpc(nome, 'O nome do componente'),
    valor: numeroIpc(preco, 'O valor do componente'),
    ingredientes: Array.from(arrayIpc(ingredientes, 'A receita do componente'), (entrada) => {
      const dados = registroIpc(entrada)
      return {
        itemId: idIpc(dados.itemId, 'Ingrediente'),
        quantidade: numeroPositivoIpc(dados.quantidade, 'A quantidade do ingrediente'),
        unidade: unidadeIpc(dados.unidade)
      }
    })
  }
}
