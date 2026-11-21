import Database from 'better-sqlite3'
import { app } from 'electron'
import { join } from 'path'
import { existsSync, mkdirSync } from 'fs'

let dbInstance: Database.Database | null = null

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
      nome TEXT NOT NULL,
      preco REAL NOT NULL DEFAULT 0 CHECK(preco >= 0)
    );

    CREATE TABLE IF NOT EXISTS cardapio_componentes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      prato_id INTEGER NOT NULL REFERENCES cardapio_pratos(id) ON DELETE CASCADE,
      item_id INTEGER NOT NULL REFERENCES itens(id),
      quantidade REAL NOT NULL CHECK(quantidade > 0)
    );

    CREATE TABLE IF NOT EXISTS pedido (
      id_pedido INTEGER PRIMARY KEY AUTOINCREMENT,
      mesa INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'aberto' CHECK(status IN ('aberto', 'fechado')),
      valor REAL NOT NULL DEFAULT 0 CHECK(valor >= 0),
      criado_em TEXT NOT NULL,
      fechado_por TEXT,
      fechado_em TEXT
    );

    CREATE TABLE IF NOT EXISTS item_pedido (
      id_item_pedido INTEGER PRIMARY KEY AUTOINCREMENT,
      id_pedido INTEGER NOT NULL,
      id_prato INTEGER NOT NULL,
      quantidade INTEGER NOT NULL CHECK(quantidade > 0),
      preco_unitario REAL NOT NULL,
      UNIQUE (id_pedido, id_prato),
      FOREIGN KEY (id_pedido) REFERENCES pedido(id_pedido) ON DELETE CASCADE,
      FOREIGN KEY (id_prato) REFERENCES cardapio_pratos(id)
    );

    CREATE UNIQUE INDEX IF NOT EXISTS um_pedido_aberto_por_mesa ON pedido(mesa) WHERE status = 'aberto';
    CREATE TRIGGER IF NOT EXISTS bloquear_alteracao_pedido_fechado
    BEFORE UPDATE ON pedido
    WHEN OLD.status = 'fechado'
    BEGIN
      SELECT RAISE(ABORT, 'Pedido fechado não pode ter valor ou dados alterados.');
    END;
  `)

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
