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
    componente_cadastro_id INTEGER REFERENCES cardapio_componentes_cadastro(id) ON DELETE SET NULL,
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
    preco_base REAL,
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

const criarTabelaItemPedidoAdicional = `
  CREATE TABLE IF NOT EXISTS item_pedido_adicional (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    id_item_pedido INTEGER NOT NULL REFERENCES item_pedido(id_item_pedido) ON DELETE CASCADE,
    tipo TEXT NOT NULL CHECK(tipo IN ('estoque', 'livre', 'desconto', 'componente')),
    item_estoque_id INTEGER REFERENCES itens(id),
    componente_cadastro_id INTEGER REFERENCES cardapio_componentes_cadastro(id) ON DELETE SET NULL,
    descricao TEXT NOT NULL DEFAULT '',
    quantidade REAL NOT NULL DEFAULT 1 CHECK(quantidade > 0),
    unidade TEXT,
    valor REAL NOT NULL DEFAULT 0 CHECK(valor >= 0),
    CHECK (
      (tipo = 'estoque' AND item_estoque_id IS NOT NULL AND unidade IS NOT NULL AND length(trim(descricao)) > 0)
      OR (tipo = 'livre' AND item_estoque_id IS NULL AND length(trim(descricao)) > 0)
      OR (tipo = 'componente' AND componente_cadastro_id IS NOT NULL AND item_estoque_id IS NULL AND length(trim(descricao)) > 0)
      OR (tipo = 'desconto' AND item_estoque_id IS NULL AND valor > 0 AND valor <= 100)
    )
  );
`

const criarTabelaHistoricoEstoque = `
  CREATE TABLE IF NOT EXISTS historico_item_estoque (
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
`

const criarTabelaFinanceiro = `
  CREATE TABLE IF NOT EXISTS financeiro (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pedido_id INTEGER REFERENCES pedido(id_pedido),
    item_estoque_id INTEGER REFERENCES itens(id) ON DELETE SET NULL,
    tipo TEXT NOT NULL CHECK(tipo IN ('receita', 'despesa')),
    categoria TEXT NOT NULL DEFAULT 'Vendas',
    valor REAL NOT NULL CHECK(valor > 0),
    descricao TEXT,
    criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`

function migrarSchemaItemPedido(db: Database.Database): void {
  db.transaction(() => {
    const colunas = db.pragma('table_info(item_pedido)') as { name: string; notnull: number }[]
    const indices = db.pragma('index_list(item_pedido)') as { origin: string }[]
    const pratoOpcional = colunas.some(({ name, notnull }) => name === 'id_prato' && notnull === 0)
    const temNomeAvulso = colunas.some(({ name }) => name === 'nome_avulso')
    const temItemEstoqueId = colunas.some(({ name }) => name === 'item_estoque_id')
    const temPrecoBase = colunas.some(({ name }) => name === 'preco_base')
    const possuiUniqueLegado = indices.some(({ origin }) => origin === 'u')
    if (pratoOpcional && temNomeAvulso && temItemEstoqueId && temPrecoBase && !possuiUniqueLegado) return

    const objetos = db.prepare(
      `SELECT sql FROM sqlite_schema
       WHERE tbl_name = 'item_pedido' AND type IN ('index', 'trigger') AND sql IS NOT NULL`
    ).all() as { sql: string }[]
    const lerSequencia = db.prepare('SELECT seq FROM sqlite_sequence WHERE name = ?')
    const anterior = lerSequencia.get('item_pedido') as { seq: number } | undefined

    const tabelaAdicionaisExiste = !!db.prepare(
      "SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'item_pedido_adicional'"
    ).get()
    const objetosAdicionais = tabelaAdicionaisExiste
      ? (db
          .prepare(
            "SELECT sql FROM sqlite_schema WHERE tbl_name = 'item_pedido_adicional' AND type IN ('index', 'trigger') AND sql IS NOT NULL"
          )
          .all() as { sql: string }[])
      : []
    let adicionaisBackup: Array<{
      id: number
      id_item_pedido: number
      tipo: string
      item_estoque_id: number | null
      componente_cadastro_id?: number | null
      descricao: string
      quantidade: number
      unidade: string | null
      valor: number
    }> = []
    const seqAdicionaisAnterior = tabelaAdicionaisExiste
      ? (lerSequencia.get('item_pedido_adicional') as { seq: number } | undefined)
      : undefined
    if (tabelaAdicionaisExiste) {
      adicionaisBackup = db.prepare('SELECT * FROM item_pedido_adicional ORDER BY id ASC').all() as typeof adicionaisBackup
      db.exec('DROP TABLE item_pedido_adicional')
    }

    const selectNomeAvulso = temNomeAvulso ? 'nome_avulso' : 'NULL'
    const selectItemEstoqueId = temItemEstoqueId ? 'item_estoque_id' : 'NULL'
    const selectPrecoBase = temPrecoBase ? 'preco_base' : 'NULL'

    // As FKs desta tabela apontam para os pais, que permanecem intactos durante a migração.
    db.exec('ALTER TABLE item_pedido RENAME TO item_pedido_old')
    db.exec(criarTabelaItemPedido)
    db.exec(`
      INSERT INTO item_pedido (id_item_pedido, id_pedido, id_prato, nome_avulso, item_estoque_id, quantidade, preco_unitario, preco_base)
      SELECT id_item_pedido, id_pedido, id_prato, ${selectNomeAvulso}, ${selectItemEstoqueId}, quantidade, preco_unitario, ${selectPrecoBase} FROM item_pedido_old;
      DROP TABLE item_pedido_old;
    `)

    const atual = lerSequencia.get('item_pedido') as { seq: number } | undefined
    if (anterior && anterior.seq > (atual?.seq ?? 0)) {
      db.prepare("DELETE FROM sqlite_sequence WHERE name = 'item_pedido'").run()
      db.prepare("INSERT INTO sqlite_sequence (name, seq) VALUES ('item_pedido', ?)").run(anterior.seq)
    }
    for (const objeto of objetos) db.exec(objeto.sql)

    if (tabelaAdicionaisExiste) {
      db.exec(criarTabelaItemPedidoAdicional)
      if (adicionaisBackup.length > 0) {
        const restaurar = db.prepare(
          `INSERT INTO item_pedido_adicional (id, id_item_pedido, tipo, item_estoque_id, componente_cadastro_id, descricao, quantidade, unidade, valor)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        for (const row of adicionaisBackup) {
          restaurar.run(
            row.id,
            row.id_item_pedido,
            row.tipo,
            row.item_estoque_id,
            row.componente_cadastro_id ?? null,
            row.descricao,
            row.quantidade,
            row.unidade,
            row.valor
          )
        }
      }
      for (const objeto of objetosAdicionais) db.exec(objeto.sql)
      const seqAdicionaisAtual = lerSequencia.get('item_pedido_adicional') as { seq: number } | undefined
      if (seqAdicionaisAnterior && seqAdicionaisAnterior.seq > (seqAdicionaisAtual?.seq ?? 0)) {
        db.prepare("DELETE FROM sqlite_sequence WHERE name = 'item_pedido_adicional'").run()
        db.prepare("INSERT INTO sqlite_sequence (name, seq) VALUES ('item_pedido_adicional', ?)").run(
          seqAdicionaisAnterior.seq
        )
      }
    }
  }).immediate()
}

/** Migração aditiva da receita; a tabela de adicionais é recriada apenas pelo CHECK antigo. */
function migrarReceitasComponentes(db: Database.Database): void {
  db.transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS cardapio_componente_ingredientes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        componente_id INTEGER NOT NULL REFERENCES cardapio_componentes_cadastro(id) ON DELETE CASCADE,
        item_id INTEGER NOT NULL REFERENCES itens(id) ON DELETE RESTRICT,
        quantidade REAL NOT NULL CHECK(quantidade > 0),
        unidade TEXT NOT NULL CHECK(unidade IN ('kg','g','L','ml','unid.','sacos','caixas')),
        UNIQUE(componente_id, item_id)
      );
      CREATE INDEX IF NOT EXISTS idx_componente_ingrediente_item ON cardapio_componente_ingredientes(item_id);
    `)
    const schema = db
      .prepare("SELECT sql FROM sqlite_schema WHERE name = 'item_pedido_adicional'")
      .get() as { sql: string }
    const colunas = db.pragma('table_info(item_pedido_adicional)') as { name: string }[]
    const temVinculo = colunas.some((c) => c.name === 'componente_cadastro_id')
    if (temVinculo && schema.sql.includes("'componente'")) return
    const objetos = db
      .prepare(
        "SELECT sql FROM sqlite_schema WHERE tbl_name = 'item_pedido_adicional' AND type IN ('index','trigger') AND sql IS NOT NULL"
      )
      .all() as { sql: string }[]
    const sequencia = db
      .prepare("SELECT seq FROM sqlite_sequence WHERE name = 'item_pedido_adicional'")
      .get() as { seq: number } | undefined
    db.exec('ALTER TABLE item_pedido_adicional RENAME TO item_pedido_adicional_anterior')
    db.exec(criarTabelaItemPedidoAdicional)
    db.exec(`
      INSERT INTO item_pedido_adicional (id, id_item_pedido, tipo, item_estoque_id, componente_cadastro_id, descricao, quantidade, unidade, valor)
      SELECT id, id_item_pedido, tipo, item_estoque_id, ${temVinculo ? 'componente_cadastro_id' : 'NULL'}, descricao, quantidade, unidade, valor
      FROM item_pedido_adicional_anterior;
      DROP TABLE item_pedido_adicional_anterior;
    `)
    for (const objeto of objetos) db.exec(objeto.sql)
    if (sequencia) {
      db.prepare("DELETE FROM sqlite_sequence WHERE name = 'item_pedido_adicional'").run()
      db.prepare("INSERT INTO sqlite_sequence (name, seq) VALUES ('item_pedido_adicional', ?)").run(
        sequencia.seq
      )
    }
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
    } else {
      if (!colunasComponente.some(({ name }) => name === 'item_id')) {
        db.exec('ALTER TABLE cardapio_componentes ADD COLUMN item_id INTEGER REFERENCES itens(id)')
      }
      if (!colunasComponente.some(({ name }) => name === 'componente_cadastro_id')) {
        db.exec(
          'ALTER TABLE cardapio_componentes ADD COLUMN componente_cadastro_id INTEGER REFERENCES cardapio_componentes_cadastro(id) ON DELETE SET NULL'
        )
      }
    }
  }).immediate()
}

function migrarSchemaComplementar(db: Database.Database): void {
  db.transaction(() => {
    const colunasPedido = db.pragma('table_info(pedido)') as { name: string }[]
    if (colunasPedido.length > 0) {
      if (!colunasPedido.some(({ name }) => name === 'atendente_nome')) {
        db.exec('ALTER TABLE pedido ADD COLUMN atendente_nome TEXT')
      }
      if (!colunasPedido.some(({ name }) => name === 'criado_por')) {
        db.exec(`
          ALTER TABLE pedido ADD COLUMN criado_por INTEGER REFERENCES user(id_user) ON DELETE SET NULL;
          ALTER TABLE pedido ADD COLUMN criado_por_nome TEXT NOT NULL DEFAULT 'Não informado';
        `)
      }
      if (!colunasPedido.some(({ name }) => name === 'fechado_por_id')) {
        db.exec('ALTER TABLE pedido ADD COLUMN fechado_por_id INTEGER REFERENCES user(id_user) ON DELETE SET NULL')
      }
      if (!colunasPedido.some(({ name }) => name === 'fechado_por')) {
        db.exec('ALTER TABLE pedido ADD COLUMN fechado_por TEXT')
      }
      if (!colunasPedido.some(({ name }) => name === 'fechado_em')) {
        db.exec('ALTER TABLE pedido ADD COLUMN fechado_em TEXT')
      }
      if (!colunasPedido.some(({ name }) => name === 'valor')) {
        db.exec('ALTER TABLE pedido ADD COLUMN valor REAL NOT NULL DEFAULT 0')
      }
    }

    const colunasItens = db.pragma('table_info(itens)') as { name: string }[]
    if (!colunasItens.some(({ name }) => name === 'user_id')) {
      db.exec('ALTER TABLE itens ADD COLUMN user_id INTEGER REFERENCES user(id_user) ON DELETE SET NULL')
    }

    const colunasAdicional = db.pragma('table_info(item_pedido_adicional)') as { name: string }[]
    if (colunasAdicional.length > 0 && !colunasAdicional.some(({ name }) => name === 'componente_cadastro_id')) {
      db.exec(
        'ALTER TABLE item_pedido_adicional ADD COLUMN componente_cadastro_id INTEGER REFERENCES cardapio_componentes_cadastro(id) ON DELETE SET NULL'
      )
    }

    const colunasFin = db.pragma('table_info(financeiro)') as { name: string; notnull: number }[]
    const pedidoOpcional = colunasFin.some(({ name, notnull }) => name === 'pedido_id' && notnull === 0)
    const temItemEstoqueFin = colunasFin.some(({ name }) => name === 'item_estoque_id')
    const temCategoriaFin = colunasFin.some(({ name }) => name === 'categoria')
    if (colunasFin.length > 0 && (!pedidoOpcional || !temItemEstoqueFin || !temCategoriaFin)) {
      const objetos = db
        .prepare(
          `SELECT sql FROM sqlite_schema
           WHERE tbl_name = 'financeiro' AND type IN ('index', 'trigger') AND sql IS NOT NULL`
        )
        .all() as { sql: string }[]
      const lerSequencia = db.prepare('SELECT seq FROM sqlite_sequence WHERE name = ?')
      const anterior = lerSequencia.get('financeiro') as { seq: number } | undefined

      const selectItemEstoque = temItemEstoqueFin ? 'item_estoque_id' : 'NULL'
      const selectCategoria = temCategoriaFin
        ? 'categoria'
        : "CASE WHEN tipo = 'receita' THEN 'Vendas' ELSE 'Despesas' END"

      db.exec('ALTER TABLE financeiro RENAME TO financeiro_old')
      db.exec(criarTabelaFinanceiro)
      db.exec(`
        INSERT INTO financeiro (id, pedido_id, item_estoque_id, tipo, categoria, valor, descricao, criado_em)
        SELECT id, pedido_id, ${selectItemEstoque}, tipo, ${selectCategoria}, valor, descricao, criado_em FROM financeiro_old;
        DROP TABLE financeiro_old;
      `)

      const atual = lerSequencia.get('financeiro') as { seq: number } | undefined
      if (anterior && anterior.seq > (atual?.seq ?? 0)) {
        db.prepare("DELETE FROM sqlite_sequence WHERE name = 'financeiro'").run()
        db.prepare("INSERT INTO sqlite_sequence (name, seq) VALUES ('financeiro', ?)").run(anterior.seq)
      }
      for (const objeto of objetos) db.exec(objeto.sql)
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

  // Triggers persistidos por versões antigas podem citar colunas ainda não migradas.
  // A mesma transação restaura a proteção anterior se qualquer etapa falhar.
  db.transaction(() => {
    db.exec('DROP TRIGGER IF EXISTS bloquear_alteracao_pedido_fechado')
    db.exec(`
    CREATE TABLE IF NOT EXISTS itens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES user(id_user) ON DELETE SET NULL,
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

    CREATE TABLE IF NOT EXISTS cardapio_componentes_cadastro (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL CHECK(length(trim(nome)) BETWEEN 1 AND 100),
      nome_normalizado TEXT NOT NULL UNIQUE,
      valor REAL NOT NULL CHECK(valor >= 0),
      criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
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
      criado_por INTEGER REFERENCES user(id_user) ON DELETE SET NULL,
      criado_por_nome TEXT NOT NULL DEFAULT 'Não informado',
      fechado_por TEXT,
      fechado_por_id INTEGER REFERENCES user(id_user) ON DELETE SET NULL,
      fechado_em TEXT
    );

    ${criarTabelaItemPedido}

    ${criarTabelaHistoricoEstoque}

    ${criarTabelaFinanceiro}

    CREATE UNIQUE INDEX IF NOT EXISTS um_pedido_aberto_por_mesa ON pedido(mesa) WHERE status = 'aberto';

  `)
    migrarSchemaItemPedido(db)
    db.exec(criarTabelaItemPedidoAdicional)
    migrarUnidadeEstoque(db)
    atualizarSchemaCardapio(db)
    migrarSchemaComplementar(db)
    migrarReceitasComponentes(db)

    db.exec(`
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
    `)
  }).immediate()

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
