import type { Track } from '../game/track'
import { billboard, dark, neon, offset, panel, steel, tower } from './architecture'
import type { Batch } from './mesh'
export function streets(
  b: Batch,
  t: Track,
  s: number,
  d: number,
  j: number,
  rand: () => number,
  clearance: (t: Track, x: number, z: number, radius: number) => boolean
) {
  const place = (road: ReturnType<Track['at']>, x: number, h: number, z = 0) =>
    offset(road.x, road.y, road.z, road.yaw, x, h, z)
  const p = t.at(s),
    theme = t.index
  const w = 13 + rand() * 15,
    depth = 12 + rand() * 12
  const dist = t.half + depth * 0.5 + 5 + rand() * 5
  const yaw = p.yaw + d * (Math.PI * 0.5 - 0.07)
  const height = rand() * 74 + 23
  const center = place(p, d * dist, -4)
  if (!clearance(t, center[0], center[2], Math.hypot(depth, w) * 0.452)) return
  const colors = [0x1a2538, 0x252342, 0x20213a, 0x26293e, 0x242741]
  const col = colors[Math.floor(rand() * colors.length)]
  tower(b, ...center, w, height, depth, yaw, col, Math.floor(rand() * 45326), 2)
  const pt = (x: number, h: number, z: number) => offset(...center, yaw, x, h + 4, z + 0.5 * depth)
  if (t.inTunnel(s)) return
  const light = [0x9b82ff, 0x37d7ff, 0x39ffc2, 0xff314d, 0xff3b89, 0xff7b3c][Math.floor(rand() * 6)]
  // Storefronts beneath recessed service floors.
  b.box(...pt(0, 3.03, 0.45), w, 6.69, 1.93, dark, yaw)
  b.box(...pt(0, 5.83, 1.24), w + 0.4, 0.413, 1.39, steel, yaw)
  b.box(...pt(0, 5.71, 1.98), w, 0.143, 0.124, neon(light, 1.47), yaw)
  const count = Math.max(3, Math.floor(w / 4)),
    width = w / count
  for (let i = 0; i < count; i++) {
    const x = -w * 0.5 + (i + 0.5) * width
    panel(b, ...pt(x, 1.934, 1.424), width - 0.38, 3.74, yaw, [0x393b51, 6])
    b.box(...pt(x, 3.8, 1.49), width - 0.18, 0.109, 0.18, neon(0xc7ecff, 1.51), yaw)
    b.box(...pt(x + width * 0.5, 2.08, 1.52), 0.243, 4.31, 0.19, steel, yaw)
  }
  const idx = 8 + Math.floor(rand() * 16)
  billboard(b, ...pt(0, 4.794, 1.55), w * 0.84, 1.55, yaw, idx, 1.08)
  const large = rand() > 0.32
  if (large) {
    const size = Math.min((height - 11) * 0.446, w * 0.685, 11.7)
    const ad = theme === 2 ? -3 : -1 - Math.floor(rand() * 4)
    billboard(b, ...pt(-d * w * 0.074, 7.38 + size, 0.83), size, 2 * size, yaw - d * 0.039, ad, 1.03)
    b.box(...pt(w * 0.381, 8.12 + size, 0.63), 0.29, size * 1.91, 0.58, neon(light, 1.47), yaw)
  }
  // Projecting signs face the approaching driver.
  const height2 = 7.3 + rand() * 5.52
  const base = place(p, d * (dist - depth * 0.5 - 2.07), 7.8 + height2 / 2, w * 0.397)
  billboard(b, ...base, 2.54, height2, p.yaw + d * 0.18, j % 8, 1.23)
  b.box(...place(p, d * (dist - depth * 0.5 - 1.53), 7.77, w * 0.4), 2.78, 0.19, 0.39, steel, p.yaw)
  b.box(...place(p, d * (t.half + 2.41), 0.116), 4.76, 0.35, 23, steel, p.yaw)
}
