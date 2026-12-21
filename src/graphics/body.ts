import { BufferGeometry } from 'three'
import { isHoverBike } from '../game/catalog'
import { hoverBike, hoverEmitters } from './hoverBike'
import { cabin } from './carCabin'
import { decks } from './carDeck'
import { front, headlight } from './carFront'
import { profiles } from './carProfile'
import { exhausts, rear, taillight } from './carRear'
import { bodyShell, deckPaint, shell } from './carShell'
import { sideTrim } from './carTrim'
import { wheel, brakes } from './carWheels'
import { Batch } from './mesh'

type Geometry = { body: BufferGeometry; glass: BufferGeometry; wheel: BufferGeometry | null }
const models = new Map<
  number,
  { near: Geometry; far: Geometry; bonnet: BufferGeometry; air: ReturnType<typeof airBounds> }
>()

// Measure once on the detailed model. Splitters and mirrors extend past
// the design dimensions, and some rear wings sit higher than the roof.
function airBounds(model: number, { body, glass }: Geometry) {
  const p = profiles[model]
  let length: number = p.length
  let width = p.trackHalf + p.tireHalfWidth
  let crown: number = p.height
  let exit: number = p.deck
  for (const part of [body, glass]) {
    const pos = part.getAttribute('position')
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i)
      length = Math.max(length, Math.abs(z))
      width = Math.max(width, Math.abs(pos.getX(i)))
      if (z > p.rearAxle) exit = Math.max(exit, pos.getY(i))
      else crown = Math.max(crown, pos.getY(i))
    }
  }
  return { length, width, crown, exit }
}

function indexed(source: BufferGeometry, index: number[]) {
  const result = new BufferGeometry().setIndex(index)
  for (const [name, attr] of Object.entries(source.attributes)) result.setAttribute(name, attr)
  result.boundingSphere = source.boundingSphere
  return result
}

// The driver's view uses the very same bonnet, wheel shoulders, seams and
// vents. Only its index differs, so the exterior's roof and occupant never
// get between the driver and the road.
function frontDeck(body: BufferGeometry, model: number, details: number, end: number) {
  const { surface, position } = body.attributes
  const source = body.getIndex()!.array
  const index: number[] = []
  const wind = profiles[model].roof[0]
  // Match the curve at the foot of the windscreen. The S9 has a flatter
  // cowl, so the outer corners of its bonnet also end farther forward.
  const bow = model === 1 || model === 5 || model === 7 ? 0.36 : model === 4 ? 0.08 : 0.24
  const bike = isHoverBike(model)
  for (let i = 0; i < source.length; i += 3) {
    const a = source[i]
    if (surface.getW(a) !== deckPaint[1] && (a < details || a >= end)) continue
    const x = position.getX(a)
    // Include the lip underneath the arched lower windscreen seal.
    if (bike || position.getZ(a) < wind + 0.055 + x * x * bow) index.push(a, source[i + 1], source[i + 2])
  }
  return indexed(body, index)
}

// One bank of exhaust pipes casts a single pool on the tarmac. Preserve
// the mounting height for the reflection of a high or low diffuser.
export const emitters = profiles.map((_, m) => {
  const lamps = isHoverBike(m) ? hoverEmitters : { front: headlight(m), rear: taillight(m), outlets: exhausts(m) }
  const { outlets } = lamps
  const center = (axis: number) => outlets.reduce((sum, p) => sum + p[axis], 0) / outlets.length
  return { ...lamps, exhaustX: center(0), exhaustY: center(1), exhaustZ: center(2) }
})

// The distant mesh uses a sparser index into the same vertex buffers. The
// material, lighting, wheel motion and damage remain identical at both levels.
// Take the same samples along adjoining edges, including both end points.
class CarBatch extends Batch {
  private patches: { start: number; nx: number; ny: number }[] = []
  override grid(...args: Parameters<Batch['grid']>) {
    const [nx, ny] = args
    if (nx >= 6 || ny >= 6) this.patches.push({ start: this.count, nx, ny })
    super.grid(...args)
  }

  override mirrorX(start: number) {
    const offset = this.count - start
    const end = this.patches.length
    for (let i = 0; i < end; i++) {
      const p = this.patches[i]
      if (p.start >= start) this.patches.push({ start: p.start + offset, nx: p.nx, ny: p.ny })
    }
    super.mirrorX(start)
  }

  distant(source: BufferGeometry) {
    const index = source.getIndex()!.array
    const reduced: number[] = []
    let cursor = 0
    const step = (n: number) => (n >= 30 && n % 3 === 0 ? 3 : n >= 6 && n % 2 === 0 ? 2 : 1)
    for (const { start, nx, ny } of this.patches) {
      // Quads, triangles, and already small faces stay intact.
      while (index[cursor] < start) reduced.push(index[cursor++])
      cursor += 6 * nx * ny
      const du = step(nx),
        dv = step(ny)
      for (let y = 0; y < ny; y += dv)
        for (let x = 0; x < nx; x += du) {
          const a = start + y * (nx + 1) + x
          const b = a + du
          const row = (nx + 1) * dv
          reduced.push(a, b, b + row, a, b + row, a + row)
        }
    }
    while (cursor < index.length) reduced.push(index[cursor++])
    return indexed(source, reduced)
  }
}

// Local -Z is forward. The same moulds are used by the showroom, races,
// opponents, ghosts and replays. Only the finish varies per instance.
export function carGeometry(model: number, distant = false) {
  const level = distant ? 'far' : 'near'
  const cached = models.get(model)
  if (cached) return cached[level]
  const b = new CarBatch(),
    windows = new CarBatch()
  let details = 0,
    end = 0
  let assembly: BufferGeometry | null = null,
    distantWheel: BufferGeometry | null = null
  if (isHoverBike(model)) hoverBike(b, windows)
  else {
    const skin = shell(model)
    bodyShell(b, skin)
    front(b, windows, skin)
    rear(b, windows, skin)
    cabin(b, windows, skin)
    details = b.count
    decks(b, windows, skin)
    end = b.count
    sideTrim(b, skin)
    const wheels = new CarBatch()
    wheel(wheels, model)
    const caliperStart = wheels.count
    brakes(wheels, model)
    // Mark the fixed parts for the axle transform in mesh.vert.
    assembly = wheels.geometry()
    const surface = assembly.getAttribute('surface')
    for (let i = caliperStart; i < surface.count; i++) surface.setW(i, surface.getW(i) + 32)
    distantWheel = wheels.distant(assembly)
  }
  const near = { body: b.geometry(), glass: windows.geometry(), wheel: assembly }
  const far = {
    body: b.distant(near.body),
    glass: windows.distant(near.glass),
    wheel: distantWheel,
  }
  const geometry = { near, far, bonnet: frontDeck(near.body, model, details, end), air: airBounds(model, near) }
  models.set(model, geometry)
  return geometry[level]
}

export function bonnetGeometry(model: number) {
  carGeometry(model)
  return models.get(model)!.bonnet
}

export function airProfile(model: number) {
  carGeometry(model)
  return models.get(model)!.air
}

export function disposeModels() {
  for (const { near, far, bonnet } of models.values()) {
    bonnet.dispose()
    for (const level of [near, far]) {
      level.body.dispose()
      level.glass.dispose()
      level.wheel?.dispose()
    }
  }
  models.clear()
}
