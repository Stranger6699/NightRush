import { invoke, isTauri } from '@tauri-apps/api/core'
import { isAndroidApp } from '../android'
import { lanHost, normalizeAddress } from './address'
import { parseAnnouncement, PROTOCOL, RULES } from './protocol'

declare global {
  interface Window {
    nightLan?: Window['nightRace']
  }
}

const utf8 = new TextEncoder()
const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('')
type Match = { url: string; pin: string; compatible: boolean }

// Only use a temporary pin for this lookup, bound to its random ID, port and
// shared room code. The native TLS client still validates the leaf and IP.
async function matches(packets: unknown, id: string, code: string) {
  const found = new Map<string, Match>()
  if (!Array.isArray(packets)) return []
  const key = await crypto.subtle.importKey('raw', utf8.encode(code), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'verify',
  ])
  for (const packet of packets.slice(0, 32)) {
    const host = packet?.host
    if (typeof host !== 'string' || host.length > 15 || !lanHost(host)) continue
    const info = parseAnnouncement(packet.data)
    if (!info) continue
    const url = normalizeAddress(host + ':' + info.port)
    if (!url || new URL(url).hostname !== host || found.has(info.pin)) continue
    const proof = Uint8Array.from(info.proof.match(/../g)!, pair => parseInt(pair, 16))
    const message = utf8.encode(`NightRush/1 room ${id} ${info.port} ${info.pin}`)
    if (!(await crypto.subtle.verify('HMAC', key, proof, message))) continue
    found.set(info.pin, { url, pin: info.pin, compatible: info.protocol === PROTOCOL && info.rules === RULES })
  }
  return [...found.values()]
}

export async function discoverLan(code: string, signal: AbortSignal) {
  if (!/^\d{6}$/.test(code)) return []
  const id = crypto.randomUUID()
  const tag = hex(await crypto.subtle.digest('SHA-256', utf8.encode(`NightRush/1 find ${id} ${code}`)))
  if (signal.aborted) return []
  if (isTauri()) return matches(await invoke('race_discover', { id, tag }), id, code)
  if (!isAndroidApp() || !window.nightLan) throw new Error('LAN unavailable')
  const bridge = window.nightLan
  const raw = await new Promise<string>((resolve, reject) => {
    function finish(data?: string) {
      clearTimeout(timer)
      signal.removeEventListener('abort', cancel)
      if (bridge.onmessage === receive) bridge.onmessage = null
      if (data) resolve(data)
      else reject(new Error('LAN unavailable'))
    }
    function cancel() {
      finish()
      bridge.postMessage(JSON.stringify({ id, action: 'cancel' }))
    }
    function receive({ data }: MessageEvent<string>) {
      if (data.startsWith(id + ':')) finish(data.slice(id.length + 1))
    }
    const timer = window.setTimeout(cancel, 4000)
    signal.addEventListener('abort', cancel)
    bridge.onmessage = receive
    bridge.postMessage(JSON.stringify({ id, tag, action: 'discover' }))
  })
  return matches(JSON.parse(raw), id, code)
}
