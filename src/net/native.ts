import { Channel, invoke, isTauri } from '@tauri-apps/api/core'
import { isAndroidApp } from '../android'

declare global {
  interface Window {
    nightRace?: {
      postMessage(data: string): void
      onmessage: ((event: MessageEvent<string>) => void) | null
    }
  }
}

type Callbacks = {
  open(): void
  message(data: string): void
  close(reason: string): void
}

export function nativeAvailable() {
  return typeof window !== 'undefined' && (isTauri() || isAndroidApp())
}

// Native builds never fall back to a WebView socket. A pin challenge ends
// the connection before the upgrade. Confirmation starts a fresh handshake.
export function openNative(url: string, pin: string, callbacks: Callbacks) {
  const id = crypto.randomUUID()
  const android = isAndroidApp() ? window.nightRace : undefined
  let closed = false

  function finish(reason?: string) {
    if (closed) return
    closed = true
    window.removeEventListener('pagehide', close)
    if (android?.onmessage === onAndroid) android.onmessage = null
    if (reason) callbacks.close(reason)
  }
  function receive(value: string) {
    if (closed) return
    if (value === 'open') callbacks.open()
    else if (value.startsWith('message:')) callbacks.message(value.slice(8))
    else finish(value || 'failed')
  }
  function onAndroid({ data }: MessageEvent<string>) {
    if (data.startsWith(id + ':')) receive(data.slice(id.length + 1))
  }
  function failed() {
    finish('failed')
  }
  function close() {
    if (closed) return
    finish()
    if (android) android.postMessage(JSON.stringify({ id, action: 'close' }))
    else void invoke('race_close', { id }).catch(failed)
  }
  function send(data: string) {
    if (closed) return
    if (android) android.postMessage(JSON.stringify({ id, action: 'send', data }))
    else void invoke('race_send', { id, data }).catch(failed)
  }

  window.addEventListener('pagehide', close)
  if (android) {
    android.onmessage = onAndroid
    android.postMessage(JSON.stringify({ id, action: 'open', url, pin }))
  } else if (isTauri()) {
    void invoke('race_open', { id, url, pin, events: new Channel<string>(receive) }).catch(failed)
  } else queueMicrotask(failed)

  return { send, close }
}
