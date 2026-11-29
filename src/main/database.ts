import Database from 'better-sqlite3'
import { app } from 'electron'
import { join } from 'path'
import { existsSync, mkdirSync } from 'fs'
import { normalizarNomeCardapio } from '../models/Prato'
import { unidadeLegada } from '../models/Unidade'

let dbInstance: Database.Database | null = null

const criarTabelaComponentes = `
  CREATE TABLE IF NOT EXISTS cardapio_componentes (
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
`

const criarTabelaItemPedido = `
  CREATE TABLE IF NOT EXISTS item_pedido (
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
`

function migrarSchemaItemPedido(db: Database.Database): void {
  db.transaction(() => {
    const colunas = db.pragma('table_info(item_pedido)') as { name: string; notnull: number }[]
    const pratoOpcional = colunas.some(({ name, notnull }) => name === 'id_prato' && notnull === 0)
    if (pratoOpcional && colunas.some(({ name }) => name === 'nome_avulso')) return

    const objetos = db.prepare(
      `SELECT sql FROM sqlite_schema
       WHERE tbl_name = 'item_pedido' AND type IN ('index', 'trigger') AND sql IS NOT NULL`
    ).all() as { sql: string }[]
    const lerSequencia = db.prepare('SELECT seq FROM sqlite_sequence WHERE name = ?')
    const anterior = lerSequencia.get('item_pedido') as { seq: number } | undefined

    // As FKs desta tabela apontam para os pais, que permanecem intactos durante a migração.
    db.exec('ALTER TABLE item_pedido RENAME TO item_pedido_old')
    db.exec(criarTabelaItemPedido)
    db.exec(`
      INSERT INTO item_pedido (id_item_pedido, id_pedido, id_prato, quantidade, preco_unitario)
      SELECT id_item_pedido, id_pedido, id_prato, quantidade, preco_unitario FROM item_pedido_old;
      DROP TABLE item_pedido_old;
    `)

    const atual = lerSequencia.get('item_pedido') as { seq: number } | undefined
    if (anterior && anterior.seq > (atual?.seq ?? 0)) {
      db.prepare("DELETE FROM sqlite_sequence WHERE name = 'item_pedido'").run()
      db.prepare("INSERT INTO sqlite_sequence (name, seq) VALUES ('item_pedido', ?)").run(anterior.seq)
    }
    for (const objeto of objetos) db.exec(objeto.sql)
  }).immediate()
}

function migrarUnidadeEstoque(db: Database.Database): void {
  db.transaction(() => {
    const colunas = db.pragma('table_info(itens)') as { name: string }[]
    if (colunas.some(({ name }) => name === 'unidade')) return

    db.exec("ALTER TABLE itens ADD COLUMN unidade TEXT NOT NULL DEFAULT 'unid.'")
    const categorias = db.prepare('SELECT DISTINCT categoria FROM itens').all() as { categoria: string }[]
    const atualizar = db.prepare('UPDATE itens SET unidade = ? WHERE categoria = ? AND unidade <> ?')
    for (const { categoria } of categorias) {
      const unidade = unidadeLegada(categoria)
      atualizar.run(unidade, categoria, unidade)
    }

    const componentes = db.pragma('table_info(cardapio_componentes)') as { name: string }[]
    if (['item_id', 'unidade'].every((coluna) => componentes.some(({ name }) => name === coluna))) {
      // Os vínculos da migração anterior gravavam 'unid.' inclusive para insumos contados em sacos.
      db.exec(`
        UPDATE cardapio_componentes SET unidade = 'sacos'
        WHERE unidade = 'unid.' AND item_id IN (SELECT id FROM itens WHERE unidade = 'sacos');
      `)
    }
  }).immediate()
}

function atualizarSchemaCardapio(db: Database.Database): void {
  db.transaction(() => {
    const colunasPrato = db.pragma('table_info(cardapio_pratos)') as { name: string }[]
    const colunasComponente = db.pragma('table_info(cardapio_componentes)') as { name: string }[]

    // O schema de Pedidos anterior ao merge não tinha os campos de auditoria do Cardápio.
    if (!colunasPrato.some(({ name }) => name === 'nome_normalizado')) {
      db.exec(`
        ALTER TABLE cardapio_pratos ADD COLUMN nome_normalizado TEXT;
        ALTER TABLE cardapio_pratos ADD COLUMN criado_por INTEGER REFERENCES user(id_user) ON DELETE SET NULL;
        ALTER TABLE cardapio_pratos ADD COLUMN criado_por_nome TEXT NOT NULL DEFAULT 'Não informado';
        ALTER TABLE cardapio_pratos ADD COLUMN atualizado_por INTEGER REFERENCES user(id_user) ON DELETE SET NULL;
        ALTER TABLE cardapio_pratos ADD COLUMN atualizado_por_nome TEXT;
        ALTER TABLE cardapio_pratos ADD COLUMN criado_em DATETIME;
        ALTER TABLE cardapio_pratos ADD COLUMN atualizado_em DATETIME;
        CREATE UNIQUE INDEX uq_cardapio_prato_nome ON cardapio_pratos(nome_normalizado);
      `)
      const pratos = db.prepare('SELECT id, nome FROM cardapio_pratos ORDER BY id').all() as {
        id: number
        nome: string
      }[]
      // Nomes duplicados preexistentes ficam com a chave normalizada nula.
      const atualizarNome = db.prepare(
        'UPDATE OR IGNORE cardapio_pratos SET nome_normalizado = ? WHERE id = ?'
      )
      for (const prato of pratos) atualizarNome.run(normalizarNomeCardapio(prato.nome), prato.id)
    }

    if (!colunasComponente.some(({ name }) => name === 'nome')) {
      db.exec('ALTER TABLE cardapio_componentes RENAME TO cardapio_componentes_anterior')
      db.exec(criarTabelaComponentes)
      db.exec(`
        INSERT INTO cardapio_componentes (id, prato_id, item_id, nome, quantidade, unidade, preco)
        SELECT c.id, c.prato_id, i.id, COALESCE(i.nome, 'Item #' || c.item_id), c.quantidade,
               COALESCE(i.unidade, 'unid.'),
               COALESCE(i.preco, 0)
        FROM cardapio_componentes_anterior c LEFT JOIN itens i ON i.id = c.item_id;
        DROP TABLE cardapio_componentes_anterior;
      `)
    } else if (!colunasComponente.some(({ name }) => name === 'item_id')) {
      db.exec('ALTER TABLE cardapio_componentes ADD COLUMN item_id INTEGER REFERENCES itens(id)')
    }
  }).immediate()
}

export function getDatabase(): Database.Database {
  if (dbInstance) {
    return dbInstance
  }

  let userDataPath: string
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const electronApp = app as any
    if (electronApp && typeof electronApp.getPath === 'function') {
      userDataPath = electronApp.getPath('userData')
    } else {
      userDataPath = join(process.cwd(), 'database')
    }
  } catch {
    userDataPath = join(process.cwd(), 'database')
  }

  if (!existsSync(userDataPath)) {
    mkdirSync(userDataPath, { recursive: true })
  }

  const dbPath = join(userDataPath, 'casa_do_almoco.db')
  console.log(`[Database] Inicializando SQLite em: ${dbPath}`)

  dbInstance = new Database(dbPath)
  dbInstance.pragma('journal_mode = WAL')
  dbInstance.pragma('foreign_keys = ON')

  return dbInstance
}

export function initDatabase(): Database.Database {
  const db = getDatabase()

  db.exec(`
    CREATE TABLE IF NOT EXISTS itens (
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

    CREATE TRIGGER IF NOT EXISTS trg_atualiza_item_data
    AFTER UPDATE ON itens
    BEGIN
        UPDATE itens SET atualizado_em = CURRENT_TIMESTAMP WHERE id = NEW.id;
    END;

    CREATE TABLE IF NOT EXISTS user (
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

    ${criarTabelaComponentes}

    CREATE TRIGGER IF NOT EXISTS trg_atualiza_prato_data
    AFTER UPDATE ON cardapio_pratos
    BEGIN
      UPDATE cardapio_pratos SET atualizado_em = CURRENT_TIMESTAMP WHERE id = NEW.id;
    END;

    CREATE TABLE IF NOT EXISTS pedido (
      id_pedido INTEGER PRIMARY KEY AUTOINCREMENT,
      mesa INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'aberto' CHECK(status IN ('aberto', 'fechado')),
      valor REAL NOT NULL DEFAULT 0 CHECK(valor >= 0),
      criado_em TEXT NOT NULL,
      atendente_nome TEXT,
      fechado_por TEXT,
      fechado_em TEXT
    );

    ${criarTabelaItemPedido}

    CREATE TABLE IF NOT EXISTS financeiro (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pedido_id INTEGER NOT NULL,
      tipo TEXT NOT NULL CHECK(tipo IN ('receita', 'despesa')),
      valor REAL NOT NULL CHECK(valor > 0),
      descricao TEXT,
      criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (pedido_id) REFERENCES pedido(id_pedido)
    );

    CREATE UNIQUE INDEX IF NOT EXISTS um_pedido_aberto_por_mesa ON pedido(mesa) WHERE status = 'aberto';
    CREATE TRIGGER IF NOT EXISTS bloquear_alteracao_pedido_fechado
    BEFORE UPDATE ON pedido
    WHEN OLD.status = 'fechado'
    BEGIN
      SELECT RAISE(ABORT, 'Pedido fechado não pode ter valor ou dados alterados.');
    END;
  `)
  migrarSchemaItemPedido(db)
  migrarUnidadeEstoque(db)
  atualizarSchemaCardapio(db)

  /*
  const countRow = db.prepare('SELECT COUNT(*) as count FROM itens').get() as { count: number }
  if (countRow.count === 0) {
    const seed = db.prepare(`
      INSERT INTO itens (nome, categoria, preco, qtd_atual, qtd_minima)
      VALUES (?, ?, ?, ?, ?)
    `)

    const seedTransaction = db.transaction(() => {
      seed.run('Arroz Agulhinha Tipo 1 (Saco 5kg)', 'Alimentos Não Perecíveis', 82.0, 12, 15)
      seed.run('Filé de Salmão Fresco (Gros/Kg)', 'Carnes', 69.5, 42.6, 10)
      seed.run('Feijão Carioca (Saco 1kg)', 'Alimentos Não Perecíveis', 9.5, 8, 20)
      seed.run('Coca-Cola Lata 350ml', 'Bebidas', 5.0, 24, 12)
      seed.run('Alface Crespa Hidropônica', 'Vegetais', 3.5, 15, 10)
    })

    seedTransaction()
    console.log('[Database] Itens iniciais inseridos com sucesso!')
  }
  */

  return db
}
