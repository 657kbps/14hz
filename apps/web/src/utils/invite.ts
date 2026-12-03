import { isDesktopApp } from './tauri'

export function buildInviteUrl(roomId: string, serverAddress: string): string {
  const configuredBase = import.meta.env.VITE_PUBLIC_WEB_URL as string | undefined
  const baseUrl = isDesktopApp()
    ? configuredBase?.replace(/\/$/, '') || 'https://14hz.site'
    : location.origin

  const params = new URLSearchParams({
    rid: roomId,
    sa: serverAddress,
  })
  return `${baseUrl}/?${params.toString()}`
}
