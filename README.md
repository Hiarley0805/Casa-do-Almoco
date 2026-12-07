# Casa do Almoço

Sistema de gestão operacional desenvolvido para o Restaurante Casa do Almoço. O projeto foi construído por estudantes da UFC Campus Quixadá no contexto do Projeto Integrado de Engenharia de Software 1, semestre 2026.2.

A aplicação funciona como um programa de desktop para uso local, com banco de dados SQLite embutido. Além da interface desktop, o projeto inicia uma API HTTP local para consulta e manutenção de itens do estoque, com documentação Swagger.

## Funcionalidades

O sistema reúne as rotinas principais do restaurante em uma única aplicação:

* Autenticação de usuários com tela de login.
* Configuração de primeiro acesso para criação do usuário inicial (perfil Dono).
* Painel inicial (dashboard) com visão geral da operação.
* Gestão de estoque: cadastro, listagem, consulta, atualização de quantidade, preço e unidade, registro de entrada e saída, remoção e alertas de estoque mínimo.
* Notificação interna quando um item atinge quantidade igual ou inferior ao mínimo configurado.
* Gestão de cardápio: cadastro e manutenção de pratos, componentes vinculados ao estoque e componentes cadastrados para uso no cardápio.
* Gestão de pedidos: abertura por mesa, inclusão de itens do cardápio e itens avulsos, adicionais, desconto por item, atualização e fechamento de pedido.
* Baixa de estoque associada ao fechamento de pedidos, com verificação de disponibilidade.
* Histórico de movimentações de estoque (entradas e saídas).
* Histórico financeiro com registro de receitas e despesas.
* Gestão de usuários com perfis de acesso (Dono e Funcionário).

## Tecnologias utilizadas

* Electron 39
* electron-vite 5
* React 19
* TypeScript 5
* Vite 7
* Tailwind CSS 4
* React Router DOM 7 (HashRouter, adequado ao ambiente Electron)
* better-sqlite3 (persistência local em SQLite)
* Express 5 (API HTTP local)
* Swagger UI Express e swagger-jsdoc (documentação da API)
* Vitest (testes automatizados)
* ESLint e Prettier (qualidade e formatação de código)

## Estrutura do projeto

```text
Casa-do-Almoco/
  build/                  Arquivos de recursos para empacotamento (ícones, entitlements)
  docs/                   Documentação técnica do projeto e do banco de dados
  resources/              Recursos usados pela aplicação
  src/
    main/                 Processo principal do Electron, inicialização do banco e handlers IPC
      database.ts         Criação/conexão do SQLite e migrações de schema
      index.ts            Janela principal, registro dos canais IPC e inicialização da API
    preload/              Ponte segura entre renderer e processo principal
      index.ts            Exposição da API (window.api) via contextBridge
      index.d.ts          Tipos da API exposta ao renderer
    renderer/             Interface web (React)
      src/
        assets/           Estilos e imagens
        components/       Componentes reutilizáveis (modais, seletores, avisos)
        contexts/         Contexto de autenticação
        hooks/            Hooks de apoio
        layouts/          Layout principal da aplicação
        validators/       Validações usadas na interface
        views/            Telas (Login, Dashboard, Estoque, Pedidos, Cardápio, etc.)
        App.tsx           Definição das rotas da interface
        main.tsx          Ponto de entrada do React
    controllers/          Regras de negócio por domínio (itens, pedidos, cardápio, usuários)
    models/               Modelos, consultas SQL e tipos de domínio
    routes/               Rotas HTTP da API (Express)
    docs/                 Definição OpenAPI/Swagger
    server/               Criação e inicialização do servidor HTTP
  electron.vite.config.ts Configuração do electron-vite
  electron-builder.yml    Configuração de build/instalação
  package.json            Dependências e scripts
  vitest.config.ts        Configuração dos testes
```

Arquivos gerados em execução ou build (como `out/`, `dist/` e `node_modules/`) não fazem parte do código-fonte.

## Requisitos

* Node.js 22 (o repositório inclui arquivo `.nvmrc` com a versão 22)
* npm (instalado junto com o Node.js)
* Windows, macOS ou Linux

Observações:

* O projeto usa `better-sqlite3`, que possui componente nativo. Em geral a instalação funciona com os binários pré-compilados. Caso o npm precise compilar o módulo na sua máquina, será necessário ter as ferramentas de build do sistema (no Windows, o fluxo mais comum é instalar o Visual Studio Build Tools com workload de C++).
* O script `postinstall` executa `electron-builder install-app-deps` para ajustar dependências nativas do Electron.

## Como rodar na sua máquina

### 1. Clonar o repositório

```bash
git clone https://github.com/Hiarley0805/Casa-do-Almoco.git
cd Casa-do-Almoco
```

### 2. Instalar dependências

```bash
npm install
```

### 3. Executar em modo de desenvolvimento

```bash
npm run dev
```

Esse comando abre a aplicação desktop com recarregamento automático durante o desenvolvimento.

No primeiro uso, a tela de login exibe a opção "Primeiro acesso" para cadastrar o usuário inicial. Depois disso, o acesso passa a ser feito com e-mail e senha.

### 4. Executar apenas a API HTTP (opcional)

Para subir somente o servidor Express, sem abrir a janela do Electron:

```bash
npm run dev:api
```

Ou, sem modo de observação:

```bash
npm run api
```

Por padrão a API sobe na porta 3000. Se a porta estiver ocupada, o servidor tenta a próxima porta disponível.

## Scripts disponíveis

* `npm run dev`: inicia a aplicação Electron em modo de desenvolvimento.
* `npm start`: abre uma prévia da aplicação com electron-vite.
* `npm run api`: inicia o servidor HTTP (Express) uma vez.
* `npm run dev:api`: inicia o servidor HTTP em modo de observação.
* `npm run build`: executa verificação de tipos e gera o build da aplicação.
* `npm run build:win`: gera pacote para Windows.
* `npm run build:mac`: gera pacote para macOS.
* `npm run build:linux`: gera pacote para Linux.
* `npm run build:unpack`: gera build sem instalador (diretório desempacotado).
* `npm run lint`: executa o ESLint.
* `npm run format`: formata o código com Prettier.
* `npm run typecheck`: executa checagem de tipos (Node e web).
* `npm test`: executa os testes com Vitest.
* `npm run test:watch`: executa os testes em modo de observação.

## API REST e documentação Swagger

A aplicação desktop inicia o servidor HTTP local automaticamente (porta 3000 por padrão). A API também pode ser executada de forma independente pelos scripts `npm run api` ou `npm run dev:api`.

Com o servidor ativo, os endereços úteis são:

* `http://localhost:3000/` (resumo do serviço)
* `http://localhost:3000/api-docs` (documentação interativa Swagger)
* `http://localhost:3000/api-docs.json` (especificação OpenAPI em JSON)

No estado atual do projeto, as rotas HTTP implementadas expõem o recurso de itens do estoque:

* `GET /api/itens`
* `GET /api/itens/notificacoes`
* `GET /api/itens/:id`
* `POST /api/itens`
* `PATCH /api/itens/:id/quantidade`
* `DELETE /api/itens/:id`

As demais operações do sistema (usuários, pedidos, cardápio, financeiro e histórico) são realizadas pela interface desktop por meio de canais IPC do Electron.

## Banco de dados

O projeto utiliza SQLite com o arquivo `casa_do_almoco.db`.

* Quando a aplicação roda pelo Electron, o arquivo é criado na pasta de dados do usuário da aplicação (`userData` do Electron).
* Quando o servidor é executado fora do Electron, o código usa a pasta `database/` no diretório atual do projeto como fallback.

O schema é criado e atualizado na inicialização. O arquivo `src/main/database.ts` contém a criação das tabelas e rotinas de migração para manter compatibilidade com versões anteriores do banco. O banco opera com `foreign_keys` habilitado e modo `WAL`.

Tabelas principais:

* `user` (usuários)
* `itens` (estoque)
* `historico_item_estoque` (movimentações de estoque)
* `cardapio_pratos` e `cardapio_componentes` (cardápio)
* `cardapio_componentes_cadastro` (componentes cadastrados)
* `pedido`, `item_pedido` e `item_pedido_adicional` (pedidos)
* `financeiro` (movimentações financeiras)

## Testes

Os testes automatizados usam Vitest e ficam em arquivos `*.test.ts` dentro de `src/`.

Para executar:

```bash
npm test
```

## Build e distribuição

Para gerar os artefatos de distribuição, use os scripts de build correspondentes à plataforma:

```bash
npm run build:win
npm run build:mac
npm run build:linux
```

A configuração de empacotamento está em `electron-builder.yml`.

## Documentação adicional

A pasta `docs/` contém materiais de apoio, incluindo diagramas e anotações sobre o modelo de dados e decisões de implementação (por exemplo, documentação das tabelas SQLite e diagramas de classes/banco).

## Licença

Este projeto está licenciado sob a licença MIT. Consulte o arquivo `LICENSE` para o texto completo.
