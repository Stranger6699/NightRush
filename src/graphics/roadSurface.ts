import { BufferAttribute, BufferGeometry, type Vector3, type Vector4 } from 'three'
import { angleDiff, clamp } from '../game/math'
import type { Track } from '../game/track'
import { portalLight, wetRoad } from './weather'

// Circuit fittings and their pools of light share one layout in track space.
export const roadLamps = [
  { color: 0x91d9ff, height: 8.3 },
  { color: 0xffcb86, height: 9.34 },
  { color: 0xff8663, height: 7.28 },
  { color: 0xe2ceff, height: 8.95 },
] as const
export const lampOffset = 1.32
export const lampStride = 16
export const tunnelStride = 5
export const pierStride = 21

// Two vertices per cross section. Only the finish duplicates the start,
// keeping metre UVs continuous along every segment, including the last one.
export function roadGeometry(track: Track) {
  const count = track.count
  const width = track.half + 0.8
  const vertices = 2 * (count + 1)
  const position = new BufferAttribute(new Float32Array(vertices * 3), 3)
  const normal = new BufferAttribute(new Float32Array(vertices * 3), 3)
  const uv = new BufferAttribute(new Float32Array(vertices * 2), 2)
  const surface = new BufferAttribute(new Float32Array(vertices * 4), 4)
  const indices: number[] = []
  let yaw = track.nodes[0].yaw
  for (let i = 0; i <= count; i++) {
    const s = i * track.step
    const p = track.nodes[i % count]
    const grade = Math.sin(p.pitch)
    // Low quality traces the lamps in the road's local axes. Unwrap the
    // heading before interpolation to avoid a flash where it crosses ±π.
    yaw += angleDiff(yaw, p.yaw)
    const wet = Number(wetRoad(track, s))
    const { cover } = portalLight(track, s, false)
    const bend = clamp(angleDiff(track.node(s - 18).yaw, track.node(s + 18).yaw) * 2.15, -1, 1)
    const j = i * 2
    for (let side = 0; side < 2; side++) {
      const x = side ? width : -width
      position.setXYZ(j + side, p.x + p.rx * x, p.y, p.z + p.rz * x)
      normal.setXYZ(j + side, -p.rz * grade, Math.cos(p.pitch), p.rx * grade)
      surface.setXYZW(j + side, wet, cover, bend, yaw)
      uv.setXY(j + side, x, s)
    }
    if (i < count) indices.push(j, j + 1, j + 3, j, j + 3, j + 2)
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
  const rise = Math.max(0.09, sun.y + back * Math.tan(pitch))
  return target.set(-right / rise, -back / rise, halfLength, height)
}
