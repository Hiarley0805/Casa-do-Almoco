import type { ItemData } from '../../../preload/index.d';

/**
 * Cuida da pesquisa e do filtro de categoria da tela de Estoque.
 *
 * Regras:
 * - A pesquisa compara letra por letra desde o INÍCIO do nome (startsWith).
 *   "arr" encontra "Arroz", mas "arz", "arrozz" ou "carr" não.
 * - Ignora maiúsculas/minúsculas, acentos e espaços nas pontas.
 * - O item só aparece se bater com a pesquisa E com a categoria selecionada.
 */
export default class PesquisaEstoque {
  private static readonly TODAS_AS_CATEGORIAS = 'todas as categorias';

  /** Remove acentos, espaços nas pontas e converte para minúsculas. */
  private static normalizar(texto: string): string {
    return texto
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  /** O nome do item começa com o texto digitado? */
  private static bateuPesquisa(item: ItemData, pesquisa: string): boolean {
    const termo = PesquisaEstoque.normalizar(pesquisa);
    return PesquisaEstoque.normalizar(item.nome).startsWith(termo);
  }

  /** O item pertence à categoria selecionada no select? */
  private static bateuCategoria(item: ItemData, categoriaFiltro: string): boolean {
    const filtro = categoriaFiltro.trim().toLowerCase();
    const categoriaDoItem = item.categoria ? item.categoria.trim().toLowerCase() : '';

    return filtro === PesquisaEstoque.TODAS_AS_CATEGORIAS || categoriaDoItem === filtro;
  }

  /** Retorna só os itens que passam na pesquisa e na categoria. */
  static filtrar(itens: ItemData[], pesquisa: string, categoriaFiltro: string): ItemData[] {
    return itens.filter(
      (item) =>
        PesquisaEstoque.bateuPesquisa(item, pesquisa) &&
        PesquisaEstoque.bateuCategoria(item, categoriaFiltro)
    );
  }
}