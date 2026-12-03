import { describe, expect, it } from 'vite-plus/test'
import { PeerManager } from '../peer-manager'
import { RoomManager } from '../room-manager'
import { UserManager, UserRecord } from '../user-manager'

describe('UserManager', () => {
  it('safely ignores missing IDs instead of throwing', () => {
    const manager = new UserManager()
    expect(manager.remove('missing')).toBe(false)
    expect(manager.setUserMicState('missing', true)).toBe(false)
    expect(manager.setUserVolumeState('missing', true)).toBe(false)
    expect(manager.setUserPeerReady('missing', true)).toBe(false)
  })

  it('tracks and serializes user state', () => {
    const manager = new UserManager()
    manager.add(
      new UserRecord('u1', 'Alice', { volumeOff: false, micOff: false, peerReady: false }),
    )
    manager.setUserMicState('u1', true)
    manager.setUserPeerReady('u1', true)

    expect(manager.toObject()).toEqual({
      u1: {
        id: 'u1',
        name: 'Alice',
        volumeOff: false,
        micOff: true,
        peerReady: true,
      },
    })
  })
})

describe('RoomManager', () => {
  it('reuses valid room IDs and generates new ones for invalid IDs', () => {
    const manager = new RoomManager()
    const roomA = manager.getRoom('room-123')
    const roomB = manager.getRoom('room-123')
    expect(roomA).toBe(roomB)

    const generated = manager.getRoom('bad')
    expect(generated.id).toHaveLength(6)
    expect(generated).not.toBe(roomA)
  })
})

describe('PeerManager', () => {
  it('scopes peer checks by room when bound', () => {
    const peers = new PeerManager()
    peers.add('p1', 'room-a')
    expect(peers.exists('p1', 'room-a')).toBe(true)
    expect(peers.exists('p1', 'room-b')).toBe(false)
    peers.remove('p1')
    expect(peers.exists('p1')).toBe(false)
  })
})
