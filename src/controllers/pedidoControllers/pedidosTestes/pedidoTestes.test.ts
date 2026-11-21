import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => caminhoBanco } }))

import { ControladorDePedido } from '../ControladorDePedido'
import { ControladorDeItem } from '../../itemControllers/ControladorDeItem'
import { ControladorDeCardapio } from '../../cardapioControllers/ControladorDeCardapio'
import { getDatabase, initDatabase } from '../../../main/database'

const caminhoBanco = mkdtempSync(join(tmpdir(), 'casa-do-almoco-pedidos-'))

beforeAll(() => {
  initDatabase()
  getDatabase().prepare('INSERT INTO user (id_user, nome, email, senha) VALUES (?, ?, ?, ?)').run(
    1, 'Caixa', 'caixa@example.com', 'hash-de-teste'
  )
})

afterAll(() => {
  getDatabase().close()
  rmSync(caminhoBanco, { recursive: true, force: true })
})

const obterIdPedido = (p: unknown): number =>
  (p as { id?: number; idPedido?: number }).id ??
  (p as { id?: number; idPedido?: number }).idPedido ??
  0

function seedCardapioEInsumos() {
  // Insumos no estoque via ControladorDeItem
  const carne = ControladorDeItem.criarItem({
    nome: 'Picanha',
    categoria: 'Carnes',
    preco: 80,
    qtdMinima: 2,
    qtdAtual: 10
  })

  const refrigerante = ControladorDeItem.criarItem({
    nome: 'Refrigerante Lata',
    categoria: 'Bebidas',
    preco: 5,
    qtdMinima: 4,
    qtdAtual: 12
  })

  const pratoCarne = ControladorDeCardapio.criarPrato({
    nome: 'Porção de Picanha',
    preco: 65,
    componentes: [{ nome: 'picanha', quantidade: 1500, unidade: 'g' }]
  }, 1)

  const pratoRefri = ControladorDeCardapio.criarPrato({
    nome: 'Refrigerante',
    preco: 8,
    componentes: [{ nome: refrigerante.nome, quantidade: 1, unidade: 'unid.' }]
  }, 1)

  const pratoCarneId = pratoCarne.id
  const pratoRefriId = pratoRefri.id

  return { carne, refrigerante, pratoCarneId, pratoRefriId }
}

describe('US6 - Controlador de Pedido', () => {
  let carneId: number
  let refriId: number
  let pratoCarneId: number
  let pratoRefriId: number

  beforeEach(() => {
    const db = getDatabase()
    db.exec(`
      DELETE FROM item_pedido;
      DELETE FROM pedido;
      DELETE FROM cardapio_componentes;
      DELETE FROM cardapio_pratos;
      DELETE FROM itens;
    `)

    const seeded = seedCardapioEInsumos()
    carneId = seeded.carne.id
    refriId = seeded.refrigerante.id
    pratoCarneId = seeded.pratoCarneId
    pratoRefriId = seeded.pratoRefriId
  })

  describe('Criação e validações iniciais', () => {
    it('cria pedido com status aberto, calcula valor e aparece na lista de abertos', () => {
      const pedido = ControladorDePedido.criarPedido(1, [
        { pratoId: pratoCarneId, quantidade: 1 },
        { pratoId: pratoRefriId, quantidade: 2 }
      ])
      const pedidoId = obterIdPedido(pedido)

      expect(pedido.status).toBe('aberto')
      expect(pedido.mesa).toBe(1)
      expect(pedido.valor).toBe(81) // 65 + (2 * 8)
      expect(pedido.itens).toHaveLength(2)

      const abertos = ControladorDePedido.listarAbertos()
      expect(abertos).toHaveLength(1)
      expect(obterIdPedido(abertos[0])).toBe(pedidoId)
    })

    it('rejeita pedido sem mesa ou com mesa inválida', () => {
      expect(() =>
        ControladorDePedido.criarPedido(undefined as any, [{ pratoId: pratoRefriId, quantidade: 1 }])
      ).toThrow('A mesa é obrigatória.')

      for (const mesaInvalida of [0, -2, 1.5, NaN]) {
        expect(() =>
          ControladorDePedido.criarPedido(mesaInvalida, [{ pratoId: pratoRefriId, quantidade: 1 }])
        ).toThrow('Informe uma mesa válida')
      }
    })

    it('rejeita pedido sem itens', () => {
      expect(() => ControladorDePedido.criarPedido(1, [])).toThrow(
        'O pedido precisa ter ao menos um item.'
      )
    })

    it('impede criar segundo pedido aberto para a mesma mesa', () => {
      ControladorDePedido.criarPedido(3, [{ pratoId: pratoRefriId, quantidade: 1 }])

      expect(() =>
        ControladorDePedido.criarPedido(3, [{ pratoId: pratoRefriId, quantidade: 2 }])
      ).toThrow('já possui um pedido aberto')
    })

    it('consolida quantidades quando o mesmo prato é enviado mais de uma vez', () => {
      const pedido = ControladorDePedido.criarPedido(2, [
        { pratoId: pratoRefriId, quantidade: 1 },
        { pratoId: pratoRefriId, quantidade: 3 }
      ])

      expect(pedido.itens).toHaveLength(1)
      expect(pedido.itens[0].quantidade).toBe(4)
      expect(pedido.valor).toBe(32)
    })

    it.each([0, -1, NaN])('rejeita quantidade inválida (%s)', (qtdInvalida) => {
      expect(() =>
        ControladorDePedido.criarPedido(1, [{ pratoId: pratoRefriId, quantidade: qtdInvalida }])
      ).toThrow('Informe uma quantidade válida')
    })

    it('rejeita quantidade decimal para prato que não aceita decimal', () => {
      expect(() =>
        ControladorDePedido.criarPedido(1, [{ pratoId: pratoRefriId, quantidade: 1.5 }])
      ).toThrow('não aceita quantidade decimal')
    })
  })

  describe('Atualização de pedido aberto', () => {
    it('atualiza itens e recalcula o valor sem baixar estoque antes do fechamento', () => {
      const criado = ControladorDePedido.criarPedido(4, [
        { pratoId: pratoRefriId, quantidade: 1 }
      ])
      const criadoId = obterIdPedido(criado)

      const atualizado = ControladorDePedido.atualizarPedido(criadoId, [
        { pratoId: pratoRefriId, quantidade: 2 },
        { pratoId: pratoCarneId, quantidade: 1 }
      ])

      expect(atualizado.valor).toBe(81) // (2 * 8) + 65
      expect(atualizado.itens).toHaveLength(2)

      // Estoque não deve alterar na edição de pedido aberto
      expect(ControladorDeItem.buscarPorId(refriId)?.qtdAtual).toBe(12)
      expect(ControladorDeItem.buscarPorId(carneId)?.qtdAtual).toBe(10)
    })

    it('bloqueia atualização quando o pedido já está fechado', () => {
      const criado = ControladorDePedido.criarPedido(5, [
        { pratoId: pratoRefriId, quantidade: 1 }
      ])
      const criadoId = obterIdPedido(criado)

      ControladorDePedido.fecharPedido(criadoId, 'atendente1')

      expect(() =>
        ControladorDePedido.atualizarPedido(criadoId, [{ pratoId: pratoRefriId, quantidade: 3 }])
      ).toThrow('Pedido fechado não pode ser alterado.')
    })
  })

  describe('Fechamento de pedido, estoque e alertas', () => {
    it('fecha pedido, registra responsável e data, baixa composição e dispara alerta de estoque mínimo', () => {
      // Ajusta refrigerante para que 9 unidades consumidas deixem 0 <= qtdMinima (4)
      ControladorDeItem.atualizarQuantidade(refriId, 9)

      const pedido = ControladorDePedido.criarPedido(6, [
        { pratoId: pratoCarneId, quantidade: 2 }, // consome 3.0 de Picanha -> sobra 7.0 (> 2)
        { pratoId: pratoRefriId, quantidade: 9 } // consome 9.0 de Refrigerante -> sobra 0.0 (<= 4)
      ])
      const pedidoId = obterIdPedido(pedido)

      const resultado = ControladorDePedido.fecharPedido(pedidoId, 'caixa_ana')

      expect(resultado.pedido.status).toBe('fechado')
      expect(resultado.pedido.fechadoPor).toBe('caixa_ana')
      expect(resultado.pedido.fechadoEm).toBeInstanceOf(Date)
      expect(resultado.pedido.valor).toBe(202) // (2 * 65) + (9 * 8)

      expect(ControladorDeItem.buscarPorId(carneId)?.qtdAtual).toBe(7)
      expect(ControladorDeItem.buscarPorId(refriId)?.qtdAtual).toBe(0)

      expect(resultado.itensEmAlerta.map((i) => i.id)).toContain(refriId)
      expect(resultado.itensEmAlerta.map((i) => i.id)).not.toContain(carneId)
    })

    it('bloqueia fechamento e não baixa estoque quando algum insumo é insuficiente', () => {
      // Picanha tem 10 disponíveis; 7 porções exigem 10.5
      const pedido = ControladorDePedido.criarPedido(7, [
        { pratoId: pratoCarneId, quantidade: 7 }
      ])
      const pedidoId = obterIdPedido(pedido)

      expect(() => ControladorDePedido.fecharPedido(pedidoId, 'caixa_ana')).toThrow(
        'Estoque insuficiente para:'
      )

      const lido = ControladorDePedido.buscarPorId(pedidoId)
      expect(lido?.status).toBe('aberto')
      expect(ControladorDeItem.buscarPorId(carneId)?.qtdAtual).toBe(10)
    })

    it('mantém o pedido aberto se o nome do componente apontar para mais de um insumo', () => {
      ControladorDeItem.criarItem({
        nome: 'Refrigerante Lata',
        categoria: 'Alimentos Não Perecíveis',
        preco: 1,
        qtdMinima: 1,
        qtdAtual: 20
      })
      const pedido = ControladorDePedido.criarPedido(8, [{ pratoId: pratoRefriId, quantidade: 2 }])
      const id = obterIdPedido(pedido)

      expect(() => ControladorDePedido.fecharPedido(id, 1)).toThrow('um único item de estoque')
      expect(ControladorDePedido.buscarPorId(id)?.status).toBe('aberto')
      expect(ControladorDeItem.buscarPorId(refriId)?.qtdAtual).toBe(12)
    })

    it('impede fechar o mesmo pedido duas vezes ou baixar estoque em duplicidade', () => {
      const pedido = ControladorDePedido.criarPedido(8, [
        { pratoId: pratoRefriId, quantidade: 2 }
      ])
      const pedidoId = obterIdPedido(pedido)

      ControladorDePedido.fecharPedido(pedidoId, 'caixa_ana')

      expect(() => ControladorDePedido.fecharPedido(pedidoId, 'caixa_ana')).toThrow(
        'Este pedido já foi fechado.'
      )
      expect(ControladorDeItem.buscarPorId(refriId)?.qtdAtual).toBe(10)
    })
  })
})
