export type { ConsumoInsumo, IItemVendavel } from './IItemVendavel'
export { PratoBase, ItemEstoqueBase, ItemAvulsoBase } from './ComponentesBase'
export { ItemVendavelDecorator } from './ItemVendavelDecorator'
export {
  AdicionalComponenteDecorator,
  AdicionalEstoqueDecorator,
  AdicionalLivreDecorator,
  DescontoItemDecorator
} from './AdicionalDecorators'
export {
  aplicarDecorators,
  consolidarConsumoItemVendavel,
  type AdicionalResolvido
} from './montarItemVendavel'
