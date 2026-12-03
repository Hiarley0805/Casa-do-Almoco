import { UNIDADES_PERMITIDAS, normalizarNomeCardapio } from '../../Prato'
import type { ComponentePratoInput, PratoPersistir } from '../../Prato'
import type { IValidador } from './IValidador'
import { NOME_MAX, arredondar2, limparNome } from './regrasComuns'

export type ComponentePersistir = PratoPersistir['componentes'][number]

export class ValidadorDeComponente implements IValidador<ComponentePratoInput, ComponentePersistir> {
  validar(c: ComponentePratoInput): ComponentePersistir {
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

    const precoComp = c.preco === undefined ? 0 : c.preco
    if (typeof precoComp !== 'number' || !Number.isFinite(precoComp) || precoComp < 0) {
      throw new Error(`O preço do componente "${nomeComp}" é inválido.`)
    }

    return {
      nome: nomeComp,
      nomeNormalizado: normalizarNomeCardapio(nomeComp),
      quantidade: c.quantidade,
      unidade: c.unidade,
      preco: arredondar2(precoComp)
    }
  }
}