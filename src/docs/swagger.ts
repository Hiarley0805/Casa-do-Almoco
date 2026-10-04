import swaggerJSDoc from 'swagger-jsdoc'
import { join } from 'path'

const swaggerDefinition = {
  openapi: '3.0.0',
  info: {
    title: 'API Casa do Almoço',
    version: '1.0.0',
    description:
      'Documentação interativa da API do restaurante Casa do Almoço (PI1). Permite testar as rotas de gerenciamento de itens e estoque.',
    contact: {
      name: 'Equipe Casa do Almoço'
    }
  },
  servers: [
    {
      url: 'http://localhost:3000',
      description: 'Servidor Local (Porta 3000)'
    }
  ],
  tags: [
    {
      name: 'Itens',
      description: 'Endpoints para controle de estoque e itens'
    }
  ],
  components: {
    schemas: {
      Item: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 1 },
          nome: { type: 'string', example: 'Arroz Agulhinha Tipo 1 (5kg)' },
          categoria: { type: 'string', example: 'Alimentos Não Perecíveis' },
          tipo: { type: 'string', example: 'Alimentos Não Perecíveis', description: 'Alias para categoria' },
          preco: { type: 'number', format: 'float', example: 82.0 },
          qtdAtual: { type: 'number', format: 'float', example: 12.0 },
          qtd: { type: 'number', format: 'float', example: 12.0, description: 'Alias para qtdAtual' },
          qtdMinima: { type: 'number', format: 'float', example: 15.0 },
          criadoEm: { type: 'string', format: 'date-time', example: '2026-09-24 10:00:00' },
          atualizadoEm: { type: 'string', format: 'date-time', example: '2026-09-24 10:00:00' }
        }
      },
      NovoItemInput: {
        type: 'object',
        required: ['nome', 'categoria', 'qtdMinima'],
        properties: {
          nome: { type: 'string', example: 'Filé de Salmão Fresco' },
          categoria: {
            type: 'string',
            enum: ['Bebidas', 'Carnes', 'Vegetais', 'Alimentos Não Perecíveis'],
            example: 'Carnes'
          },
          preco: { type: 'number', format: 'float', example: 69.5 },
          qtdMinima: { type: 'number', format: 'float', example: 10.0 },
          qtdAtual: { type: 'number', format: 'float', example: 0.0 }
        }
      },
      AtualizarQuantidadeInput: {
        type: 'object',
        required: ['novaQtd'],
        properties: {
          novaQtd: {
            type: 'number',
            format: 'float',
            description: 'Novo saldo em estoque',
            example: 25.5
          }
        }
      },
      MensagemSucesso: {
        type: 'object',
        properties: {
          message: { type: 'string', example: 'Item removido com sucesso' }
        }
      },
      MensagemErro: {
        type: 'object',
        properties: {
          message: { type: 'string', example: 'Descrição do erro ocorrido' }
        }
      }
    }
  },
  paths: {
    '/api/itens': {
      get: {
        tags: ['Itens'],
        summary: 'Listar todos os itens do estoque',
        description: 'Retorna a lista completa de itens cadastrados no SQLite.',
        responses: {
          200: {
            description: 'Lista de itens recuperada com sucesso.',
            content: {
              'application/json': {
                schema: {
                  type: 'array',
                  items: {
                    $ref: '#/components/schemas/Item'
                  }
                }
              }
            }
          }
        }
      },
      post: {
        tags: ['Itens'],
        summary: 'Cadastrar um novo item no estoque',
        description: 'Adiciona um novo item ao banco de dados SQLite validando unicidade (nome + categoria) e regras de negócio da US1.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                $ref: '#/components/schemas/NovoItemInput'
              }
            }
          }
        },
        responses: {
          201: {
            description: 'Item cadastrado com sucesso.',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/Item'
                }
              }
            }
          },
          400: {
            description: 'Dados inválidos ou campos obrigatórios ausentes.',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/MensagemErro'
                }
              }
            }
          },
          409: {
            description: 'Item duplicado (já existe item com mesmo nome e categoria).',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/MensagemErro'
                }
              }
            }
          }
        }
      }
    },
    '/api/itens/{id}': {
      get: {
        tags: ['Itens'],
        summary: 'Buscar item por ID',
        description: 'Retorna as informações detalhadas de um item específico pelo ID.',
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            description: 'Identificador único do item',
            schema: {
              type: 'integer',
              example: 1
            }
          }
        ],
        responses: {
          200: {
            description: 'Item encontrado.',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/Item'
                }
              }
            }
          },
          400: {
            description: 'ID inválido fornecido na rota.',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/MensagemErro'
                }
              }
            }
          },
          404: {
            description: 'Item não encontrado no banco de dados.',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/MensagemErro'
                }
              }
            }
          }
        }
      },
      delete: {
        tags: ['Itens'],
        summary: 'Remover item do estoque',
        description: 'Exclui permanentemente o registro de um item pelo seu ID.',
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            description: 'Identificador do item a ser excluído',
            schema: {
              type: 'integer',
              example: 1
            }
          }
        ],
        responses: {
          200: {
            description: 'Item removido com sucesso.',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/MensagemSucesso'
                }
              }
            }
          },
          400: {
            description: 'ID inválido fornecido.',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/MensagemErro'
                }
              }
            }
          },
          404: {
            description: 'Item não encontrado para remoção.',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/MensagemErro'
                }
              }
            }
          }
        }
      }
    },
    '/api/itens/{id}/quantidade': {
      patch: {
        tags: ['Itens'],
        summary: 'Atualizar a quantidade em estoque',
        description: 'Modifica o saldo atual (`qtd_atual`) de um item específico.',
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            description: 'ID do item a atualizar',
            schema: {
              type: 'integer',
              example: 1
            }
          }
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                $ref: '#/components/schemas/AtualizarQuantidadeInput'
              }
            }
          }
        },
        responses: {
          200: {
            description: 'Quantidade atualizada com sucesso.',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/Item'
                }
              }
            }
          },
          400: {
            description: 'Quantidade inválida ou ID inválido.',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/MensagemErro'
                }
              }
            }
          },
          404: {
            description: 'Item não encontrado.',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/MensagemErro'
                }
              }
            }
          }
        }
      }
    }
  }
}

const swaggerOptions: swaggerJSDoc.Options = {
  definition: swaggerDefinition,
  apis: [
    join(__dirname, '../routes/*.js'),
    join(__dirname, '../routes/*.ts'),
    './src/routes/*.js',
    './src/routes/*.ts'
  ]
}

export const swaggerSpec = swaggerJSDoc(swaggerOptions)
