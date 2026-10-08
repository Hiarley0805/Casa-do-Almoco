# Documentação Técnica: Modelagem e Especificação da Tabela `user`

**Projeto:** Casa do Almoço (PI1 - Projeto Integrado 1)  
**Data:** 08 de Outubro de 2026  
**Banco de Dados:** SQLite (`better-sqlite3`)  
**Arquivo de Script:** [`database/create_user_table.sql`]/Casa-do-Almoco/database/create_user_table.sql 
**Arquivo de Inicialização:** [`src/main/database.ts`]
/Casa-do-Almoco/src/main/database.ts  

---

## 1. Contexto e Objetivo

Esta documentação descreve a modelagem da tabela `user`, responsável pelo cadastro, gerenciamento e controle de acesso de usuários ao sistema **Casa do Almoço**.

A tabela foi integrada diretamente ao fluxo de inicialização do banco SQLite local (`casa_do_almoco.db`), garantindo consistência com a arquitetura já estabelecida no projeto para a tabela `itens`.

---

## 2. Dicionário de Dados da Tabela `user`

| Coluna | Tipo SQLite | Modificadores / Restrições | Finalidade & Regra de Negócio |
| :--- | :--- | :--- | :--- |
| `id_user` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Identificador único do usuário, gerado automaticamente. |
| `nome` | `VARCHAR(255)` | `NOT NULL` | Nome completo ou denominação do usuário no sistema. |
| `login` | `VARCHAR(100)` | `NOT NULL UNIQUE` | Nome de usuário único para autenticação (impede logins duplicados). |
| `senha` | `VARCHAR(255)` | `NOT NULL` | Senha criptografada do usuário (hash seguro). |

> **Observação sobre a coluna `senha`:** Por diretrizes de segurança da informação, a coluna `senha` nunca deve receber ou armazenar senhas em texto puro (*plain text*). Recomenda-se a utilização de algoritmos de derivação de chave e hash como **bcrypt** ou **argon2**.

---

## 3. Scripts de Definição de Dados (DDL)

### 3.1 SQLite (Padrão do Projeto - `better-sqlite3`)

Arquivo: [`database/create_user_table.sql`]/Casa-do-Almoco/database/create_user_table.sql)

```sql
CREATE TABLE IF NOT EXISTS user (
    id_user INTEGER PRIMARY KEY AUTOINCREMENT,
    nome VARCHAR(255) NOT NULL,
    login VARCHAR(100) NOT NULL UNIQUE,
    senha VARCHAR(255) NOT NULL
);
```

### 3.2 Integração no Código da Aplicação

Em [`src/main/database.ts`](Casa-do-Almoco/src/main/database.ts), a tabela foi adicionada ao método `initDatabase()`, que é executado na inicialização do aplicativo Electron e da API Express:

```typescript
export function initDatabase(): Database.Database {
  const db = getDatabase()

  db.exec(`
    CREATE TABLE IF NOT EXISTS itens (
      ...
    );

    CREATE TABLE IF NOT EXISTS user (
      id_user INTEGER PRIMARY KEY AUTOINCREMENT,
      nome VARCHAR(255) NOT NULL,
      login VARCHAR(100) NOT NULL UNIQUE,
      senha VARCHAR(255) NOT NULL
    );
  `)

  return db
}
```

---

## 4. Equivalência em Outros SGBDs e ORMs (Referência)

### 4.1 MySQL / MariaDB
```sql
CREATE TABLE IF NOT EXISTS user (
    id_user INT AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(255) NOT NULL,
    login VARCHAR(100) NOT NULL UNIQUE,
    senha VARCHAR(255) NOT NULL
);
```

### 4.2 PostgreSQL
```sql
CREATE TABLE IF NOT EXISTS "user" (
    id_user SERIAL PRIMARY KEY,
    nome VARCHAR(255) NOT NULL,
    login VARCHAR(100) NOT NULL UNIQUE,
    senha VARCHAR(255) NOT NULL
);
```

### 4.3 Prisma Schema (`schema.prisma`)
Caso o projeto venha a adotar migrações via Prisma:

```prisma
model User {
  id_user Int    @id @default(autoincrement())
  nome    String
  login   String @unique
  senha   String

  @@map("user")
}
```

---

## 5. Sugestão de Tipagem e Model TypeScript

Para integração com os controllers e serviços do projeto (análogo ao padrão adotado em [`src/models/Item.ts`]((Casa-do-Almoco/src/models/Item.ts)):

```typescript
// Entidade de banco de dados
export interface UserModel {
  id_user: number
  nome: string
  login: string
  senha?: string // Omitir ou proteger em retornos para o frontend
}

// DTO para criação de novo usuário
export interface NovoUserDTO {
  nome: string
  login: string
  senha: string
}

// DTO para retorno seguro (sem hash da senha)
export interface UserPublicDTO {
  id_user: number
  nome: string
  login: string
}
```
