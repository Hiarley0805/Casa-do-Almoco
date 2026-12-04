import { UNIDADES_PERMITIDAS, normalizarNomeCardapio } from '../../Prato'
import type { ComponentePratoInput, PratoPersistir } from '../../Prato'
import { unidadeEstoqueValida, validarCasasDecimaisQtd, validarPrecisaoQtd } from '../../Unidade'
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
    validarCasasDecimaisQtd(c.quantidade)
    if (unidadeEstoqueValida(c.unidade)) validarPrecisaoQtd(c.quantidade, c.unidade)
    if (c.itemId !== undefined && (!Number.isSafeInteger(c.itemId) || c.itemId <= 0)) {
      throw new Error(`O ingrediente "${nomeComp}" não foi encontrado no estoque.`)
    }

    const precoComp = c.itemId === undefined ? c.preco : undefined
    if (
      precoComp !== undefined &&
      (typeof precoComp !== 'number' || !Number.isFinite(precoComp) || precoComp < 0)
    ) {
      throw new Error(`O preço do componente "${nomeComp}" é inválido.`)
    }

    return {
      itemId: c.itemId,
      nome: nomeComp,
      nomeNormalizado: normalizarNomeCardapio(nomeComp),
      quantidade: c.quantidade,
      unidade: c.unidade,
      preco: precoComp === undefined ? undefined : arredondar2(precoComp)
    }
  }
}