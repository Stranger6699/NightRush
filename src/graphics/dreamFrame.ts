import { BufferAttribute, Matrix3, type BufferGeometry, type Vector3 } from 'three'
import { dreamRescueSeconds, dreamRoll } from '../game/dream'
import { mod, smooth } from '../game/math'
import type { RoadPoint, Track } from '../game/track'

// The driver, cameras and tyre contacts share the road's moving frame.
// Rotate the city into that frame about the tangent, never about the car's
// sliding heading. On the last straight the upside-down city hangs on until
// the centre of the car crosses the stripe.
export function cityAngle(lap: number, s: number, reduced: boolean) {
  if (reduced || lap < 2) return 0
  const roll = dreamRoll(lap, s)
  if (lap === 3 && s >= 2510) return Math.PI - roll
  const lead = 0.105 * smooth(0, 450, s) * (1 - smooth(450, 650, s))
  return roll + lead
}

export function orientCity(frame: Matrix3, gravity: Vector3, p: RoadPoint, angle: number) {
  const length = Math.hypot(p.rx, p.rz)
  const x = p.rx / length,
    z = p.rz / length
  const c = Math.cos(angle),
    s = Math.sin(angle),
    k = c - 1
  frame.set(1 + x * x * k, x * s, x * z * k, -x * s, c, -z * s, x * z * k, z * s, 1 + z * z * k)
  gravity.set(-x * s, -c, -z * s)
}

export const fallProgress = (remaining: number) => (remaining > 0 ? 1 - remaining / dreamRescueSeconds : 0)

/** Static per-vertex coordinates for the two possible twists. A 12 m tile
 * needs just one coarse search. Project the exact vertex on the neighbouring
 * segments so both halves of a barrier or a broken edge agree at a seam. */
export function ribbonCoordinates(track: Track) {
  const tiles = new Map<number, number>()
  const { nodes, step, count } = track
  return (geometry: BufferGeometry) => {
    if (geometry.hasAttribute('aRibbon')) return
    const vertex = geometry.getAttribute('position')
    const basis = new BufferAttribute(new Float32Array(4 * vertex.count), 4)
    const turns = new BufferAttribute(new Float32Array(2 * vertex.count), 2)
    for (let i = 0; i < vertex.count; i++) {
      const x = vertex.getX(i),
        z = vertex.getZ(i)
      const cx = Math.round(x / 12),
        cz = Math.round(z / 12),
        key = cx + 4096 * cz
      let node = tiles.get(key)
      if (node === undefined) {
        let best = Infinity
        node = 0
        for (let j = 0; j < count; j += 4) {
          const p = nodes[j]
          const dist = (cx * 12 - p.x) ** 2 + (cz * 12 - p.z) ** 2
          if (dist < best) {
            best = dist
            node = j
          }
        }
        tiles.set(key, node)
      }
      const centre = nodes[node]
      let t = node + ((x - centre.x) * centre.rz - (z - centre.z) * centre.rx) / step
      // Invert Track.at, whose right vector varies across a segment. A
      // nearest-centreline projection can shift the outer rail by 10 cm
      // or more relative to the deck. Newton's method solves the signed
      // distance to the cross-section, including at the last/first seam.
      for (let j = 0; j < 3; j++) {
        const k = mod(Math.floor(t), count)
        const a = nodes[k],
          b = nodes[(k + 1) % count]
        const u = t - Math.floor(t)
        const vx = b.x - a.x,
          vz = b.z - a.z
        const drx = b.rx - a.rx,
          drz = b.rz - a.rz
        const rx = a.rx + u * drx,
          rz = a.rz + u * drz
        const dx = x - a.x - u * vx,
          dz = z - a.z - u * vz
        const derivative = vx * rz - vz * rx - dx * drz + dz * drx
        if (Math.abs(derivative) < 0.001) break
        t += (dx * rz - dz * rx) / derivative
      }
      const local = mod(t, count) * step
      const p = track.at(local)
      const offset = ((x - p.x) * p.rx + (z - p.z) * p.rz) / (p.rx ** 2 + p.rz ** 2)
      basis.setXYZW(i, p.rx, p.rz, local, offset)
      turns.setXY(i, dreamRoll(2, local), dreamRoll(3, local))
    }
    geometry.setAttribute('aRibbon', basis)
    geometry.setAttribute('aTurns', turns)
  }
}
