import { invoke, isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { watchEffect } from 'vue'
import { t } from './i18n'
import { importLegacy } from './legacy'

export async function initDesktop() {
  if (!isTauri()) return
  const win = getCurrentWindow()
  watchEffect(() => {
    void win.setTitle(t('极夜狂飙 · NIGHTRUSH', 'NightRush')).catch(console.error)
  })
  const listeners = new Set<(enabled: boolean) => void>()

  async function toggleFullscreen() {
    const enabled = !(await win.isFullscreen())
    await win.setFullscreen(enabled)
    for (const listener of listeners) listener(enabled)
    return enabled
  }

  window.nightDesktop = {
    isFullscreen: () => win.isFullscreen(),
    toggleFullscreen,
    onFullscreenChange(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    quit: () => void win.close(),
    savePhoto: png => invoke<string | null>('save_photo', { png }),
  }
  window.addEventListener('keydown', e => {
    if (e.isComposing || (e.key !== 'F11' && !(e.altKey && e.key === 'Enter'))) return
    e.preventDefault()
    if (!e.repeat) void toggleFullscreen().catch(console.error)
  })
  window.addEventListener('contextmenu', e => e.preventDefault())
  await importLegacy()
}
