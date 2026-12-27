import { isAndroidApp } from './android'

// Only our own mobile wrapper owns fullscreen. An ordinary embedded game
// must never request fullscreen or change the title of its embedding page.
export function displayDocument() {
  const frame = window.frameElement
  return frame?.hasAttribute('data-night-landscape') ? frame.ownerDocument : document
}

function mobileBrowser() {
  // A small desktop window or a Windows touchscreen is still a PC.
  const nav = navigator as Navigator & { userAgentData?: { mobile: boolean } }
  return (
    nav.userAgentData?.mobile ||
    /Android|iPhone|iPod|iPad/i.test(nav.userAgent) ||
    (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1)
  )
}

async function lockLandscape() {
  const orientation = screen.orientation as ScreenOrientation & { lock?: (mode: 'landscape') => Promise<void> }
  try {
    await orientation?.lock?.('landscape')
  } catch {
    // The landscape viewport also works with rotation locked or fullscreen denied.
  }
}

// Rotate the whole browsing context so CSS, WebGL, multi-touch coordinates
// and elementFromPoint all see the same landscape viewport. Never reload the
// race, network connection or microphone when the device turns.
export function mountMobileViewport() {
  if (isAndroidApp() || window.frameElement?.hasAttribute('data-night-landscape') || !mobileBrowser()) return false
  const area = document.getElementById('app')!
  Object.assign(area.style, {
    position: 'fixed',
    inset:
      'env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)',
    overflow: 'hidden',
  })
  const frame = document.createElement('iframe')
  frame.dataset.nightLandscape = ''
  frame.title = document.title
  frame.allow = "microphone 'self'; fullscreen 'self'; gamepad 'self'; autoplay 'self'"
  Object.assign(frame.style, { position: 'absolute', left: '50%', top: '50%', border: 'none' })
  const fit = () => {
    const w = area.clientWidth
    const h = area.clientHeight
    if (!w || !h) return
    const width = Math.max(w, h)
    const height = Math.min(w, h, Math.floor(width / 1.09))
    const scale = Math.min(1, width / 568, height / 320)
    frame.width = String(Math.round(width / scale))
    frame.height = String(Math.round(height / scale))
    frame.style.transform = 'translate(-50%, -50%) rotate(' + (h > w ? 90 : 0) + 'deg) scale(' + scale + ')'
  }
  fit()
  frame.src = location.href
  area.append(frame)
  new ResizeObserver(fit).observe(area)
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) void lockLandscape()
  })
  void lockLandscape()
  return true
}
