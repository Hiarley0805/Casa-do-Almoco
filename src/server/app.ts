import express, { Application, Request, Response, NextFunction } from 'express'
import cors from 'cors'
import swaggerUi from 'swagger-ui-express'
import { swaggerSpec } from '../docs/swagger'
import itemRoutes from '../routes/itemRoutes'

export function createApp(): Application {
  const app = express()

  // Middlewares essenciais
  app.use(cors())
  app.use(express.json())
  app.use(express.urlencoded({ extended: true }))

  // Swagger Documentation
  app.use(
    '/api-docs',
    swaggerUi.serve,
    swaggerUi.setup(swaggerSpec, {
      customSiteTitle: 'Documentação Swagger - Casa do Almoço',
      customCss: '.swagger-ui .topbar { display: block; }'
    })
  )

  // Rota para obter o JSON do OpenAPI
  app.get('/api-docs.json', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json')
    res.send(swaggerSpec)
  })

  // Rotas da API
  app.use('/api/itens', itemRoutes)
  app.use('/itens', itemRoutes) // Suporte a rota sem prefixo /api

  // Rota raiz amigável
  app.get('/', (_req: Request, res: Response) => {
    res.json({
      sistema: 'Casa do Almoço - API REST',
      status: 'online',
      documentacao: '/api-docs',
      rotas: {
        itens: '/api/itens'
      }
    })
  })

  // Middleware 404
  app.use((_req: Request, res: Response) => {
    res.status(404).json({ message: 'Rota não encontrada.' })
  })

  // Middleware de tratamento de erro global
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[API Error]', err)
    res.status(err.status || 500).json({
      message: err.message || 'Erro interno do servidor'
    })
  })

  return app
}

export const app = createApp()
