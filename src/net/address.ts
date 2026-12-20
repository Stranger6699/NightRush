export type ServerEntry = { url: string; alias: string; pin: string }
const key = 'nightrush.servers.v1'
export const validPin = (pin: string) => /^[0-9A-F]{64}$/.test(pin)
export function lanHost(host: string) {
  return /^\d+\.\d+\.\d+\.\d+$/.test(host) && /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(host)
}

// Only the opt-in HTTP game page may use an unencrypted same-host socket.
export function normalizeAddress(raw: string, page?: Pick<Location, 'protocol' | 'host'>) {
  const value = raw.trim()
  if (!value || value.length > 320 || /[\s\\@?#%]/.test(value)) return ''
  const full = value.includes('://') ? value : 'wss://' + value
  if (!/^wss?:\/\/(?:\[[\da-f:]+\]|[\w.-]+)(?::\d{1,5})?(?:\/ws|\/)?$/i.test(full)) return ''
  try {
    const url = new URL(full)
    const h = url.hostname
    if (
      !h ||
      h === '0.0.0.0' ||
      h === '[::]' ||
      url.port === '0' ||
      h.includes('..') ||
      h.startsWith('.') ||
      h.endsWith('.') ||
      h.includes('_')
    )
      return ''
    if (
      url.protocol === 'ws:' &&
      !(
        page?.protocol === 'http:' &&
        url.host === page.host &&
        (lanHost(h) || h === '127.0.0.1' || h === 'localhost')
      )
    )
      return ''
    url.pathname = '/ws'
    return url.href
  } catch {
    return ''
  }
}

export function localServer(url: string) {
  const h = new URL(url).hostname
  return lanHost(h) || h === 'localhost' || h.startsWith('127.') || h === '[::1]' || h.endsWith('.local')
}

export function readInvitation(text: string) {
  const lines = text
    .trim()
    .split(/\r?\n/)
    .map(s => s.trim())
  const address = lines.find(s => /^wss?:\/\//i.test(s)) ?? ''
  const room =
    lines.map(s => s.match(/^(?:(?:房间[号码]|room(?: code)?)\s*[:：]?\s*)?(\d{6})$/i)?.[1]).find(Boolean) ?? ''
  const pin =
    lines
      .map(s => s.match(/(?:^|\s)([\da-f]{64}|(?:[\da-f]{2}:){31}[\da-f]{2})$/i)?.[1])
      .find(Boolean)
      ?.replaceAll(':', '')
      .toUpperCase() ?? ''
  return { address, room, pin }
}
export function loadServers(): ServerEntry[] {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (Array.isArray(rows))
      return rows
        .filter(
          row =>
            row &&
            typeof row.url === 'string' &&
            row.url &&
            normalizeAddress(row.url, location) === row.url &&
            typeof row.alias === 'string' &&
            row.alias.length <= 40 &&
            typeof row.pin === 'string' &&
            (!row.pin || validPin(row.pin))
        )
        .slice(0, 30)
  } catch {
    /* Storage can be unavailable in private sessions. */
  }
  return []
}
export function storeServers(entries: ServerEntry[]) {
  try {
    localStorage.setItem(key, JSON.stringify(entries))
    return true
  } catch {
    return false
  }
}
