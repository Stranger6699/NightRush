import { isHoverBike } from '../game/catalog'
import { profiles } from './models/chassis'
import { Batch } from '../graphics/mesh'
import { groundProfile } from './models/clearance'
import { stampJoints } from './models/panelJoints'
import { cabin } from './models/carCabin'
import { decks } from './models/carDeck'
import { front } from './models/carFront'
import { rear } from './models/carRear'
import { bodyShell, shell } from './models/carShell'
import { sideTrim } from './models/carTrim'
import { wheel, brakes } from './models/carWheels'
import { hoverBike } from './models/hoverBike'

// The studio has its own car moulds. Increase subdivisions on long
// curved spans while leaving narrow straight returns and bolts intact.
export class DisplayBatch extends Batch {
  override grid(...args: Parameters<Batch['grid']>) {
    const [nx, ny, fn, surface, uv] = args
    super.grid(nx >= 4 ? nx * 2 : nx, ny >= 4 ? ny * 2 : ny, fn, surface, uv)
  }
}

export const radii = profiles.map(p => p.radius)

export function displayWheel(model: number) {
  const assembly = new DisplayBatch()
  wheel(assembly, model)
  const fixed = assembly.count
  brakes(assembly, model)
  const geometry = assembly.geometry()
  const scale = radii[model] / profiles[model].tireRadius
  geometry.scale(1, scale, scale)
  const tags = geometry.getAttribute('surface')
  for (let i = fixed; i < tags.count; i++) tags.setW(i, tags.getW(i) + 32)
  return geometry
}

// The unloaded wheel remains circular. On the stand the wheel centre
// sits lower. Press the contact patch into the floor plane and roll
// into the uncompressed tread with a quadratic tangent at either end.
export function mountedWheel(model: number, rear = false) {
  const g = displayWheel(model)
  const { position, normal, surface } = g.attributes
  const { radius, hubHeight } = profiles[model]
  const squash = radius - hubHeight
  const flat = squash * 0.58
  const transition = 2 * (squash - flat)
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i)
    // Both orange calipers on the S9 sit on the inboard half of the
    // wheelbase. Rotate just the fixed assembly about the hub.
    if (rear && model === 4 && surface.getW(i) >= 32) {
      position.setY(i, -y)
      position.setZ(i, -position.getZ(i))
      normal.setY(i, -normal.getY(i))
      normal.setZ(i, -normal.getZ(i))
    }
    const height = y + radius
    if (height >= flat + transition) continue
    const slope = Math.max(0, (height - flat) / transition)
    position.setY(i, -hubHeight + 0.5 * transition * slope * slope)
    const nx = normal.getX(i) * slope,
      ny = normal.getY(i),
      nz = normal.getZ(i) * slope
    const length = Math.hypot(nx, ny, nz)
    normal.setXYZ(i, nx / length, ny / length, nz / length)
  }
  return g
}

export function displayGeometry(model: number) {
  const b = new DisplayBatch(),
    windows = new DisplayBatch()
  const bike = isHoverBike(model)
  const skin = bike ? null : shell(model)
  if (!skin) {
    hoverBike(b, windows)
    return { body: b.geometry(), glass: windows.geometry(), wheel: null, rearWheel: null }
  }
  bodyShell(b, skin)
  const nose = front(b, windows, skin)
  const tail = rear(b, windows, skin)
  // Body-coloured appliqués and bolt-on arch extensions are fitted
  // over the shutlines. Stop cutting at the last bumper triangle.
  const bumperEnd = b.indexCount
  cabin(b, windows, skin)
  decks(b, windows, skin)
  sideTrim(b, skin)
  const { form } = groundProfile(skin)
  return {
    body: form(stampJoints(b.geometry(), skin, { nose, tail, bumperEnd })),
    glass: form(windows.geometry()),
    wheel: mountedWheel(model),
    rearWheel: model === 4 ? mountedWheel(model, true) : null,
  }
}
export type Geometry = ReturnType<typeof displayGeometry>
