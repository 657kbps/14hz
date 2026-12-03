import { describe, expect, it } from 'vite-plus/test'
import { generateRoomId, parseServerAddress, validateRoomId, validateUserName } from '../address'

describe('parseServerAddress', () => {
  it('parses localhost with default port', () => {
    const res = parseServerAddress('localhost')
    expect(res).toEqual({
      valid: true,
      origin: 'http://localhost:9000',
      host: 'localhost',
      port: 9000,
      secure: false,
      normalizedInput: 'localhost',
    })
  })

  it('parses explicit port on IPv4', () => {
    const res = parseServerAddress('192.168.1.42:8080')
    expect(res).toEqual({
      valid: true,
      origin: 'http://192.168.1.42:8080',
      host: '192.168.1.42',
      port: 8080,
      secure: false,
      normalizedInput: '192.168.1.42:8080',
    })
  })

  it('uses https for domain when page is https and no explicit protocol given', () => {
    const res = parseServerAddress('rtc.14hz.site', 9000, 'https:')
    expect(res).toEqual({
      valid: true,
      origin: 'https://rtc.14hz.site:9000',
      host: 'rtc.14hz.site',
      port: 9000,
      secure: true,
      normalizedInput: 'rtc.14hz.site',
    })
  })

  it('keeps http for localhost even when page protocol is tauri: or https:', () => {
    expect(parseServerAddress('localhost', 9000, 'https:')).toMatchObject({
      valid: true,
      origin: 'http://localhost:9000',
      secure: false,
    })
    expect(parseServerAddress('127.0.0.1', 9000, 'tauri:')).toMatchObject({
      valid: true,
      origin: 'http://127.0.0.1:9000',
      secure: false,
    })
  })

  it('respects explicit https URL without port (defaults to 443)', () => {
    const res = parseServerAddress('https://rtc.14hz.site')
    expect(res).toEqual({
      valid: true,
      origin: 'https://rtc.14hz.site',
      host: 'rtc.14hz.site',
      port: 443,
      secure: true,
      normalizedInput: 'https://rtc.14hz.site',
    })
  })

  it('rejects empty or invalid addresses', () => {
    expect(parseServerAddress('')).toMatchObject({ valid: false })
    expect(parseServerAddress('not a host!')).toMatchObject({ valid: false })
    expect(parseServerAddress('999.999.1.1')).toMatchObject({ valid: false })
  })
})

describe('validation helpers', () => {
  it('validates user names', () => {
    expect(validateUserName('  Alice  ')).toEqual({ valid: true, value: 'Alice' })
    expect(validateUserName('   ')).toMatchObject({ valid: false })
    expect(validateUserName('a'.repeat(33))).toMatchObject({ valid: false })
  })

  it('validates and generates room IDs', () => {
    const id = generateRoomId()
    expect(id).toHaveLength(6)
    expect(validateRoomId(id)).toEqual({ valid: true, value: id })
    expect(validateRoomId('ab')).toMatchObject({ valid: false })
    expect(validateRoomId('bad room!')).toMatchObject({ valid: false })
  })
})
