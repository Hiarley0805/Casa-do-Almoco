// src/renderer/validators/validacaoItem.ts
// Regras puras de validação de item, usadas pelo front (sem dependência de React nem de Node).

export const ERROS = {
  NOME_OBRIGATORIO: 'O CAMPO NOME DO ITEM É OBRIGATÓRIO',
  SO_NUMEROS: 'O NOME NÃO PODE CONTER SÓ NÚMEROS E SINAIS!',
  PRECO_INVALIDO: 'O CAMPO PREÇO É OBRIGATÓRIO E DEVE SER MAIOR QUE ZERO',
  QTD_MINIMA_OBRIGATORIA: 'O CAMPO QUANTIDADE MÍNIMA É OBRIGATÓRIO',
  QTD_MINIMA_INVALIDA: 'REJEITADO: INSIRA UM VALOR DE QUANTIDADE MÍNIMA VÁLIDO E MAIOR QUE ZERO',
  QTD_NAO_INTEIRA: 'ESSA CATEGORIA NÃO ACEITA QUANTIDADE DECIMAL. USE UM NÚMERO INTEIRO.',
  ITEM_DUPLICADO: 'ITEM JÁ EXISTENTE! IMPEDIDO DUPLICIDADE. POR FAVOR, EDITE O ITEM EXISTENTE.',
} as const;

// Dados como vêm do formulário (tudo string)
export interface CamposFormulario {
  nome: string;
  preco: string;
  qtdMinima: string;
}

// Verifica se nome, preço e quantidade mínima foram preenchidos.
// Retorna o erro do primeiro campo que faltar, ou null se estiver tudo preenchido.
export function validarCamposPreenchidos({ nome, preco, qtdMinima }: CamposFormulario): string | null {
  if (nome.trim() === '') return ERROS.NOME_OBRIGATORIO;
  if (preco.trim() === '') return ERROS.PRECO_INVALIDO;
  if (qtdMinima.trim() === '') return ERROS.QTD_MINIMA_OBRIGATORIA;
  return null;
}

// Exige pelo menos uma letra (inclui acentuadas).
// Rejeita "123", "###" e "12-34". Aceita "Coca 2L" e "Arroz 5kg".
export function validarNome(nome: string): string | null {
  if (!/\p{L}/u.test(nome)) return ERROS.SO_NUMEROS;
  return null;
}

export function validarPreco(preco: string): string | null {
  const precoNum = parseFloat(preco);
  if (isNaN(precoNum) || precoNum <= 0) return ERROS.PRECO_INVALIDO;
  return null;
}

export function validarQtdMinima(qtdMinima: string): string | null {
  const qtdNum = parseFloat(qtdMinima);
  if (isNaN(qtdNum) || qtdNum <= 0) return ERROS.QTD_MINIMA_INVALIDA;
  return null;
}

// Executa tudo na ordem: preenchido → nome → preço → quantidade mínima.
// Retorna o primeiro erro encontrado, ou null se o formulário for válido.
export function validarFormulario(campos: CamposFormulario): string | null {
  return (
    validarCamposPreenchidos(campos) ??
    validarNome(campos.nome) ??
    validarPreco(campos.preco) ??
    validarQtdMinima(campos.qtdMinima)
  );
}

// Categorias que aceitam valores decimais (medidas em kg).
// As demais (Bebidas, Alimentos Não Perecíveis) só aceitam inteiros.
export function categoriaAceitaDecimal(categoria: string): boolean {
  return categoria === 'Carnes' || categoria === 'Vegetais';
}

// Valida quantidade conforme a categoria:
// - Se aceita decimal, exige > 0
// - Se não aceita, exige número inteiro >= 1
export function validarQtdPorCategoria(
  qtd: string,
  categoria: string
): string | null {
  const num = parseFloat(qtd);
  if (isNaN(num) || num <= 0) {
    return ERROS.QTD_MINIMA_INVALIDA;
  }
  if (!categoriaAceitaDecimal(categoria) && !Number.isInteger(num)) {
    return ERROS.QTD_NAO_INTEIRA;
  }
  return null;
}