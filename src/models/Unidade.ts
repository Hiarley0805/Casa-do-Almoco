export const UNIDADES_ESTOQUE = ['kg', 'g', 'L', 'ml', 'unid.', 'sacos', 'caixas'] as const

export type UnidadeEstoque = (typeof UNIDADES_ESTOQUE)[number]

export function unidadeEstoqueValida(unidade: unknown): unidade is UnidadeEstoque {
  return UNIDADES_ESTOQUE.some((opcao) => opcao === unidade)
}

export function unidadeLegada(categoria: string): UnidadeEstoque {
  if (categoria === 'Carnes' || categoria === 'Vegetais') return 'kg'
  return categoria === 'Alimentos Não Perecíveis' ? 'sacos' : 'unid.'
}

const unidadesMassa = ['kg', 'g'] as const
const unidadesVolume = ['L', 'ml'] as const

export function unidadesCompativeis(unidade: UnidadeEstoque): readonly UnidadeEstoque[] {
  if (unidade === 'kg' || unidade === 'g') return unidadesMassa
  if (unidade === 'L' || unidade === 'ml') return unidadesVolume
  return [unidade]
}

export function unidadeAceitaDecimal(unidade: UnidadeEstoque): boolean {
  return unidadesCompativeis(unidade).length > 1
}

export function validarPrecisaoQtd(qtd: number, unidade: UnidadeEstoque): void {
  if (!unidadeAceitaDecimal(unidade) && !Number.isInteger(qtd)) {
    throw new Error('Essa unidade não aceita quantidade decimal. Use um número inteiro.')
  }
}

export function converterQuantidade(
  quantidade: number,
  origem: string,
  destino: UnidadeEstoque
): number | null {
  if (origem === destino) return quantidade
  if (!unidadesCompativeis(destino).some((unidade) => unidade === origem)) return null
  return destino === 'kg' || destino === 'L' ? quantidade / 1000 : quantidade * 1000
}

export function arredondarQtd(valor: number): number {
  return Math.round(valor * 1000) / 1000
}
