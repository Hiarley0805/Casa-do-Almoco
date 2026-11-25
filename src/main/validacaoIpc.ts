import type { NovoItemDTO } from '../models/Item'
import type { ItemPedidoEntrada } from '../models/Pedido'
import type { ComponentePratoInput, NovoPratoInput } from '../models/Prato'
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

export function itensPedidoIpc(valor: unknown): ItemPedidoEntrada[] {
  return Array.from(arrayIpc(valor, 'A lista de itens do pedido'), (entrada): ItemPedidoEntrada => {
    const { pratoId, itemId, quantidade, nome, precoUnitario } = registroIpc(entrada)
    const qtd = numeroPositivoIpc(quantidade, 'A quantidade do item')
    if (pratoId == null) {
      return {
        pratoId,
        itemId: itemId === undefined ? undefined : idIpc(itemId, 'Item do estoque'),
        quantidade: qtd,
        nome: textoIpc(nome, 'O nome do item avulso'),
        precoUnitario: numeroIpc(precoUnitario, 'O preço unitário do item avulso')
      }
    }
    return { pratoId: idIpc(pratoId, 'Identificador de prato'), quantidade: qtd }
  })
}

export function pratoIpc(valor: unknown): NovoPratoInput {
  const { nome, preco, componentes } = registroIpc(valor)
  if (!Array.isArray(componentes)) throw new Error('A lista de componentes é inválida.')
  if (componentes.length === 0) throw new Error('Adicione pelo menos um componente ao prato.')

  return {
    nome: textoIpc(nome, 'O nome do prato'),
    preco: numeroPositivoIpc(preco, 'O preço do prato'),
    componentes: Array.from(componentes, (entrada: unknown): ComponentePratoInput => {
      const { itemId, nome, quantidade, unidade, preco } = registroIpc(entrada)
      return {
        itemId: itemId === undefined ? undefined : idIpc(itemId, 'Identificador de ingrediente'),
        nome: textoIpc(nome, 'O nome do componente'),
        quantidade: numeroPositivoIpc(quantidade, 'A quantidade do componente'),
        unidade: textoIpc(unidade, 'O campo de unidade do componente'),
        // Componentes vinculados usam o custo do estoque.
        preco:
          itemId === undefined && preco !== undefined
            ? numeroIpc(preco, 'O preço do componente')
            : undefined
      }
    })
  }
}
