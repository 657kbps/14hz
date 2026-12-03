export class PeerManager {
  private readonly peers = new Map<string, string | null>()

  add(clientId: string, roomId: string | null = null): void {
    const existing = this.peers.get(clientId)
    this.peers.set(clientId, roomId ?? existing ?? null)
  }

  bindRoom(clientId: string, roomId: string): void {
    if (this.peers.has(clientId)) {
      this.peers.set(clientId, roomId)
    }
  }

  remove(clientId: string): void {
    this.peers.delete(clientId)
  }

  exists(clientId: string, roomId?: string): boolean {
    if (!this.peers.has(clientId)) return false
    if (!roomId) return true
    const boundRoom = this.peers.get(clientId)
    return boundRoom === null || boundRoom === roomId
  }

  get size(): number {
    return this.peers.size
  }
}
