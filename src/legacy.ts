import { invoke } from '@tauri-apps/api/core'
import { standardCourses } from './game/catalog'
import {
  ghostKey,
  legacyKey,
  profileKey,
  loadProfile,
  personalGhost,
  saveProfile,
  type LocalData,
} from './game/profile'

type Legacy = Record<string, string> | null
type Reader = (stable: boolean) => Promise<Legacy>

async function validSource(read: Reader, stable: boolean) {
  try {
    const saved = await read(stable)
    if (!saved?.[legacyKey]) return null
    const header = JSON.parse(saved[legacyKey])
    if (typeof header?.name === 'string' && Number.isFinite(header.xp)) return saved
  } catch {
    // An unreadable WebView profile must not hide a usable Electron save.
  }
  return null
}

// The new WebView has its own origin. Import once, before Session reads it.
export async function importLegacy(
  storage?: LocalData,
  read: Reader = stable => invoke<Legacy>('legacy_saves', { stable })
) {
  let timeout: ReturnType<typeof setTimeout> | undefined
  try {
    const target = storage ?? localStorage
    const occupied = () => target.getItem(profileKey) !== null || target.getItem(legacyKey) !== null
    if (occupied()) return
    // Both reads share the startup budget. Only a missing or invalid source
    // returns null. A timeout stops migration, including any pending fallback.
    const deadline = new Promise<undefined>(resolve => {
      timeout = setTimeout(() => resolve(undefined), 4000)
    })
    const stable = await Promise.race([validSource(read, true), deadline])
    const saved = stable === null && !occupied() ? await Promise.race([validSource(read, false), deadline]) : stable
    if (!saved || occupied()) return
    // Both V1.1 WebView2 and Electron use the pre-1.2 ghost keys.
    const source: LocalData = { getItem: id => saved[id] ?? null, setItem: () => {} }
    const profile = loadProfile(false, source)
    if (!saveProfile(profile, target)) return
    for (const i of standardCourses.keys()) {
      const id = ghostKey(i, true)
      const ghost = personalGhost(profile, i, source, true)
      try {
        if (ghost && target.getItem(id) === null) target.setItem(id, JSON.stringify(ghost))
      } catch {
        // A smaller ghost may still fit when this one exceeds the quota.
      }
    }
  } catch {
    // Missing or damaged legacy data and disabled storage must not block play.
  } finally {
    clearTimeout(timeout)
  }
}
