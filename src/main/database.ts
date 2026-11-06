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

    CREATE TABLE IF NOT EXISTS cardapio_componentes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      prato_id INTEGER NOT NULL REFERENCES cardapio_pratos(id) ON DELETE CASCADE,
      nome TEXT NOT NULL CHECK(length(trim(nome)) > 0),
      nome_normalizado TEXT NOT NULL,
      quantidade REAL NOT NULL CHECK(quantidade > 0),
      unidade TEXT NOT NULL,
      preco REAL NOT NULL DEFAULT 0 CHECK(preco >= 0),
      CONSTRAINT uq_prato_componente UNIQUE(prato_id, nome_normalizado)
    );

    CREATE TRIGGER IF NOT EXISTS trg_atualiza_prato_data
    AFTER UPDATE ON cardapio_pratos
    BEGIN
      UPDATE cardapio_pratos SET atualizado_em = CURRENT_TIMESTAMP WHERE id = NEW.id;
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
