import { clamp, randomSource, smooth } from '../game/math'
import type { RiftRoute } from '../game/rift'
import type { Track } from '../game/track'

export type RiftTear = {
  stage: number
  s: number
  side: number
  seed: number
  span: number
  height: number
  lift: number
  turn: number
}

export type RiftWindow = RiftTear & { view: Track; vista: number }

function segment(route: RiftRoute, stage: number) {
  const track = route.trackAt(stage)
  const start = route.gates[stage - 1]?.targetS ?? 0
  const end = route.gates[stage]?.s ?? Math.ceil(start / track.length) * track.length
  return { track, start, end }
}

/** Fan the near end away from the rail. The sheet presents its broad face
 * to an approaching car, yet stays fixed in world space when the driver
 * passes it. Allow an overhang only above the roofline. */
export function vergePoint(track: Track, w: RiftTear, u: number, v: number) {
  const s = w.s + (u - 0.5) * 2 * w.span
  const h = w.lift + v * w.height
  const tunnel = track.inTunnel(s)
  const street = track.index === 0
  const setback = tunnel ? -0.72 : street ? 2.43 : Math.min(6.1, 1.28 + 0.24 * w.turn)
  const across = setback + w.turn * (0.5 - u)
  const edge = clamp(across, -0.24 - 1.63 * smooth(2.36, 4.7, h), tunnel ? 0.03 : street ? 5.57 : 18)
  const p = track.at(s, w.side * (track.half + edge))
  p.y += h
  return p
}

// Keep a quiet approach to each full-width opening. No placement or view
// selection here consumes simulation RNG, including on a two-track route.
export function riftWindows(route: RiftRoute, seed: number, pool = route.tracks) {
  const random = randomSource(seed ^ 0x3a0da91)
  const windows: RiftWindow[] = []
  for (let stage = 0; stage <= route.gates.length; stage++) {
    const { track, start, end } = segment(route, stage)
    const views = pool.filter(other => other !== track)
    let side = random() < 0.5 ? -1 : 1
    const recent: Track[] = []
    let s = start + 48 + random() * 16
    while (s < end - 68) {
      const tunnel = track.inTunnel(s)
      const tall = s - start < 70 || random() >= 0.27
      const span = (tunnel ? 10 : tall ? 16 : 11) + random() * (tunnel ? 4 : 7)
      // Nearby tears can both be in view on a straight or across a bend.
      const choices = views.filter(view => !recent.includes(view))
      const view = choices[Math.floor(random() * choices.length)]
      recent.push(view)
      if (recent.length >= Math.min(3, views.length)) recent.shift()
      windows.push({
        stage,
        s,
        side,
        span,
        view,
        vista: windows.length % 2,
        seed: random() * 178,
        height: tunnel ? 6.8 : (tall ? 14 : 8.2) + random() * 7.9,
        lift: tunnel ? 0.91 : 0.78 + random() * (tall ? 1.6 : 5.9),
        turn: (tunnel ? 3.3 : track.index === 0 ? 10.2 : span * 0.84) * (0.86 + 0.32 * random()),
      })
      const pair = s - start < 70 || random() < 0.32
      s += pair ? 31 + random() * 17 : 59 + random() * 34
      if (pair || random() < 0.82) side = -side
    }
  }
  return windows
}

// Hairline faults have their own distribution and never sample a landscape.
// Try the other side if a large window is already occupying this bank.
export function riftCracks(route: RiftRoute, seed: number, windows: RiftWindow[]) {
  const random = randomSource(seed ^ 0x31a4f035)
  const cracks: RiftTear[] = []
  for (let stage = 0; stage <= route.gates.length; stage++) {
    const { track, start, end } = segment(route, stage)
    const large = windows.filter(w => w.stage === stage)
    for (let s = start + 23 + random() * 8; s < end - 39; s += 18 + random() * 20) {
      let side = random() < 0.5 ? -1 : 1
      const busy = () => large.some(w => w.side === side && Math.abs(w.s - s) < 4 + w.span * 0.65)
      if (busy()) side *= -1
      if (busy()) continue
      const tunnel = track.inTunnel(s)
      const height = 2.28 + random() * (tunnel ? 2.2 : 5.1)
      cracks.push({
        stage,
        s,
        side,
        height,
        seed: random() * 178,
        span: height * (0.53 + random() * 0.52),
        lift: 1.13 + random() * (tunnel ? 2 : 8.8),
        turn: (tunnel ? 2 : 3.2) + random() * (tunnel ? 1 : 5.7),
      })
    }
  }
  return cracks
}
