import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { io, type Socket } from 'socket.io-client'
import {
  DEFAULT_SERVER_PORT,
  parseServerAddress,
  SOCKET_EVENTS,
  type ClientToServerEvents,
  type ParsedServerAddress,
  type ServerToClientEvents,
} from '@14hz/protocol'

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>

export interface UseSocketResult {
  socket: AppSocket | null
  connected: boolean
  serverInfo: ParsedServerAddress | null
}

export function useSocket(): UseSocketResult {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const [guestSuffix] = useState(() => Math.random().toString(36).slice(2, 6))
  const [connected, setConnected] = useState(false)

  const rawAddress = searchParams.get('sa') ?? ''
  const rawUserName = searchParams.get('n') ?? ''
  const roomId = searchParams.get('rid')

  const parsedAddress = useMemo(() => {
    const result = parseServerAddress(rawAddress, DEFAULT_SERVER_PORT, location.protocol)
    return result.valid ? result : null
  }, [rawAddress])

  const userName = useMemo(() => {
    const trimmed = rawUserName.trim()
    return trimmed || `Listener_${guestSuffix}`
  }, [guestSuffix, rawUserName])

  const socket = useMemo<AppSocket | null>(() => {
    if (!parsedAddress) return null
    return io(parsedAddress.origin, {
      autoConnect: false,
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 2,
      timeout: 10_000,
    })
  }, [parsedAddress])

  useEffect(() => {
    if (!parsedAddress || !socket) {
      void navigate('/?error=Invalid+or+missing+server+address', { replace: true })
      return
    }

    let disposed = false

    const timeoutTimer = window.setTimeout(() => {
      if (!disposed && !socket.connected) {
        socket.disconnect()
        void navigate(
          `/?${new URLSearchParams({
            error: `Connection timed out (${parsedAddress.origin})`,
            ...(rawAddress ? { sa: rawAddress } : {}),
            ...(roomId ? { rid: roomId } : {}),
          }).toString()}`,
          { replace: true },
        )
      }
    }, 10_000)

    const pingInterval = window.setInterval(() => {
      if (!socket.connected) return
      const start = performance.now()
      socket.emit(SOCKET_EVENTS.PING, () => {
        const rtt = Math.max(0, Math.round(performance.now() - start))
        socket.emit(SOCKET_EVENTS.USER_UPDATE_LATENCY, rtt)
      })
    }, 2_000)

    const onConnect = () => {
      if (disposed) return
      window.clearTimeout(timeoutTimer)
      setConnected(true)
      socket.emit(SOCKET_EVENTS.USER_CONNECT, userName, roomId, (ack) => {
        if (!disposed && ack && !ack.ok) {
          socket.disconnect()
          void navigate(`/?error=${encodeURIComponent(ack.error)}`, { replace: true })
        }
      })
    }

    const onConnectError = (err: Error) => {
      if (disposed) return
      if (!socket.active) {
        window.clearTimeout(timeoutTimer)
        void navigate(
          `/?${new URLSearchParams({
            error: `Unable to reach server: ${err.message}`,
            ...(rawAddress ? { sa: rawAddress } : {}),
            ...(roomId ? { rid: roomId } : {}),
          }).toString()}`,
          { replace: true },
        )
      }
    }

    const onDisconnect = (reason: string) => {
      if (disposed) return
      setConnected(false)
      if (reason !== 'io client disconnect') {
        void navigate(
          `/?${new URLSearchParams({
            error: `Disconnected from server (${reason})`,
            ...(rawAddress ? { sa: rawAddress } : {}),
            ...(roomId ? { rid: roomId } : {}),
          }).toString()}`,
          { replace: true },
        )
      }
    }

    socket.on('connect', onConnect)
    socket.on('connect_error', onConnectError)
    socket.on('disconnect', onDisconnect)

    // Defer connect slightly so sibling hooks (useUsers, useMessages) register INIT listeners first
    queueMicrotask(() => {
      if (!disposed) {
        socket.connect()
      }
    })

    return () => {
      disposed = true
      window.clearTimeout(timeoutTimer)
      window.clearInterval(pingInterval)
      socket.off('connect', onConnect)
      socket.off('connect_error', onConnectError)
      socket.off('disconnect', onDisconnect)
      socket.disconnect()
    }
  }, [parsedAddress, rawAddress, roomId, socket, userName, navigate])

  return {
    socket,
    connected,
    serverInfo: parsedAddress,
  }
}
