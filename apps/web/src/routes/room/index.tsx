import { useCallback, useEffect, useRef, type ChangeEvent, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router'
import { IconLink, IconLogout } from '../../components/icon'
import { useAudio } from '../../hooks/useAudio'
import { useMessages } from '../../hooks/useMessages'
import { useSocket } from '../../hooks/useSocket'
import { useUsers } from '../../hooks/useUsers'
import { buildInviteUrl } from '../../utils/invite'
import notify from '../../utils/notify'
import style from './style.module.css'

import '@material/web/button/filled-button.js'
import '@material/web/button/filled-tonal-button.js'
import '@material/web/iconbutton/filled-tonal-icon-button.js'
import '@material/web/iconbutton/filled-icon-button.js'
import '@material/web/iconbutton/icon-button.js'
import '@material/web/icon/icon.js'
import '@material/web/dialog/dialog.js'

const Room = () => {
  const { socket, connected, serverInfo } = useSocket()
  const { users, userId, roomId, peerConfig, updateUserVolume } = useUsers(socket)
  const [messages, sendMessage] = useMessages(socket)

  const {
    setVolume,
    toggleVolumeOff,
    toggleMicOff,
    volumeOff,
    micOff,
    audioBlocked,
    resumeBlockedAudio,
    connectedUsers,
    speakingUsers,
  } = useAudio({
    socket,
    userId,
    host: serverInfo?.host ?? null,
    peerConfig,
  })

  const textRef = useRef<HTMLInputElement>(null)
  const msgListRef = useRef<HTMLDivElement>(null)

  const navigate = useNavigate()

  const sendMsg = useCallback(() => {
    if (textRef.current === null) return
    if (textRef.current.value.length === 0) return
    const inputValue = textRef.current.value
    sendMessage(inputValue.replace(/\r\n/g, ''))
    textRef.current.value = ''
  }, [sendMessage])

  const onInputKeyUp = (ev: KeyboardEvent<HTMLInputElement>) => {
    if (ev.key === 'Enter') {
      sendMsg()
    }
  }

  const onChangeVolume = (id: string, ev: ChangeEvent<HTMLInputElement>) => {
    const volume = Number.parseInt(ev.target.value, 10)
    setVolume(id, volume)
    updateUserVolume(id, volume)
  }

  const copyInviteLink = () => {
    if (!roomId || !serverInfo) return
    const link = buildInviteUrl(roomId, serverInfo.normalizedInput)
    navigator.clipboard
      .writeText(link)
      .then(() => notify('Invite link copied, you can share it to friends now!', 5000))
      .catch(() => notify('failed to copy invite link'))
  }

  useEffect(() => {
    if (msgListRef.current !== null) {
      msgListRef.current.scrollTo({
        top: msgListRef.current.scrollHeight,
        behavior: 'smooth',
      })
    }
  }, [messages])

  useEffect(() => {
    if (audioBlocked) {
      notify('Click anywhere or unmute to enable audio playback', 4000)
    }
  }, [audioBlocked])

  return (
    <div className={style.container} onClick={audioBlocked ? resumeBlockedAudio : undefined}>
      {connected ? (
        <>
          <div className={style.leftPanel}>
            <div className={style.userList}>
              {users.map((user) => {
                const isSpeaking = speakingUsers.has(user.id)
                return (
                  <div key={user.id} className={style.user} data-active={isSpeaking}>
                    <div>
                      <div className={style.userName}>{user.name}</div>
                      {!connectedUsers.includes(user.id) && user.id !== userId ? (
                        <div className={style.audioConnectionState}>connecting...</div>
                      ) : (
                        <>
                          {user.latency === -1 ? (
                            <div>--</div>
                          ) : user.latency <= 80 ? (
                            <div className={style.latencyGreat}>{user.latency}ms</div>
                          ) : user.latency <= 160 ? (
                            <div className={style.latencyGood}>{user.latency}ms</div>
                          ) : (
                            <div className={style.latencyBad}>{user.latency}ms</div>
                          )}
                          {user.id !== userId ? (
                            <div className={style.userOptions}>
                              <div>volume: {user.volume}</div>
                              <input
                                type="range"
                                min={0}
                                max={100}
                                value={user.volume}
                                onChange={(ev) => onChangeVolume(user.id, ev)}
                              />
                            </div>
                          ) : null}
                        </>
                      )}
                    </div>
                    <div>
                      {user.volumeOff ? <md-icon>volume_off</md-icon> : null}
                      {user.micOff ? <md-icon>mic_off</md-icon> : null}
                    </div>
                  </div>
                )
              })}
            </div>
            <div className={style.actionPanel}>
              <div className={style.soundActions}>
                {volumeOff ? (
                  <md-filled-tonal-icon-button onClick={toggleVolumeOff}>
                    <md-icon>volume_off</md-icon>
                  </md-filled-tonal-icon-button>
                ) : (
                  <md-icon-button onClick={toggleVolumeOff}>
                    <md-icon>volume_up</md-icon>
                  </md-icon-button>
                )}
                {micOff ? (
                  <md-filled-tonal-icon-button onClick={toggleMicOff}>
                    <md-icon>mic_off</md-icon>
                  </md-filled-tonal-icon-button>
                ) : (
                  <md-icon-button onClick={toggleMicOff}>
                    <md-icon>mic</md-icon>
                  </md-icon-button>
                )}
              </div>
              <div style={{ minHeight: '16px' }} />
              <md-filled-button style={{ width: '100%' }} onClick={copyInviteLink}>
                <div>Invite link</div>
                <IconLink />
              </md-filled-button>
              <div style={{ minHeight: '16px' }} />
              <md-filled-tonal-button style={{ width: '100%' }} onClick={() => void navigate('/')}>
                <div>Disconnect</div>
                <IconLogout />
              </md-filled-tonal-button>
            </div>
          </div>
          <div className={style.rightPanel}>
            <div ref={msgListRef} className={style.messageList}>
              {messages.map((msg) => {
                if (msg.from === 'system') {
                  return (
                    <div key={msg.messageId} className={style.systemMessage}>
                      <span>{msg.content}</span>
                    </div>
                  )
                }
                return (
                  <div
                    key={msg.messageId}
                    className={style.message}
                    data-mine={msg.fromId === userId}
                  >
                    <div className={style.messageFrom}>{msg.from}</div>
                    <div className={style.messageContent}>{msg.content}</div>
                    <div className={style.messageTime}>
                      发送于 {new Date(msg.t).toLocaleString()}
                    </div>
                  </div>
                )
              })}
            </div>
            <div className={style.inputArea}>
              <input
                className={style.input}
                ref={textRef}
                placeholder="Enter to send"
                onKeyUp={onInputKeyUp}
                autoFocus
              />
              <md-filled-icon-button onClick={sendMsg}>
                <md-icon>send</md-icon>
              </md-filled-icon-button>
            </div>
          </div>
        </>
      ) : (
        <div>connecting...</div>
      )}
    </div>
  )
}

export default Room
