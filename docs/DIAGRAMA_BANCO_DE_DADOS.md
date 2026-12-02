# Modelo de Banco de Dados — Entidade-Relacionamento (DER)

Diagrama Entidade-Relacionamento (PlantUML) refletindo a modelagem completa do banco SQLite em [`src/main/database.ts`](../src/main/database.ts).

```plantuml
@startuml
hide circle
skinparam linetype ortho

entity "user" as user {
  * **id_user** : INTEGER <<PK, AI>>
  --
  * nome : VARCHAR(255)
  * email : VARCHAR(255) <<UK>>
  * senha : VARCHAR(255)
  * perfil : TEXT <<Dono | Funcionário>>
}

entity "itens" as itens {
  * **id** : INTEGER <<PK, AI>>
  --
  user_id : INTEGER <<FK, ON DELETE SET NULL>>
  * nome : TEXT <<UK1>>
  * categoria : TEXT <<UK1>>
  * unidade : TEXT <<DEFAULT 'unid.'>>
  * preco : REAL <<>= 0>>
  * qtd_atual : REAL <<>= 0>>
  * qtd_minima : REAL <<> 0>>
  criado_em : DATETIME
  atualizado_em : DATETIME
}

entity "historico_item_estoque" as hist_estoque {
  * **id** : INTEGER <<PK, AI>>
  --
  * item_estoque_id : INTEGER <<FK, ON DELETE CASCADE>>
  user_id : INTEGER <<FK, ON DELETE SET NULL>>
  * item_nome : TEXT
  * tipo : TEXT <<ENTRADA | SAIDA>>
  * quantidade : REAL <<> 0>>
  * unidade : TEXT
  * responsavel : TEXT <<DEFAULT 'Sistema'>>
  data_hora : DATETIME
}

entity "cardapio_pratos" as prato {
  * **id** : INTEGER <<PK, AI>>
  --
  * nome : TEXT <<1..100 chars>>
  * nome_normalizado : TEXT <<UK>>
  * preco : REAL <<> 0>>
  criado_por : INTEGER <<FK, ON DELETE SET NULL>>
  * criado_por_nome : TEXT
  atualizado_por : INTEGER <<FK, ON DELETE SET NULL>>
  atualizado_por_nome : TEXT
  criado_em : DATETIME
  atualizado_em : DATETIME
}

entity "cardapio_componentes_cadastro" as comp_cadastro {
  * **id** : INTEGER <<PK, AI>>
  --
  * nome : TEXT <<1..100 chars>>
  * nome_normalizado : TEXT <<UK>>
  * valor : REAL <<>= 0>>
  criado_em : DATETIME
}

entity "cardapio_componentes" as prato_comp {
  * **id** : INTEGER <<PK, AI>>
  --
  * prato_id : INTEGER <<FK, UK1, ON DELETE CASCADE>>
  item_id : INTEGER <<FK>>
  componente_cadastro_id : INTEGER <<FK, ON DELETE SET NULL>>
  * nome : TEXT
  nome_normalizado : TEXT <<UK1>>
  * quantidade : REAL <<> 0>>
  * unidade : TEXT
  * preco : REAL <<>= 0>>
}

entity "pedido" as pedido {
  * **id_pedido** : INTEGER <<PK, AI>>
  --
  * mesa : INTEGER
  * status : TEXT <<aberto | fechado>>
  * valor : REAL <<>= 0>>
  * criado_em : TEXT
  atendente_nome : TEXT
  fechado_por : TEXT
  fechado_em : TEXT
}

entity "item_pedido" as item_pedido {
  * **id_item_pedido** : INTEGER <<PK, AI>>
  --
  * id_pedido : INTEGER <<FK, ON DELETE CASCADE>>
  id_prato : INTEGER <<FK>>
  item_estoque_id : INTEGER <<FK>>
  nome_avulso : TEXT
  * quantidade : REAL <<> 0>>
  * preco_unitario : REAL
  preco_base : REAL
}

entity "item_pedido_adicional" as item_adicional {
  * **id** : INTEGER <<PK, AI>>
  --
  * id_item_pedido : INTEGER <<FK, ON DELETE CASCADE>>
  item_estoque_id : INTEGER <<FK>>
  componente_cadastro_id : INTEGER <<FK, ON DELETE SET NULL>>
  * tipo : TEXT <<estoque | livre | desconto>>
  * descricao : TEXT
  * quantidade : REAL <<> 0>>
  unidade : TEXT
  * valor : REAL <<>= 0>>
}

entity "financeiro" as financeiro {
  * **id** : INTEGER <<PK, AI>>
  --
  pedido_id : INTEGER <<FK>>
  item_estoque_id : INTEGER <<FK, ON DELETE SET NULL>>
  * tipo : TEXT <<receita | despesa>>
  * categoria : TEXT <<DEFAULT 'Vendas'>>
  * valor : REAL <<> 0>>
  descricao : TEXT
  criado_em : DATETIME
}

' Relacionamentos
user |o--o{ itens : "gerencia"
user |o--o{ prato : "cadastra / atualiza"
user |o--o{ hist_estoque : "registra"

itens ||--o{ hist_estoque : "movimenta"
prato ||--o{ prato_comp : "possui (CASCADE)"
comp_cadastro |o--o{ prato_comp : "compõe"
itens |o--o{ prato_comp : "insumo"

pedido ||--|{ item_pedido : "contém (CASCADE)"
prato |o--o{ item_pedido : "vendido em"
itens |o--o{ item_pedido : "avulso"

item_pedido ||--o{ item_adicional : "decora (CASCADE)"
itens |o--o{ item_adicional : "extra estoque"
comp_cadastro |o--o{ item_adicional : "extra cadastrado"

pedido |o--o{ financeiro : "gera receita"
itens |o--o{ financeiro : "gera despesa"
@enduml
```
