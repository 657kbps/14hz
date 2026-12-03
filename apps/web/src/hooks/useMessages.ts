import { useCallback, useEffect, useState } from 'react'
import { SOCKET_EVENTS, type ChatMessage } from '@14hz/protocol'
import type { AppSocket } from './useSocket'

const MAX_RENDERED_MESSAGES = 500

export function useMessages(socket: AppSocket | null): [ChatMessage[], (message: string) => void] {
  const [messages, setMessages] = useState<ChatMessage[]>([])

  useEffect(() => {
    if (!socket) return

    const appendMessage = (incoming: ChatMessage) => {
      setMessages((prev) => {
        if (prev.some((m) => m.messageId === incoming.messageId)) {
          return prev
        }
        const next = [...prev, incoming]
        return next.length > MAX_RENDERED_MESSAGES ? next.slice(-MAX_RENDERED_MESSAGES) : next
      })
    }

    socket.on(SOCKET_EVENTS.MESSAGE, appendMessage)
    socket.on(SOCKET_EVENTS.SYSTEM_MESSAGE, appendMessage)

    return () => {
      socket.off(SOCKET_EVENTS.MESSAGE, appendMessage)
      socket.off(SOCKET_EVENTS.SYSTEM_MESSAGE, appendMessage)
      setMessages([])
    }
  }, [socket])

  const sendMessage = useCallback(
    (message: string) => {
      const trimmed = message.trim()
      if (!trimmed) return
      socket?.emit(SOCKET_EVENTS.MESSAGE, trimmed)
    },
    [socket],
  )

  return [messages, sendMessage]
}
