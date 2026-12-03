import { useCallback, useEffect, useState } from 'react'
import {
  SOCKET_EVENTS,
  type ClientUser,
  type PeerServerConfig,
  type ServerInitPayload,
  type UserConnectPayload,
  type UserDisconnectPayload,
  type UserLatencyPayload,
} from '@14hz/protocol'
import type { AppSocket } from './useSocket'

export interface UseUsersResult {
  users: ClientUser[]
  userId: string | null
  roomId: string | null
  peerConfig: PeerServerConfig | null
  updateUserVolume: (id: string, volume: number) => void
}

export function useUsers(socket: AppSocket | null): UseUsersResult {
  const [users, setUsers] = useState<ClientUser[]>([])
  const [userId, setUserId] = useState<string | null>(null)
  const [roomId, setRoomId] = useState<string | null>(null)
  const [peerConfig, setPeerConfig] = useState<PeerServerConfig | null>(null)

  useEffect(() => {
    if (!socket) return

    const onInit = (payload: ServerInitPayload) => {
      const list: ClientUser[] = Object.values(payload.users).map((user) => ({
        ...user,
        volume: 75,
        latency: -1,
      }))
      setUsers(list)
      setUserId(payload.id)
      setRoomId(payload.roomId)
      setPeerConfig(payload.peerConfig)
    }

    const onUserConnect = (payload: UserConnectPayload) => {
      setUsers((prev) => {
        if (prev.some((u) => u.id === payload.id)) return prev
        return [
          ...prev,
          {
            id: payload.id,
            name: payload.userName,
            volume: 75,
            latency: -1,
            volumeOff: payload.volumeOff,
            micOff: payload.micOff,
            peerReady: payload.peerReady,
          },
        ]
      })
    }

    const onUserDisconnect = ({ id }: UserDisconnectPayload) => {
      setUsers((prev) => prev.filter((u) => u.id !== id))
    }

    const onVolumeOff = (id: string) => {
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, volumeOff: true } : u)))
    }

    const onVolumeOn = (id: string) => {
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, volumeOff: false } : u)))
    }

    const onMicOff = (id: string) => {
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, micOff: true } : u)))
    }

    const onMicOn = (id: string) => {
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, micOff: false } : u)))
    }

    const onPeerReady = ({ id }: { id: string }) => {
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, peerReady: true } : u)))
    }

    const onLatency = ({ id, latency }: UserLatencyPayload) => {
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, latency } : u)))
    }

    socket.on(SOCKET_EVENTS.INIT, onInit)
    socket.on(SOCKET_EVENTS.USER_CONNECT, onUserConnect)
    socket.on(SOCKET_EVENTS.USER_DISCONNECT, onUserDisconnect)
    socket.on(SOCKET_EVENTS.USER_VOLUME_OFF, onVolumeOff)
    socket.on(SOCKET_EVENTS.USER_VOLUME_ON, onVolumeOn)
    socket.on(SOCKET_EVENTS.USER_MIC_OFF, onMicOff)
    socket.on(SOCKET_EVENTS.USER_MIC_ON, onMicOn)
    socket.on(SOCKET_EVENTS.PEER_READY, onPeerReady)
    socket.on(SOCKET_EVENTS.USER_UPDATE_LATENCY, onLatency)

    return () => {
      socket.off(SOCKET_EVENTS.INIT, onInit)
      socket.off(SOCKET_EVENTS.USER_CONNECT, onUserConnect)
      socket.off(SOCKET_EVENTS.USER_DISCONNECT, onUserDisconnect)
      socket.off(SOCKET_EVENTS.USER_VOLUME_OFF, onVolumeOff)
      socket.off(SOCKET_EVENTS.USER_VOLUME_ON, onVolumeOn)
      socket.off(SOCKET_EVENTS.USER_MIC_OFF, onMicOff)
      socket.off(SOCKET_EVENTS.USER_MIC_ON, onMicOn)
      socket.off(SOCKET_EVENTS.PEER_READY, onPeerReady)
      socket.off(SOCKET_EVENTS.USER_UPDATE_LATENCY, onLatency)
    }
  }, [socket])

  const updateUserVolume = useCallback((id: string, volume: number) => {
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, volume } : u)))
  }, [])

  return { users, userId, roomId, peerConfig, updateUserVolume }
}
