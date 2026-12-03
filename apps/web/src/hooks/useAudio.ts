import { useCallback, useEffect, useRef, useState } from 'react'
import { Peer, type MediaConnection } from 'peerjs'
import { SOCKET_EVENTS, type PeerServerConfig, type UserDisconnectPayload } from '@14hz/protocol'
import {
  createAudioLevelMonitor,
  createSilentAudioStream,
  type AudioLevelMonitor,
} from '../utils/audio'
import notify from '../utils/notify'
import type { AppSocket } from './useSocket'

export interface UseAudioProps {
  socket: AppSocket | null
  userId: string | null
  host: string | null
  peerConfig: PeerServerConfig | null
}

export interface AudioDeviceOption {
  deviceId: string
  label: string
}

export interface UseAudioResult {
  setVolume: (userId: string, volume: number) => void
  toggleVolumeOff: () => void
  toggleMicOff: () => void
  volumeOff: boolean
  micOff: boolean
  micUnavailable: boolean
  audioBlocked: boolean
  resumeBlockedAudio: () => void
  connectedUsers: string[]
  speakingUsers: Set<string>
  localInputLevel: number
  audioDevices: AudioDeviceOption[]
  selectedDeviceId: string
  selectAudioDevice: (deviceId: string) => Promise<void>
}

function shouldInitiateCall(selfId: string, remoteId: string): boolean {
  return selfId.localeCompare(remoteId) < 0
}

export function useAudio({ socket, userId, host, peerConfig }: UseAudioProps): UseAudioResult {
  const [connectedUsers, setConnectedUsers] = useState<string[]>([])
  const [speakingUsers, setSpeakingUsers] = useState<Set<string>>(new Set())
  const [localInputLevel, setLocalInputLevel] = useState(0)
  const [volumeOff, setVolumeOff] = useState(false)
  const [micOff, setMicOff] = useState(false)
  const [micUnavailable, setMicUnavailable] = useState(false)
  const [audioBlocked, setAudioBlocked] = useState(false)
  const [audioDevices, setAudioDevices] = useState<AudioDeviceOption[]>([])
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('')

  const peerRef = useRef<Peer | null>(null)
  const localStreamRef = useRef<MediaStream | null>(null)
  const silentCleanupRef = useRef<(() => void) | null>(null)
  const callsRef = useRef(new Map<string, MediaConnection>())
  const audiosRef = useRef(new Map<string, HTMLAudioElement>())
  const monitorsRef = useRef(new Map<string, AudioLevelMonitor>())
  const localMonitorRef = useRef<AudioLevelMonitor | null>(null)
  const volumesRef = useRef(new Map<string, number>())
  const volumeOffRef = useRef(false)
  const micOffRef = useRef(false)

  const markSpeaking = useCallback((id: string, speaking: boolean) => {
    setSpeakingUsers((prev) => {
      const has = prev.has(id)
      if (has === speaking) return prev
      const next = new Set(prev)
      if (speaking) {
        next.add(id)
      } else {
        next.delete(id)
      }
      return next
    })
  }, [])

  const cleanupRemotePeer = useCallback(
    (remoteId: string) => {
      monitorsRef.current.get(remoteId)?.stop()
      monitorsRef.current.delete(remoteId)

      const audio = audiosRef.current.get(remoteId)
      if (audio) {
        audio.pause()
        audio.srcObject = null
        audio.remove()
        audiosRef.current.delete(remoteId)
      }

      const call = callsRef.current.get(remoteId)
      if (call) {
        callsRef.current.delete(remoteId)
        try {
          call.close()
        } catch {
          // Ignore already-closed MediaConnection
        }
      }

      setConnectedUsers((prev) => prev.filter((id) => id !== remoteId))
      markSpeaking(remoteId, false)
    },
    [markSpeaking],
  )

  const attachCallHandlers = useCallback(
    (call: MediaConnection, remoteId: string, outgoingStream: MediaStream) => {
      // Close duplicate call if replacing
      const previous = callsRef.current.get(remoteId)
      if (previous && previous !== call) {
        cleanupRemotePeer(remoteId)
      }
      callsRef.current.set(remoteId, call)

      if (!call.open) {
        call.answer(outgoingStream)
      }

      call.on('stream', (remoteStream) => {
        const existingAudio = audiosRef.current.get(remoteId)
        if (existingAudio) {
          existingAudio.srcObject = remoteStream
        } else {
          const audio = document.createElement('audio')
          audio.autoplay = true
          audio.srcObject = remoteStream
          const savedVolume = volumesRef.current.get(remoteId) ?? 75
          audio.volume = savedVolume / 100
          audio.muted = volumeOffRef.current
          audiosRef.current.set(remoteId, audio)

          void audio.play().catch(() => {
            setAudioBlocked(true)
          })
        }

        monitorsRef.current.get(remoteId)?.stop()
        const monitor = createAudioLevelMonitor(remoteStream, (_level, speaking) => {
          markSpeaking(remoteId, speaking)
        })
        monitorsRef.current.set(remoteId, monitor)

        setConnectedUsers((prev) => (prev.includes(remoteId) ? prev : [...prev, remoteId]))
      })

      call.on('close', () => {
        if (callsRef.current.get(remoteId) === call) {
          cleanupRemotePeer(remoteId)
        }
      })

      call.on('error', (err) => {
        console.error('WebRTC call error:', err)
        if (callsRef.current.get(remoteId) === call) {
          cleanupRemotePeer(remoteId)
        }
      })
    },
    [cleanupRemotePeer, markSpeaking],
  )

  const initiateCallIfNeeded = useCallback(
    (remoteId: string) => {
      const peer = peerRef.current
      const stream = localStreamRef.current
      if (!peer || !stream || !userId || !socket) return
      if (remoteId === userId) return
      if (!shouldInitiateCall(userId, remoteId)) return
      if (callsRef.current.has(remoteId) || audiosRef.current.has(remoteId)) return

      socket.emit(SOCKET_EVENTS.CHECK_PEER, remoteId, (exists) => {
        if (!exists || !peerRef.current || !localStreamRef.current) return
        if (callsRef.current.has(remoteId)) return
        const call = peerRef.current.call(remoteId, localStreamRef.current, {
          metadata: { id: userId },
        })
        attachCallHandlers(call, remoteId, localStreamRef.current)
      })
    },
    [attachCallHandlers, socket, userId],
  )

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return
    try {
      const devices = await navigator.mediaDevices.enumerateDevices()
      const inputs = devices
        .filter((d) => d.kind === 'audioinput')
        .map((d, index) => ({
          deviceId: d.deviceId,
          label: d.label || `Microphone ${index + 1}`,
        }))
      setAudioDevices(inputs)
    } catch {
      // Ignore device enumeration errors in restricted environments
    }
  }, [])

  const acquireLocalStream = useCallback(
    async (deviceId?: string) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        const silent = createSilentAudioStream()
        silentCleanupRef.current = silent.stop
        setMicUnavailable(true)
        setMicOff(true)
        micOffRef.current = true
        return silent.stream
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        })
        setMicUnavailable(false)
        await refreshDevices()
        const activeTrack = stream.getAudioTracks()[0]
        const activeDeviceId = activeTrack?.getSettings().deviceId
        if (activeDeviceId) {
          setSelectedDeviceId(activeDeviceId)
        }
        return stream
      } catch (err) {
        console.warn('Microphone unavailable, switching to listen-only mode:', err)
        notify('Microphone unavailable — joined in listen-only mode', 4500)
        const silent = createSilentAudioStream()
        silentCleanupRef.current = silent.stop
        setMicUnavailable(true)
        setMicOff(true)
        micOffRef.current = true
        return silent.stream
      }
    },
    [refreshDevices],
  )

  useEffect(() => {
    if (!socket || !userId || !host || !peerConfig) return

    let disposed = false
    let retryTimer: number | null = null

    const stopLocalResources = () => {
      localMonitorRef.current?.stop()
      localMonitorRef.current = null
      silentCleanupRef.current?.()
      silentCleanupRef.current = null
      localStreamRef.current?.getTracks().forEach((track) => track.stop())
      localStreamRef.current = null
    }

    const teardownPeer = () => {
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer)
        retryTimer = null
      }
      for (const id of Array.from(callsRef.current.keys())) {
        cleanupRemotePeer(id)
      }
      peerRef.current?.destroy()
      peerRef.current = null
    }

    const setupLocalMonitor = (stream: MediaStream, isSilent: boolean) => {
      localMonitorRef.current?.stop()
      if (isSilent) {
        setLocalInputLevel(0)
        markSpeaking(userId, false)
        return
      }
      localMonitorRef.current = createAudioLevelMonitor(stream, (level, speaking) => {
        if (micOffRef.current) {
          setLocalInputLevel(0)
          markSpeaking(userId, false)
          return
        }
        setLocalInputLevel(level)
        markSpeaking(userId, speaking)
      })
    }

    const connectPeer = async () => {
      if (disposed) return

      if (!localStreamRef.current) {
        const stream = await acquireLocalStream()
        if (disposed) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        localStreamRef.current = stream
        const isSilent = silentCleanupRef.current !== null
        setupLocalMonitor(stream, isSilent)
        if (isSilent) {
          socket.emit(SOCKET_EVENTS.USER_MIC_OFF)
        }
      }

      const peer = new Peer(userId, {
        host,
        port: peerConfig.port,
        path: peerConfig.path,
        key: peerConfig.key,
        secure: peerConfig.secure,
        config: {
          iceServers: peerConfig.iceServers,
        },
      })
      peerRef.current = peer

      peer.on('open', () => {
        if (disposed) return
        socket.emit(SOCKET_EVENTS.PEER_READY)
        socket.emit(SOCKET_EVENTS.USER_READY, (roomUsers) => {
          if (disposed) return
          for (const remote of Object.values(roomUsers)) {
            if (remote.id !== userId) {
              initiateCallIfNeeded(remote.id)
            }
          }
        })
      })

      peer.on('call', (call) => {
        if (disposed || !localStreamRef.current) return
        const remoteId = (call.metadata as { id?: string } | undefined)?.id ?? call.peer
        if (remoteId) {
          attachCallHandlers(call, remoteId, localStreamRef.current)
        }
      })

      peer.on('disconnected', () => {
        if (!disposed && peerRef.current && !peerRef.current.destroyed) {
          try {
            peerRef.current.reconnect()
          } catch {
            // Re-handled by error listener if needed
          }
        }
      })

      peer.on('error', (err) => {
        console.error('PeerJS error:', err.type, err)
        if (disposed) return
        if (err.type === 'peer-unavailable') return
        if (err.type === 'network' || err.type === 'server-error') {
          notify(`Voice connection issue (${err.type}), retrying...`, 3000)
        }
        if (retryTimer === null) {
          retryTimer = window.setTimeout(() => {
            retryTimer = null
            teardownPeer()
            void connectPeer()
          }, 1500)
        }
      })
    }

    const onRemotePeerReady = ({ id }: { id: string }) => {
      initiateCallIfNeeded(id)
    }

    const onRemoteUserDisconnect = ({ id }: UserDisconnectPayload) => {
      cleanupRemotePeer(id)
    }

    socket.on(SOCKET_EVENTS.PEER_READY, onRemotePeerReady)
    socket.on(SOCKET_EVENTS.USER_DISCONNECT, onRemoteUserDisconnect)

    void connectPeer()

    return () => {
      disposed = true
      socket.off(SOCKET_EVENTS.PEER_READY, onRemotePeerReady)
      socket.off(SOCKET_EVENTS.USER_DISCONNECT, onRemoteUserDisconnect)
      teardownPeer()
      stopLocalResources()
    }
  }, [
    acquireLocalStream,
    attachCallHandlers,
    cleanupRemotePeer,
    host,
    initiateCallIfNeeded,
    markSpeaking,
    peerConfig,
    socket,
    userId,
  ])

  const setVolume = useCallback((targetUserId: string, volume: number) => {
    volumesRef.current.set(targetUserId, volume)
    const audio = audiosRef.current.get(targetUserId)
    if (audio) {
      audio.volume = Math.max(0, Math.min(1, volume / 100))
    }
  }, [])

  const toggleVolumeOff = useCallback(() => {
    if (!socket || !userId) return
    setVolumeOff((prev) => {
      const next = !prev
      volumeOffRef.current = next
      audiosRef.current.forEach((audio) => {
        audio.muted = next
      })
      socket.emit(next ? SOCKET_EVENTS.USER_VOLUME_OFF : SOCKET_EVENTS.USER_VOLUME_ON)
      return next
    })
  }, [socket, userId])

  const toggleMicOff = useCallback(() => {
    if (!socket || !userId || micUnavailable || !localStreamRef.current) return
    setMicOff((prev) => {
      const next = !prev
      micOffRef.current = next
      localStreamRef.current?.getAudioTracks().forEach((track) => {
        track.enabled = !next
      })
      if (next) {
        setLocalInputLevel(0)
        markSpeaking(userId, false)
      }
      socket.emit(next ? SOCKET_EVENTS.USER_MIC_OFF : SOCKET_EVENTS.USER_MIC_ON)
      return next
    })
  }, [markSpeaking, micUnavailable, socket, userId])

  const selectAudioDevice = useCallback(
    async (deviceId: string) => {
      if (!navigator.mediaDevices?.getUserMedia) return
      try {
        const nextStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            deviceId: { exact: deviceId },
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        })

        const newTrack = nextStream.getAudioTracks()[0]
        if (!newTrack) return
        newTrack.enabled = !micOffRef.current

        // Hot-swap audio track on every active RTCPeerConnection without dropping the call
        for (const call of callsRef.current.values()) {
          const sender = call.peerConnection?.getSenders().find((s) => s.track?.kind === 'audio')
          if (sender) {
            await sender.replaceTrack(newTrack)
          }
        }

        silentCleanupRef.current?.()
        silentCleanupRef.current = null
        localStreamRef.current?.getTracks().forEach((t) => t.stop())
        localStreamRef.current = nextStream
        setMicUnavailable(false)
        setSelectedDeviceId(deviceId)

        localMonitorRef.current?.stop()
        if (userId) {
          localMonitorRef.current = createAudioLevelMonitor(nextStream, (level, speaking) => {
            if (micOffRef.current) {
              setLocalInputLevel(0)
              markSpeaking(userId, false)
              return
            }
            setLocalInputLevel(level)
            markSpeaking(userId, speaking)
          })
        }

        notify('Switched microphone input', 3000)
      } catch (err) {
        console.error('Failed to switch audio device:', err)
        notify('Could not switch microphone device', 3000)
      }
    },
    [markSpeaking, userId],
  )

  const resumeBlockedAudio = useCallback(() => {
    let anyFailed = false
    audiosRef.current.forEach((audio) => {
      void audio.play().catch(() => {
        anyFailed = true
      })
    })
    if (!anyFailed) {
      setAudioBlocked(false)
    }
  }, [])

  return {
    setVolume,
    toggleVolumeOff,
    toggleMicOff,
    volumeOff,
    micOff,
    micUnavailable,
    audioBlocked,
    resumeBlockedAudio,
    connectedUsers,
    speakingUsers,
    localInputLevel,
    audioDevices,
    selectedDeviceId,
    selectAudioDevice,
  }
}
