import http from 'http'
import { app } from './app'
import { initDatabase } from '../main/database'

let serverInstance: http.Server | null = null

export function startServer(port = 3000): Promise<http.Server> {
  return new Promise((resolve, reject) => {
    if (serverInstance) {
      return resolve(serverInstance)
    }

    try {
      initDatabase()
    } catch (err) {
      console.warn('[Server] Aviso na inicialização do banco SQLite:', err)
    }

    const server = http.createServer(app)

    server.listen(port, () => {
      console.log(`\n🚀 [API Server] Servidor HTTP ativo em: http://localhost:${port}`)
      console.log(`📑 [Swagger UI] Documentação Swagger em: http://localhost:${port}/api-docs\n`)
      serverInstance = server
      resolve(server)
    })

    server.on('error', (err: any) => {
      if (err.code === 'EADDRINUSE') {
        console.warn(`[API Server] Porta ${port} em uso. Tentando porta ${port + 1}...`)
        resolve(startServer(port + 1))
      } else {
        console.error('[API Server] Erro ao iniciar servidor HTTP:', err)
        reject(err)
      }
    })
  })
}

export function stopServer(): Promise<void> {
  return new Promise((resolve) => {
    if (serverInstance) {
      serverInstance.close(() => {
        console.log('[API Server] Servidor HTTP finalizado.')
        serverInstance = null
        resolve()
      })
    } else {
      resolve()
    }
  })
}

// Inicialização se chamado diretamente (ex: npm run server ou npx tsx src/server/server.ts)
const isDirectRun =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  (process.argv[1].endsWith('server.ts') || process.argv[1].endsWith('server.js'))

if (isDirectRun) {
  const PORT = Number(process.env.PORT) || 3000
  startServer(PORT)
}
