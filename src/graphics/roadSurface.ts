import { BufferAttribute, BufferGeometry, type Vector3, type Vector4 } from 'three'
import { angleDiff, clamp } from '../game/math'
import type { Track } from '../game/track'
import type { V } from './mesh'
import { portalLight, wetRoad } from './weather'

// Circuit fittings and their pools of light share one layout in track space.
export const roadLamps = [
  { color: 0xd8ebff, height: 8.3 },
  { color: 0xffce91, height: 9.34 },
  { color: 0xffbf80, height: 7.28 },
  { color: 0xffe4bc, height: 8.95 },
  { color: 0xffc580, height: 8.7 },
] as const
export const lampOffset = 1.32
export { lampStride, tunnelStride } from '../game/roadLighting'
export const pierStride = 21

// The road needs a pair of 2D offsets per vehicle. The player's lamps also
// illuminate the 3D scenery and snow from that model's actual mounting height.
export function mountCarLights(offsets: Vector4, front: V, rear: V, beam?: Vector3) {
  offsets.set(front[0], front[2], rear[0], rear[2])
  beam?.fromArray(front)
}

// A custom deck may split into two strips with the same longitudinal UVs.
// Subdivide steep hairpins across the width so tires meet the road on both sides.
export type RoadSlice = { s: number; left: number; right: number; detached?: boolean }
export function roadGeometry(
  track: Track,
  slices?: readonly RoadSlice[],
  across = track.course.id === 'aurora' ? 4 : 1
) {
  const count = track.count
  const width = track.half + 0.8
  const rows = slices?.length ?? count + 1
  const stride = across + 1
  const vertices = stride * rows
  const position = new BufferAttribute(new Float32Array(vertices * 3), 3)
  const normal = new BufferAttribute(new Float32Array(vertices * 3), 3)
  const uv = new BufferAttribute(new Float32Array(vertices * 2), 2)
  const surface = new BufferAttribute(new Float32Array(vertices * 4), 4)
  const indices: number[] = []
  let yaw = track.nodes[0].yaw
  for (let i = 0; i < rows; i++) {
    const slice = slices?.[i]
    const s = slice?.s ?? i * track.step
    const p = slice ? track.at(s) : track.nodes[i % count]
    const grade = Math.sin(p.pitch)
    // Low quality traces the lamps in the road's local axes. Unwrap the
    // heading before interpolation to avoid a flash where it crosses ±π.
    yaw += angleDiff(yaw, p.yaw)
    const wet = Number(wetRoad(track, s))
    const { cover } = portalLight(track, s, false)
    const bend = clamp(angleDiff(track.node(s - 18).yaw, track.node(s + 18).yaw) * 2.15, -1, 1)
    const left = slice?.left ?? -width
    const right = slice?.right ?? width
    // A full-width diagonal visibly kinks the painted lines on a twisting
    // section. Shorter diagonals follow the roll without adding road samples.
    for (let side = 0; side <= across; side++) {
      const j = i * stride + side
      const x = side === across ? right : left + ((right - left) * side) / across
      position.setXYZ(j, p.x + p.rx * x, p.y, p.z + p.rz * x)
      normal.setXYZ(j, -p.rz * grade, Math.cos(p.pitch), p.rx * grade)
      surface.setXYZW(j, wet, cover, bend, yaw)
      uv.setXY(j, x, s)
      if (i > 0 && side < across && !slice?.detached) {
        const prev = j - stride
        indices.push(prev, prev + 1, j + 1, prev, j + 1, j)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', position)
  geometry.setAttribute('normal', normal)
  geometry.setAttribute('surface', surface)
  geometry.setAttribute('uv', uv)
  geometry.setIndex(indices)
  return geometry
}

// Ground-plane displacement of a vertical metre, in vehicle coordinates.
// The shadow reaches farther downhill and meets a rising surface sooner.
export function projectCarShadow(
  target: Vector4,
  sun: Vector3,
  cos: number,
  sin: number,
  pitch: number,
  halfLength: number,
  height: number
) {
  const right = cos * sun.x + sin * sun.z
  const back = cos * sun.z - sin * sun.x
  // Uphill approaches at dawn can have a smaller relative elevation than
  // the sun over level ground. Bound only the near-parallel case.
  const rise = Math.max(0.031, sun.y + back * Math.tan(pitch))
  return target.set(-right / rise, -back / rise, halfLength, height)
}
