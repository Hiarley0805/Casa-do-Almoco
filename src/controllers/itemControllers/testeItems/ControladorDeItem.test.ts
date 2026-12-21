import { describe, it, expect, beforeEach, vi } from 'vitest'

vi.mock('../../../main/database', async () => {
  const Database = (await import('better-sqlite3')).default
  const db = new Database(':memory:')

  db.exec(`
    CREATE TABLE itens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      categoria TEXT NOT NULL,
      unidade TEXT NOT NULL DEFAULT 'unid.',
      preco REAL NOT NULL DEFAULT 0 CHECK(preco >= 0),
      qtd_atual REAL NOT NULL DEFAULT 0 CHECK(qtd_atual >= 0),
      qtd_minima REAL NOT NULL CHECK(qtd_minima > 0),
      criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
      atualizado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(nome, categoria)
    );
    CREATE TABLE historico_item_estoque (
      id INTEGER PRIMARY KEY AUTOINCREMENT, item_estoque_id INTEGER, user_id INTEGER,
      item_nome TEXT NOT NULL, tipo TEXT NOT NULL, quantidade REAL NOT NULL,
      unidade TEXT NOT NULL, responsavel TEXT NOT NULL, data_hora DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE cardapio_componentes (item_id INTEGER, nome TEXT NOT NULL, unidade TEXT NOT NULL);
    CREATE TABLE item_pedido (item_estoque_id INTEGER REFERENCES itens(id));
  `)

  return { getDatabase: () => db, initDatabase: () => db }
})

import { ControladorDeItem } from '../ControladorDeItem'
import { getDatabase } from '../../../main/database'

describe('US1 - Cadastro de itens no estoque', () => {
  beforeEach(() => {
    getDatabase().exec('DELETE FROM itens')
  })

  it('CA1 - item salvo aparece na listagem com os dados corretos', () => {
    ControladorDeItem.criarItem({
      nome: 'Arroz',
      categoria: 'Alimentos Não Perecíveis',
      preco: 20,
      qtdMinima: 10
    })

    const itens = ControladorDeItem.listarItens()

    expect(itens).toHaveLength(1)
    expect(itens[0].nome).toBe('Arroz')
    expect(itens[0].categoria).toBe('Alimentos Não Perecíveis')
    expect(itens[0].preco).toBe(20)
    expect(itens[0].qtdMinima).toBe(10)
    expect(itens[0].qtdAtual).toBe(0)
  })

  it('CA2 - qtdMinima ausente é rejeitada', () => {
    expect(() =>
      ControladorDeItem.criarItem({
        nome: 'Feijão',
        categoria: 'Alimentos Não Perecíveis',
        preco: 9,
        qtdMinima: undefined as any
      })
    ).toThrow('A quantidade mínima deve ser maior que zero.')
  })

  it('CA3.1 - qtdMinima igual a zero é rejeitada', () => {
    expect(() =>
      ControladorDeItem.criarItem({
        nome: 'Feijão',
        categoria: 'Alimentos Não Perecíveis',
        preco: 9,
        qtdMinima: 0
      })
    ).toThrow('A quantidade mínima deve ser maior que zero.')
  })

  it('CA3.2 - qtdMinima negativa é rejeitada', () => {
    expect(() =>
      ControladorDeItem.criarItem({
        nome: 'Feijão',
        categoria: 'Alimentos Não Perecíveis',
        preco: 9,
        qtdMinima: -3
      })
    ).toThrow('A quantidade mínima deve ser maior que zero.')
  })

  it('CA4 - nome duplicado na mesma categoria é bloqueado', () => {
    ControladorDeItem.criarItem({
      nome: 'Arroz',
      categoria: 'Alimentos Não Perecíveis',
      preco: 20,
      qtdMinima: 10
    })

    expect(() =>
      ControladorDeItem.criarItem({
        nome: 'Arroz',
        categoria: 'Alimentos Não Perecíveis',
        preco: 25,
        qtdMinima: 15
      })
    ).toThrow('ITEM JÁ EXISTENTE!')
  })

  it('CA5 - quantidade atualizada persiste e é lida de volta', () => {
    const item = ControladorDeItem.criarItem({
      nome: 'Arroz',
      categoria: 'Alimentos Não Perecíveis',
      preco: 20,
      qtdMinima: 10
    })

    ControladorDeItem.atualizarQuantidade(item.id, 30)

    const lidoDeNovo = ControladorDeItem.buscarPorId(item.id)
    expect(lidoDeNovo?.qtdAtual).toBe(30)
  })
})

describe('US2 - Movimentação de estoque', () => {
  it('arredonda cadastro, entradas, saídas e ajustes conforme a unidade do estoque', () => {
    const item = ControladorDeItem.criarItem({
      nome: 'Óleo',
      categoria: 'Alimentos Não Perecíveis',
      unidade: 'L',
      preco: 8,
      qtdAtual: 0.1 + 0.2,
      qtdMinima: 0.05
    })

    expect(item.qtdAtual).toBe(0.3)
    expect(ControladorDeItem.registrarSaida(item.id, 0.25).qtdAtual).toBe(0.05)
    expect(ControladorDeItem.registrarEntrada(item.id, 0.1).qtdAtual).toBe(0.15)
    expect(ControladorDeItem.atualizarQuantidade(item.id, 0.1 + 0.2).qtdAtual).toBe(0.3)
  })

  let id: number

  beforeEach(() => {
    getDatabase().exec('DELETE FROM itens')
    id = ControladorDeItem.criarItem({
      nome: 'Arroz',
      categoria: 'Alimentos Não Perecíveis',
      preco: 20,
      qtdMinima: 5,
      qtdAtual: 10
    }).id
  })

  it('CA1 - entrada soma ao valor atual', () => {
    ControladorDeItem.registrarEntrada(id, 5)

    expect(ControladorDeItem.buscarPorId(id)?.qtdAtual).toBe(15)
  })

  it('CA2 - saída subtrai do valor atual', () => {
    ControladorDeItem.registrarSaida(id, 4)

    expect(ControladorDeItem.buscarPorId(id)?.qtdAtual).toBe(6)
  })

  it('CA3 - saída maior que o disponível é bloqueada', () => {
    expect(() => ControladorDeItem.registrarSaida(id, 15)).toThrow('Quantidade insuficiente')

    expect(ControladorDeItem.buscarPorId(id)?.qtdAtual).toBe(10)
  })

  it.each([0, -5])('CA4 - quantidade zero ou negativa é rejeitada', (valor) => {
    expect(() => ControladorDeItem.registrarEntrada(id, valor)).toThrow('maior que zero')
    expect(() => ControladorDeItem.registrarSaida(id, valor)).toThrow('maior que zero')
  })

  it('CA5 - consulta mostra o novo valor logo após a movimentação', () => {
    ControladorDeItem.registrarEntrada(id, 5)
    expect(ControladorDeItem.buscarPorId(id)?.qtdAtual).toBe(15)

    ControladorDeItem.registrarSaida(id, 3)
    expect(ControladorDeItem.buscarPorId(id)?.qtdAtual).toBe(12)
  })
})

describe('[Regra Adicional] Validação de Categoria', () => {
  beforeEach(() => {
    getDatabase().exec('DELETE FROM itens')
  })

  it('bebida rejeita quantidade mínima decimal no cadastro', () => {
    expect(() =>
      ControladorDeItem.criarItem({
        nome: 'Coca-Cola Lata',
        categoria: 'Bebidas',
        preco: 5,
        qtdMinima: 2.5
      })
    ).toThrow('não aceita quantidade decimal')
  })

  it('alimento não perecível rejeita quantidade mínima decimal no cadastro', () => {
    expect(() =>
      ControladorDeItem.criarItem({
        nome: 'Feijão Preto',
        categoria: 'Alimentos Não Perecíveis',
        preco: 9,
        qtdMinima: 1.5
      })
    ).toThrow('não aceita quantidade decimal')
  })

  it('carne aceita quantidade mínima decimal no cadastro', () => {
    const item = ControladorDeItem.criarItem({
      nome: 'Picanha Bovina',
      categoria: 'Carnes',
      preco: 89,
      qtdMinima: 2.5
    })
    expect(item.qtdMinima).toBe(2.5)
  })

  it('bebida rejeita saída com decimal', () => {
    const item = ControladorDeItem.criarItem({
      nome: 'Suco de Laranja',
      categoria: 'Bebidas',
      preco: 7,
      qtdMinima: 10,
      qtdAtual: 20
    })
    expect(() => ControladorDeItem.registrarSaida(item.id, 2.5))
      .toThrow('não aceita quantidade decimal')
  })

  it('carne aceita entrada com decimal', () => {
    const item = ControladorDeItem.criarItem({
      nome: 'Costela Bovina',
      categoria: 'Carnes',
      preco: 45,
      qtdMinima: 1,
      qtdAtual: 5
    })
    const resultado = ControladorDeItem.registrarEntrada(item.id, 1.5)
    expect(resultado.qtdAtual).toBe(6.5)
  })
})

describe('US4 - Alertas de estoque mínimo e função notificacao', () => {
  beforeEach(() => {
    getDatabase().exec('DELETE FROM itens')
  })

  it('função notificacao retorna o item com flag vermelha quando qtdAtual <= qtdMinima e null quando acima', () => {
    const itemAbaixo = ControladorDeItem.criarItem({
      nome: 'Feijão Carioca',
      categoria: 'Alimentos Não Perecíveis',
      preco: 8,
      qtdMinima: 10,
      qtdAtual: 4
    })

    const alertaAbaixo = ControladorDeItem.notificacao(itemAbaixo)
    expect(alertaAbaixo).not.toBeNull()
    expect(alertaAbaixo?.id).toBe(itemAbaixo.id)
    expect(alertaAbaixo?.nome).toBe('Feijão Carioca')
    expect(alertaAbaixo?.flag).toBe('vermelha')
    expect(alertaAbaixo?.emAlerta).toBe(true)

    const itemIgual = ControladorDeItem.atualizarQuantidade(itemAbaixo.id, 10)
    const alertaIgual = ControladorDeItem.notificacao(itemIgual)
    expect(alertaIgual).not.toBeNull()
    expect(alertaIgual?.flag).toBe('vermelha')

    const itemAcima = ControladorDeItem.atualizarQuantidade(itemAbaixo.id, 11)
    const semAlerta = ControladorDeItem.notificacao(itemAcima)
    expect(semAlerta).toBeNull()
  })

  it('CA1 - atualização de estoque para valor menor ou igual ao mínimo gera alerta com flag vermelha', () => {
    const item = ControladorDeItem.criarItem({
      nome: 'Óleo de Soja',
      categoria: 'Alimentos Não Perecíveis',
      preco: 7,
      qtdMinima: 5,
      qtdAtual: 8
    })

    expect(ControladorDeItem.listarNotificacoes()).toHaveLength(0)

    // Atinge exatamente a quantidade mínima (5 <= 5)
    ControladorDeItem.registrarSaida(item.id, 3)
    let alertas = ControladorDeItem.listarNotificacoes()
    expect(alertas).toHaveLength(1)
    expect(alertas[0].id).toBe(item.id)
    expect(alertas[0].flag).toBe('vermelha')

    // Fica abaixo da quantidade mínima (3 <= 5)
    ControladorDeItem.registrarSaida(item.id, 2)
    alertas = ControladorDeItem.listarNotificacoes()
    expect(alertas).toHaveLength(1)
    expect(alertas[0].qtdAtual).toBe(3)
    expect(alertas[0].flag).toBe('vermelha')
  })

  it('CA2 - múltiplos itens em estado de alerta simultaneamente são todos listados para a dashboard', () => {
    const arroz = ControladorDeItem.criarItem({
      nome: 'Arroz Branco',
      categoria: 'Alimentos Não Perecíveis',
      preco: 25,
      qtdMinima: 10,
      qtdAtual: 3
    })

    const carne = ControladorDeItem.criarItem({
      nome: 'Alcatra',
      categoria: 'Carnes',
      preco: 49.9,
      qtdMinima: 5,
      qtdAtual: 5
    })

    ControladorDeItem.criarItem({
      nome: 'Água Mineral',
      categoria: 'Bebidas',
      preco: 3,
      qtdMinima: 10,
      qtdAtual: 25
    })

    const suco = ControladorDeItem.criarItem({
      nome: 'Suco Natural',
      categoria: 'Bebidas',
      preco: 6,
      qtdMinima: 8,
      qtdAtual: 2
    })

    const alertas = ControladorDeItem.listarNotificacoes()
    const idsEmAlerta = alertas.map((a) => a.id)

    expect(alertas).toHaveLength(3)
    expect(idsEmAlerta).toContain(arroz.id)
    expect(idsEmAlerta).toContain(carne.id)
    expect(idsEmAlerta).toContain(suco.id)
    expect(alertas.every((a) => a.flag === 'vermelha')).toBe(true)
  })

  it('CA3 - quando item em alerta é reabastecido acima do mínimo, o alerta é removido automaticamente', () => {
    const item1 = ControladorDeItem.criarItem({
      nome: 'Tomate',
      categoria: 'Vegetais',
      preco: 6,
      qtdMinima: 5,
      qtdAtual: 2
    })

    const item2 = ControladorDeItem.criarItem({
      nome: 'Cebola',
      categoria: 'Vegetais',
      preco: 5,
      qtdMinima: 4,
      qtdAtual: 1
    })

    expect(ControladorDeItem.listarNotificacoes()).toHaveLength(2)

    // Reabastece Tomate para 8 kg (acima do mínimo de 5 kg)
    ControladorDeItem.registrarEntrada(item1.id, 6)

    const alertasRestantes = ControladorDeItem.listarNotificacoes()
    expect(alertasRestantes).toHaveLength(1)
    expect(alertasRestantes[0].id).toBe(item2.id)
  })

  it('chama notificacao toda vez que houver alteração no item e emite evento para a dashboard', () => {
    const spyNotificacao = vi.spyOn(ControladorDeItem, 'notificacao')
    const eventosRecebidos: Array<{ id?: number; flag?: string; total: number }> = []

    const cancelar = ControladorDeItem.aoNotificar((notificacao, notificacoes) => {
      eventosRecebidos.push({
        id: notificacao?.id,
        flag: notificacao?.flag,
        total: notificacoes.length
      })
    })

    const item = ControladorDeItem.criarItem({
      nome: 'Macarrão',
      categoria: 'Alimentos Não Perecíveis',
      preco: 4.5,
      qtdMinima: 5,
      qtdAtual: 10
    })
    expect(spyNotificacao).toHaveBeenCalledTimes(1)

    ControladorDeItem.registrarSaida(item.id, 6) // vai para 4 (<= 5) -> alerta vermelho
    expect(spyNotificacao).toHaveBeenCalledTimes(2)

    ControladorDeItem.registrarEntrada(item.id, 5) // vai para 9 (> 5) -> remove alerta
    expect(spyNotificacao).toHaveBeenCalledTimes(3)

    ControladorDeItem.atualizarQuantidade(item.id, 2) // vai para 2 (<= 5) -> alerta vermelho
    expect(spyNotificacao).toHaveBeenCalledTimes(4)

    expect(eventosRecebidos).toEqual([
      { id: undefined, flag: undefined, total: 0 },
      { id: item.id, flag: 'vermelha', total: 1 },
      { id: undefined, flag: undefined, total: 0 },
      { id: item.id, flag: 'vermelha', total: 1 }
    ])

    cancelar()
    spyNotificacao.mockRestore()
  })
})

describe('[Extra] Edição de preço do item', () => {
  beforeEach(() => {
    getDatabase().exec('DELETE FROM itens')
  })

  const novoItem = () =>
    ControladorDeItem.criarItem({
      nome: 'Arroz',
      categoria: 'Alimentos Não Perecíveis',
      preco: 20,
      qtdMinima: 10,
      qtdAtual: 30
    })

  it('atualiza o preço, persiste e não altera as outras colunas', () => {
    const item = novoItem()

    const atualizado = ControladorDeItem.atualizarPreco(item.id, 25.5)
    expect(atualizado.preco).toBe(25.5)

    const lido = ControladorDeItem.buscarPorId(item.id)
    expect(lido?.preco).toBe(25.5)
    expect(lido?.nome).toBe('Arroz')
    expect(lido?.categoria).toBe('Alimentos Não Perecíveis')
    expect(lido?.qtdAtual).toBe(30)
    expect(lido?.qtdMinima).toBe(10)
  })

  it('arredonda o preço para 2 casas decimais', () => {
    const item = novoItem()
    expect(ControladorDeItem.atualizarPreco(item.id, 19.999).preco).toBe(20)
    expect(ControladorDeItem.atualizarPreco(item.id, 10.126).preco).toBe(10.13)
  })

  it('aceita preço igual a zero', () => {
    const item = novoItem()
    expect(ControladorDeItem.atualizarPreco(item.id, 0).preco).toBe(0)
  })

  it('rejeita preço negativo e mantém o preço antigo', () => {
    const item = novoItem()
    expect(() => ControladorDeItem.atualizarPreco(item.id, -1)).toThrow(
      'O preço não pode ser negativo.'
    )
    expect(ControladorDeItem.buscarPorId(item.id)?.preco).toBe(20)
  })

  it('rejeita NaN, Infinity e valores que não são número (IPC não valida tipos)', () => {
    const item = novoItem()
    expect(() => ControladorDeItem.atualizarPreco(item.id, NaN)).toThrow(
      'O preço deve ser um número válido.'
    )
    expect(() => ControladorDeItem.atualizarPreco(item.id, Infinity)).toThrow(
      'O preço deve ser um número válido.'
    )
    expect(() => ControladorDeItem.atualizarPreco(item.id, '12' as any)).toThrow(
      'O preço deve ser um número válido.'
    )
    expect(ControladorDeItem.buscarPorId(item.id)?.preco).toBe(20)
  })

  it('rejeita preço que causaria overflow de ponto flutuante ou valor muito alto', () => {
    const item = novoItem()

    // 1e308 passa no Number.isFinite inicial, mas estoura ao multiplicar por 100
    expect(() => ControladorDeItem.atualizarPreco(item.id, 1e308)).toThrow(
      'O preço informado é grande demais.'
    )

    // Valor acima do teto comercial (1 milhão)
    expect(() => ControladorDeItem.atualizarPreco(item.id, 1000001)).toThrow(
      'O preço máximo permitido é R$ 1.000.000,00.'
    )

    expect(ControladorDeItem.buscarPorId(item.id)?.preco).toBe(20)
  })

  it('rejeita item inexistente', () => {
    expect(() => ControladorDeItem.atualizarPreco(999, 10)).toThrow('Item não encontrado.')
  })

  it('item em alerta continua em alerta e a lista de alertas traz o preço novo', () => {
    const item = ControladorDeItem.criarItem({
      nome: 'Feijão',
      categoria: 'Alimentos Não Perecíveis',
      preco: 8,
      qtdMinima: 10,
      qtdAtual: 2
    })

    ControladorDeItem.atualizarPreco(item.id, 9.5)

    const alertas = ControladorDeItem.listarNotificacoes()
    expect(alertas).toHaveLength(1)
    expect(alertas[0].id).toBe(item.id)
    expect(alertas[0].preco).toBe(9.5)
  })
})

describe('[Extra] Remoção de item do estoque', () => {
  beforeEach(() => {
    getDatabase().exec('DELETE FROM itens')
  })

  it('remove item sem estoque e ele some da listagem', () => {
    const item = ControladorDeItem.criarItem({
      nome: 'Arroz',
      categoria: 'Alimentos Não Perecíveis',
      preco: 20,
      qtdMinima: 10
    })

    expect(ControladorDeItem.removerItem(item.id)).toBe(true)
    expect(ControladorDeItem.buscarPorId(item.id)).toBeNull()
    expect(ControladorDeItem.listarItens()).toHaveLength(0)
  })

  it('bloqueia a remoção de item com estoque maior que zero', () => {
    const item = ControladorDeItem.criarItem({
      nome: 'Arroz',
      categoria: 'Alimentos Não Perecíveis',
      preco: 20,
      qtdMinima: 10,
      qtdAtual: 5
    })

    expect(() => ControladorDeItem.removerItem(item.id)).toThrow(
      'Não é possível remover um item com estoque'
    )
    expect(ControladorDeItem.buscarPorId(item.id)).not.toBeNull()
  })

  it('permite remover depois que a saída zera o estoque', () => {
    const item = ControladorDeItem.criarItem({
      nome: 'Arroz',
      categoria: 'Alimentos Não Perecíveis',
      preco: 20,
      qtdMinima: 10,
      qtdAtual: 5
    })

    ControladorDeItem.registrarSaida(item.id, 5)

    expect(ControladorDeItem.removerItem(item.id)).toBe(true)
    expect(ControladorDeItem.buscarPorId(item.id)).toBeNull()
  })

  it('rejeita item inexistente', () => {
    expect(() => ControladorDeItem.removerItem(999)).toThrow('Item não encontrado.')
  })

  it('os demais itens permanecem intactos', () => {
    const a = ControladorDeItem.criarItem({
      nome: 'Arroz',
      categoria: 'Alimentos Não Perecíveis',
      preco: 20,
      qtdMinima: 10
    })
    const b = ControladorDeItem.criarItem({
      nome: 'Feijão',
      categoria: 'Alimentos Não Perecíveis',
      preco: 9,
      qtdMinima: 5,
      qtdAtual: 8
    })

    ControladorDeItem.removerItem(a.id)

    const restantes = ControladorDeItem.listarItens()
    expect(restantes).toHaveLength(1)
    expect(restantes[0].id).toBe(b.id)
    expect(restantes[0].nome).toBe('Feijão')
    expect(restantes[0].preco).toBe(9)
    expect(restantes[0].qtdAtual).toBe(8)
  })

  it('o alerta do item removido sai da lista de alertas', () => {
    const item = ControladorDeItem.criarItem({
      nome: 'Arroz',
      categoria: 'Alimentos Não Perecíveis',
      preco: 20,
      qtdMinima: 10
    })
    expect(ControladorDeItem.listarNotificacoes()).toHaveLength(1)

    ControladorDeItem.removerItem(item.id)

    expect(ControladorDeItem.listarNotificacoes()).toHaveLength(0)
  })
})

describe('Última atualização do estoque (Dashboard)', () => {
  beforeEach(() => {
    getDatabase().exec('DELETE FROM itens')
  })

  const novoItem = (nome: string) =>
    ControladorDeItem.criarItem({
      nome,
      categoria: 'Alimentos Não Perecíveis',
      preco: 10,
      qtdMinima: 5,
      qtdAtual: 10
    })

  const fixarData = (id: number, valor: string | null) =>
    getDatabase().prepare('UPDATE itens SET atualizado_em = ? WHERE id = ?').run(valor, id)

  it('tabela vazia retorna null', () => {
    expect(ControladorDeItem.obterUltimaAtualizacaoEstoque()).toBeNull()
  })

  it('item recém-criado retorna ISO UTC com Z, sem deslocamento de fuso', () => {
    novoItem('Arroz')

    const resultado = ControladorDeItem.obterUltimaAtualizacaoEstoque()

    expect(resultado).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)
    expect(Math.abs(Date.now() - new Date(resultado as string).getTime())).toBeLessThan(60_000)
  })

  it('com datas diferentes retorna a mais recente', () => {
    const a = novoItem('Arroz')
    const b = novoItem('Feijão')
    fixarData(a.id, '2026-11-01 10:00:00')
    fixarData(b.id, '2026-11-05 14:30:00')

    expect(ControladorDeItem.obterUltimaAtualizacaoEstoque()).toBe('2026-11-05T14:30:00Z')
  })

  it('valor já em ISO é devolvido sem alteração', () => {
    const a = novoItem('Arroz')
    fixarData(a.id, '2026-11-05T14:30:00.000Z')

    expect(ControladorDeItem.obterUltimaAtualizacaoEstoque()).toBe('2026-11-05T14:30:00.000Z')
  })

  it('valor fora de formato retorna null', () => {
    const a = novoItem('Arroz')
    fixarData(a.id, 'data-invalida')

    expect(ControladorDeItem.obterUltimaAtualizacaoEstoque()).toBeNull()
  })

  it('atualizado_em nulo retorna null', () => {
    const a = novoItem('Arroz')
    fixarData(a.id, null)

    expect(ControladorDeItem.obterUltimaAtualizacaoEstoque()).toBeNull()
  })
})
