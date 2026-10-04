# Análise Comparativa e Rastreabilidade de Branches

**Projeto:** Casa do Almoço (PI1 - Projeto Integrado 1)  
**Branches Analisadas:** `feature/tabela-item-bd-sqlite` (HEAD atual) vs `origin/conectandoFrontBack`  
**Data da Análise:** Outubro de 2026  
**Status da Avaliação:** Concluída — Branch `tabela-item-bd-sqlite` já contempla e supera a `conectandoFrontBack`

---

## 1. Resumo Executivo e Veredito

> **Pergunta:** *A branch `feature/tabela-item-bd-sqlite` já faz o que a branch `conectandoFrontBack` também faz?*  
> **Veredito Técnico:** **SIM, 100% contemplado e substancialmente superado.**

A branch `feature/tabela-item-bd-sqlite` atende a todos os requisitos e propósitos funcionais para os quais a branch `conectandoFrontBack` foi criada (conectar a tela de Estoque aos métodos de listar, cadastrar e alterar itens), porém utilizando uma **arquitetura definitiva e persistente em SQLite**, enquanto a branch `conectandoFrontBack` implementou apenas um protótipo intermediário gravado em arquivo texto JSON (`estoque.json`).

Além de cobrir todas as funções da `conectandoFrontBack`, a branch `feature/tabela-item-bd-sqlite` entrega implementações adicionais essenciais que **não existem** na `conectandoFrontBack`:
1. **Persistência Relacional Real (SQLite):** tabela `itens` com constraints de unicidade (`nome + categoria`), verificações de integridade (`CHECK(preco >= 0)`, `CHECK(qtd_atual >= 0)`, `CHECK(qtd_minima > 0)`) e triggers de atualização de data.
2. **História de Usuário 2 (US2 - Movimentação de Estoque):** regras completas de negócio para registrar entrada e saída de estoque, incluindo bloqueio de saldo insuficiente e arredondamento numérico seguro.
3. **Servidor HTTP Express & Swagger UI:** documentação interativa OpenAPI das rotas (`/api-docs` e `/api/itens`).
4. **Testes Automatizados (Vitest):** suíte de testes unitários cobrindo todos os critérios de aceitação da US1 e US2.
5. **Busca por ID, Busca por Nome e Exclusão:** operações CRUD completas no banco e IPC.

---

## 2. Diagrama de Branches, Merges e Linhagem de Commits

O diagrama abaixo ilustra a linha do tempo do repositório, demonstrando como a branch `origin/conectandoFrontBack` divergiu da `main` e como a branch `feature/tabela-item-bd-sqlite` evoluiu de forma paralela e muito mais completa, incorporando as entregas de UI, API, US1 e US2.

```mermaid
flowchart TD
    subgraph INICIO[" Origem do Repositório "]
        c_init["0c31e91<br/>Esqueleto inicial<br/>(Electron Vite + SQLite)"]
        c_tw["811c362<br/>Tailwind CSS"]
    end

    subgraph FEATURES_BASE[" Entregas Iniciais "]
        c_tela["origin/tela/lista-de-estoque<br/>(a2d49d0)<br/>Interface do Estoque"]
        c_api["origin/APIClasses<br/>(f13f95f)<br/>Classes em Memória"]
    end

    subgraph MAIN_ANTIGA[" Histórico da Main (Antes do SQLite) "]
        c_pr1["PR #1 (a293c00)<br/>Merge tela/lista-de-estoque"]
        c_pr2["PR #2 (894274a)<br/>Merge APIClasses"]
        c_scripts["6141d98<br/>chore: allowScripts"]
        c_mmerge["3910ed9<br/>Merge branch 'main'"]
        c_fix_files["810052b<br/>fix: Corrigindo arquivos"]
        c_modal_adj["10d2de1<br/>Ajuste Cadastro ItemModal"]
        c_mais_aj["8ce9970<br/>Mais ajustes (Paulo)"]
    end

    subgraph JSON_BRANCH[" Branch conectandoFrontBack (PR #7) "]
        c_frontback["origin/conectandoFrontBack<br/>(d723256)<br/>release/Cadastrar e Alterar Item<br/><i>* Persistência em estoque.json *</i>"]
        c_pr7["PR #7 (7b64934)<br/>Merge conectandoFrontBack na main<br/><b>* JSON temporário entrou na main *</b>"]
    end

    subgraph SQLITE_BRANCH[" Branch feature/tabela-item-bd-sqlite (Definitiva) "]
        c_sqlite_merge["b7e1a0c<br/>Merge APIClasses"]
        c_sqlite_table["7ec639d<br/>feat: Tabela SQLite itens + Controller"]
        c_sqlite_sync["723342c<br/>feat: Sincronização SQLite com tela"]
        c_swagger["610367d<br/>feat: Rotas Express + Swagger UI"]
        c_us1["origin/teste/us1-cadastro-item<br/>(e45ba75)<br/>Testes US1 Vitest (Cadastro)"]
        c_us2_ctrl["41e8294<br/>feat: Entrada e Saída no Controller + IPC"]
        c_us2_test["728b35b<br/>test: Testes US2 Vitest (Entrada/Saída)"]
        c_us2_ui["origin/feature/us2-movimentacao-estoque<br/>(b1c7748)<br/>Liga modal à US2"]
        c_cherry["de06887 / 16aabd3 / 2d421d9<br/>Rebase ajustes de UI da main"]
        c_head_sqlite["672af8d<br/>fix: Conflitos SQLite + US1/US2<br/><b>* 12 Testes Vitest Ativos *</b>"]
    end

    subgraph CONSOLIDACAO[" Consolidação Atual da Main (SQLite Venceu) "]
        c_merge_final["9f508e4<br/><b>Merge branch 'feature/tabela-item-bd-sqlite' into main</b><br/>✅ SQLite substitui JSON<br/>✅ US1 + US2 + Swagger + Testes integrados<br/>✅ allowScripts preservado"]
        c_docs["c02878c (HEAD atual)<br/>docs: Relatório de migração e conflitos<br/><b>[Árvore de Trabalho Limpa]</b>"]
    end

    %% Conexões
    c_init --> c_tw
    c_init --> c_tela
    c_init --> c_api
    c_tw --> c_scripts
    c_tela --> c_pr1
    c_api --> c_pr2
    c_scripts --> c_mmerge
    c_pr1 --> c_mmerge
    c_pr2 --> c_mmerge
    c_mmerge --> c_fix_files --> c_modal_adj --> c_mais_aj

    %% Rota do JSON
    c_mais_aj --> c_frontback
    c_mais_aj --> c_pr7
    c_frontback --> c_pr7

    %% Rota do SQLite
    c_tw --> c_sqlite_merge
    c_api --> c_sqlite_merge
    c_sqlite_merge --> c_sqlite_table --> c_sqlite_sync --> c_swagger --> c_us1
    c_us1 --> c_us2_ctrl --> c_us2_test --> c_us2_ui --> c_cherry --> c_head_sqlite

    %% Grande Merge Final
    c_pr7 --> c_merge_final
    c_head_sqlite --> c_merge_final
    c_merge_final --> c_docs

    %% Estilos Visuais
    classDef initStyle fill:#f5f5f5,stroke:#757575,stroke-width:1px;
    classDef mainOldStyle fill:#e3f2fd,stroke:#1976d2,stroke-width:2px;
    classDef jsonStyle fill:#fff3e0,stroke:#fb8c00,stroke-width:2px;
    classDef sqliteStyle fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px;
    classDef mergeStyle fill:#e8eaf6,stroke:#3f51b5,stroke-width:3px;
    classDef headStyle fill:#c8e6c9,stroke:#1b5e20,stroke-width:3px;

    class c_init,c_tw,c_tela,c_api initStyle;
    class c_pr1,c_pr2,c_scripts,c_mmerge,c_fix_files,c_modal_adj,c_mais_aj mainOldStyle;
    class c_frontback,c_pr7 jsonStyle;
    class c_sqlite_merge,c_sqlite_table,c_sqlite_sync,c_swagger,c_us1,c_us2_ctrl,c_us2_test,c_us2_ui,c_cherry,c_head_sqlite sqliteStyle;
    class c_merge_final mergeStyle;
    class c_docs headStyle;
```

---

## 3. Matriz Comparativa Detalhada

| Requisito / Dimensão Técnica | `origin/conectandoFrontBack` | `feature/tabela-item-bd-sqlite` (HEAD) | Situação na Branch SQLite |
| :--- | :--- | :--- | :--- |
| **Mecanismo de Persistência** | Arquivo texto local `estoque.json` gravado via `fs.readFileSync` e `fs.writeFileSync`. | Banco relacional **SQLite (`better-sqlite3`)**, com arquivo físico `.db`, constraints, tipos reais e triggers. | **Superado com folga.** SQLite é persistente, transacional e escalável. |
| **Listagem de Itens** | `window.api.listarItens()` -> lê o JSON e retorna array em memória. | `window.api.listarItens()` -> consulta SQL `SELECT * FROM itens ORDER BY id DESC`. | **Totalmente contemplado.** |
| **Cadastro de Itens (US1)** | `window.api.cadastrarItem(dados)` -> gera ID incremental em memória e grava no JSON. | `window.api.criarItem(dados)` -> valida campos, checa duplicidade (`nome + categoria`) e insere via SQL (`INSERT INTO itens`). | **Totalmente contemplado e mais seguro.** |
| **Validação de Duplicidade** | Compara apenas `i.nome.toLowerCase() === nome.toLowerCase()`. | Compara `nome` e `categoria` no banco de dados e possui restrição `UNIQUE(nome, categoria)` na tabela. | **Superior.** Permite itens com mesmo nome em categorias distintas se necessário e evita corrupção no banco. |
| **Atualização de Estoque** | Apenas sobrescreve o campo `qtdAtual` (`item:atualizarQuantidade`). Não tem registro de entrada/saída. | Suporta atualização direta (`itens:atualizar-qtd`) **e** movimentações com regra de negócio da **US2** (`itens:entrada` e `itens:saida`). | **Superior.** Implementa critérios formais de entrada e saída. |
| **Regras da US2 (Entrada e Saída)** | ❌ Inexistente. Não valida saída maior que estoque atual nem arredondamento de decimais. | ✅ Implementado no Controller, IPC e Modal: impede saída maior que saldo, valida valores positivos e arredonda casas decimais. | **Exclusivo da branch SQLite.** |
| **Busca por ID e Remoção** | ❌ Não exposto no IPC/Preload. | ✅ Exposto no Preload e IPC: `window.api.removerItem(id)` e `window.api.buscarItemPorId(id)`. | **Exclusivo da branch SQLite.** |
| **Interface: `Estoque.tsx`** | Carrega de `estoque.json` e atualiza estado localmente com retorno do JSON. | Carrega do SQLite via `carregarItens()` e sincroniza após cadastro e movimentação. | **Totalmente contemplado.** |
| **Interface: `DetalhesItemModal`** | Apenas input simples para trocar a quantidade bruta. | Botões e formulário separados para **ENTRADA** e **SAÍDA**, com mensagens de erro tratadas do backend. | **Superior.** |
| **Servidor REST & Swagger** | ❌ Não possui. | ✅ Servidor Express embutido rodando na porta 3000 com documentação interativa em `/api-docs`. | **Exclusivo da branch SQLite.** |
| **Testes Automatizados** | ❌ Nenhum teste unitário ou de integração. | ✅ Suíte completa em Vitest cobrindo os critérios de aceitação da US1 e US2 (`ControladorDeItem.test.ts`). | **Exclusivo da branch SQLite.** |

---

## 4. Por que a Mesclagem (`git merge`) Gerou Conflitos?

Ao executar o comando de mesclagem entre as duas branches, o Git acusou conflito em quase todos os arquivos principais:

1. `src/controllers/ControladorDeItem.ts`:
   - Na `conectandoFrontBack`: implementado como uma classe instanciável que lê e grava `estoque.json`.
   - Na `feature/tabela-item-bd-sqlite`: implementado como um objeto/módulo com chamadas preparadas do `better-sqlite3`, métodos da US2 (`registrarEntrada`, `registrarSaida`) e retrocompatibilidade com código legado.
2. `src/models/Item.ts`:
   - Na `conectandoFrontBack`: interface reduzida (`id, nome, preco, categoria, qtdAtual, qtdMinima`).
   - Na `feature/tabela-item-bd-sqlite`: modelos tipados `ItemModel`, `NovoItemDTO` e interface de compatibilidade com a função fábrica `Item()`.
3. `src/routes/itemRoutes.ts`:
   - Na `conectandoFrontBack`: registrava handlers de IPC (`ipcMain.handle('item:listar', ...)`).
   - Na `feature/tabela-item-bd-sqlite`: rotas HTTP Express com anotações JSDoc Swagger para documentação da API REST. Os handlers de IPC foram organizados em `src/main/index.ts`.
4. `src/preload/index.ts` e `src/preload/index.d.ts`:
   - Na `conectandoFrontBack`: usava o canal singular `item:listar`, `item:cadastrar`, `item:atualizarQuantidade`.
   - Na `feature/tabela-item-bd-sqlite`: usa canais estruturados `itens:listar`, `itens:criar`, `itens:atualizar-qtd`, `itens:entrada`, `itens:saida`, `itens:remover`, `itens:buscar-id`.
5. `src/renderer/src/views/Estoque.tsx` e Modais:
   - Ambas conectaram os modais aos métodos de backend, porém a branch SQLite já integrou a entrada e saída da US2 e validações de erro diretamente ligadas ao SQLite.

### Risco de Aceitar as Mudanças de `conectandoFrontBack`:
Se as alterações da branch `conectandoFrontBack` fossem mescladas sobrescrevendo a branch `tabela-item-bd-sqlite`:
- O banco de dados SQLite seria **removido e substituído por um arquivo JSON temporário**.
- As rotas da API REST e o Swagger deixariam de funcionar.
- Os testes automatizados da US1 e US2 quebrariam.
- A tela de movimentação de estoque (entrada e saída) perderia as validações de negócio.

---

## 5. Rastreabilidade de Commits Envolvidos

| Hash | Ramo Original | Mensagem do Commit | Impacto / Relevância |
| :--- | :--- | :--- | :--- |
| `d723256` | `origin/conectandoFrontBack` | `release/Cadastrar e Alterar Item` | Tentativa inicial de integrar o front com backend usando persistência em JSON (`estoque.json`). **Tornou-se obsoleto.** |
| `7ec639d` | `feature/tabela-item-bd-sqlite` | `feat(itens)/criado a tabela de itens, configurado controller e index.ts` | Criação da tabela física no SQLite e migração do controller para persistência em banco. |
| `723342c` | `feature/tabela-item-bd-sqlite` | `feat(render)/colocando as tabelas em sincronização com a tela` | Integração dos canais IPC e Preload com a visualização do React. |
| `610367d` | `feature/tabela-item-bd-sqlite` | `feat(rotas): adicionado Swagger para testar as rotas` | Criação das rotas HTTP Express e documentação interativa Swagger UI. |
| `e45ba75` | `origin/teste/us1-cadastro-item` | `test: cobre critérios de aceitação da US1 com Vitest` | Implementação de testes automatizados para cadastro de itens. |
| `41e8294` | `feature/tabela-item-bd-sqlite` | `feat: adiciona registrarEntrada e registrarSaida no controller + IPC` | Lógica de negócio da US2 para movimentações de estoque. |
| `728b35b` | `feature/tabela-item-bd-sqlite` | `test: cobre critérios de aceitação da US2 com Vitest` | Testes automatizados para entrada e saída de estoque. |
| `b1c7748` | `origin/feature/us2-movimentacao-estoque` | `feat: liga modal de estoque aos métodos registrarEntrada e registrarSaida` | Conexão do modal `DetalhesItemModal` às operações da US2. |
| `672af8d` | `feature/tabela-item-bd-sqlite` (HEAD) | `fix: resolve conflitos de merge entre SQLite e US1/US2, garantindo testes e build ativos` | Estabilização completa de todos os módulos com SQLite ativo. |

---

## 6. Procedimento Recomendado para o Repositório

Como a branch `feature/tabela-item-bd-sqlite` já possui todo o ecossistema pronto e funcionando, o merge da branch `conectandoFrontBack` **não deve ser concluído**.

### Passo a Passo para Limpar o Estado do Repositório:

1. **Abortar a mesclagem em conflito:**
   ```bash
   git merge --abort
   ```
2. **Confirmar que o repositório voltou ao estado limpo:**
   ```bash
   git status
   ```
3. **Executar a suíte de testes automatizados para validar a integridade:**
   ```bash
   npx vitest run
   ```
4. **Verificar o build do projeto:**
   ```bash
   npm run build
   ```
5. **Comunicação com a equipe:**
   Informar aos desenvolvedores que a branch `conectandoFrontBack` pode ser encerrada/arquivada, pois sua finalidade foi integralmente absorvida pela `feature/tabela-item-bd-sqlite` com persistência em SQLite e cobertura de testes.
