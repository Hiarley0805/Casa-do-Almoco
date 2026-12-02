import { QueryCardapio } from './queryCardapio'

export const CardapioFacade = {
  listarPratos: QueryCardapio.listarPratos,
  buscarPratoPorId: QueryCardapio.buscarPratoPorId,
  nomeEmUso: QueryCardapio.nomeEmUso,
  inserirPrato: QueryCardapio.inserirPrato,
  substituirPrato: QueryCardapio.substituirPrato,
  removerPrato: QueryCardapio.removerPrato
}
