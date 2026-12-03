import { createServer as createHttpServer, type Server as HttpServer } from 'node:http'
import { createServer as createHttpsServer, type Server as HttpsServer } from 'node:https'
import type { AddressInfo } from 'node:net'
import cors from 'cors'
import express from 'express'
import { ExpressPeerServer, PeerServer, type IClient } from 'peer'
import { Server as SocketIOServer } from 'socket.io'
import { WebSocketServer } from 'ws'
import type { ClientToServerEvents, PeerServerConfig, ServerToClientEvents } from '@14hz/protocol'
import type { ServerConfig } from './config'
import { handleSocketConnection } from './handlers'
import { PeerManager } from './peer-manager'
import { RoomManager } from './room-manager'

export interface RunningServer {
  port: number
  peerPort: number
  roomManager: RoomManager
  peerManager: PeerManager
  close: () => Promise<void>
}

export async function startServer(config: ServerConfig): Promise<RunningServer> {
  const roomManager = new RoomManager()
  const peerManager = new PeerManager()

  const app = express()
  app.use(cors({ origin: config.corsOrigin }))

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      rooms: roomManager.size,
      peers: peerManager.size,
      uptime: Math.floor(process.uptime()),
    })
  })

  const httpServer: HttpServer | HttpsServer =
    config.https && config.ssl
      ? createHttpsServer({ key: config.ssl.key, cert: config.ssl.cert }, app)
      : createHttpServer(app)

  const unifiedPort = config.peerPort === null || config.peerPort === config.port

  // Disable Socket.IO's destroyUpgrade in unified mode so PeerJS WS upgrades on /14hz/peerjs stay alive
  const io = new SocketIOServer<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: { origin: config.corsOrigin },
    destroyUpgrade: !unifiedPort,
  })

  let actualPort = config.port
  let actualPeerPort = config.peerPort ?? config.port
  let extraPeerHttpServer: HttpServer | HttpsServer | null = null

  const bindPeerEvents = (peerApp: ReturnType<typeof ExpressPeerServer>) => {
    peerApp.on('connection', (client: IClient) => {
      const id = client.getId()
      peerManager.add(id)
      console.info(`peer connect => [${id}]`)
    })

    peerApp.on('disconnect', (client: IClient) => {
      const id = client.getId()
      peerManager.remove(id)
      console.info(`peer disconnect => [${id}]`)
    })

    peerApp.on('error', (error: Error) => {
      console.error('peer server error:', error)
    })
  }

  let peerWss: WebSocketServer | null = null

  if (unifiedPort) {
    const normalizedPeerPath = config.peerPath.endsWith('/')
      ? config.peerPath.slice(0, -1)
      : config.peerPath
    const peerWsPath = `${normalizedPeerPath}/peerjs`

    const peerApp = ExpressPeerServer(httpServer, {
      path: config.peerPath,
      key: config.peerKey,
      allow_discovery: false,
      proxied: true,
      createWebSocketServer: () => {
        peerWss = new WebSocketServer({ noServer: true })
        return peerWss
      },
    })
    bindPeerEvents(peerApp)
    app.use(peerApp)

    httpServer.on('upgrade', (req, socket, head) => {
      const urlPath = (req.url ?? '').split('?')[0] ?? ''
      if (urlPath === peerWsPath && peerWss) {
        peerWss.handleUpgrade(req, socket, head, (ws) => {
          peerWss?.emit('connection', ws, req)
        })
      } else if (!urlPath.startsWith('/socket.io')) {
        socket.destroy()
      }
    })
  }

  const getPeerConfig = (): PeerServerConfig => ({
    port: actualPeerPort,
    path: config.peerPath,
    key: config.peerKey,
    secure: config.https,
    iceServers: config.iceServers,
  })

  io.on('connection', (client) => {
    void handleSocketConnection(client, {
      roomManager,
      peerManager,
      getPeerConfig,
    })
  })

  await new Promise<void>((resolve, reject) => {
    httpServer.once('error', reject)
    httpServer.listen(config.port, config.host, () => {
      httpServer.off('error', reject)
      const addr = httpServer.address() as AddressInfo | null
      actualPort = addr?.port ?? config.port
      if (unifiedPort) {
        actualPeerPort = actualPort
      }
      resolve()
    })
  })

  if (!unifiedPort && config.peerPort !== null) {
    await new Promise<void>((resolve, reject) => {
      const peerServer = PeerServer(
        {
          port: config.peerPort!,
          host: config.host,
          path: config.peerPath,
          key: config.peerKey,
          ssl:
            config.https && config.ssl
              ? {
                  key: config.ssl.key.toString('utf-8'),
                  cert: config.ssl.cert.toString('utf-8'),
                }
              : undefined,
        },
        (srv) => {
          extraPeerHttpServer = srv
          const addr = srv.address() as AddressInfo | null
          actualPeerPort = addr?.port ?? config.peerPort!
          resolve()
        },
      )
      peerServer.on('error', reject)
      bindPeerEvents(peerServer)
    })
  }

  const close = async () => {
    for (const room of roomManager.rooms.values()) {
      room.clientManager.disconnectAll()
    }
    if (peerWss) {
      for (const client of peerWss.clients) {
        client.terminate()
      }
      await new Promise<void>((resolve) => {
        peerWss?.close(() => resolve())
      })
    }
    await io.close()
    if (extraPeerHttpServer) {
      await new Promise<void>((resolve) => {
        extraPeerHttpServer!.close(() => resolve())
      })
    }
    if (httpServer.listening) {
      await new Promise<void>((resolve) => {
        httpServer.close(() => resolve())
      })
    }
  }

  return {
    port: actualPort,
    peerPort: actualPeerPort,
    roomManager,
    peerManager,
    close,
  }
}
