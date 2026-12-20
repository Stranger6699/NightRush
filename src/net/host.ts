import { Channel, invoke, isTauri } from '@tauri-apps/api/core'
import { isAndroidApp } from '../android'
import { lanHost, normalizeAddress, validPin } from './address'
import { HostedLobby, randomRoomCode } from './hostedLobby'
import { PROTOCOL, RULES } from './protocol'
import type { openNative } from './native'

declare global {
  interface Window {
    nightHost?: Window['nightRace']
  }
}

type Endpoint = { url: string; pin: string; discoverable: boolean }
type HostEvent =
  | ({ type: 'ready' } & Endpoint)
  | { type: 'open'; peer: string; host: string }
  | { type: 'message'; peer: string; data: string }
  | { type: 'close'; peer: string }
  | { type: 'failed' }

// The driver's own socket stays in memory. Only guests cross the native
// WSS bridge. Keep the lobby alive across menu, race and results screens.
export function openHost(
  name: string,
  ready: (endpoint: Endpoint) => void,
  callbacks: Parameters<typeof openNative>[2]
) {
  const id = crypto.randomUUID()
  const android = isAndroidApp() ? window.nightHost : undefined
  const code = randomRoomCode()
  const options = { id, code, protocol: PROTOCOL, rules: RULES }
  let closed = false
  let timer = 0
  const lobby = new HostedLobby(
    name,
    (peer, data) => {
      if (closed) return
      if (!peer) {
        // Dispatch after the current lobby operation, as with a real socket.
        queueMicrotask(() => {
          if (!closed) {
            if (data === null) failed()
            else callbacks.message(data)
          }
        })
      } else if (android) android.postMessage(JSON.stringify({ action: 'send', id, peer, data }))
      else void invoke('race_host_send', { id, peer, data }).catch(() => lobby.close(peer))
    },
    code
  )

  function close() {
    if (closed) return
    closed = true
    clearInterval(timer)
    window.removeEventListener('pagehide', close)
    if (android) {
      if (android.onmessage === onAndroid) android.onmessage = null
      android.postMessage(JSON.stringify({ id, action: 'stop' }))
    } else if (isTauri()) void invoke('race_host_stop', { id }).catch(() => {})
  }
  function failed() {
    if (closed) return
    close()
    callbacks.close('host')
  }
  function start({ url, pin, discoverable }: Endpoint) {
    if (closed || timer) return
    if (!url || normalizeAddress(url) !== url || !lanHost(new URL(url).hostname) || !validPin(pin)) return failed()
    ready({ url, pin, discoverable })
    lobby.open('', '')
    timer = window.setInterval(() => lobby.tick(), 8)
    callbacks.open()
  }
  function receive(event: HostEvent) {
    if (closed) return
    if (event.type === 'failed') return failed()
    if (event.type === 'ready') return start(event)
    if (!event.peer) return
    if (event.type === 'open') lobby.open(event.peer, event.host)
    else if (event.type === 'message') lobby.receive(event.peer, event.data)
    else if (event.type === 'close') lobby.close(event.peer)
  }
  function onAndroid({ data }: MessageEvent<string>) {
    if (data.startsWith(id + ':')) receive(JSON.parse(data.slice(id.length + 1)))
  }
  window.addEventListener('pagehide', close)
  if (android) {
    android.onmessage = onAndroid
    android.postMessage(JSON.stringify({ ...options, action: 'start' }))
  } else if (isTauri()) {
    void invoke<Endpoint>('race_host', { ...options, events: new Channel<HostEvent>(receive) })
      .then(endpoint => {
        if (closed) return invoke('race_host_stop', { id })
        start(endpoint)
      })
      .catch(failed)
  } else queueMicrotask(failed)
  return { close, send: (data: string) => lobby.receive('', data) }
}
