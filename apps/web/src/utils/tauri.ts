import { getVersion } from '@tauri-apps/api/app'
import { isTauri } from '@tauri-apps/api/core'

export function isDesktopApp(): boolean {
  try {
    return isTauri()
  } catch {
    return false
  }
}

export async function getDesktopVersion(): Promise<string | null> {
  if (!isDesktopApp()) return null
  try {
    return await getVersion()
  } catch {
    return null
  }
}
