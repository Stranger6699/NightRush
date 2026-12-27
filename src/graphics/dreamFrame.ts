import {
  BufferAttribute,
  type Matrix3,
  type BufferGeometry,
  type PerspectiveCamera,
  Quaternion,
  Vector3,
  type Vector4,
} from 'three'
import { dreamLayout, dreamRescueSeconds, dreamRoll, type DreamLayout } from '../game/dream'
import { mod, smooth } from '../game/math'
import type { RoadPoint, Track } from '../game/track'
import type { Vehicle } from '../game/vehicle'
import { profiles } from '../showroom/models/chassis'

// The driver and tyre contacts share the road's moving frame.
// Rotate the city into that frame about the tangent, never about the car's
// sliding heading. On the last straight the upside-down city hangs on until
// the centre of the car crosses the stripe.
export function cityAngle(lap: number, s: number, reduced: boolean, layout: DreamLayout) {
  if (reduced || lap < 2) return 0
  const roll = dreamRoll(lap, s, layout)
  if (lap === 3 && s >= layout.home.start) return Math.PI - roll
  const { start, end } = layout.wall
  const lead = 0.105 * smooth(0, start, s) * (1 - smooth(start, end, s))
  return roll + lead
}

// The deck is level under the tyres in render space. Undo that rotation
// in the driving view, reversing the sight line when looking back. Use the
// road's roll, since the city stays inverted after the final descent.
export function rollDrivingCamera(camera: PerspectiveCamera, roll: number, rear: boolean, chase: boolean) {
  if (!roll) return
  const angle = rear ? -roll : roll
  camera.rotateZ(-angle)
  // Rotate the vertical framing offset with the seat. In chase view leave
  // space for the turn prompts above the car. Portrait already centres the
  // car across the narrow axis, so don't add two horizontal offsets.
  const view = camera.view
  const shift = view?.enabled ? view.offsetY / view.fullHeight : 0
  const inset = chase ? 0.09 * smooth(0, Math.PI / 2, roll) : 0
  if (shift || inset) {
    const x = Math.max(shift, inset) * Math.sin(angle)
    const y = (shift + inset) * Math.cos(angle)
    camera.setViewOffset(camera.aspect, 1, x, y, camera.aspect, 1)
  }
}

export function roadTangent(axis: Vector3, p: RoadPoint) {
  const horizontal = Math.cos(p.pitch) / Math.hypot(p.rx, p.rz)
  return axis.set(p.rz * horizontal, Math.sin(p.pitch), -p.rx * horizontal)
}

const tangent = new Vector3()

export function orientCity(frame: Matrix3, gravity: Vector3, p: RoadPoint, angle: number) {
  // Rotate about the full slope of the viaduct. A horizontal axis sends the
  // skyline through the windscreen at the brow of a hill when inverted.
  const { x, y, z } = roadTangent(tangent, p)
  const c = Math.cos(angle),
    s = Math.sin(angle),
    k = 1 - c
  frame.set(
    c + x * x * k,
    x * y * k - z * s,
    x * z * k + y * s,
    x * y * k + z * s,
    c + y * y * k,
    y * z * k - x * s,
    x * z * k - y * s,
    y * z * k + x * s,
    c + z * z * k
  )
  gravity.set(0, -1, 0).applyMatrix3(frame)
}

export const fallProgress = (remaining: number) => (remaining > 0 ? 1 - remaining / dreamRescueSeconds : 0)

// CPU equivalent of dreamRibbon.glsl for rigid objects and the wake. The
// deck is flat under the player even halfway through a bank. Use the very
// same moving frame in the mirrors, after seeking, and with motion reduced.
export function ribbonAngle(track: Track, frame: Vector4, s: number) {
  if (frame.x < 2) return 0
  const distance = Math.abs(track.delta(frame.y, s))
  return (dreamRoll(frame.x, mod(s, track.length), dreamLayout(track)) - frame.z) * smooth(4, 17, distance)
}

const crossSlope = new Quaternion()
const right = new Vector3()
const pivot = new Vector3()

// A rigid chassis cannot simply roll at the centre line. On the outside
// of a twist the front axle also rises relative to the rear one. Sample
// both ends of the wheelbase and pitch about the car's own contact patch.
export function rivalBank(rotation: Quaternion, shift: Vector3, car: Vehicle, frame: Vector4) {
  const { track, s, offset } = car
  const angle = ribbonAngle(track, frame, s)
  if (!angle) {
    rotation.identity()
    shift.set(0, 0, 0)
    return false
  }
  const p = track.at(s)
  rotation.setFromAxisAngle(roadTangent(tangent, p), -angle)
  shift.set(car.x - p.x, car.y - p.y, car.z - p.z).applyQuaternion(rotation)
  shift.x += p.x
  shift.y += p.y
  shift.z += p.z
  const { frontAxle, rearAxle } = profiles[car.model]
  const rise = offset * (ribbonAngle(track, frame, s - frontAxle) - ribbonAngle(track, frame, s - rearAxle))
  const run = (rearAxle - frontAxle) * (1 - p.curvature * offset * Math.cos(angle))
  right.set(p.rx, 0, p.rz).normalize()
  rotation.multiply(crossSlope.setFromAxisAngle(right, Math.atan2(rise, run)))
  shift.sub(pivot.set(car.x, car.y, car.z).applyQuaternion(rotation))
  return true
}

/** Static per-vertex coordinates for the two possible twists. A 12 m tile
 * needs just one coarse search. Project the exact vertex on the neighbouring
 * segments so both halves of a barrier or a broken edge agree at a seam. */
export function ribbonCoordinates(track: Track) {
  const layout = dreamLayout(track)
  const tiles = new Map<number, number>()
  const { nodes, step, count } = track
  return (geometry: BufferGeometry, first = 0, size?: number) => {
    // The road and fittings are immutable. Tyre marks instead write eight
    // vertices at a time into a ring buffer shared with the effects pass.
    const dynamic = size !== undefined
    if (!dynamic && geometry.hasAttribute('aRibbon')) return
    const vertex = geometry.getAttribute('position')
    const basis = dynamic
      ? geometry.getAttribute('aRibbon')
      : new BufferAttribute(new Float32Array(4 * vertex.count), 4)
    const turns = dynamic
      ? geometry.getAttribute('aTurns')
      : new BufferAttribute(new Float32Array(4 * vertex.count), 4)
    const sphere = dynamic ? null : geometry.boundingSphere
    let radius = sphere?.radius ?? 0
    const end = first + (size ?? vertex.count)
    for (let i = first; i < end; i++) {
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
      turns.setXYZW(i, dreamRoll(2, local, layout), dreamRoll(3, local, layout), p.y, Math.sin(p.pitch))
      // Bound each vertex's rotation about the road rather than growing
      // every draw's culling range by the height of the tallest pier.
      if (sphere) {
        const c = sphere.center
        const span = Math.sqrt((c.x - p.x) ** 2 + (c.y - p.y) ** 2 + (c.z - p.z) ** 2)
        radius = Math.max(radius, span + Math.sqrt(offset * offset + (vertex.getY(i) - p.y) ** 2))
      }
    }
    if (dynamic) return
    if (sphere) sphere.radius = radius
    geometry.setAttribute('aRibbon', basis)
    geometry.setAttribute('aTurns', turns)
  }
}
