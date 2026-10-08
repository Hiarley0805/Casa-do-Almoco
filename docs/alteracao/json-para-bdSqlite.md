
# Relatório Técnico: Migração de Persistência (JSON para SQLite) e Resolução de Conflitos no Merge

**Projeto:** Casa do Almoço (PI1 - Projeto Integrado 1)  
**Arquivo de Origem:** `docs/alteracao/json-para-bdSqlite.md` (Alias para `jsom-para-bdSqlite.md`)  
**Data:** Outubro de 2026  
**Responsável Técnico:** João Victor Veríssimo  
**Branch de Destino:** `main`  
**Commit de Conclusão do Merge:** `9f508e4`

---

## 1. Contexto e Motivação da Mudança

A branch `main` do repositório havia recebido a mesclagem do **Pull Request #7** (`origin/conectandoFrontBack`), que implementou uma solução inicial e provisória para conectar as telas ao backend utilizando um arquivo texto JSON local (`estoque.json` salvo em `app.getPath('userData')`).

Paralelamente, a branch `feature/tabela-item-bd-sqlite` desenvolveu a solução arquitetural definitiva do sistema:
* Persistência real em banco relacional **SQLite** com o driver nativo `better-sqlite3`.
* Regras de negócio da **História de Usuário 1 (US1 - Cadastro de Itens)** com validação de unicidade (`nome + categoria`).
* Regras de negócio da **História de Usuário 2 (US2 - Movimentação de Estoque)** com métodos dedicados para entrada e saída, checagem de saldo insuficiente e arredondamento decimal.
* Servidor HTTP embutido com **Express** e documentação interativa via **Swagger UI** (`/api-docs`).
* Suíte de testes automatizados com **Vitest** cobrindo todos os critérios de aceitação.

Ao mesclar a branch `feature/tabela-item-bd-sqlite` na `main`, o Git acusou **conflitos em 12 arquivos centrais**. A equipe estabeleceu a diretriz: **a branch com SQLite deve prevalecer integralmente sobre a abordagem em JSON**.

---

## 2. Visão Geral das Ações Executadas

1. **Checkout das versões definitivas da branch SQLite** para os arquivos de domínio, banco, rotas, IPC, preload e interface.
2. **Mesclagem manual e cirúrgica do [package.json](file:///home/verissimo/Documentos/projetoIntegrado1(PI1)/Casa-do-Almoco/package.json)**, mantendo a dependência do `vitest` e a configuração `"allowScripts"` requerida pelo Electron na `main`.
3. **Execução e validação da suíte de testes unitários (`vitest`)**, com 100% de aprovação (12/12 testes).
4. **Execução do typecheck completo do TypeScript** (`typecheck:node` e `typecheck:web`) sem nenhum erro de compilação.
5. **Finalização do commit de merge na `main`** (`9f508e4`), deixando a árvore de trabalho completamente limpa.

---

## 3. Comparativo Arquitetural: O que Mudou em Cada Arquivo

### 3.1. [src/controllers/ControladorDeItem.ts](file:///home/verissimo/Documentos/projetoIntegrado1(PI1)/Casa-do-Almoco/src/controllers/ControladorDeItem.ts)
* **Antes (Versão JSON):**
  * Manipulava diretamente o arquivo `estoque.json` através de `fs.readFileSync` e `fs.writeFileSync`.
  * Instanciado como classe (`new ControladorDeItem()`).
  * Possuía apenas métodos básicos: `listar`, `cadastrar` e `atualizarQuantidade`.
  * Não possuía métodos de entrada/saída nem bloqueio de saldo negativo.
* **Depois (Versão SQLite - ATIVA):**
  * Conecta ao banco de dados SQLite através de `getDatabase()` (`better-sqlite3`).
  * Consultas SQL preparadas (`prepare(...).all()`, `prepare(...).run()`) que garantem performance e proteção contra SQL Injection.
  * Implementação de métodos completos:
    * `listarItens()`: ordenado por ID decrescente.
    * `buscarPorId(id)` e `buscarPorNome(nome)`.
    * `jaExiste(nome, categoria)`: validação composta de duplicidade.
    * `criarItem(dados)`: insere na tabela física com validações de preço e quantidade mínima.
    * `atualizarQuantidade(id, novaQtd)`.
    * `registrarEntrada(id, quantidade)`: regra da US2 com soma e arredondamento.
    * `registrarSaida(id, quantidade)`: regra da US2 que bloqueia saídas superiores ao estoque atual.
    * `removerItem(id)`.

---

### 3.2. [src/models/Item.ts](file:///home/verissimo/Documentos/projetoIntegrado1(PI1)/Casa-do-Almoco/src/models/Item.ts)
* **Antes (Versão JSON):**
  * Interface plana com apenas 6 atributos: `id, nome, preco, categoria, qtdAtual, qtdMinima`.
* **Depois (Versão SQLite - ATIVA):**
  * Definição formal das interfaces de domínio e transporte:
    * `ItemModel`: tipagem completa correspondente às colunas da tabela do SQLite (`id`, `nome`, `categoria`, `tipo`, `preco`, `qtdAtual`, `qtdMinima`, `criadoEm`, `atualizadoEm`).
    * `NovoItemDTO`: objeto de transferência para criação segura de itens.
    * Interface `Item` e função fábrica `Item(...)` com métodos de instância mantidos para compatibilidade com códigos legados e testes.

---

### 3.3. [src/main/database.ts](file:///home/verissimo/Documentos/projetoIntegrado1(PI1)/Casa-do-Almoco/src/main/database.ts) *(Novo Módulo)*
* Criação da camada de persistência centralizada.
* Configuração do banco em modo **WAL (Write-Ahead Logging)** e chaves estrangeiras ativas (`foreign_keys = ON`).
* Criação automatizada da tabela `itens` e triggers de auditoria:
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

  CREATE TRIGGER IF NOT EXISTS trg_atualiza_item_data 
  AFTER UPDATE ON itens
  BEGIN
      UPDATE itens SET atualizado_em = CURRENT_TIMESTAMP WHERE id = NEW.id;
  END;
  ```

---

### 3.4. [src/main/index.ts](file:///home/verissimo/Documentos/projetoIntegrado1(PI1)/Casa-do-Almoco/src/main/index.ts)
* **Antes (Versão JSON):**
  * Chamava apenas `registrarRotasDeItem()` que registrava 3 canais de IPC.
* **Depois (Versão SQLite - ATIVA):**
  * Executa `initDatabase()` no ciclo `app.whenReady()` para garantir que as tabelas existam antes da janela abrir.
  * Inicializa o servidor HTTP Express com documentação Swagger (`await startServer(3000)`).
  * Registra todos os canais IPC definitivos com prefixo `itens:`:
    * `itens:listar`
    * `itens:criar`
    * `itens:atualizar-qtd`
    * `itens:entrada` (US2)
    * `itens:saida` (US2)
    * `itens:remover`
    * `itens:buscar-id`
  * Registra hook `app.on('will-quit')` chamando `stopServer()` para encerramento gracioso do servidor HTTP.

---

### 3.5. [src/routes/itemRoutes.ts](file:///home/verissimo/Documentos/projetoIntegrado1(PI1)/Casa-do-Almoco/src/routes/itemRoutes.ts)
* **Antes (Versão JSON):**
  * O arquivo continha uma função que registrava handlers de IPC (`ipcMain.handle`).
* **Depois (Versão SQLite - ATIVA):**
  * O arquivo agora é um roteador HTTP Express completo (`Router`), expondo endpoints REST com anotações JSDoc para Swagger:
    * `GET /api/itens` (listar todos)
    * `GET /api/itens/:id` (buscar por id)
    * `POST /api/itens` (cadastrar novo item)
    * `PATCH /api/itens/:id/quantidade` (atualizar estoque)
    * `DELETE /api/itens/:id` (remover item)

---

### 3.6. [src/preload/index.ts](file:///home/verissimo/Documentos/projetoIntegrado1(PI1)/Casa-do-Almoco/src/preload/index.ts) e [src/preload/index.d.ts](file:///home/verissimo/Documentos/projetoIntegrado1(PI1)/Casa-do-Almoco/src/preload/index.d.ts)
* **Antes (Versão JSON):**
  * Expunha métodos limitados: `listarItens`, `cadastrarItem` e `atualizarQuantidade` comunicando-se via canais `item:*`.
* **Depois (Versão SQLite - ATIVA):**
  * Expõe `window.api` tipada com suporte completo à movimentação de estoque:
    * `listarItens()`
    * `criarItem(dados)`
    * `atualizarQuantidade(id, novaQtd)`
    * `removerItem(id)`
    * `buscarItemPorId(id)`
    * `registrarEntrada(id, quantidade)`
    * `registrarSaida(id, quantidade)`

---

### 3.7. [src/renderer/src/views/Estoque.tsx](file:///home/verissimo/Documentos/projetoIntegrado1(PI1)/Casa-do-Almoco/src/renderer/src/views/Estoque.tsx)
* **Antes (Versão JSON):**
  * Fazia chamadas a `window.api.cadastrarItem` e injetava o novo item diretamente no estado local com `setItens((prev) => [resultado.item, ...prev])`.
  * Atualização de quantidade apenas modificava um número de forma crua.
* **Depois (Versão SQLite - ATIVA):**
  * Função assíncrona `carregarItens()` que sincroniza o estado diretamente com a base SQLite.
  * `handleCadastrarNovoItem`: salva no SQLite e re-executa `carregarItens()` para garantir dados consistentes.
  * `handleRegistrarEntrada` e `handleRegistrarSaida`: conectadas aos métodos de negócio da US2, atualizando o item retornado e exibindo mensagens de erro caso o saldo seja insuficiente.

---

### 3.8. [src/renderer/src/components/DetalhesItemModal.tsx](file:///home/verissimo/Documentos/projetoIntegrado1(PI1)/Casa-do-Almoco/src/renderer/src/components/DetalhesItemModal.tsx)
* **Antes (Versão JSON):**
  * Modal simples apenas para alterar o valor numérico da quantidade.
* **Depois (Versão SQLite - ATIVA):**
  * Interface adaptada com alternador entre **ENTRADA** e **SAÍDA**.
  * Validações visuais e tratamento de exceções retornadas do SQLite (ex.: bloqueio quando a saída for maior que a quantidade disponível em estoque).

---

### 3.9. [package.json](file:///home/verissimo/Documentos/projetoIntegrado1(PI1)/Casa-do-Almoco/package.json) e Configurações de Build
* O conflito no `package.json` foi resolvido preservando as necessidades de ambos os lados:
  * **Mantido da branch SQLite:** `"vitest": "^5.0.2"`, `"better-sqlite3": "^13.0.3"`, scripts `"test"` e dependências do Express/Swagger.
  * **Mantido da `main`:**
    ```json
    "allowScripts": {
      "electron@39.8.10": true
    }
    ```
* [tsconfig.node.json](file:///home/verissimo/Documentos/projetoIntegrado1(PI1)/Casa-do-Almoco/tsconfig.node.json): Atualizado para incluir as pastas `src/server`, `src/routes`, `src/docs`, `src/controllers` e `src/models`.

---

## 4. Evidências de Testes e Validação

Após a resolução de todos os arquivos e antes de efetivar o commit final, foram executadas duas baterias rigorosas de validação:

### 4.1. Suíte de Testes com Vitest (`npm run test`)
```text
 ✓ src/controllers/ControladorDeItem.test.ts (12 tests) 53ms
   ✓ US1 - Cadastro de itens no estoque (6)
     ✓ CA1 - item salvo aparece na listagem com os dados corretos
     ✓ CA2 - qtdMinima ausente é rejeitada
     ✓ CA3 - qtdMinima igual a zero é rejeitada
     ✓ CA3 - qtdMinima negativa é rejeitada
     ✓ CA4 - nome duplicado na mesma categoria é bloqueado
     ✓ CA5 - quantidade atualizada persiste e é lida de volta
   ✓ US2 - Movimentação de estoque (6)
     ✓ CA1 - entrada soma ao valor atual
     ✓ CA2 - saída subtrai do valor atual
     ✓ CA3 - saída maior que o disponível é bloqueada
     ✓ CA4 - quantidade 0 é rejeitada
     ✓ CA4 - quantidade -5 é rejeitada
     ✓ CA5 - consulta mostra o novo valor logo após a movimentação

 Test Files  1 passed (1)
      Tests  12 passed (12)
   Duration  807ms
```

### 4.2. Verificação de Tipos TypeScript (`npm run typecheck`)
* `typecheck:node` $\rightarrow$ Concluído com código de retorno 0.
* `typecheck:web` $\rightarrow$ Concluído com código de retorno 0.
* Zero erros de tipagem em todo o projeto.

---

## 5. Conclusão

A migração de persistência foi concluída com êxito. A arquitetura em arquivo JSON (`estoque.json`) foi integralmente descontinuada, e a branch `main` agora conta com persistência robusta em **SQLite**, regras validadas de **US1** e **US2**, **Swagger UI** e cobertura completa de **testes automatizados**.
