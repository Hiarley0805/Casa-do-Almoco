# Documentação Técnica: Alertas de Estoque Mínimo e Notificações na Dashboard

**Projeto:** Casa do Almoço (PI1 - Projeto Integrado 1)  
**Branch:** `feature/receber-alerta-sobre-itens-qtd-minima`  
**Data:** 30 de Outubro de 2026  

---

## 1. História de Usuário e Critérios de Aceitação

> **Como** usuário cadastrado  
> **Quero** receber alertas quando um ou mais itens atingirem ou ficarem abaixo da quantidade mínima  
> **Para** evitar que esse item acabe no estoque  

### Critérios de Aceitação Atendidos
- **CA1 — Geração de alerta visível:** Dado um item cuja quantidade atual seja menor ou igual à quantidade mínima definida (`qtdAtual <= qtdMinima`), quando a atualização de estoque ocorrer, o sistema gera um alerta visível com **flag vermelha** para esse item.
- **CA2 — Listagem simultânea na Dashboard:** Dado múltiplos itens em estado de alerta simultaneamente, quando o Dashboard é acessado, todos eles aparecem listados na tabela de insumos críticos com a flag vermelha (não apenas o mais recente).
- **CA3 — Remoção automática no reabastecimento:** Dado um item em alerta, quando sua quantidade é reabastecida acima do mínimo (`qtdAtual > qtdMinima`), o alerta referente a esse item é removido automaticamente.

---

## 2. Arquitetura e Fluxo de Notificações

Toda alteração de item no sistema passa pelo `ControladorDeItem`, que executa `notificacao(item)` e propaga em tempo real o estado atualizado dos alertas para o processo de renderização (React) via **Electron IPC**, além de disponibilizar a consulta via API HTTP Express.

```mermaid
flowchart LR
    subgraph Operacoes ["Alterações no Estoque"]
        C["criarItem()"]
        A["atualizarQuantidade()"]
        E["registrarEntrada()"]
        S["registrarSaida()"]
    end

    subgraph Controller ["ControladorDeItem.ts"]
        N["notificacao(item)"]
        M["Mapa de Alertas Ativos\n+ listarNotificacoes()"]
    end

    subgraph IPC ["Main & Preload (Electron)"]
        H["ipcMain.handle('itens:notificacoes')"]
        EV["webContents.send('itens:notificacao')"]
    end

    subgraph UI ["Interface React"]
        AL["AppLayout.tsx\n(Banner imediato + redirecionamento)"]
        SB["SideBar.tsx\n(Contador vermelho no menu)"]
        DB["Dashboard.tsx\n(Lista todos os alertas com flag vermelha)"]
    end

    C --> N
    E --> A
    S --> A
    A --> N
    N -->|"qtdAtual <= qtdMinima\nflag: 'vermelha'"| M
    N -->|"qtdAtual > qtdMinima\nremove alerta (null)"| M
    M --> H
    M --> EV
    H --> DB
    EV --> AL
    EV --> SB
    EV --> DB
```

---

## 3. Camada de Domínio e Controlador

### 3.1 Contratos e Tipos (`src/controllers/itemControllers/itemControllersDto/ItemDTO.ts`)

Foram adicionados os tipos de transferência de dados para representar a notificação com flag vermelha e o payload de eventos em tempo real:

```typescript
export type FlagAlerta = 'vermelha'

export interface NotificacaoItemDTO extends ItemModel {
  emAlerta: true
  flag: FlagAlerta
  mensagem: string
}

export interface EventoNotificacaoDTO {
  notificacao: NotificacaoItemDTO | null
  notificacoes: NotificacaoItemDTO[]
}
```

### 3.2 Função `notificacao` e Métodos Relacionados (`src/controllers/itemControllers/ControladorDeItem.ts`)

| Método | Assinatura | Responsabilidade |
| :--- | :--- | :--- |
| `notificacao` | `notificacao(item: ItemModel): NotificacaoItemDTO \| null` | Compara `qtdAtual` e `qtdMinima`. Se `qtdAtual <= qtdMinima`, retorna o item enriquecido com `emAlerta: true`, `flag: 'vermelha'` e `mensagem`, registrando-o nos alertas ativos e emitindo evento para a Dashboard. Se `qtdAtual > qtdMinima`, remove automaticamente o alerta do item e retorna `null`. |
| `listarNotificacoes` | `listarNotificacoes(): NotificacaoItemDTO[]` | Sincroniza com os itens persistidos no SQLite e retorna todos os itens que estão com `qtdAtual <= qtdMinima` marcados com `flag: 'vermelha'`. |
| `aoNotificar` | `aoNotificar(ouvinte): () => void` | Registra um ouvinte para receber `(notificacao, notificacoes)` sempre que houver alteração em algum item; retorna função de cancelamento de inscrição. |
| `emitirNotificacao` | `emitirNotificacao(notificacaoAtual): void` | Dispara a notificação atual e a lista consolidada de alertas ativos para todos os ouvintes registrados (como o processo principal do Electron). |

#### Gatilhos Automáticos em Alterações de Item
A função `this.notificacao(...)` é invocada automaticamente em todas as operações que criam ou alteram estoque:
1. **`criarItem(dados)`** — verifica o item recém-cadastrado (ex.: itens criados com `qtdAtual = 0` já entram em alerta).
2. **`atualizarQuantidade(id, novaQtd)`** — verifica o novo saldo sempre que atualizado diretamente.
3. **`registrarEntrada(id, quantidade)`** — delega para `atualizarQuantidade`, removendo automaticamente o alerta caso `novoTotal > qtdMinima`.
4. **`registrarSaida(id, quantidade)`** — delega para `atualizarQuantidade`, gerando o alerta com flag vermelha assim que `novoTotal <= qtdMinima`.
5. **`removerItem(id)`** — limpa eventual alerta ativo do item excluído e atualiza os ouvintes.

---

## 4. Integração IPC (Electron) e API HTTP

### 4.1 Processo Principal (`src/main/index.ts`) e Preload (`src/preload/index.ts`)
- **Canal de consulta (`itens:notificacoes`):** exposto em `window.api.listarNotificacoes()`, retorna `Promise<NotificacaoItemData[]>`.
- **Canal de eventos em tempo real (`itens:notificacao`):** registrado via `ControladorDeItem.aoNotificar(...)` no processo principal e exposto em `window.api.onNotificacaoItem(callback)`, notificando imediatamente todas as janelas abertas a cada alteração de estoque.

### 4.2 Rota HTTP Express (`src/routes/itemRoutes.ts`)
- **`GET /api/itens/notificacoes`:** retorna em JSON todos os itens atualmente em estado de alerta (`NotificacaoItemDTO[]`), documentado também via anotações Swagger.

---

## 5. Comportamento na Interface (Frontend React)

1. **Alerta Flutuante e Redirecionamento (`src/renderer/src/layouts/AppLayout.tsx`):**
   - Escuta `window.api.onNotificacaoItem`.
   - Quando uma movimentação gera alerta (`flag === 'vermelha'`), exibe um aviso visível no canto superior direito com ícone de bandeira vermelha, mensagem detalhada do item e botão **"Ver na Dashboard →"** (quando o usuário está em outra tela, como `Estoque`).
   - Caso o item seja reabastecido acima do mínimo, o aviso é encerrado automaticamente.

2. **Indicador Lateral (`src/renderer/src/components/SideBar.tsx`):**
   - Exibe uma badge vermelha com ícone de flag e a contagem total de alertas ativos ao lado do item de menu **Dashboard**, desaparecendo automaticamente quando o número de alertas chega a zero.

3. **Painel de Alertas na Dashboard (`src/renderer/src/views/Dashboard.tsx`):**
   - O card superior **"Itens em alerta (≤ mínimo)"** exibe o total em tempo real com destaque e flag vermelha.
   - A tabela **"Estado de Insumos Críticos"** lista simultaneamente **todos** os itens retornados por `listarNotificacoes()`, com borda lateral vermelha e badge de **flag vermelha** (`Sem Estoque`, `Abaixo do Mínimo` ou `No Limite Mínimo`).
   - Ao clicar em um item em alerta e registrar uma **Entrada** no `DetalhesItemModal` que eleve `qtdAtual` acima de `qtdMinima`, o item é removido automaticamente da listagem de alertas da Dashboard.

---

## 6. Testes Automatizados (`src/controllers/itemControllers/testeItems/ControladorDeItem.test.ts`)

A suíte `US4 - Alertas de estoque mínimo e função notificacao` valida:
- Retorno do item com `flag: 'vermelha'` e `emAlerta: true` quando `qtdAtual < qtdMinima` e `qtdAtual === qtdMinima`, e retorno `null` quando `qtdAtual > qtdMinima`.
- **CA1:** Geração de alerta ao atingir ou ficar abaixo da quantidade mínima após saída de estoque.
- **CA2:** Listagem simultânea de múltiplos itens em alerta sem omitir alertas anteriores e ignorando itens com estoque normal.
- **CA3:** Remoção automática do alerta quando o item recebe entrada acima da quantidade mínima, mantendo intactos os demais alertas ativos.
- Execução garantida de `ControladorDeItem.notificacao` em `criarItem`, `registrarSaida`, `registrarEntrada` e `atualizarQuantidade`, além da emissão de eventos em `aoNotificar`.

Para executar os testes e a verificação de tipos:

```bash
npm test
npm run typecheck
```
