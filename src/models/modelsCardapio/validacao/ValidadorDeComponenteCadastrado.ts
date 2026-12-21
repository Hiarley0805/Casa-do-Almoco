import { resolverIngredientes } from '../receitaComponente'
import type { IngredienteComponenteInput } from '../../Prato'
import { normalizarNomeCardapio } from '../../Prato'
import type { NovoComponenteCadastradoInput } from '../../Prato'
import type { IValidador } from './IValidador'
import { NOME_MAX, arredondar2, limparNome, temNoMaximoDuasCasas } from './regrasComuns'

/** Componente cadastrado já validado e normalizado, pronto para persistir. */
export interface ComponenteCadastradoPersistir {
  nome: string
  nomeNormalizado: string
  valor: number
  ingredientes: IngredienteComponenteInput[]
}

export class ValidadorDeComponenteCadastrado
  implements IValidador<NovoComponenteCadastradoInput, ComponenteCadastradoPersistir>
{
  validar(dados: NovoComponenteCadastradoInput): ComponenteCadastradoPersistir {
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

    resolverIngredientes(dados.ingredientes)
    return {
      nome,
      nomeNormalizado: normalizarNomeCardapio(nome),
      valor: arredondar2(dados.valor),
      ingredientes: dados.ingredientes.map(({ itemId, quantidade, unidade }) => ({
        itemId,
        quantidade,
        unidade
      }))
    }
  }
}
