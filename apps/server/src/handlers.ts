import { randomUUID } from 'node:crypto'
import {
  MAX_MESSAGE_LENGTH,
  SOCKET_EVENTS,
  validateUserName,
  type PeerServerConfig,
} from '@14hz/protocol'
import type { TypedSocket } from './client-manager'
import type { PeerManager } from './peer-manager'
import type { Room, RoomManager } from './room-manager'
import { UserRecord } from './user-manager'

const CONNECT_TIMEOUT_MS = 10_000

interface UserConnectRequest {
  userName: string
  roomId: string | null
  ack?: (result: { ok: true } | { ok: false; error: string }) => void
}

function waitForUserConnect(client: TypedSocket): Promise<UserConnectRequest | null> {
  return new Promise((resolve) => {
    let settled = false

    const cleanup = () => {
      clearTimeout(timer)
      client.off(SOCKET_EVENTS.USER_CONNECT, onConnect)
      client.off('disconnect', onDisconnect)
    }

    const finish = (value: UserConnectRequest | null) => {
      if (settled) return
      settled = true
      cleanup()
      resolve(value)
    }

    const onConnect = (
      userName: unknown,
      roomId: unknown,
      ack?: (result: { ok: true } | { ok: false; error: string }) => void,
    ) => {
      if (typeof userName !== 'string') {
        ack?.({ ok: false, error: 'Invalid display name' })
        finish(null)
        return
      }
      finish({
        userName,
        roomId: typeof roomId === 'string' ? roomId : null,
        ack,
      })
    }

    const onDisconnect = () => {
      finish(null)
    }

    const timer = setTimeout(() => {
      finish(null)
    }, CONNECT_TIMEOUT_MS)

    client.once(SOCKET_EVENTS.USER_CONNECT, onConnect)
    client.once('disconnect', onDisconnect)
  })
}

export interface HandlerContext {
  roomManager: RoomManager
  peerManager: PeerManager
  getPeerConfig: () => PeerServerConfig
}

export async function handleSocketConnection(
  client: TypedSocket,
  context: HandlerContext,
): Promise<void> {
  const { roomManager, peerManager, getPeerConfig } = context
  const request = await waitForUserConnect(client)

  if (!request) {
    if (client.connected) {
      client.disconnect(true)
    }
    return
  }

  const nameCheck = validateUserName(request.userName)
  if (!nameCheck.valid) {
    request.ack?.({ ok: false, error: nameCheck.error })
    client.disconnect(true)
    return
  }

  const userName = nameCheck.value
  const currentRoom: Room = roomManager.getRoom(request.roomId)
  const userId = randomUUID()
  const currentUser = new UserRecord(userId, userName, {
    volumeOff: false,
    micOff: false,
    peerReady: false,
  })

  const { userManager, clientManager } = currentRoom

  // Save user & socket before acknowledging so subsequent events find the user immediately
  userManager.add(currentUser)
  clientManager.add(userId, client)

  request.ack?.({ ok: true })

  client.emit(SOCKET_EVENTS.INIT, {
    users: userManager.toObject(),
    id: userId,
    roomId: currentRoom.id,
    peerConfig: getPeerConfig(),
  })

  const now = Date.now()
  clientManager.emitAll(SOCKET_EVENTS.SYSTEM_MESSAGE, {
    messageId: `system_${userId}_${now}`,
    fromId: 'system',
    from: 'system',
    content: `${userName} joined`,
    t: now,
  })

  clientManager.emitExcept(userId, SOCKET_EVENTS.USER_CONNECT, {
    id: userId,
    userName,
    volumeOff: false,
    micOff: false,
    peerReady: false,
  })

  console.info(`connect => [userName: ${userName}, userId: ${userId}, roomId: ${currentRoom.id}]`)

  client.on(SOCKET_EVENTS.USER_READY, (callback) => {
    if (typeof callback === 'function') {
      callback(userManager.toObject())
    }
  })

  client.on(SOCKET_EVENTS.PEER_READY, () => {
    userManager.setUserPeerReady(userId, true)
    peerManager.add(userId, currentRoom.id)
    clientManager.emitExcept(userId, SOCKET_EVENTS.PEER_READY, { id: userId })
  })

  client.on(SOCKET_EVENTS.CHECK_PEER, (id, callback) => {
    if (typeof callback !== 'function') return
    if (typeof id !== 'string') {
      callback(false)
      return
    }
    callback(peerManager.exists(id, currentRoom.id))
  })

  client.on(SOCKET_EVENTS.MESSAGE, (rawMessage) => {
    if (typeof rawMessage !== 'string') return
    const trimmed = rawMessage.trim()
    if (!trimmed) return
    const content = trimmed.slice(0, MAX_MESSAGE_LENGTH)
    const t = Date.now()
    clientManager.emitAll(SOCKET_EVENTS.MESSAGE, {
      messageId: `${userId}_${t}_${randomUUID().slice(0, 8)}`,
      fromId: userId,
      from: userName,
      content,
      t,
    })
  })

  client.on(SOCKET_EVENTS.PING, (callback) => {
    if (typeof callback === 'function') {
      callback()
    }
  })

  client.on(SOCKET_EVENTS.USER_UPDATE_LATENCY, (latency) => {
    if (typeof latency !== 'number' || !Number.isFinite(latency)) return
    const clamped = Math.max(0, Math.min(60_000, Math.round(latency)))
    clientManager.emitAll(SOCKET_EVENTS.USER_UPDATE_LATENCY, {
      id: userId,
      latency: clamped,
    })
  })

  client.on(SOCKET_EVENTS.USER_VOLUME_OFF, () => {
    if (userManager.setUserVolumeState(userId, true)) {
      clientManager.emitAll(SOCKET_EVENTS.USER_VOLUME_OFF, userId)
    }
  })

  client.on(SOCKET_EVENTS.USER_VOLUME_ON, () => {
    if (userManager.setUserVolumeState(userId, false)) {
      clientManager.emitAll(SOCKET_EVENTS.USER_VOLUME_ON, userId)
    }
  })

  client.on(SOCKET_EVENTS.USER_MIC_OFF, () => {
    if (userManager.setUserMicState(userId, true)) {
      clientManager.emitAll(SOCKET_EVENTS.USER_MIC_OFF, userId)
    }
  })

  client.on(SOCKET_EVENTS.USER_MIC_ON, () => {
    if (userManager.setUserMicState(userId, false)) {
      clientManager.emitAll(SOCKET_EVENTS.USER_MIC_ON, userId)
    }
  })

  client.on('disconnect', () => {
    userManager.remove(userId)
    clientManager.remove(userId)
    peerManager.remove(userId)

    const leftAt = Date.now()
    clientManager.emitAll(SOCKET_EVENTS.SYSTEM_MESSAGE, {
      messageId: `system_${userId}_${leftAt}`,
      fromId: 'system',
      from: 'system',
      content: `${userName} left`,
      t: leftAt,
    })

    clientManager.emitAll(SOCKET_EVENTS.USER_DISCONNECT, { id: userId })
    console.info(
      `disconnect => [userName: ${userName}, userId: ${userId}, roomId: ${currentRoom.id}]`,
    )

    if (clientManager.size === 0) {
      roomManager.deleteRoom(currentRoom.id)
    }
  })
}
