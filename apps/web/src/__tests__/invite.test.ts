import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { buildInviteUrl } from '../utils/invite'

describe('buildInviteUrl', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('builds a clean invite URL using location.origin in browser mode', () => {
    vi.stubGlobal('location', { origin: 'https://chat.14hz.site' })
    const url = buildInviteUrl('abc123', 'rtc.14hz.site:9000')
    expect(url).toBe('https://chat.14hz.site/?rid=abc123&sa=rtc.14hz.site%3A9000')
  })
})
