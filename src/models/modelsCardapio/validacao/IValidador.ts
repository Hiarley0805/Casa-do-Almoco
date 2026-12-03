/**
 * Contrato comum de todas as validações do cardápio.
 * Cada regra recebe uma entrada qualquer e devolve o valor já validado
 * (ou lança Error), então podem ser trocadas ou combinadas sem mudar quem as usa.
 */
export interface IValidador<TEntrada, TSaida> {
  validar(entrada: TEntrada): TSaida
}