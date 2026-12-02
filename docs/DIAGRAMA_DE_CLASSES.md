# Diagrama de Classes — Controllers e Models (`src/controllers` e `src/models`)

Abaixo está o diagrama de classes atualizado refletindo a nova organização modular entre **`src/controllers`** (controladores, DTOs e testes separados por domínio) e **`src/models`** (entidades de domínio e módulos de consultas SQL `QueryItem` e `QueryUsuario`).

---

## 1. Estrutura de Pastas Atual (`controllers` e `models`)

```text
src/
├── controllers/
│   ├── itemControllers/
│   │   ├── ControladorDeItem.ts
│   │   ├── itemControllersDto/
│   │   │   └── ItemDTO.ts
│   │   └── testeItems/
│   │       └── ControladorDeItem.test.ts
│   └── usuarioControllers/
│       ├── ControladorDeUsuario.ts
│       ├── usuarioControllersDto/
│       │   └── UsuarioDTO.ts
│       └── testeUsuarios/
│           └── ControladorDeUsuario.test.ts
└── models/
    ├── Item.ts
    ├── Usuario.ts
    ├── queryItems/
    │   └── queryItem.ts
    └── queryUser/
        └── queryUsuario.ts
```

---

## 2. Diagrama de Classes Completo (Controllers, DTOs, Models e Queries)

```mermaid
classDiagram
    direction TB

    %% ==========================================
    %% ENUMS / UNION TYPES
    %% ==========================================
    class CategoriaItem {
        <<enumeration>>
        Bebidas
        Carnes
        Vegetais
        Alimentos_Nao_Pereciveis
    }

    class Perfil {
        <<enumeration>>
        Dono
        Funcionario
    }

    %% ==========================================
    %% CAMADA DE CONTROLLERS - ITEM
    %% ==========================================
    namespace itemControllers {
        class ControladorDeItem {
            <<controller>>
            -notificacoesAtivas: Map~number, NotificacaoItemDTO~
            -ouvintesNotificacao: Set~OuvinteNotificacao~
            -arredondarQtd(valor: number, casas: number) number
            -categoriaAceitaDecimal(categoria: string) boolean
            -montarNotificacao(item: ItemModel) NotificacaoItemDTO
            +notificacao(item: ItemModel) NotificacaoItemDTO
            +listarNotificacoes() NotificacaoItemDTO[]
            +aoNotificar(ouvinte: OuvinteNotificacao) Function
            +emitirNotificacao(notificacaoAtual: NotificacaoItemDTO) void
            +listarItens() ItemModel[]
            +buscarPorId(id: number) ItemModel
            +buscarPorNome(nome: string) ItemModel
            +jaExiste(nomeOuItem: any, categoria?: string) boolean
            +getItem(item: ReferenciaItemDTO) ItemModel
            +compareItem(item1: ReferenciaItemDTO, item2: ReferenciaItemDTO) boolean
            +criarItem(dados: NovoItemDTO) ItemModel
            +atualizarQuantidade(id: number, novaQtd: number) ItemModel
            +registrarEntrada(id: number, quantidade: number) ItemModel
            +registrarSaida(id: number, quantidade: number) ItemModel
            +removerItem(id: number) boolean
            +createControladorDeItem() ControladorDeItem
            +createItem(nome: string, tipo: string, qtd: number) Item
            +guardarItem(item: any) ItemModel
        }

        class NotificacaoItemDTO {
            <<interface>>
            +emAlerta: true
            +flag: FlagAlerta
            +mensagem: string
        }

        class EventoNotificacaoDTO {
            <<interface>>
            +notificacao: NotificacaoItemDTO
            +notificacoes: NotificacaoItemDTO[]
        }

        class AtualizarQuantidadeDTO {
            <<interface>>
            +id: number
            +novaQtd: number
        }

        class MovimentacaoEstoqueDTO {
            <<interface>>
            +id: number
            +quantidade: number
        }

        class ReferenciaItemDTO {
            <<interface>>
            +nome: string
            +categoria?: string
            +tipo?: string
        }
    }

    %% ==========================================
    %% CAMADA DE CONTROLLERS - USUARIO
    %% ==========================================
    namespace usuarioControllers {
        class ControladorDeUsuario {
            <<controller>>
            -SENHA_MINIMA: number = 4
            -EMAIL_REGEX: RegExp
            -txt(valor: unknown) string
            -normalizarEmail(email: string) string
            -hashSenha(senha: string) string
            -conferirSenha(senha: string, armazenada: string) boolean
            -validarEmail(email: string) void
            -validarSenha(senha: string) void
            -verificarEmailLivre(email: string, ignorarId?: number) void
            -verificarNomeLivre(nome: string) void
            +listarUsuarios() UsuarioModel[]
            +precisaPrimeiroAcesso() boolean
            +criarPrimeiroUsuario(dados: PrimeiroUsuarioInput) UsuarioModel
            +criarUsuario(dados: NovoUsuarioInput) UsuarioModel
            +autenticar(email: string, senha: string) UsuarioModel
            +atualizarCredenciais(id: number, dados: AtualizarCredenciaisDTO) UsuarioModel
        }

        class AutenticarUsuarioDTO {
            <<interface>>
            +email: string
            +senha: string
        }

        class AtualizarCredenciaisDTO {
            <<interface>>
            +email?: string
            +senha?: string
        }
    }

    %% ==========================================
    %% CAMADA DE MODELS & QUERIES - ITEM
    %% ==========================================
    namespace models_item {
        class ItemModel {
            <<interface>>
            +id: number
            +nome: string
            +categoria: string
            +tipo?: string
            +preco: number
            +qtdAtual: number
            +qtd?: number
            +qtdMinima: number
            +criadoEm?: string
            +atualizadoEm?: string
        }

        class NovoItemDTO {
            <<interface>>
            +nome: string
            +categoria: string
            +preco: number
            +qtdMinima: number
            +qtdAtual?: number
        }

        class Item {
            <<interface>>
            +id: number
            +nome: string
            +tipo: string
            +categoria: string
            +preco: number
            +qtd: number
            +qtdAtual: number
            +qtdMinima: number
            +getNome() string
            +getTipo() string
            +getId() number
            +getQtd() number
            +adicionarQtd(quantidade: number) number
            +removerQtd(quantidade: number) number
            +toString() string
        }

        class ItemDbRow {
            <<interface>>
            +id: number
            +nome: string
            +categoria: string
            +preco: number
            +qtd_atual: number
            +qtd_minima: number
            +criado_em: string
            +atualizado_em: string
        }

        class QueryItem {
            <<repository>>
            +mapRowToItem(row: ItemDbRow) ItemModel
            +listarItens() ItemModel[]
            +buscarPorId(id: number) ItemModel
            +buscarPorNome(nome: string) ItemModel
            +buscarPorNomeECategoria(nome: string, categoria: string) ItemModel
            +jaExiste(nomeOuItem: any, categoria?: string) boolean
            +getItem(item: ReferenciaItemDTO) ItemModel
            +inserirItem(dados: NovoItemDTO) ItemModel
            +atualizarQuantidade(id: number, novaQtd: number) ItemModel
            +removerItem(id: number) boolean
        }
    }

    %% ==========================================
    %% CAMADA DE MODELS & QUERIES - USUARIO
    %% ==========================================
    namespace models_usuario {
        class UsuarioModel {
            <<interface>>
            +id: number
            +nome: string
            +email: string
            +perfil: Perfil
        }

        class NovoUsuarioInput {
            <<interface>>
            +nome: string
            +email: string
            +senha: string
            +perfil: Perfil
        }

        class PrimeiroUsuarioInput {
            <<interface>>
            +nome: string
            +email: string
            +senha: string
        }

        class LinhaUsuario {
            <<interface>>
            +id_user: number
            +nome: string
            +email: string
            +senha: string
            +perfil: Perfil
        }

        class QueryUsuario {
            <<repository>>
            +paraModelo(linha: LinhaUsuario) UsuarioModel
            +listarUsuarios() UsuarioModel[]
            +buscarLinhaPorId(id: number) LinhaUsuario
            +buscarPorId(id: number) UsuarioModel
            +buscarLinhaPorEmail(email: string) LinhaUsuario
            +contarUsuarios() number
            +emailEmUso(email: string, ignorarId?: number) boolean
            +nomeEmUso(nome: string) boolean
            +inserirUsuario(dados: any) UsuarioModel
            +atualizarCredenciais(id: number, email: string, senhaHash: string) UsuarioModel
        }
    }

    %% ==========================================
    %% BANCO DE DADOS SQLITE
    %% ==========================================
    class DatabaseManager {
        <<database>>
        -dbInstance: Database
        +getDatabase() Database
        +initDatabase() Database
    }

    %% ==========================================
    %% RELACIONAMENTOS ENTRE CAMADAS
    %% ==========================================
    %% Domínio de Item
    ControladorDeItem --> QueryItem : delega consultas SQL
    ControladorDeItem ..> NovoItemDTO : recebe
    ControladorDeItem ..> AtualizarQuantidadeDTO : usa
    ControladorDeItem ..> MovimentacaoEstoqueDTO : usa
    ControladorDeItem ..> ReferenciaItemDTO : usa
    ControladorDeItem ..> NotificacaoItemDTO : gera alerta
    NotificacaoItemDTO --|> ItemModel : estende
    EventoNotificacaoDTO --> NotificacaoItemDTO : agrega
    ControladorDeItem ..> ItemModel : retorna
    ControladorDeItem ..> Item : instancia (legado)

    QueryItem --> DatabaseManager : getDatabase()
    QueryItem ..> ItemDbRow : mapeia linha SQL
    QueryItem ..> ItemModel : constrói
    QueryItem ..> NovoItemDTO : insere no banco
    ItemModel --> CategoriaItem : categorizado por

    %% Domínio de Usuário
    ControladorDeUsuario --> QueryUsuario : delega consultas SQL
    ControladorDeUsuario ..> NovoUsuarioInput : recebe
    ControladorDeUsuario ..> PrimeiroUsuarioInput : recebe
    ControladorDeUsuario ..> AutenticarUsuarioDTO : usa
    ControladorDeUsuario ..> AtualizarCredenciaisDTO : recebe
    ControladorDeUsuario ..> UsuarioModel : retorna

    QueryUsuario --> DatabaseManager : getDatabase()
    QueryUsuario ..> LinhaUsuario : mapeia linha SQL
    QueryUsuario ..> UsuarioModel : constrói
    UsuarioModel --> Perfil : possui
    NovoUsuarioInput --> Perfil : possui
    LinhaUsuario --> Perfil : possui
```

---

## 3. Resumo das Responsabilidades por Arquivo

### `src/controllers/`
| Arquivo | Elementos Exportados | Papel na Arquitetura |
| :--- | :--- | :--- |
| [`src/controllers/itemControllers/ControladorDeItem.ts`](../src/controllers/itemControllers/ControladorDeItem.ts) | `ControladorDeItem`, `createControladorDeItem`, `NotificacaoItemDTO` | Valida regras de negócio de estoque (preço $\ge 0$, `qtdMinima > 0`, categorias que aceitam decimais, saldo suficiente na saída), avalia e emite alertas de estoque mínimo com flag vermelha (`notificacao`, `listarNotificacoes`, `aoNotificar`) e chama `QueryItem`. |
| [`src/controllers/itemControllers/itemControllersDto/ItemDTO.ts`](../src/controllers/itemControllers/itemControllersDto/ItemDTO.ts) | `CATEGORIAS_ITEM`, `CategoriaItem`, `NovoItemDTO`, `AtualizarQuantidadeDTO`, `MovimentacaoEstoqueDTO`, `ReferenciaItemDTO`, `FlagAlerta`, `NotificacaoItemDTO`, `EventoNotificacaoDTO`, `ItemModel` | Contratos de transferência de dados (DTOs), tipos de alerta/notificação e tipos de entrada/saída do controlador de itens. |
| [`src/controllers/usuarioControllers/ControladorDeUsuario.ts`](../src/controllers/usuarioControllers/ControladorDeUsuario.ts) | `ControladorDeUsuario`, `PERFIS`, `Perfil`, `UsuarioModel`, `NovoUsuarioInput`, `PrimeiroUsuarioInput` | Valida formato de e-mail, tamanho mínimo de senha, hash criptográfico (`scrypt`), regras de primeiro acesso e chama `QueryUsuario`. |
| [`src/controllers/usuarioControllers/usuarioControllersDto/UsuarioDTO.ts`](../src/controllers/usuarioControllers/usuarioControllersDto/UsuarioDTO.ts) | `AutenticarUsuarioDTO`, `AtualizarCredenciaisDTO`, `NovoUsuarioInput`, `PrimeiroUsuarioInput`, `UsuarioModel`, `Perfil`, `PERFIS` | Contratos de transferência de dados (DTOs) para autenticação, cadastro e atualização de credenciais de usuários. |

### `src/models/`
| Arquivo | Elementos Exportados | Papel na Arquitetura |
| :--- | :--- | :--- |
| [`src/models/Item.ts`](../src/models/Item.ts) | `ItemModel`, `NovoItemDTO`, `Item` (interface e factory) | Define a entidade de domínio `Item` e o modelo `ItemModel`. |
| [`src/models/queryItems/queryItem.ts`](../src/models/queryItems/queryItem.ts) | `QueryItem` (`queryItem`), `ItemDbRow`, `mapRowToItem` | Camada de acesso a dados (DAO/Repository) da tabela `itens` no SQLite (`SELECT`, `INSERT`, `UPDATE`, `DELETE`). |
| [`src/models/Usuario.ts`](../src/models/Usuario.ts) | `PERFIS`, `Perfil`, `UsuarioModel`, `NovoUsuarioInput`, `PrimeiroUsuarioInput`, `LinhaUsuario` | Define a entidade de domínio de Usuário, perfis permitidos e estrutura da linha no banco. |
| [`src/models/queryUser/queryUsuario.ts`](../src/models/queryUser/queryUsuario.ts) | `QueryUsuario` (`queryUsuario`), `paraModelo` | Camada de acesso a dados (DAO/Repository) da tabela `user` no SQLite (`SELECT`, `COUNT`, `INSERT`, `UPDATE`). |
| [`src/models/decorators/`](../src/models/decorators/index.ts) | `IItemVendavel`, `PratoBase`, `ItemEstoqueBase`, `ItemAvulsoBase`, `ItemVendavelDecorator`, `AdicionalEstoqueDecorator`, `AdicionalLivreDecorator`, `DescontoItemDecorator`, `aplicarDecorators`, `consolidarConsumoItemVendavel` | Implementação do padrão **Decorator** para composição dinâmica de adicionais de estoque, adicionais livres e descontos sobre pratos e itens avulsos de um pedido. |

---

## 4. Padrão Decorator — Prato, Item e Pedido (`src/models/decorators`)

```mermaid
classDiagram
    direction TB

    class IItemVendavel {
        <<interface>>
        +getDescricao() string
        +getPrecoUnitario() number
        +getConsumoEstoque() ConsumoInsumo[]
    }

    class ConsumoInsumo {
        <<interface>>
        +itemId: number
        +nome: string
        +quantidade: number
        +unidade: UnidadeEstoque
    }

    class PratoBase {
        -prato: Pick~PratoModel~
        -precoBase: number
        -componentesConsumo: ConsumoInsumo[]
        +getPratoId() number
        +getDescricao() string
        +getPrecoUnitario() number
        +getConsumoEstoque() ConsumoInsumo[]
    }

    class ItemEstoqueBase {
        -insumo: Pick~ItemModel~
        -precoUnitario: number
        +getItemId() number
        +getDescricao() string
        +getPrecoUnitario() number
        +getConsumoEstoque() ConsumoInsumo[]
    }

    class ItemAvulsoBase {
        -nome: string
        -precoUnitario: number
        +getDescricao() string
        +getPrecoUnitario() number
        +getConsumoEstoque() ConsumoInsumo[]
    }

    class ItemVendavelDecorator {
        <<abstract>>
        #itemDecorado: IItemVendavel
        +getDescricao() string
        +getPrecoUnitario() number
        +getConsumoEstoque() ConsumoInsumo[]
    }

    class AdicionalEstoqueDecorator {
        -insumo: ConsumoInsumo
        -precoAdicional: number
        -rotulo: string
        +getDescricao() string
        +getPrecoUnitario() number
        +getConsumoEstoque() ConsumoInsumo[]
    }

    class AdicionalLivreDecorator {
        -descricaoAdicional: string
        -precoAdicional: number
        +getDescricao() string
        +getPrecoUnitario() number
    }

    class DescontoItemDecorator {
        -percentual: number
        -motivo: string
        +getDescricao() string
        +getPrecoUnitario() number
    }

    class QueryPedido {
        <<repository>>
        +criar(mesa, itens, atendenteNome) PedidoModel
        +atualizar(idPedido, itens) PedidoModel
        +fechar(idPedido, responsavel) FechamentoPedido
    }

    IItemVendavel <|.. PratoBase
    IItemVendavel <|.. ItemEstoqueBase
    IItemVendavel <|.. ItemAvulsoBase
    IItemVendavel <|.. ItemVendavelDecorator
    ItemVendavelDecorator o--> IItemVendavel : decora
    ItemVendavelDecorator <|-- AdicionalEstoqueDecorator
    ItemVendavelDecorator <|-- AdicionalLivreDecorator
    ItemVendavelDecorator <|-- DescontoItemDecorator
    IItemVendavel ..> ConsumoInsumo : retorna
    QueryPedido ..> IItemVendavel : compõe e baixa estoque
```
