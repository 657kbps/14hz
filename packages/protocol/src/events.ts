import type {
  ChatMessage,
  RoomUserMap,
  ServerInitPayload,
  UserConnectPayload,
  UserDisconnectPayload,
  UserLatencyPayload,
} from './types'

export const SOCKET_EVENTS = {
  INIT: 'init',
  USER_CONNECT: 'user_connect',
  USER_DISCONNECT: 'user_disconnect',
  USER_UPDATE_LATENCY: 'user_update_latency',
  USER_VOLUME_OFF: 'user_volume_off',
  USER_VOLUME_ON: 'user_volume_on',
  USER_MIC_OFF: 'user_mic_off',
  USER_MIC_ON: 'user_mic_on',
  USER_READY: 'user_ready',
  PEER_READY: 'peer_ready',
  MESSAGE: 'message',
  SYSTEM_MESSAGE: 'system_message',
  PING: 'ping',
  CHECK_PEER: 'check_peer',
} as const

export interface ServerToClientEvents {
  [SOCKET_EVENTS.INIT]: (payload: ServerInitPayload) => void
  [SOCKET_EVENTS.USER_CONNECT]: (payload: UserConnectPayload) => void
  [SOCKET_EVENTS.USER_DISCONNECT]: (payload: UserDisconnectPayload) => void
  [SOCKET_EVENTS.USER_UPDATE_LATENCY]: (payload: UserLatencyPayload) => void
  [SOCKET_EVENTS.USER_VOLUME_OFF]: (userId: string) => void
  [SOCKET_EVENTS.USER_VOLUME_ON]: (userId: string) => void
  [SOCKET_EVENTS.USER_MIC_OFF]: (userId: string) => void
  [SOCKET_EVENTS.USER_MIC_ON]: (userId: string) => void
  [SOCKET_EVENTS.PEER_READY]: (payload: { id: string }) => void
  [SOCKET_EVENTS.MESSAGE]: (message: ChatMessage) => void
  [SOCKET_EVENTS.SYSTEM_MESSAGE]: (message: ChatMessage) => void
}

export interface ClientToServerEvents {
  [SOCKET_EVENTS.USER_CONNECT]: (
    userName: string,
    roomId: string | null,
    callback?: (result: { ok: true } | { ok: false; error: string }) => void,
  ) => void
  [SOCKET_EVENTS.USER_READY]: (callback: (users: RoomUserMap) => void) => void
  [SOCKET_EVENTS.PEER_READY]: () => void
  [SOCKET_EVENTS.CHECK_PEER]: (id: string, callback: (exists: boolean) => void) => void
  [SOCKET_EVENTS.MESSAGE]: (content: string) => void
  [SOCKET_EVENTS.PING]: (callback: () => void) => void
  [SOCKET_EVENTS.USER_UPDATE_LATENCY]: (latency: number) => void
  [SOCKET_EVENTS.USER_VOLUME_OFF]: () => void
  [SOCKET_EVENTS.USER_VOLUME_ON]: () => void
  [SOCKET_EVENTS.USER_MIC_OFF]: () => void
  [SOCKET_EVENTS.USER_MIC_ON]: () => void
}
