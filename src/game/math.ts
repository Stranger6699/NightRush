export const TAU = Math.PI * 2

export const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v))
export const mix = (a: number, b: number, k: number) => a + (b - a) * k
export const damp = (a: number, b: number, rate: number, dt: number) => mix(a, b, 1 - Math.exp(-rate * dt))
export const mod = (v: number, m: number) => ((v % m) + m) % m
export const wrap = (v: number, m: number) => mod(v + m * 0.5, m) - m * 0.5
export const angleDiff = (a: number, b: number) => wrap(b - a, TAU)
export const smooth = (edge0: number, edge1: number, v: number) => {
  const f = clamp((v - edge0) / (edge1 - edge0))
  return f * f * (3 - 2 * f)
}

export function randomSource(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function timeText(sec: number, ms = true) {
  if (!Number.isFinite(sec) || sec < 0) return ms ? '––:––.–––' : '––:––'
  const t = Math.round(sec * 1000)
  const m = Math.floor(t / 60000)
    .toString()
    .padStart(2, '0')
  const s = (Math.floor(t / 1000) % 60).toString().padStart(2, '0')
  return m + ':' + s + (ms ? '.' + (t % 1000).toString().padStart(3, '0') : '')
}
export const two = (n: number) => String(n).padStart(2, '0')
export const intText = (n: number) => Math.round(n).toLocaleString('en-US')
