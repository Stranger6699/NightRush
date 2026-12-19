import type { Vector3 } from 'three'
import { angleDiff, mod } from '../game/math'
import type { Track } from '../game/track'

// A straight ray leaving a curved tunnel must pass every cross section.
// Enclose each opening in a slightly larger circle and intersect its
// horizontal viewing angles. An empty interval proves the portal is hidden
// even if the driver looks back. Vertical bends are deliberately ignored.
function blocked(track: Track, eye: Vector3, from: number, to: number, direction: number) {
  const radius = track.half + 5
  let reference = 0,
    left = -Math.PI,
    right = Math.PI
  for (let i = from + direction * 9; (to - i) * direction > 0; i += direction * 5) {
    const p = track.nodes[i]
    const dx = p.x - eye.x,
      dz = p.z - eye.z
    const distance = Math.hypot(dx, dz)
    if (distance <= radius) continue
    const angle = Math.atan2(dx, dz)
    if (left === -Math.PI) reference = angle
    const half = Math.asin(radius / distance)
    const center = angleDiff(reference, angle)
    left = Math.max(left, center - half)
    right = Math.min(right, center + half)
    if (left > right) return true
  }
  return false
}

export function hiddenExterior(track: Track, eye: Vector3, progress: number) {
  const index = Math.round(mod(progress, track.length) / track.step)
  for (const interval of track.course.tunnels) {
    const a = Math.round(interval[0] * track.count)
    const b = Math.round(interval[1] * track.count)
    // Account for camera offsets, including the front tracking shot.
    if (index - a < 30 || b - index < 30) continue
    return blocked(track, eye, index, a, -1) && blocked(track, eye, index, b, 1)
  }
  return false
}
