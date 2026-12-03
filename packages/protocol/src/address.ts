import {
  DEFAULT_SERVER_PORT,
  MAX_ROOM_ID_LENGTH,
  MAX_USERNAME_LENGTH,
  MIN_ROOM_ID_LENGTH,
  ROOM_ID_ALPHABET,
  ROOM_ID_LENGTH,
} from './types'

export interface ParsedServerAddress {
  valid: true
  origin: string
  host: string
  port: number
  secure: boolean
  normalizedInput: string
}

export interface InvalidServerAddress {
  valid: false
  error: string
}

export type ServerAddressResult = ParsedServerAddress | InvalidServerAddress

const IPV4_REGEX =
  /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/
const DOMAIN_REGEX =
  /^(?=.{1,253}$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$/
const ROOM_ID_REGEX = /^[a-zA-Z0-9_-]+$/

function isPrivateOrLocalHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase()
  if (host === 'localhost' || host === '::1' || host === '127.0.0.1') {
    return true
  }
  if (host.startsWith('10.') || host.startsWith('192.168.')) {
    return true
  }
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) {
    return true
  }
  return false
}

function isValidHost(hostname: string): boolean {
  const bare = hostname.replace(/^\[|\]$/g, '')
  if (bare.toLowerCase() === 'localhost') return true
  if (IPV4_REGEX.test(bare)) return true
  if (bare.includes(':')) {
    // Let URL parser handle IPv6 validity; bare check ensures brackets/colons
    try {
      const url = new URL(`http://[${bare}]`)
      return url.hostname === `[${bare}]` || url.hostname.startsWith('[')
    } catch {
      return false
    }
  }
  return DOMAIN_REGEX.test(bare)
}

/**
 * Parses and normalizes user-supplied server addresses such as:
 * - "localhost" or "localhost:9000"
 * - "192.168.1.20" or "192.168.1.20:9000"
 * - "[::1]:9000"
 * - "rtc.14hz.site" or "https://rtc.14hz.site"
 */
export function parseServerAddress(
  rawInput: string,
  defaultPort: number = DEFAULT_SERVER_PORT,
  pageProtocol: string = 'http:',
): ServerAddressResult {
  const trimmed = rawInput.trim()
  if (!trimmed) {
    return { valid: false, error: 'Server address cannot be empty' }
  }

  const hasExplicitProtocol = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)
  let candidate = trimmed

  if (hasExplicitProtocol) {
    // Normalize ws:// -> http:// and wss:// -> https:// for URL parsing
    candidate = candidate.replace(/^ws(s?):\/\//i, 'http$1://')
  } else {
    // Handle bare IPv6 without brackets like "::1"
    if (
      trimmed.includes(':') &&
      !trimmed.includes(']') &&
      trimmed.indexOf(':') !== trimmed.lastIndexOf(':')
    ) {
      candidate = `[${trimmed}]`
    }
    const pageIsHttps = pageProtocol === 'https:'
    const tempUrl = (() => {
      try {
        return new URL(`http://${candidate}`)
      } catch {
        return null
      }
    })()

    const defaultHttps = pageIsHttps && tempUrl !== null && !isPrivateOrLocalHost(tempUrl.hostname)
    candidate = `${defaultHttps ? 'https' : 'http'}://${candidate}`
  }

  let parsed: URL
  try {
    parsed = new URL(candidate)
  } catch {
    return { valid: false, error: 'Invalid server address format' }
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, error: 'Unsupported protocol (use http:// or https://)' }
  }

  if (parsed.pathname !== '/' && parsed.pathname !== '') {
    return { valid: false, error: 'Server address should not include a path' }
  }

  if (!isValidHost(parsed.hostname)) {
    return { valid: false, error: 'Server address must be a valid IP, domain, or localhost' }
  }

  const secure = parsed.protocol === 'https:'
  const hasExplicitPort = parsed.port !== ''
  const port = hasExplicitPort
    ? Number.parseInt(parsed.port, 10)
    : hasExplicitProtocol
      ? secure
        ? 443
        : 80
      : defaultPort

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return { valid: false, error: 'Port must be between 1 and 65535' }
  }

  const isStandardPort = (secure && port === 443) || (!secure && port === 80)
  const hostWithPort = isStandardPort ? parsed.hostname : `${parsed.hostname}:${port}`
  const origin = `${parsed.protocol}//${hostWithPort}`

  return {
    valid: true,
    origin,
    host: parsed.hostname.replace(/^\[|\]$/g, ''),
    port,
    secure,
    normalizedInput: hasExplicitProtocol
      ? origin
      : hasExplicitPort
        ? `${parsed.hostname}:${port}`
        : parsed.hostname,
  }
}

export function validateUserName(
  raw: string,
): { valid: true; value: string } | { valid: false; error: string } {
  const trimmed = raw.trim()
  if (trimmed.length === 0) {
    return { valid: false, error: 'Display name cannot be empty' }
  }
  if (trimmed.length > MAX_USERNAME_LENGTH) {
    return { valid: false, error: `Display name must be at most ${MAX_USERNAME_LENGTH} characters` }
  }
  return { valid: true, value: trimmed }
}

export function validateRoomId(
  raw: string,
): { valid: true; value: string } | { valid: false; error: string } {
  const trimmed = raw.trim()
  if (trimmed.length < MIN_ROOM_ID_LENGTH || trimmed.length > MAX_ROOM_ID_LENGTH) {
    return {
      valid: false,
      error: `Room ID must be between ${MIN_ROOM_ID_LENGTH} and ${MAX_ROOM_ID_LENGTH} characters`,
    }
  }
  if (!ROOM_ID_REGEX.test(trimmed)) {
    return { valid: false, error: 'Room ID can only contain letters, numbers, "-" and "_"' }
  }
  return { valid: true, value: trimmed }
}

export function generateRoomId(length: number = ROOM_ID_LENGTH): string {
  const bytes = new Uint8Array(length)
  crypto.getRandomValues(bytes)
  let out = ''
  for (let i = 0; i < length; i++) {
    const byte = bytes[i] ?? 0
    out += ROOM_ID_ALPHABET[byte % ROOM_ID_ALPHABET.length]
  }
  return out
}
