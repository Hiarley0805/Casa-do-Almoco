import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => pasta } }))
import { getDatabase, initDatabase } from './database'
import { ControladorDeItem } from '../controllers/itemControllers/ControladorDeItem'
import { ControladorDeCardapio } from '../controllers/cardapioControllers/ControladorDeCardapio'
import { ControladorDePedido } from '../controllers/pedidoControllers/ControladorDePedido'

const pasta = mkdtempSync(join(tmpdir(), 'casa-receitas-migracao-'))
afterAll(() => {
  getDatabase().close()
  rmSync(pasta, { recursive: true, force: true })
})
beforeEach(() => {
  initDatabase().exec(`
    DROP TRIGGER IF EXISTS trg_adicional_legado;
    DROP INDEX IF EXISTS idx_adicional_legado;
    DELETE FROM financeiro; DELETE FROM historico_item_estoque;
    DELETE FROM item_pedido_adicional; DELETE FROM item_pedido; DELETE FROM pedido;
    DELETE FROM cardapio_componentes; DELETE FROM cardapio_pratos;
    DELETE FROM cardapio_componentes_cadastro; DELETE FROM itens; DELETE FROM user;
  `)
})

function snapshot(): Record<string, unknown> {
  const db = getDatabase()
  const tabelas = [
    'user',
    'itens',
    'cardapio_componentes_cadastro',
    'cardapio_pratos',
    'pedido',
    'item_pedido',
    'historico_item_estoque',
    'financeiro'
  ]
  return {
    ...Object.fromEntries(
      tabelas.map((t) => [t, db.prepare(`SELECT * FROM ${t} ORDER BY rowid`).all()])
    ),
    componentes: db
      .prepare(
        'SELECT id, prato_id, item_id, nome, nome_normalizado, quantidade, unidade, preco FROM cardapio_componentes ORDER BY id'
      )
      .all(),
    adicionais: db
      .prepare(
        'SELECT id,id_item_pedido,tipo,item_estoque_id,descricao,quantidade,unidade,valor FROM item_pedido_adicional ORDER BY id'
      )
      .all()
  }
}

function prepararAnterior(
  temVinculo: boolean,
  vazio = false,
  forcarMigracaoItem = false
): {
  arroz: ReturnType<typeof ControladorDeItem.criarItem>
  prato: ReturnType<typeof ControladorDeCardapio.criarPrato>
  aberto: ReturnType<typeof ControladorDePedido.criarPedido>
  fechado: ReturnType<typeof ControladorDePedido.criarPedido>
  antes: ReturnType<typeof snapshot>
} {
  const db = getDatabase()
  db.exec(
    "INSERT INTO user(id_user,nome,email,senha,perfil) VALUES(1,'Ana','ana@teste','hash','Dono'),(2,'Beto','beto@teste','hash','Funcionário')"
  )
  const arroz = ControladorDeItem.criarItem({
    nome: 'Arroz',
    categoria: 'Alimentos',
    unidade: 'kg',
    preco: 20,
    qtdAtual: 5,
    qtdMinima: 0.1
  })
  db.exec(
    "INSERT INTO cardapio_componentes_cadastro(id,nome,nome_normalizado,valor) VALUES(99,'Baião antigo','baiao antigo',7)"
  )
  const prato = ControladorDeCardapio.criarPrato(
    {
      nome: 'Prato antigo',
      preco: 30,
      componentes: [{ itemId: arroz.id, nome: arroz.nome, quantidade: 500, unidade: 'g' }]
    },
    1
  )
  const itens = [
    {
      pratoId: prato.id,
      quantidade: 1,
      adicionais: [
        { tipo: 'livre' as const, descricao: 'Molho antigo', precoAdicional: 4 },
        { tipo: 'desconto' as const, percentual: 10 }
      ]
    }
  ]
  const fechado = ControladorDePedido.criarPedido(1, itens, 1)
  ControladorDePedido.fecharPedido(Number(fechado.id), 2)
  const aberto = ControladorDePedido.criarPedido(2, itens, 1)
  const antes = snapshot()
  const adicionais = db.prepare('SELECT * FROM item_pedido_adicional ORDER BY id').all() as Array<
    Record<string, unknown>
  >
  db.exec('DROP TABLE cardapio_componente_ingredientes; DROP TABLE item_pedido_adicional')
  if (forcarMigracaoItem) {
    const { sql } = db.prepare("SELECT sql FROM sqlite_schema WHERE name='item_pedido'").get() as {
      sql: string
    }
    db.exec('ALTER TABLE item_pedido RENAME TO item_anterior_teste')
    db.exec(sql.replace('preco_base REAL,', 'preco_base REAL, UNIQUE(id_pedido,id_prato),'))
    db.exec(
      'INSERT INTO item_pedido SELECT * FROM item_anterior_teste; DROP TABLE item_anterior_teste'
    )
  }
  // Schema anterior real: somente estoque/livre/desconto; versões mais antigas não tinham o ID.
  db.exec(`CREATE TABLE item_pedido_adicional (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    id_item_pedido INTEGER NOT NULL REFERENCES item_pedido(id_item_pedido) ON DELETE CASCADE,
    tipo TEXT NOT NULL CHECK(tipo IN ('estoque','livre','desconto')),
    item_estoque_id INTEGER REFERENCES itens(id),
    ${temVinculo ? 'componente_cadastro_id INTEGER REFERENCES cardapio_componentes_cadastro(id) ON DELETE SET NULL,' : ''}
    descricao TEXT NOT NULL DEFAULT '', quantidade REAL NOT NULL DEFAULT 1 CHECK(quantidade > 0),
    unidade TEXT, valor REAL NOT NULL DEFAULT 0 CHECK(valor >= 0),
    CHECK((tipo='estoque' AND item_estoque_id IS NOT NULL AND unidade IS NOT NULL AND length(trim(descricao))>0)
      OR (tipo='livre' AND item_estoque_id IS NULL AND length(trim(descricao))>0)
      OR (tipo='desconto' AND item_estoque_id IS NULL AND valor>0 AND valor<=100))
  )`)
  const campos = [
    'id',
    'id_item_pedido',
    'tipo',
    'item_estoque_id',
    ...(temVinculo ? ['componente_cadastro_id'] : []),
    'descricao',
    'quantidade',
    'unidade',
    'valor'
  ]
  const inserir = db.prepare(
    `INSERT INTO item_pedido_adicional(${campos.join(',')}) VALUES(${campos.map(() => '?').join(',')})`
  )
  for (const row of adicionais) inserir.run(...campos.map((c) => row[c] as string | number | null))
  if (vazio) db.exec('DELETE FROM item_pedido_adicional')
  db.exec(`UPDATE sqlite_sequence SET seq=1000 WHERE name='item_pedido_adicional';
    CREATE INDEX idx_adicional_legado ON item_pedido_adicional(valor);
    CREATE TABLE IF NOT EXISTS auditoria_teste(n INTEGER);
    DELETE FROM auditoria_teste;
    CREATE TRIGGER trg_adicional_legado AFTER INSERT ON item_pedido_adicional
      BEGIN INSERT INTO auditoria_teste VALUES(NEW.id); END;
  `)
  // Simula ausência da coluna nos primeiros bancos do cardápio sem apagar os componentes.
  if (!temVinculo) db.exec('ALTER TABLE cardapio_componentes DROP COLUMN componente_cadastro_id')
  return { arroz, prato, aberto, fechado, antes }
}

describe('Migração das receitas em SQLite temporário', () => {
  it('inicializa um banco novo com FKs e aceita reinicialização', () => {
    const db = initDatabase()
    expect(db.pragma('table_info(cardapio_componente_ingredientes)')).toHaveLength(5)
    initDatabase()
    expect(db.pragma('foreign_key_check')).toEqual([])
    expect(db.prepare('SELECT * FROM cardapio_componente_ingredientes').all()).toEqual([])
  })

  it.each([true, false])(
    'migra banco anterior (coluna de vínculo: %s) sem perder dados ou inventar receita e permite repetir init',
    (temVinculo) => {
      const { antes, arroz, fechado, aberto } = prepararAnterior(temVinculo)
      const db = initDatabase()
      expect(snapshot()).toEqual(antes)
      expect(db.pragma('foreign_key_check')).toEqual([])
      expect(ControladorDeCardapio.listarComponentesCadastrados()).toEqual([
        expect.objectContaining({ id: 99, valor: 7, ingredientes: [], receitaConfigurada: false })
      ])
      expect(ControladorDePedido.buscarPorId(Number(fechado.id))).toMatchObject({
        status: 'fechado',
        valor: 30.6,
        fechadoPor: 'Beto'
      })
      expect(ControladorDePedido.buscarPorId(Number(aberto.id))?.status).toBe('aberto')
      expect(db.prepare('SELECT * FROM auditoria_teste').all()).toEqual([])
      const objetos = db
        .prepare(
          "SELECT name FROM sqlite_schema WHERE name IN ('idx_adicional_legado','trg_adicional_legado') ORDER BY name"
        )
        .all()
      expect(objetos).toHaveLength(2)
      initDatabase()
      initDatabase()
      expect(snapshot()).toEqual(antes)
      const configurado = ControladorDeCardapio.atualizarComponenteCadastrado(99, {
        nome: 'Baião antigo',
        valor: 7,
        ingredientes: [{ itemId: arroz.id, quantidade: 200, unidade: 'g' }]
      })
      const novo = ControladorDePedido.criarPedido(
        3,
        [
          {
            nome: 'Extra',
            precoUnitario: 5,
            quantidade: 1,
            adicionais: [
              {
                tipo: 'componente',
                componenteCadastradoId: configurado.id,
                quantidade: 1,
                precoAdicional: 7
              }
            ]
          }
        ],
        1
      )
      const id = novo.itens[0].adicionais?.[0].id
      expect(id).toBeGreaterThan(1000)
      expect(db.prepare('SELECT * FROM auditoria_teste').all()).toEqual([{ n: id }])
      ControladorDePedido.fecharPedido(Number(novo.id), 2)
      expect(ControladorDePedido.buscarPorId(Number(fechado.id))).toMatchObject({
        status: 'fechado',
        valor: 30.6
      })
      expect(db.pragma('foreign_key_check')).toEqual([])
    }
  )

  it('mantém AUTOINCREMENT mesmo se todos os adicionais anteriores foram removidos', () => {
    prepararAnterior(true, true)
    initDatabase()
    expect(
      getDatabase()
        .prepare("SELECT seq FROM sqlite_sequence WHERE name='item_pedido_adicional'")
        .get()
    ).toEqual({ seq: 1000 })
  })

  it('preserva adicionais, índices e triggers quando a migração anterior de item_pedido também é necessária', () => {
    const { antes } = prepararAnterior(true, false, true)
    initDatabase()
    expect(snapshot()).toEqual(antes)
    expect(
      getDatabase()
        .prepare(
          "SELECT name FROM sqlite_schema WHERE name IN ('idx_adicional_legado','trg_adicional_legado')"
        )
        .all()
    ).toHaveLength(2)
    expect(getDatabase().pragma('foreign_key_check')).toEqual([])
    initDatabase()
    expect(snapshot()).toEqual(antes)
  })
})
