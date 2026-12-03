export const DEFAULT_SERVER_PORT = 9000
export const DEFAULT_PEER_PATH = '/14hz'
export const DEFAULT_PEER_KEY = '14hz'
export const MAX_USERNAME_LENGTH = 32
export const MAX_MESSAGE_LENGTH = 2000
export const MAX_ROOM_ID_LENGTH = 32
export const MIN_ROOM_ID_LENGTH = 4
export const ROOM_ID_LENGTH = 6
export const ROOM_ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'

export interface UserState {
  volumeOff: boolean
  micOff: boolean
  peerReady: boolean
}

export interface ServerUser {
  id: string
  name: string
  volumeOff: boolean
  micOff: boolean
  peerReady: boolean
}

export type RoomUserMap = Record<string, ServerUser>

export interface ClientUser extends ServerUser {
  volume: number
  latency: number
}

export interface ChatMessage {
  messageId: string
  fromId: string
  from: string
  content: string
  t: number
}

export interface IceServerConfig {
  urls: string | string[]
  username?: string
  credential?: string
}

export interface PeerServerConfig {
  port: number
  path: string
  key: string
  secure: boolean
  iceServers: IceServerConfig[]
}

export interface ServerInitPayload {
  id: string
  roomId: string
  users: RoomUserMap
  peerConfig: PeerServerConfig
}

export interface UserConnectPayload {
  id: string
  userName: string
  volumeOff: boolean
  micOff: boolean
  peerReady: boolean
}

export interface UserDisconnectPayload {
  id: string
}

export interface UserLatencyPayload {
  id: string
  latency: number
}
