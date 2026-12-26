import { randomSource } from '../game/math'
import type { Track } from '../game/track'
import { overpassFractions, place } from './trackside'

// Test the building in its own axes. A bounding circle needlessly rejects
// a shallow shop with a wide frontage, leaving a hole in the street wall.
function fits(t: Track, x: number, z: number, yaw: number, w: number, d: number) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const margin = (t.half + 2) ** 2
  const reach = (t.half + w + d + 6) ** 2
  for (const p of t.nodes) {
    const dx = p.x - x,
      dz = p.z - z
    if (dx * dx + dz * dz > reach) continue
    const across = Math.max(0, Math.abs(c * dx + s * dz) - w * 0.5 - 0.32)
    const along = -s * dx + c * dz
    const outside = Math.max(0, -along - d * 0.5, along - d * 0.5 - 3.4)
    if (across * across + outside * outside < margin) return false
  }
  return true
}

// Keep the plots independent of the order in which other street furniture is
// built. The last partial block of the closed circuit shares its first plot.
export function streetLot(t: Track, s: number, side: number, node: number) {
  const block = Math.floor(node / 14)
  if (block >= Math.round(t.count / 14)) return
  const rand = randomSource(3709 + node * 6517)
  const p = t.at(s)
  const depth = 12 + rand() * 11
  const elevated = overpassFractions.some(f => Math.abs(t.delta(s, t.length * f)) < 23)
  const business = (block * 3 + (side > 0 ? 4 : 0)) % 8
  // Recess a handful of shallow transit offices to leave a stopping bay
  // between their entrances and the fenced pedestrian strip.
  const apron = Math.abs(p.curvature) < 0.005 || (elevated && p.curvature * side < 0)
  const depot = business === 5 && depth < 18 && apron && !t.inTunnel(s)
  const front = elevated ? 9.94 : 6.55 + rand() * 2.88
  const setback = depot ? 12.13 : front
  const dist = t.half + depth * 0.5 + setback
  // Lots on the inside of a bend narrow towards the back of the building.
  const room = 14 * t.step * (1 - Math.max(0, p.curvature * side) * (dist + depth / 2))
  const width = Math.min(15 + rand() * 12, room - 3.6)
  if (width < 12) return
  const center = place(p, side * dist, -4)
  const yaw = p.yaw + side * Math.PI * 0.5
  if (!fits(t, center[0], center[2], yaw, width, depth)) return
  return {
    center,
    yaw,
    width,
    depth,
    height: rand() * 74 + 24,
    seed: Math.floor(rand() * 45326),
    business,
    depot,
    ad: -1 - ((block + (side > 0 ? 2 : 0)) % 4),
    elevated,
  }
}

// A second, staggered row faces the service lane. Use the shorter arc at
// the back of the building on inside corners and leave a path for deliveries.
export function serviceLot(t: Track, s: number, side: number, seed: number) {
  const at = s + 7 * t.step
  if (t.inTunnel(at)) return
  const p = t.at(at)
  const rand = randomSource(317 + seed)
  const depth = 7 + rand() * 4
  const dist = t.half + 39 + depth * 0.5
  const center = place(p, side * dist, -0.47)
  const yaw = p.yaw + side * Math.PI * 0.5
  const rear = side * (dist + depth / 2)
  const span = (sign: number) => {
    const line = t.at(at + sign * 7 * t.step, rear)
    return sign * ((line.x - center[0]) * p.rz - (line.z - center[2]) * p.rx)
  }
  const width = 2 * Math.min(span(-1), span(1), 17) - 3
  if (width < 7 || !fits(t, center[0], center[2], yaw, width, depth)) return
  return { center, yaw, width, depth, height: 10.5 + 3.45 * Math.floor(rand() * 6) }
}
