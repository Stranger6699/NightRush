import { invoke } from '@tauri-apps/api/core'
import { courses } from './game/catalog'
import { loadProfile, personalGhost, saveProfile, type LocalData } from './game/profile'

const key = 'nightrush.v1'
type Legacy = Record<string, string> | null

// The new WebView has its own origin. Import once, before Session reads it.
export async function importLegacy(storage?: LocalData, read = () => invoke<Legacy>('legacy_saves')) {
  let timeout: ReturnType<typeof setTimeout> | undefined
  try {
    const target = storage ?? localStorage
    if (target.getItem(key) !== null) return
    const saved = await Promise.race([
      read(),
      new Promise<null>(resolve => {
        timeout = setTimeout(() => resolve(null), 4000)
      }),
    ])
    if (!saved?.[key] || target.getItem(key) !== null) return
    const header = JSON.parse(saved[key])
    if (typeof header?.name !== 'string' || typeof header.xp !== 'number') return
    const source: LocalData = { getItem: id => saved[id] ?? null, setItem: () => {} }
    const profile = loadProfile(false, source)
    if (!saveProfile(profile, target)) return
    for (const i of courses.keys()) {
      const id = key + '.ghost.' + i
      const ghost = personalGhost(profile, i, source)
      if (ghost && target.getItem(id) === null) target.setItem(id, JSON.stringify(ghost))
    }
  } catch {
    // Missing or damaged legacy data and disabled storage must not block play.
  } finally {
    clearTimeout(timeout)
  }
}
