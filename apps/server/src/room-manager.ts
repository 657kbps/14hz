import { generateRoomId, validateRoomId } from '@14hz/protocol'
import { ClientManager } from './client-manager'
import { UserManager } from './user-manager'

export class Room {
  readonly id: string
  readonly userManager = new UserManager()
  readonly clientManager = new ClientManager()
  readonly createdAt = Date.now()

  constructor(id: string) {
    this.id = id
  }
}

export class RoomManager {
  readonly rooms = new Map<string, Room>()

  get size(): number {
    return this.rooms.size
  }

  createRoom(explicitId?: string | null): Room {
    let roomId = explicitId ?? null
    if (!roomId) {
      do {
        roomId = generateRoomId()
      } while (this.rooms.has(roomId))
    }

    const room = new Room(roomId)
    this.rooms.set(roomId, room)
    console.info(`create room => [roomId: ${roomId}]`)
    return room
  }

  getRoom(roomId?: string | null): Room {
    if (typeof roomId === 'string') {
      const checked = validateRoomId(roomId)
      if (checked.valid) {
        const existing = this.rooms.get(checked.value)
        if (existing) return existing
        return this.createRoom(checked.value)
      }
    }
    return this.createRoom()
  }

  deleteRoom(roomId: string): boolean {
    const deleted = this.rooms.delete(roomId)
    if (deleted) {
      console.info(`delete room => [roomId: ${roomId}]`)
    }
    return deleted
  }
}
