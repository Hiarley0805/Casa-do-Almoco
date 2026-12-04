import { mensagemComponenteDuplicado, normalizarNomeCardapio } from '../../Prato'
import type { ComponentePratoInput, NovoPratoInput, PratoPersistir } from '../../Prato'
import type { IValidador } from './IValidador'
import { ValidadorDeComponente, type ComponentePersistir } from './ValidadorDeComponente'
import { NOME_MAX, arredondar2, limparNome, temNoMaximoDuasCasas } from './regrasComuns'

export class ValidadorDePrato implements IValidador<NovoPratoInput, PratoPersistir> {
  private readonly validadorDeComponente: IValidador<ComponentePratoInput, ComponentePersistir>

  constructor(
    validadorDeComponente: IValidador<ComponentePratoInput, ComponentePersistir> = new ValidadorDeComponente()
  ) {
    this.validadorDeComponente = validadorDeComponente
  }

  validar(dados: NovoPratoInput): PratoPersistir {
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
    const vistos = new Set<string>()
    const componentes: PratoPersistir['componentes'] = []

    for (const c of dados.componentes) {
      const componente = this.validadorDeComponente.validar(c)

      if (vistos.has(componente.nomeNormalizado)) {
        throw new Error(mensagemComponenteDuplicado(componente.nome))
      }
      vistos.add(componente.nomeNormalizado)

      componentes.push(componente)
    }

    return {
      nome,
      nomeNormalizado: normalizarNomeCardapio(nome),
      preco: arredondar2(dados.preco),
      componentes
    }
  }
}