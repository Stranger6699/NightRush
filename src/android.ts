// The APK serves its bundled files from this private WebView origin.
export function isAndroidApp() {
  return typeof location !== 'undefined' && location.origin === 'https://appassets.androidplatform.net'
}

declare global {
  interface Window {
    nightAndroid?: {
      postMessage(data: string): void
      onmessage: ((event: MessageEvent<string>) => void) | null
    }
  }
}

// Session.snapshot serialises saves, so only one reply can be pending.
export function saveAndroidPhoto(data: string) {
  return new Promise<boolean>(resolve => {
    const bridge = window.nightAndroid
    if (!bridge || !data.startsWith('data:image/png;base64,')) return resolve(false)
    const finish = (saved: boolean) => {
      clearTimeout(timeout)
      bridge.onmessage = null
      resolve(saved)
    }
    const timeout = window.setTimeout(() => finish(false), 30000)
    bridge.onmessage = event => finish(event.data === 'saved')
    bridge.postMessage(data)
  })
}
