import type { ClientToServerEvents, ServerToClientEvents } from '@14hz/protocol'
import type { Socket } from 'socket.io'

export type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents>

export class ClientManager {
  readonly clients = new Map<string, TypedSocket>()

  get size(): number {
    return this.clients.size
  }

  add(id: string, client: TypedSocket): void {
    this.clients.set(id, client)
  }

  remove(id: string): boolean {
    return this.clients.delete(id)
  }

  emitAll<E extends keyof ServerToClientEvents>(
    eventName: E,
    ...args: Parameters<ServerToClientEvents[E]>
  ): void {
    for (const client of this.clients.values()) {
      client.emit(eventName, ...args)
    }
  }

  emitExcept<E extends keyof ServerToClientEvents>(
    excludeId: string,
    eventName: E,
    ...args: Parameters<ServerToClientEvents[E]>
  ): void {
    for (const [id, client] of this.clients.entries()) {
      if (id !== excludeId) {
        client.emit(eventName, ...args)
      }
    }
  }

  disconnectAll(): void {
    for (const client of this.clients.values()) {
      client.disconnect(true)
    }
    this.clients.clear()
  }
}
