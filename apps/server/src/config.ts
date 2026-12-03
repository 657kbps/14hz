import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import {
  DEFAULT_PEER_KEY,
  DEFAULT_PEER_PATH,
  DEFAULT_SERVER_PORT,
  type IceServerConfig,
} from '@14hz/protocol'

export interface ServerConfig {
  port: number
  peerPort: number | null
  host: string
  corsOrigin: string | string[]
  https: boolean
  ssl: { key: Buffer; cert: Buffer } | null
  peerPath: string
  peerKey: string
  iceServers: IceServerConfig[]
}

const DEFAULT_ICE_SERVERS: IceServerConfig[] = [
  {
    urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'],
  },
]

function parsePort(value: string | undefined, fallback: number): number {
  if (!value) return fallback
  const parsed = Number.parseInt(value, 10)
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
    throw new Error(`Invalid port value: ${value}`)
  }
  return parsed
}

function parseIceServers(raw: string | undefined): IceServerConfig[] {
  if (!raw) return DEFAULT_ICE_SERVERS
  try {
    const parsed = JSON.parse(raw) as unknown
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as IceServerConfig[]
    }
  } catch {
    console.warn('Invalid ICE_SERVERS JSON, falling back to default STUN servers')
  }
  return DEFAULT_ICE_SERVERS
}

function parseCorsOrigin(raw: string | undefined): string | string[] {
  if (!raw || raw.trim() === '*') return '*'
  const items = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
  return items.length <= 1 ? (items[0] ?? '*') : items
}

export function loadServerConfig(argv: string[] = process.argv.slice(2)): ServerConfig {
  const { values } = parseArgs({
    args: argv,
    options: {
      port: { type: 'string', short: 'p' },
      'peer-port': { type: 'string' },
      host: { type: 'string' },
      https: { type: 'boolean', default: false },
      'ssl-key': { type: 'string' },
      'ssl-cert': { type: 'string' },
      'cors-origin': { type: 'string' },
    },
    strict: false,
  })

  const port = parsePort(
    (typeof values.port === 'string' ? values.port : undefined) ?? process.env.PORT,
    DEFAULT_SERVER_PORT,
  )

  const rawPeerPort =
    (typeof values['peer-port'] === 'string' ? values['peer-port'] : undefined) ??
    process.env.PEER_PORT
  const peerPort = rawPeerPort ? parsePort(rawPeerPort, port) : null

  const host =
    (typeof values.host === 'string' ? values.host : undefined) ?? process.env.HOST ?? '0.0.0.0'

  const https = Boolean(values.https) || process.env.HTTPS === 'true'
  const sslKeyPath =
    (typeof values['ssl-key'] === 'string' ? values['ssl-key'] : undefined) ?? process.env.SSL_KEY
  const sslCertPath =
    (typeof values['ssl-cert'] === 'string' ? values['ssl-cert'] : undefined) ??
    process.env.SSL_CERT

  let ssl: { key: Buffer; cert: Buffer } | null = null
  if (https) {
    if (!sslKeyPath || !sslCertPath) {
      throw new Error('HTTPS requires both --ssl-key / SSL_KEY and --ssl-cert / SSL_CERT')
    }
    ssl = {
      key: readFileSync(sslKeyPath),
      cert: readFileSync(sslCertPath),
    }
  }

  const corsOrigin = parseCorsOrigin(
    (typeof values['cors-origin'] === 'string' ? values['cors-origin'] : undefined) ??
      process.env.CORS_ORIGIN,
  )

  return {
    port,
    peerPort,
    host,
    corsOrigin,
    https,
    ssl,
    peerPath: DEFAULT_PEER_PATH,
    peerKey: process.env.PEER_KEY ?? DEFAULT_PEER_KEY,
    iceServers: parseIceServers(process.env.ICE_SERVERS),
  }
}
