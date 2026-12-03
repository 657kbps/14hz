import { loadServerConfig } from './config'
import { startServer } from './server'

async function main() {
  const config = loadServerConfig()
  const server = await startServer(config)

  console.info(
    `14Hz Server started on ${config.https ? 'https' : 'http'}://${config.host}:${server.port} (peer path: ${config.peerPath}, peer port: ${server.peerPort})`,
  )

  const shutdown = async (signal: string) => {
    console.info(`Received ${signal}, shutting down 14Hz Server...`)
    await server.close()
    process.exit(0)
  }

  process.once('SIGINT', () => {
    void shutdown('SIGINT')
  })
  process.once('SIGTERM', () => {
    void shutdown('SIGTERM')
  })
}

main().catch((error) => {
  console.error('Failed to start 14Hz Server:', error)
  process.exit(1)
})
