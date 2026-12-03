import { afterEach, describe, expect, it } from 'vite-plus/test'
import { io, type Socket } from 'socket.io-client'
import WebSocket from 'ws'
import {
  SOCKET_EVENTS,
  type ChatMessage,
  type ClientToServerEvents,
  type ServerInitPayload,
  type ServerToClientEvents,
} from '@14hz/protocol'
import { startServer, type RunningServer } from '../server'

type TestSocket = Socket<ServerToClientEvents, ClientToServerEvents>

describe('14Hz server integration (unified port)', () => {
  let server: RunningServer | null = null
  const sockets: TestSocket[] = []

  afterEach(async () => {
    for (const s of sockets) {
      s.disconnect()
    }
    sockets.length = 0
    if (server) {
      await server.close()
      server = null
    }
  })

  it('serves /health, Socket.IO room messaging, and PeerJS WS on the same port', async () => {
    server = await startServer({
      port: 0,
      peerPort: null,
      host: '127.0.0.1',
      corsOrigin: '*',
      https: false,
      ssl: null,
      peerPath: '/14hz',
      peerKey: '14hz',
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    })

    const baseUrl = `http://127.0.0.1:${server.port}`
    const healthRes = await fetch(`${baseUrl}/health`)
    expect(healthRes.status).toBe(200)
    expect(await healthRes.json()).toMatchObject({ status: 'ok', rooms: 0 })

    const s1: TestSocket = io(baseUrl, { transports: ['websocket'] })
    sockets.push(s1)

    const init1Promise = new Promise<ServerInitPayload>((resolve) => {
      s1.once(SOCKET_EVENTS.INIT, resolve)
    })
    await new Promise<void>((resolve) => s1.once('connect', () => resolve()))
    s1.emit(SOCKET_EVENTS.USER_CONNECT, 'Alice', 'lobby1')
    const init1 = await init1Promise

    expect(init1.roomId).toBe('lobby1')
    expect(init1.peerConfig.port).toBe(server.port)
    expect(Object.keys(init1.users)).toEqual([init1.id])

    const s2: TestSocket = io(baseUrl, { transports: ['websocket'] })
    sockets.push(s2)

    const init2Promise = new Promise<ServerInitPayload>((resolve) => {
      s2.once(SOCKET_EVENTS.INIT, resolve)
    })
    await new Promise<void>((resolve) => s2.once('connect', () => resolve()))
    s2.emit(SOCKET_EVENTS.USER_CONNECT, 'Bob', 'lobby1')
    const init2 = await init2Promise

    expect(Object.keys(init2.users)).toHaveLength(2)

    // Verify PeerJS WebSocket upgrade succeeds on the exact same port
    const peerWs = new WebSocket(
      `ws://127.0.0.1:${server.port}/14hz/peerjs?key=14hz&id=${init1.id}&token=tok1`,
    )
    const openMsg = await new Promise<{ type: string }>((resolve, reject) => {
      peerWs.once('message', (data) => {
        const text =
          typeof data === 'string' ? data : Buffer.isBuffer(data) ? data.toString('utf8') : ''
        resolve(JSON.parse(text) as { type: string })
      })
      peerWs.once('error', reject)
    })
    expect(openMsg.type).toBe('OPEN')

    const existsInRoom = await new Promise<boolean>((resolve) => {
      s2.emit(SOCKET_EVENTS.CHECK_PEER, init1.id, resolve)
    })
    expect(existsInRoom).toBe(true)

    // Verify chat message broadcast
    const msgPromise = new Promise<ChatMessage>((resolve) => {
      s2.once(SOCKET_EVENTS.MESSAGE, resolve)
    })
    s1.emit(SOCKET_EVENTS.MESSAGE, 'Hello from Alice')
    const msg = await msgPromise
    expect(msg.from).toBe('Alice')
    expect(msg.content).toBe('Hello from Alice')

    // Verify disconnect emits "Bob left" and removes room when all leave
    const leftPromise = new Promise<ChatMessage>((resolve) => {
      s1.on(SOCKET_EVENTS.SYSTEM_MESSAGE, (sys) => {
        if (sys.content.includes('left')) resolve(sys)
      })
    })
    s2.disconnect()
    const leftMsg = await leftPromise
    expect(leftMsg.content).toBe('Bob left')

    peerWs.close()
    s1.disconnect()
    await new Promise((r) => setTimeout(r, 50))
    expect(server.roomManager.size).toBe(0)
  })
})
