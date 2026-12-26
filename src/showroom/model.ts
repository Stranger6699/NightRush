import type { BufferGeometry } from 'three'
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

// The exhibition and the race use the same moulds. For close inspection
// subdivide long curved spans, leaving narrow returns and bolts intact.
export class DisplayBatch extends Batch {
  override grid(...args: Parameters<Batch['grid']>) {
    const [nx, ny, fn, surface, uv] = args
    super.grid(nx >= 4 ? nx * 2 : nx, ny >= 4 ? ny * 2 : ny, fn, surface, uv)
  }
}

export const radii = profiles.map(p => p.radius)

export function wheelAssembly(model: number, assembly: Batch) {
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

export function displayWheel(model: number) {
  return wheelAssembly(model, new DisplayBatch())
}

// Both orange calipers on the S9 sit on the inboard half of the
// wheelbase. Rotate just the fixed assembly about the hub.
export function reverseCaliper(g: ReturnType<typeof displayWheel>) {
  const { position, normal, surface } = g.attributes
  for (let i = 0; i < position.count; i++) {
    if (surface.getW(i) < 32) continue
    position.setY(i, -position.getY(i))
    position.setZ(i, -position.getZ(i))
    normal.setY(i, -normal.getY(i))
    normal.setZ(i, -normal.getZ(i))
  }
  return g
}

// The unloaded wheel remains circular. On the stand the wheel centre
// sits lower. Press the contact patch into the floor plane and roll
// into the uncompressed tread with a quadratic tangent at either end.
export function mountedWheel(model: number, rear = false) {
  const g = displayWheel(model)
  if (rear && model === 4) reverseCaliper(g)
  const { position, normal } = g.attributes
  const { radius, hubHeight } = profiles[model]
  const squash = radius - hubHeight
  const flat = squash * 0.58
  const transition = 2 * (squash - flat)
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i)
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

// Keep the panel order shared. The driving view cuts its bonnet from the
// deck range while the exhibition stamps the seams up to the bumper edge.
export function assembleBody(model: number, b: Batch, windows: Batch) {
  if (isHoverBike(model)) {
    hoverBike(b, windows)
    return null
  }
  const skin = shell(model)
  bodyShell(b, skin)
  const nose = front(b, windows, skin)
  const tail = rear(b, windows, skin)
  // Body-coloured appliqués and bolt-on arch extensions are fitted
  // over the shutlines. Stop cutting at the last bumper triangle.
  const bumperEnd = b.indexCount
  const bumperVertices = b.count
  const interior = cabin(b, windows, skin, true)
  const deckStart = b.count
  decks(b, windows, skin)
  const deckEnd = b.count
  sideTrim(b, skin)
  // A shoulder check replaces the whole cabin, including hardware such
  // as speaker grilles and seat posts, with its first-person counterpart.
  const exteriorEnd = b.indexCount
  interior()
  return { skin, nose, tail, bumperEnd, bumperVertices, deckStart, deckEnd, exteriorEnd }
}

export interface Geometry {
  body: BufferGeometry
  glass: BufferGeometry
  wheel: BufferGeometry | null
  rearWheel: BufferGeometry | null
}

export function displayGeometry(model: number): Geometry {
  const b = new DisplayBatch(),
    windows = new DisplayBatch()
  const panels = assembleBody(model, b, windows)
  if (!panels) return { body: b.geometry(), glass: windows.geometry(), wheel: null, rearWheel: null }
  const { skin } = panels
  const { form } = groundProfile(skin)
  return {
    body: form(stampJoints(b.geometry(), skin, panels)),
    glass: form(windows.geometry()),
    wheel: mountedWheel(model),
    rearWheel: model === 4 ? mountedWheel(model, true) : null,
  }
}
