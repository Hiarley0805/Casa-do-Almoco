# Documentação Técnica: Modelagem da Tabela `itens`, Integração com Controllers e Análise de ORM

**Projeto:** Casa do Almoço (PI1 - Projeto Integrado 1)  
**Branch:** `feature/tabela-item-bd-sqlite`  
**Data:** 24 de Setembro de 2026  

---

## 1. Contexto e Diagnóstico da Aplicação

O projeto **Casa do Almoço** é uma aplicação desktop desenvolvida com **Electron**, **React**, **Vite** e **TypeScript**.

### Análise do Código Atual:
1. **Frontend ([Estoque.tsx](file:///home/verissimo/Documentos/projetoIntegrado1(PI1)/Casa-do-Almoco/src/renderer/src/views/Estoque.tsx) e [CadastroItemModal.tsx](file:///home/verissimo/Documentos/projetoIntegrado1(PI1)/Casa-do-Almoco/src/renderer/src/components/CadastroItemModal.tsx)):**
   - Trabalha com os atributos: `id`, `nome`, `preco`, `categoria`, `qtdAtual` e `qtdMinima`.
   - Possui regras de negócio da História de Usuário 1 (US1): `qtdMinima` obrigatória e maior que zero, inicialização com `qtdAtual = 0`, controle de categorias fixas (*Bebidas*, *Carnes*, *Vegetais*, *Alimentos Não Perecíveis*) e prevenção de duplicidade.
2. **Backend / Domínio Atual ([Item.js](file:///home/verissimo/Documentos/projetoIntegrado1(PI1)/Casa-do-Almoco/src/models/Item.js) e [ControladorDeItem.js](file:///home/verissimo/Documentos/projetoIntegrado1(PI1)/Casa-do-Almoco/src/controllers/ControladorDeItem.js)):**
   - O modelo `Item.js` foi criado inicialmente contendo apenas `nome`, `tipo`, `id` e `qtd`.
   - O controlador `ControladorDeItem.js` manipula os dados em um array em memória (`itensList: []`), que se perde toda vez que a aplicação é reiniciada.
3. **Rotas ([itemRoutes.js](file:///home/verissimo/Documentos/projetoIntegrado1(PI1)/Casa-do-Almoco/src/routes/itemRoutes.js)):**
   - Utiliza a sintaxe do framework web Express (`import { Router } from 'express'`). Contudo, o Express não está instalado nem roda nativamente dentro do Electron padrão. Em aplicações Electron, a comunicação entre a interface (React) e os controladores no processo Node é realizada preferencialmente via **IPC (Inter-Process Communication)**.

---

## 2. Precisa de Prisma ORM?

> **Resposta direta:** **Não é estritamente obrigatório.**

Ambas as bibliotecas (`better-sqlite3` e `prisma`) constam no seu [package.json](file:///home/verissimo/Documentos/projetoIntegrado1(PI1)/Casa-do-Almoco/package.json). Abaixo está a análise comparativa entre as duas abordagens para o seu projeto:

| Critério | `better-sqlite3` (Driver Nativo SQLite) | `Prisma ORM` |
| :--- | :--- | :--- |
| **Compatibilidade com Electron** | **Excelente.** Executa chamadas síncronas ultrarrápidas no processo principal (`main`). | **Requer atenção no build.** O Prisma usa um binário nativo (*query-engine*) que pode exigir configurações de `asarUnpack` no `electron-builder`. |
| **Complexidade** | **Baixa.** Conecta diretamente a um arquivo `.db` local sem dependências de compilação extras. | **Média.** Requer execução de `npx prisma migrate dev` e `npx prisma generate`. |
| **Tipagem / TypeScript** | Manual (cria-se interfaces em TypeScript). | Automática (gerada a partir do `schema.prisma`). |
| **Operações de Banco** | Comandos SQL tradicionais (`db.prepare('SELECT * FROM itens').all()`). | Métodos orientados a objetos (`prisma.item.findMany()`). |
| **Uso no Projeto PI1** | **Altamente recomendado** pela robustez em desktop e facilidade de apresentação acadêmica. | Útil se a equipe tiver forte preferência por ORM declarativo e migrações versionadas. |

**Conclusão e Recomendação:**  
Recomenda-se utilizar o **`better-sqlite3`**, pois já está testado e funcionando no ambiente do projeto, não sobrecarrega o empacotamento desktop do Electron e permite criar métodos enxutos e diretos no `ControladorDeItem`. Caso a equipe prefira o Prisma, o schema também está documentado abaixo.

---

## 3. Especificação da Tabela `itens` no SQLite

Para atender tanto às regras de negócio da US1 quanto aos formulários da interface, a tabela unifica e estende os atributos originais:

### 3.1 Dicionário de Dados da Tabela `itens`

| Coluna | Tipo SQLite | Modificadores / Restrições | Finalidade & Regra de Negócio |
| :--- | :--- | :--- | :--- |
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Identificador único do item gerado automaticamente. |
| `nome` | `TEXT` | `NOT NULL` | Nome comercial do produto (ex: "Arroz Agulhinha Tipo 1"). |
| `categoria` | `TEXT` | `NOT NULL` | Categoria do produto ('Bebidas', 'Carnes', 'Vegetais', 'Alimentos Não Perecíveis'). |
| `preco` | `REAL` | `NOT NULL DEFAULT 0.0 CHECK(preco >= 0)` | Preço unitário ou por kg. Não pode ser negativo. |
| `qtd_atual` | `REAL` | `NOT NULL DEFAULT 0.0 CHECK(qtd_atual >= 0)` | Saldo atual em estoque. Permite decimais para produtos pesáveis (ex: 42.6 kg de salmão). |
| `qtd_minima` | `REAL` | `NOT NULL CHECK(qtd_minima > 0)` | Estoque mínimo de segurança (US1: obrigatório e maior que zero). |
| `criado_em` | `DATETIME` | `DEFAULT CURRENT_TIMESTAMP` | Data e hora em que o registro foi criado no sistema. |
| `atualizado_em`| `DATETIME` | `DEFAULT CURRENT_TIMESTAMP` | Data e hora da última modificação do registro. |

> **Índice de Unicidade:** Para cumprir a regra de negócio que impede itens duplicados com o mesmo nome na mesma categoria:  
> `UNIQUE(nome, categoria)`

---

### 3.2 Script DDL (SQL Puro para `better-sqlite3`)

```sql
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

-- Trigger para atualizar automaticamente o campo atualizado_em quando houver UPDATE
CREATE TRIGGER IF NOT EXISTS trg_atualiza_item_data 
AFTER UPDATE ON itens
BEGIN
    UPDATE itens SET atualizado_em = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;
```

---

### 3.3 Esquema Equivalente no Prisma (`schema.prisma`)

Caso a escolha seja utilizar o **Prisma ORM**, a definição correspondente é:

```prisma
datasource db {
  provider = "sqlite"
  url      = "file:./casa_do_almoco.db"
}

generator client {
  provider = "prisma-client-js"
}

model Item {
  id           Int      @id @default(autoincrement())
  nome         String
  categoria    String
  preco        Float    @default(0.0)
  qtdAtual     Float    @default(0.0) @map("qtd_atual")
  qtdMinima    Float    @map("qtd_minima")
  criadoEm     DateTime @default(now()) @map("criado_em")
  atualizadoEm DateTime @updatedAt @map("atualizado_em")

  @@unique([nome, categoria])
  @@map("itens")
}
```

---

## 4. Como Ligar a Tabela com os Controllers

### 4.1 Arquitetura da Solução no Electron

Em uma aplicação Electron, o fluxo de comunicação entre a interface visual e o banco de dados segue a arquitetura de processos:

```mermaid
flowchart LR
    subgraph Renderer_Process ["Processo de Renderização (React)"]
        UI["Views: Estoque.tsx / CadastroItemModal.tsx"]
    end

    subgraph Preload_Script ["Camada Segura (Preload)"]
        Bridge["contextBridge.exposeInMainWorld('api')"]
    end

    subgraph Main_Process ["Processo Principal (Node.js)"]
        IPC["ipcMain.handle('itens:*')"]
        Controller["ControladorDeItem.js"]
        DB["SQLite (better-sqlite3 / Prisma)"]
    end

    UI -->|window.api.listarItens()| Bridge
    Bridge -->|ipcRenderer.invoke()| IPC
    IPC --> Controller
    Controller --> DB
```

---

### 4.2 Passo a Passo da Ligação

#### Passo 1: Criar o Módulo de Conexão com o Banco (`src/main/database.js` ou `.ts`)
Responsável por abrir o arquivo SQLite local (ex: em disco ou no diretório de dados do usuário) e rodar a criação da tabela na inicialização.

```javascript
import Database from 'better-sqlite3'
import { app } from 'electron'
import path from 'path'

// Salva o banco no diretório de dados do aplicativo
const dbPath = path.join(app.getPath('userData'), 'casa_do_almoco.db')
export const db = new Database(dbPath)

// Garante que a tabela existe
export function initDatabase() {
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
  `)
}
```

#### Passo 2: Refatorar o `ControladorDeItem.js` para Usar o Banco
Em vez de manipular o array em memória `itensList: []`, os métodos passam a consultar a conexão do banco:

```javascript
import { db } from '../main/database.js'

export const ControladorDeItem = {
  listarItens() {
    return db.prepare('SELECT * FROM itens ORDER BY nome ASC').all()
  },

  buscarPorId(id) {
    return db.prepare('SELECT * FROM itens WHERE id = ?').get(id) || null
  },

  criarItem({ nome, categoria, preco, qtdMinima, qtdAtual = 0 }) {
    // Validação de duplicidade
    const existe = db.prepare('SELECT id FROM itens WHERE nome = ? AND categoria = ?').get(nome, categoria)
    if (existe) {
      throw new Error(`Já existe um item "${nome}" na categoria "${categoria}".`)
    }

    const stmt = db.prepare(`
      INSERT INTO itens (nome, categoria, preco, qtd_atual, qtd_minima)
      VALUES (?, ?, ?, ?, ?)
    `)
    const result = stmt.run(nome, categoria, preco, qtdAtual, qtdMinima)
    return this.buscarPorId(result.lastInsertRowid)
  },

  atualizarQuantidade(id, novaQtd) {
    if (novaQtd < 0) {
      throw new Error('Quantidade insuficiente em estoque')
    }
    db.prepare('UPDATE itens SET qtd_atual = ? WHERE id = ?').run(novaQtd, id)
    return this.buscarPorId(id)
  },

  removerItem(id) {
    const result = db.prepare('DELETE FROM itens WHERE id = ?').run(id)
    return result.changes > 0
  }
}
```

#### Passo 3: Registrar os Handlers no Processo Principal (`src/main/index.ts`)
Conectar os eventos de IPC que a tela chamará com o controlador:

```typescript
import { ipcMain } from 'electron'
import { ControladorDeItem } from '../controllers/ControladorDeItem'

ipcMain.handle('itens:listar', () => {
  return ControladorDeItem.listarItens()
})

ipcMain.handle('itens:criar', (_, dados) => {
  return ControladorDeItem.criarItem(dados)
})

ipcMain.handle('itens:atualizar-qtd', (_, { id, novaQtd }) => {
  return ControladorDeItem.atualizarQuantidade(id, novaQtd)
})

ipcMain.handle('itens:remover', (_, id) => {
  return ControladorDeItem.removerItem(id)
})
```

#### Passo 4: Expor na Preload Bridge (`src/preload/index.ts`)
```typescript
import { contextBridge, ipcRenderer } from 'electron'

const api = {
  listarItens: () => ipcRenderer.invoke('itens:listar'),
  criarItem: (dados) => ipcRenderer.invoke('itens:criar', dados),
  atualizarQuantidade: (id, novaQtd) => ipcRenderer.invoke('itens:atualizar-qtd', { id, novaQtd }),
  removerItem: (id) => ipcRenderer.invoke('itens:remover', id)
}

contextBridge.exposeInMainWorld('api', api)
```

#### Passo 5: Consumir no Frontend React (`Estoque.tsx`)
```tsx
useEffect(() => {
  // Carrega os itens direto do SQLite ao abrir a tela
  window.api.listarItens().then(dados => setItens(dados))
}, [])
```

---

## 5. Resumo das Decisões para Validação

1. **Escolha de Driver/ORM:** Sugerimos adotar **`better-sqlite3`** nativo pela leveza e compatibilidade total com Electron sem gargalos de empacotamento, mantendo o Prisma opcional caso o time faça questão.
2. **Campos da Tabela:** A tabela contemplará `id`, `nome`, `categoria`, `preco`, `qtd_atual`, `qtd_minima`, `criado_em` e `atualizado_em`.
3. **Comunicação:** Migrar de `express` (presente em `itemRoutes.js`, porém inativo) para o padrão nativo do Electron com **IPC (`ipcMain` / `preload` / `ipcRenderer`)**.


## sugestão. Criar um choiches/Enum em categorias para organizar realmente em categorias, para facilitar o sql na hora de consulta