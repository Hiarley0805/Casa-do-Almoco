import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getDatabase } from '../../../main/database'
import { ControladorDeCardapio } from '../ControladorDeCardapio'

vi.mock('../../../main/database', async () => {
  const Database = (await import('better-sqlite3')).default
  const db = new Database(':memory:')
  db.pragma('foreign_keys = ON')

  db.exec(`
    CREATE TABLE user (
      id_user INTEGER PRIMARY KEY AUTOINCREMENT,
      nome VARCHAR(255) NOT NULL,
      email VARCHAR(255) NOT NULL UNIQUE,
      senha VARCHAR(255) NOT NULL,
      perfil TEXT NOT NULL DEFAULT 'Funcionário' CHECK(perfil IN ('Dono', 'Funcionário'))
    );

    CREATE TABLE IF NOT EXISTS cardapio_pratos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL CHECK(length(trim(nome)) BETWEEN 1 AND 100),
      nome_normalizado TEXT NOT NULL UNIQUE,
      preco REAL NOT NULL CHECK(preco > 0),
      criado_por INTEGER REFERENCES user(id_user) ON DELETE SET NULL,
      criado_por_nome TEXT NOT NULL,
      atualizado_por INTEGER REFERENCES user(id_user) ON DELETE SET NULL,
      atualizado_por_nome TEXT,
      criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
      atualizado_em DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE itens (
      id INTEGER PRIMARY KEY, nome TEXT, categoria TEXT, unidade TEXT, preco REAL,
      qtd_atual REAL, qtd_minima REAL, criado_em TEXT, atualizado_em TEXT
    );

    CREATE TABLE IF NOT EXISTS cardapio_componentes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      prato_id INTEGER NOT NULL REFERENCES cardapio_pratos(id) ON DELETE CASCADE,
      item_id INTEGER REFERENCES itens(id),
      componente_cadastro_id INTEGER REFERENCES cardapio_componentes_cadastro(id),
      nome TEXT NOT NULL CHECK(length(trim(nome)) > 0),
      nome_normalizado TEXT NOT NULL,
      quantidade REAL NOT NULL CHECK(quantidade > 0),
      unidade TEXT NOT NULL,
      preco REAL NOT NULL DEFAULT 0 CHECK(preco >= 0),
      CONSTRAINT uq_prato_componente UNIQUE(prato_id, nome_normalizado)
    );

    CREATE TABLE IF NOT EXISTS cardapio_componentes_cadastro (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL CHECK(length(trim(nome)) BETWEEN 1 AND 100),
      nome_normalizado TEXT NOT NULL UNIQUE,
      valor REAL NOT NULL CHECK(valor >= 0),
      criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE cardapio_componente_ingredientes (
      id INTEGER PRIMARY KEY, componente_id INTEGER REFERENCES cardapio_componentes_cadastro(id) ON DELETE CASCADE,
      item_id INTEGER REFERENCES itens(id), quantidade REAL, unidade TEXT
    );
    CREATE TABLE item_pedido_adicional (componente_cadastro_id INTEGER);
    CREATE TRIGGER IF NOT EXISTS trg_atualiza_prato_data
    AFTER UPDATE ON cardapio_pratos
    BEGIN
      UPDATE cardapio_pratos SET atualizado_em = CURRENT_TIMESTAMP WHERE id = NEW.id;
    END;
  `)

  return { getDatabase: () => db, initDatabase: () => db }
})

const db = getDatabase()

const base = {
  nome: 'Feijoada',
  preco: 25.5,
  componentes: [{ nome: 'Feijão', quantidade: 200, unidade: 'g', preco: 0 }]
}

let ana: number
let beto: number


beforeEach(() => {
  db.exec(
    'DELETE FROM cardapio_componentes; DELETE FROM cardapio_componentes_cadastro; DELETE FROM cardapio_pratos; DELETE FROM itens; DELETE FROM user'
  )
  const inserirUsuario = db.prepare(
    "INSERT INTO user (nome, email, senha, perfil) VALUES (?, ?, ?, ?)"
  )
  ana = Number(inserirUsuario.run('Ana', 'ana@exemplo.com', 'hash-ana', 'Dono').lastInsertRowid)
  beto = Number(inserirUsuario.run('Beto', 'beto@exemplo.com', 'hash-beto', 'Dono').lastInsertRowid)
})

describe('ControladorDeCardapio', () => {
  describe('preço de venda em relação ao custo da composição', () => {
    function pratoComArroz(preco: number, quantidade = 500) {
      return {
        ...base,
        preco,
        componentes: [{ itemId: 1, nome: 'Arroz', quantidade, unidade: 'g', preco: 0 }]
      }
    }

    beforeEach(() => {
      db.exec("INSERT INTO itens (id, nome, unidade, preco) VALUES (1, 'Arroz', 'kg', 20)")
    })

    it.each([9.99, 10, 10.01])('valida criação a R$ %s para 500 g a R$ 20/kg', (preco) => {
      if (preco < 10) {
        expect(() => ControladorDeCardapio.criarPrato(pratoComArroz(preco), ana))
          .toThrow('custo total da composição')
        expect(ControladorDeCardapio.listarPratos()).toEqual([])
        expect(db.prepare('SELECT * FROM cardapio_componentes').all()).toEqual([])
      } else {
        const prato = ControladorDeCardapio.criarPrato(pratoComArroz(preco), ana)
        expect(prato.preco).toBe(preco)
        expect(prato.componentes[0]).toMatchObject({ quantidade: 500, unidade: 'g', preco: 20 })
      }
    })

    it.each([9.99, 10, 10.01])('valida edição a R$ %s e preserva o prato quando recusa', (preco) => {
      const anterior = ControladorDeCardapio.criarPrato(pratoComArroz(10.01), ana)
      if (preco < 10) {
        expect(() => ControladorDeCardapio.atualizarPrato(anterior.id, pratoComArroz(preco), beto))
          .toThrow('custo total da composição')
        expect(ControladorDeCardapio.buscarPorId(anterior.id)).toEqual(anterior)
      } else {
        expect(ControladorDeCardapio.atualizarPrato(anterior.id, pratoComArroz(preco), beto).preco).toBe(preco)
      }
    })

    it('recusa aumentar o custo para R$ 12 mantendo a venda em R$ 10 sem alterar composição ou auditoria', () => {
      const anterior = ControladorDeCardapio.criarPrato(pratoComArroz(10), ana)
      expect(() => ControladorDeCardapio.atualizarPrato(anterior.id, pratoComArroz(10, 600), beto))
        .toThrow('custo total da composição')
      expect(ControladorDeCardapio.buscarPorId(anterior.id)).toEqual(anterior)
    })

    it('usa o custo atual do estoque e ignora um custo menor enviado pelo cliente', () => {
      const anterior = ControladorDeCardapio.criarPrato(pratoComArroz(10), ana)
      db.prepare('UPDATE itens SET preco = 24 WHERE id = 1').run()
      expect(() => ControladorDeCardapio.atualizarPrato(anterior.id, pratoComArroz(10), beto))
        .toThrow('custo total da composição')
      expect(ControladorDeCardapio.buscarPorId(anterior.id)).toEqual(anterior)
    })

    it.each([
      { estoque: 'g', receita: 'kg', quantidade: 0.5, preco: 0.02 },
      { estoque: 'L', receita: 'ml', quantidade: 500, preco: 20 },
      { estoque: 'unid.', receita: 'unid.', quantidade: 2, preco: 5 }
    ])('respeita preço por $estoque e receita em $receita', ({ estoque, receita, quantidade, preco }) => {
      db.prepare('UPDATE itens SET unidade = ?, preco = ? WHERE id = 1').run(estoque, preco)
      const dados = { ...base, componentes: [{ itemId: 1, nome: 'Insumo', unidade: receita, quantidade }] }
      expect(() => ControladorDeCardapio.criarPrato({ ...dados, preco: 9.99 }, ana))
        .toThrow('custo total da composição')
      expect(ControladorDeCardapio.criarPrato({ ...dados, preco: 10 }, ana).preco).toBe(10)
    })

    it('inclui quantidade vezes custo de componentes cadastrados sem vínculo físico', () => {
      db.prepare(
        'INSERT INTO cardapio_componentes_cadastro (nome, nome_normalizado, valor) VALUES (?, ?, ?)'
      ).run('Baião Cadastrado', 'baiao cadastrado', 4)
      const dados = { ...base, componentes: [{ nome: 'Baião Cadastrado', quantidade: 2, unidade: 'unid.', preco: 4 }] }
      expect(() => ControladorDeCardapio.criarPrato({ ...dados, preco: 7.99 }, ana))
        .toThrow('custo total da composição')
      const prato = ControladorDeCardapio.criarPrato({ ...dados, preco: 8 }, ana)
      expect(prato.componentes[0]).toMatchObject({ preco: 4, quantidade: 2, itemId: undefined })
    })

    it('usa custo legado omitido e continua distinguindo zero explícito', () => {
      const dados = { ...base, preco: 13, componentes: [{ nome: 'Legado', quantidade: 2, unidade: 'unid.', preco: 6.5 }] }
      const anterior = ControladorDeCardapio.criarPrato(dados, ana)
      expect(() => ControladorDeCardapio.atualizarPrato(anterior.id, {
        ...dados, preco: 10, componentes: [{ nome: '  LEGADO ', quantidade: 2, unidade: 'unid.' }]
      }, beto)).toThrow('custo total da composição')
      expect(ControladorDeCardapio.buscarPorId(anterior.id)).toEqual(anterior)
      expect(ControladorDeCardapio.atualizarPrato(anterior.id, {
        ...dados, preco: 10, componentes: [{ ...dados.componentes[0], preco: 0 }]
      }, beto).componentes[0].preco).toBe(0)
    })

    it('soma os custos e arredonda o total monetário sem recusar igualdade por ponto flutuante', () => {
      const dados = { ...base, componentes: [
        { nome: 'A', quantidade: 1, unidade: 'unid.', preco: 0.1 },
        { nome: 'B', quantidade: 1, unidade: 'unid.', preco: 0.2 }
      ] }
      expect(() => ControladorDeCardapio.criarPrato({ ...dados, preco: 0.29 }, ana))
        .toThrow('custo total da composição')
      expect(ControladorDeCardapio.criarPrato({ ...dados, preco: 0.3 }, ana).preco).toBe(0.3)
    })

    it('arredonda depois de somar os custos fracionários dos ingredientes', () => {
      const prato = ControladorDeCardapio.criarPrato({
        ...base, preco: 0.01, componentes: [
          { nome: 'A', quantidade: 0.5, unidade: 'g', preco: 0.01 },
          { nome: 'B', quantidade: 0.5, unidade: 'g', preco: 0.01 }
        ]
      }, ana)
      expect(prato.preco).toBe(0.01)
    })
  })

  it('grava o custo do estoque para ingrediente vinculado sem exigir preço manual', () => {
    db.exec("INSERT INTO itens (id, nome, unidade, preco) VALUES (1, 'Feijão', 'kg', 12.5)")
    const componente = { itemId: 1, nome: 'Feijão', quantidade: 200, unidade: 'g' }
    const criado = ControladorDeCardapio.criarPrato({ ...base, componentes: [componente] }, ana)
    expect(criado.componentes[0]).toMatchObject({ itemId: 1, preco: 12.5 })
    expect(criado.preco).toBe(base.preco)

    db.prepare('UPDATE itens SET preco = ? WHERE id = 1').run(0)
    expect(ControladorDeCardapio.buscarPorId(criado.id)?.componentes[0].preco).toBe(12.5)
    const editado = ControladorDeCardapio.atualizarPrato(criado.id, {
      ...base, componentes: [{ ...componente, preco: 999 }]
    }, beto)
    expect(editado.componentes[0].preco).toBe(0)
  })

  it('preserva o custo de um componente legado quando a edição não envia preço', () => {
    const criado = ControladorDeCardapio.criarPrato({
      ...base, preco: 2000, componentes: [{ ...base.componentes[0], preco: 6.5 }]
    }, ana)
    const atualizado = ControladorDeCardapio.atualizarPrato(criado.id, {
      ...base, preco: 2000, componentes: [{ nome: '  feijao ', quantidade: 300, unidade: 'g' }]
    }, beto)
    expect(atualizado.componentes[0]).toMatchObject({ quantidade: 300, preco: 6.5 })
  })

  it('grava zero quando a edição informa esse custo para um componente legado', () => {
    const componente = { ...base.componentes[0], preco: 6.5 }
    const criado = ControladorDeCardapio.criarPrato({ ...base, preco: 2000, componentes: [componente] }, ana)
    expect(criado.componentes[0].preco).toBe(6.5)

    ControladorDeCardapio.atualizarPrato(criado.id, {
      ...base, componentes: [{ ...componente, preco: 0 }]
    }, beto)

    const registro = db.prepare(
      'SELECT preco FROM cardapio_componentes WHERE prato_id = ? AND nome = ? AND item_id IS NULL'
    ).get(criado.id, componente.nome)
    expect(registro).toEqual({ preco: 0 })
  })

  it('rejeita componentes com mais de três casas e preserva a composição numa edição inválida', () => {
    const invalido = { ...base, componentes: [{ ...base.componentes[0], quantidade: 1.0001 }] }
    expect(() => ControladorDeCardapio.criarPrato(invalido, ana)).toThrow('três casas decimais')
    expect(ControladorDeCardapio.listarPratos()).toEqual([])
    const criado = ControladorDeCardapio.criarPrato(base, ana)
    expect(() => ControladorDeCardapio.atualizarPrato(criado.id, invalido, beto)).toThrow('três casas decimais')
    expect(ControladorDeCardapio.buscarPorId(criado.id)).toEqual(criado)
  })

  it('permite criar e atualizar prato sem componentes', () => {
    const semComponentes = { ...base, componentes: [] }
    const criado = ControladorDeCardapio.criarPrato(semComponentes, ana)
    expect(criado.nome).toBe('Feijoada')
    expect(criado.componentes).toEqual([])

    const atualizado = ControladorDeCardapio.atualizarPrato(criado.id, { ...semComponentes, preco: 30 }, beto)
    expect(atualizado.preco).toBe(30)
    expect(atualizado.componentes).toEqual([])
  })

  it.each(['unid.', 'sacos', 'caixas'])('aceita apenas composição inteira em %s', (unidade) => {
    db.prepare('INSERT INTO itens (id, nome, unidade, preco) VALUES (1, ?, ?, 5)').run('Insumo', unidade)
    const componente = { itemId: 1, nome: 'Insumo', unidade, quantidade: 1 }
    const fracionado = { ...base, componentes: [{ ...componente, quantidade: 0.5 }] }
    expect(() => ControladorDeCardapio.criarPrato(fracionado, ana)).toThrow('inteiro')

    const criado = ControladorDeCardapio.criarPrato({ ...base, componentes: [componente] }, ana)
    expect(() => ControladorDeCardapio.atualizarPrato(criado.id, fracionado, beto)).toThrow('inteiro')
    expect(ControladorDeCardapio.buscarPorId(criado.id)).toEqual(criado)
  })

  it('cria prato com componentes e grava criador', () => {
    const p = ControladorDeCardapio.criarPrato(base, ana)
    expect(p.criadoPorId).toBe(ana)
    expect(p.criadoPorNome).toBe('Ana')
    expect(p.atualizadoPorId).toBeNull()
    expect(p.componentes).toHaveLength(1)
    expect(p.criadoEm).toMatch(/T.*Z$/)
  })

  it('rejeita nome duplicado ignorando caixa, acento e espaços', () => {
    ControladorDeCardapio.criarPrato({ ...base, nome: 'Feijão' }, ana)
    expect(() => ControladorDeCardapio.criarPrato({ ...base, nome: '  FEIJAO ' }, ana)).toThrow(
      new Error('Já existe um prato com este nome. Edite o prato existente.')
    )
  })

  it('rejeita nome vazio e com 101 caracteres', () => {
    expect(() => ControladorDeCardapio.criarPrato({ ...base, nome: '   ' }, ana)).toThrow(
      'O nome do prato é obrigatório.'
    )
    expect(() => ControladorDeCardapio.criarPrato({ ...base, nome: 'a'.repeat(101) }, ana)).toThrow(
      'no máximo 100'
    )
  })

  it.each([0, -1, NaN, 10.123])('rejeita preço inválido %s', (preco) => {
    expect(() => ControladorDeCardapio.criarPrato({ ...base, preco }, ana)).toThrow()
  })

  it('rejeita componente com quantidade 0, unidade inválida e nome repetido', () => {
    const c = base.componentes[0]
    expect(() =>
      ControladorDeCardapio.criarPrato({ ...base, componentes: [{ ...c, quantidade: 0 }] }, ana)
    ).toThrow('maior que zero')
    expect(() =>
      ControladorDeCardapio.criarPrato({ ...base, componentes: [{ ...c, unidade: 'xx' }] }, ana)
    ).toThrow('inválida')
    expect(() =>
      ControladorDeCardapio.criarPrato({ ...base, componentes: [c, { ...c, nome: ' feijao ' }] }, ana)
    ).toThrow(new Error('O componente "feijao" já foi adicionado ao prato. Ajuste a quantidade do componente existente.'))
  })

  it('rejeita ator inexistente', () => {
    expect(() => ControladorDeCardapio.criarPrato(base, 9999)).toThrow('Usuário não identificado.')
  })

  it('atualizar mantém criado_por e grava atualizado_por', () => {
    const p = ControladorDeCardapio.criarPrato(base, ana)
    const a = ControladorDeCardapio.atualizarPrato(p.id, { ...base, preco: 30 }, beto)
    expect(a.criadoPorNome).toBe('Ana')
    expect(a.atualizadoPorNome).toBe('Beto')
    expect(a.preco).toBe(30)
  })

  it('renomear para nome de outro prato falha; manter o próprio nome passa', () => {
    ControladorDeCardapio.criarPrato({ ...base, nome: 'A' }, ana)
    const b = ControladorDeCardapio.criarPrato({ ...base, nome: 'B' }, ana)
    expect(() => ControladorDeCardapio.atualizarPrato(b.id, { ...base, nome: 'a' }, ana)).toThrow(
      new Error('Já existe um prato com este nome. Edite o prato existente.')
    )
    expect(() => ControladorDeCardapio.atualizarPrato(b.id, { ...base, nome: 'B' }, ana)).not.toThrow()
  })

  it('remover apaga componentes (cascata)', () => {
    const p = ControladorDeCardapio.criarPrato(base, ana)
    expect(ControladorDeCardapio.removerPrato(p.id)).toBe(true)
    const n = db.prepare('SELECT COUNT(*) AS n FROM cardapio_componentes').get() as { n: number }
    expect(n.n).toBe(0)
  })

  it('apagar o usuário mantém o prato e o nome snapshot (SET NULL)', () => {
    const p = ControladorDeCardapio.criarPrato(base, ana)
    db.prepare('DELETE FROM user WHERE id_user = ?').run(ana)
    const lido = ControladorDeCardapio.buscarPorId(p.id)
    expect(lido?.criadoPorId).toBeNull()
    expect(lido?.criadoPorNome).toBe('Ana')
  })

  it('lista ordenada por nome', () => {
    ControladorDeCardapio.criarPrato({ ...base, nome: 'Zebra' }, ana)
    ControladorDeCardapio.criarPrato({ ...base, nome: 'abacaxi' }, ana)
    expect(ControladorDeCardapio.listarPratos().map((p) => p.nome)).toEqual(['abacaxi', 'Zebra'])
  })

  // --- acréscimos do revisor ---

  it('atualizar substitui os componentes e devolve a lista nova', () => {
    const p = ControladorDeCardapio.criarPrato(base, ana)
    const a = ControladorDeCardapio.atualizarPrato(
      p.id,
      { ...base, componentes: [{ nome: 'Arroz', quantidade: 1, unidade: 'kg' }] },
      ana
    )
    expect(a.componentes).toHaveLength(1)
    expect(a.componentes[0].nome).toBe('Arroz')
    expect(a.componentes[0].preco).toBe(0)
  })

  it('remover ou atualizar prato inexistente falha', () => {
    expect(() => ControladorDeCardapio.removerPrato(999)).toThrow('Prato não encontrado.')
    expect(() => ControladorDeCardapio.atualizarPrato(999, base, ana)).toThrow(
      'Prato não encontrado.'
    )
  })

  it('rejeita usuarioId que não é número inteiro (payload via IPC)', () => {
    expect(() => ControladorDeCardapio.criarPrato(base, '1' as unknown as number)).toThrow(
      'Usuário não identificado.'
    )
  })

  describe('Cadastro de componentes do prato (preço adicional e receita)', () => {
    const ingredientes = [{ itemId: 1, quantidade: 100, unidade: 'g' }]
    beforeEach(() =>
      db.exec("INSERT INTO itens (id, nome, unidade, preco) VALUES (1, 'Arroz', 'kg', 20)")
    )
    it('cadastra, lista em ordem alfabética e remove componente', () => {
      const molho = ControladorDeCardapio.criarComponenteCadastrado({
        nome: 'Molho Especial',
        valor: 4.5,
        ingredientes
      })
      const bacon = ControladorDeCardapio.criarComponenteCadastrado({
        nome: '  Bacon Extra ',
        valor: 6,
        ingredientes
      })

      expect(molho).toMatchObject({ nome: 'Molho Especial', valor: 4.5 })
      expect(bacon).toMatchObject({ nome: 'Bacon Extra', valor: 6 })

      const lista = ControladorDeCardapio.listarComponentesCadastrados()
      expect(lista.map((c) => c.nome)).toEqual(['Bacon Extra', 'Molho Especial'])

      expect(ControladorDeCardapio.removerComponenteCadastrado(molho.id)).toBe(true)
      expect(ControladorDeCardapio.listarComponentesCadastrados().map((c) => c.nome)).toEqual([
        'Bacon Extra'
      ])
    })

    it('impede cadastro duplicado ignorando maiúsculas e acentos', () => {
      ControladorDeCardapio.criarComponenteCadastrado({
        nome: 'Porção de Farofa',
        valor: 5,
        ingredientes
      })
      expect(() =>
        ControladorDeCardapio.criarComponenteCadastrado({
          nome: 'porcao de farofa',
          valor: 7,
          ingredientes
        })
      ).toThrow('Já existe um componente cadastrado com este nome.')
    })

    it('rejeita nome vazio, valor negativo, mais de 2 casas decimais e remoção inexistente', () => {
      expect(() =>
        ControladorDeCardapio.criarComponenteCadastrado({ nome: '   ', valor: 5, ingredientes })
      ).toThrow('nome do componente é obrigatório')
      expect(() =>
        ControladorDeCardapio.criarComponenteCadastrado({ nome: 'Queijo', valor: -1, ingredientes })
      ).toThrow('não pode ser negativo')
      expect(() =>
        ControladorDeCardapio.criarComponenteCadastrado({
          nome: 'Queijo',
          valor: 1.234,
          ingredientes
        })
      ).toThrow('máximo 2 casas decimais')
      expect(() => ControladorDeCardapio.removerComponenteCadastrado(999)).toThrow(
        'Componente não encontrado.'
      )
    })
  })
})
