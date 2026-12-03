import type { RoomUserMap, ServerUser, UserState } from '@14hz/protocol'

export class UserRecord {
  readonly id: string
  readonly name: string
  readonly state: UserState

  constructor(id: string, name: string, state: UserState) {
    this.id = id
    this.name = name
    this.state = state
  }

  toJSON(): ServerUser {
    return {
      id: this.id,
      name: this.name,
      volumeOff: this.state.volumeOff,
      micOff: this.state.micOff,
      peerReady: this.state.peerReady,
    }
  }
}

export class UserManager {
  readonly users = new Map<string, UserRecord>()

  add(user: UserRecord): void {
    this.users.set(user.id, user)
  }

  get(id: string): UserRecord | undefined {
    return this.users.get(id)
  }

  remove(id: string): boolean {
    return this.users.delete(id)
  }

  setUserVolumeState(id: string, volumeOff: boolean): boolean {
    const user = this.users.get(id)
    if (!user) return false
    user.state.volumeOff = volumeOff
    return true
  }

  setUserMicState(id: string, micOff: boolean): boolean {
    const user = this.users.get(id)
    if (!user) return false
    user.state.micOff = micOff
    return true
  }

  setUserPeerReady(id: string, peerReady: boolean): boolean {
    const user = this.users.get(id)
    if (!user) return false
    user.state.peerReady = peerReady
    return true
  }

  toObject(): RoomUserMap {
    const obj: RoomUserMap = {}
    for (const [id, user] of this.users.entries()) {
      obj[id] = user.toJSON()
    }
    return obj
  }
}
