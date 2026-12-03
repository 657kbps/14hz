import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import {
  DEFAULT_SERVER_PORT,
  generateRoomId,
  parseServerAddress,
  validateUserName,
} from '@14hz/protocol'
import { getDesktopVersion } from '../../utils/tauri'
import style from './style.module.css'

import '@material/web/textfield/outlined-text-field.js'
import '@material/web/button/filled-tonal-button.js'

const Start = () => {
  const [version, setVersion] = useState('')
  const [error, setError] = useState(' ')

  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const serverAddressRef = useRef<(HTMLElement & { value: string }) | null>(null)
  const userNameRef = useRef<(HTMLElement & { value: string }) | null>(null)

  const roomId = useMemo(() => searchParams.get('rid'), [searchParams])
  const serverAddressInParams = useMemo(() => searchParams.get('sa'), [searchParams])
  const displayedError = error !== ' ' ? error : searchParams.get('error') || ' '

  const connectToServer = useCallback(() => {
    try {
      const rawAddress = serverAddressInParams || serverAddressRef.current?.value || ''
      const rawUserName = userNameRef.current?.value || ''

      if (rawAddress.trim().length === 0) {
        throw new Error('Server address must not be null')
      }

      const addressResult = parseServerAddress(rawAddress, DEFAULT_SERVER_PORT, location.protocol)
      if (!addressResult.valid) {
        throw new Error(addressResult.error)
      }

      const nameResult = validateUserName(rawUserName)
      if (!nameResult.valid) {
        throw new Error('User name must not be null')
      }

      const rid = roomId ?? generateRoomId()
      const params = new URLSearchParams({
        sa: addressResult.normalizedInput,
        n: nameResult.value,
        rid,
      })
      void navigate(`/room?${params.toString()}`, { replace: true })
    } catch (err) {
      setError((err as Error).message)
    }
  }, [navigate, roomId, serverAddressInParams])

  useEffect(() => {
    void getDesktopVersion().then((ver) => {
      if (ver) setVersion(`version: ${ver}`)
    })
  }, [])

  useEffect(() => {
    const handler = (ev: KeyboardEvent) => {
      if (ev.key === 'Enter') {
        connectToServer()
      }
    }
    document.addEventListener('keyup', handler)
    return () => {
      document.removeEventListener('keyup', handler)
    }
  }, [connectToServer])

  return (
    <div className={style.container}>
      {roomId !== null ? (
        <div className={style.roomHint}>
          You will join the room: <span>{roomId}</span>
        </div>
      ) : (
        <></>
      )}
      <div className={style.form}>
        {serverAddressInParams === null ? (
          <>
            <md-outlined-text-field
              ref={serverAddressRef}
              label="Server Address"
            ></md-outlined-text-field>
            <div style={{ minHeight: '12px' }} />
          </>
        ) : (
          <></>
        )}
        <md-outlined-text-field
          ref={userNameRef}
          label="User Name"
          maxlength="32"
        ></md-outlined-text-field>
        <div style={{ minHeight: '16px' }} />
        <md-filled-tonal-button onClick={connectToServer}>Connect</md-filled-tonal-button>
        <div style={{ minHeight: '16px' }} />
        <div className={style.error}>{displayedError}</div>
      </div>
      <div className={style.version}>{version}</div>
    </div>
  )
}

export default Start
