import Database from 'better-sqlite3'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => pasta } }))
let pasta: string
let database: typeof import('./database')

// Schema observado no banco anterior: pedido sem autoria, item sem preco_base
// e com UNIQUE(id_pedido,id_prato), financeiro sem categoria/item de estoque.
// Somente DDL; nenhum dado do banco pessoal é incluído nesta fixture.
const schemaLegado = `
CREATE TABLE cardapio_componentes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    prato_id INTEGER NOT NULL REFERENCES cardapio_pratos(id) ON DELETE CASCADE,
    item_id INTEGER REFERENCES itens(id),
    nome TEXT NOT NULL CHECK(length(trim(nome)) > 0),
    nome_normalizado TEXT,
    quantidade REAL NOT NULL CHECK(quantidade > 0),
    unidade TEXT NOT NULL,
    preco REAL NOT NULL DEFAULT 0 CHECK(preco >= 0),
    CONSTRAINT uq_prato_componente UNIQUE(prato_id, nome_normalizado)
  );
CREATE TABLE cardapio_componentes_cadastro (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL CHECK(length(trim(nome)) BETWEEN 1 AND 100),
      nome_normalizado TEXT NOT NULL UNIQUE,
      valor REAL NOT NULL CHECK(valor >= 0),
      criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
    );
CREATE TABLE cardapio_pratos (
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
CREATE TABLE financeiro (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pedido_id INTEGER NOT NULL,
      tipo TEXT NOT NULL CHECK(tipo IN ('receita', 'despesa')),
      valor REAL NOT NULL CHECK(valor > 0),
      descricao TEXT,
      criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (pedido_id) REFERENCES pedido(id_pedido)
    );
CREATE TABLE historico_item_estoque (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_estoque_id INTEGER NOT NULL REFERENCES itens(id) ON DELETE CASCADE,
    item_nome TEXT NOT NULL,
    user_id INTEGER REFERENCES user(id_user) ON DELETE SET NULL,
    tipo TEXT NOT NULL CHECK(tipo IN ('ENTRADA', 'SAIDA')),
    quantidade REAL NOT NULL CHECK(quantidade > 0),
    unidade TEXT NOT NULL,
    responsavel TEXT NOT NULL DEFAULT 'Sistema',
    data_hora DATETIME DEFAULT CURRENT_TIMESTAMP
  );
CREATE TABLE item_pedido (
    id_item_pedido INTEGER PRIMARY KEY AUTOINCREMENT,
    id_pedido INTEGER NOT NULL,
    id_prato INTEGER,
    nome_avulso TEXT,
    item_estoque_id INTEGER REFERENCES itens(id),
    quantidade REAL NOT NULL CHECK(quantidade > 0),
    preco_unitario REAL NOT NULL,
    UNIQUE (id_pedido, id_prato),
    CHECK (
      (id_prato IS NOT NULL AND nome_avulso IS NULL)
      OR (id_prato IS NULL AND nome_avulso IS NOT NULL
          AND length(trim(nome_avulso)) > 0
          AND (item_estoque_id IS NOT NULL OR length(trim(nome_avulso)) > 2)
          AND preco_unitario >= 0)
    ),
    FOREIGN KEY (id_pedido) REFERENCES pedido(id_pedido) ON DELETE CASCADE,
    FOREIGN KEY (id_prato) REFERENCES cardapio_pratos(id)
  );
CREATE TABLE itens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      categoria TEXT NOT NULL,
      unidade TEXT NOT NULL DEFAULT 'unid.',
      preco REAL NOT NULL DEFAULT 0.0 CHECK(preco >= 0),
      qtd_atual REAL NOT NULL DEFAULT 0.0 CHECK(qtd_atual >= 0),
      qtd_minima REAL NOT NULL CHECK(qtd_minima > 0),
      criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
      atualizado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT uq_nome_categoria UNIQUE(nome, categoria)
    );
CREATE TABLE pedido (
      id_pedido INTEGER PRIMARY KEY AUTOINCREMENT,
      mesa INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'aberto' CHECK(status IN ('aberto', 'fechado')),
      valor REAL NOT NULL DEFAULT 0 CHECK(valor >= 0),
      criado_em TEXT NOT NULL,
      atendente_nome TEXT,
      fechado_por TEXT,
      fechado_em TEXT
    );
CREATE TABLE user (
      id_user INTEGER PRIMARY KEY AUTOINCREMENT,
      nome VARCHAR(255) NOT NULL,
      email VARCHAR(255) NOT NULL UNIQUE,
      senha VARCHAR(255) NOT NULL,
      perfil TEXT NOT NULL DEFAULT 'Funcionário' CHECK(perfil IN ('Dono', 'Funcionário'))
    );
`
const triggerInvalidoPersistido = `
CREATE TRIGGER bloquear_alteracao_pedido_fechado
    BEFORE UPDATE ON pedido
    WHEN OLD.status = 'fechado'
      AND (
        NEW.id_pedido IS NOT OLD.id_pedido OR NEW.mesa IS NOT OLD.mesa
        OR NEW.status IS NOT OLD.status OR NEW.valor IS NOT OLD.valor
        OR NEW.criado_em IS NOT OLD.criado_em OR NEW.fechado_em IS NOT OLD.fechado_em
        OR NEW.atendente_nome IS NOT OLD.atendente_nome
        OR NEW.criado_por_nome IS NOT OLD.criado_por_nome OR NEW.fechado_por IS NOT OLD.fechado_por
        OR (NEW.criado_por IS NOT OLD.criado_por AND NEW.criado_por IS NOT NULL)
        OR (NEW.fechado_por_id IS NOT OLD.fechado_por_id AND NEW.fechado_por_id IS NOT NULL)
      )
    BEGIN
      SELECT RAISE(ABORT, 'Pedido fechado não pode ter valor ou dados alterados.');
    END;
`

function criarBancoLegado(triggerInvalido: boolean): void {
  const db = new Database(join(pasta, 'casa_do_almoco.db'))
  try {
    db.pragma('foreign_keys = ON')
    db.exec(schemaLegado)
    db.exec(`
      INSERT INTO user(id_user,nome,email,senha,perfil) VALUES
        (1,'Ana','ana@example.test','hash-de-teste','Dono'),
        (2,'Beto','beto@example.test','hash-de-teste','Funcionário');
      INSERT INTO itens(id,nome,categoria,unidade,preco,qtd_atual,qtd_minima) VALUES
        (1,'Arroz','Alimentos','kg',20,5,1),(2,'Feijão','Alimentos','kg',10,3,1),
        (3,'Refri','Bebidas','unid.',5,10,1);
      INSERT INTO cardapio_componentes_cadastro(id,nome,nome_normalizado,valor)
        VALUES(9,'Baião legado','baiao legado',7);
      INSERT INTO cardapio_pratos(id,nome,nome_normalizado,preco,criado_por,criado_por_nome)
        VALUES(7,'Executivo','executivo',20,1,'Ana');
      INSERT INTO cardapio_componentes(id,prato_id,item_id,nome,nome_normalizado,quantidade,unidade,preco)
        VALUES(8,7,1,'Arroz','arroz',200,'g',20),(9,7,2,'Feijão','feijao',100,'g',10);
      INSERT INTO pedido(id_pedido,mesa,status,valor,criado_em,atendente_nome,fechado_por,fechado_em)
        VALUES(11,1,'fechado',40,'2026-01-01T12:00:00Z','Ana','Beto','2026-01-01T13:00:00Z'),
              (12,2,'aberto',25,'2026-01-02T12:00:00Z','Ana',NULL,NULL);
      INSERT INTO item_pedido(id_item_pedido,id_pedido,id_prato,nome_avulso,item_estoque_id,quantidade,preco_unitario)
        VALUES(21,11,7,NULL,NULL,2,20),(22,12,7,NULL,NULL,1,20),
              (23,12,NULL,'Refri',3,1,5);
      INSERT INTO financeiro(id,pedido_id,tipo,valor,descricao,criado_em)
        VALUES(30,11,'receita',40,'Pedido legado','2026-01-01T13:00:00Z');
      INSERT INTO historico_item_estoque(id,item_estoque_id,item_nome,user_id,tipo,quantidade,unidade,responsavel,data_hora)
        VALUES(31,1,'Arroz',2,'SAIDA',0.4,'kg','Pedido #11 (Beto)','2026-01-01 13:00:00');
      CREATE UNIQUE INDEX um_pedido_aberto_por_mesa ON pedido(mesa) WHERE status='aberto';
    `)
    db.exec(
      triggerInvalido
        ? triggerInvalidoPersistido
        : `
      CREATE TRIGGER bloquear_alteracao_pedido_fechado BEFORE UPDATE ON pedido
      WHEN OLD.status='fechado' AND (NEW.valor IS NOT OLD.valor OR NEW.status IS NOT OLD.status)
      BEGIN SELECT RAISE(ABORT,'Pedido fechado não pode ter valor ou dados alterados.'); END;
    `
    )
  } finally {
    db.close()
  }
}

type Dados = Record<string, { colunas: string[]; registros: unknown[] }>
function capturarDados(db: Database.Database, anterior?: Dados): Dados {
  const tabelas = anterior
    ? Object.keys(anterior)
    : (
        db
          .prepare(
            "SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
          )
          .all() as { name: string }[]
      ).map((t) => t.name)
  return Object.fromEntries(
    tabelas.map((t) => {
      const colunas =
        anterior?.[t].colunas ??
        (db.pragma(`table_info("${t}")`) as { name: string }[]).map((c) => c.name)
      return [
        t,
        {
          colunas,
          registros: db
            .prepare(`SELECT ${colunas.map((c) => `"${c}"`).join(',')} FROM "${t}" ORDER BY rowid`)
            .all()
        }
      ]
    })
  )
}

beforeEach(async () => {
  pasta = mkdtempSync(join(tmpdir(), 'casa-pedido-legado-'))
  vi.resetModules()
  database = await import('./database')
})
afterEach(() => {
  vi.restoreAllMocks()
  database.getDatabase().close()
  rmSync(pasta, { recursive: true, force: true })
})

describe('Inicialização de pedido legado sem colunas de autoria', () => {
  it.each([false, true])(
    'preserva dados, migra e protege fechados (trigger inválido já persistido: %s)',
    (invalido) => {
      criarBancoLegado(invalido)
      const db = database.getDatabase()
      const antes = capturarDados(db)
      expect(antes.pedido.colunas).not.toContain('criado_por_nome')
      expect(antes.item_pedido.colunas).not.toContain('preco_base')
      expect(
        (db.pragma('index_list(item_pedido)') as { origin: string }[]).some((i) => i.origin === 'u')
      ).toBe(true)

      database.initDatabase()
      expect(capturarDados(db, antes)).toEqual(antes)
      expect(db.pragma('foreign_key_check')).toEqual([])
      expect(db.pragma('integrity_check')).toEqual([{ integrity_check: 'ok' }])
      expect(
        db
          .prepare(
            'SELECT criado_por,criado_por_nome,fechado_por_id FROM pedido WHERE id_pedido=11'
          )
          .get()
      ).toEqual({ criado_por: null, criado_por_nome: 'Não informado', fechado_por_id: null })
      expect(
        db.prepare('SELECT preco_base FROM item_pedido ORDER BY id_item_pedido').all()
      ).toEqual([{ preco_base: null }, { preco_base: null }, { preco_base: null }])
      const depois = capturarDados(db)
      database.initDatabase()
      expect(capturarDados(db)).toEqual(depois)

      for (const alteracao of [
        'valor=41',
        'mesa=99',
        "status='aberto'",
        "criado_por_nome='Outro'",
        "fechado_por='Outro'",
        'fechado_por_id=1'
      ]) {
        expect(() => db.exec(`UPDATE pedido SET ${alteracao} WHERE id_pedido=11`)).toThrow(
          'Pedido fechado não pode ter valor ou dados alterados.'
        )
      }
      expect(capturarDados(db, antes)).toEqual(antes)
      expect(db.prepare('UPDATE pedido SET valor=26 WHERE id_pedido=12').run().changes).toBe(1)
    }
  )

  it('uma falha de migração restaura schema, dados e trigger anterior; nova tentativa pode concluir', () => {
    criarBancoLegado(false)
    const db = database.getDatabase()
    const antes = capturarDados(db)
    const lerSchema = (): unknown[] =>
      db.prepare('SELECT type,name,tbl_name,sql FROM sqlite_schema ORDER BY type,name').all()
    const schemaAntes = lerSchema()
    const executar = db.exec.bind(db)
    const falha = vi.spyOn(db, 'exec').mockImplementation((sql) => {
      if (sql.includes('ALTER TABLE financeiro RENAME TO financeiro_old')) {
        throw new Error('Falha simulada na migração financeira')
      }
      return executar(sql)
    })
    expect(() => database.initDatabase()).toThrow('Falha simulada na migração financeira')
    falha.mockRestore()
    expect(db.inTransaction).toBe(false)
    expect(lerSchema()).toEqual(schemaAntes)
    expect(capturarDados(db)).toEqual(antes)
    expect(() => db.exec('UPDATE pedido SET valor=41 WHERE id_pedido=11')).toThrow(
      'Pedido fechado não pode'
    )
    database.initDatabase()
    expect(capturarDados(db, antes)).toEqual(antes)
    expect(() => db.exec('UPDATE pedido SET valor=41 WHERE id_pedido=11')).toThrow(
      'Pedido fechado não pode'
    )
    expect(db.pragma('foreign_key_check')).toEqual([])
  })
})
