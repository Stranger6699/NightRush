import type { BufferGeometry } from 'three'
import { isHoverBike } from '../game/catalog'
import { assembleBody, reverseCaliper, wheelAssembly, type Geometry } from '../showroom/model'
import { profiles } from '../showroom/models/chassis'
import { groundProfile } from '../showroom/models/clearance'
import { headlight } from '../showroom/models/carFront'
import { exhausts, taillight } from '../showroom/models/carRear'
import { deckPaint, shell } from '../showroom/models/carShell'
import { hoverBike, hoverEmitters } from '../showroom/models/hoverBike'
import { jointDistances } from '../showroom/models/panelJoints'
import { driver } from './carCabin'
import { hoverRider } from './hoverRider'
import type { V } from './mesh'
import { indexed, VehicleBatch } from './vehicleBatch'

export interface BodyGeometry {
  near: Geometry
  far: Geometry
  bonnet: BufferGeometry
  parked?: BufferGeometry
  exterior: BufferGeometry
  air: ReturnType<typeof airBounds>
}

const models = new Map<number, BodyGeometry>()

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

// The driver's view uses the very same bonnet, wheel shoulders, seams and
// vents. Only its index differs, so the exterior's roof and occupant never
// get between the driver and the road.
function frontDeck(body: BufferGeometry, model: number, panels: ReturnType<typeof assembleBody>) {
  const { surface, position } = body.attributes
  const source = body.getIndex()!.array
  const index: number[] = []
  const wind = panels?.skin.p.roof[0] ?? 0
  // Match the curve at the foot of the windscreen. The S9 has a flatter
  // cowl, so the outer corners of its bonnet also end farther forward.
  const bow = model === 1 || model === 5 || model === 7 ? 0.36 : model === 4 ? 0.08 : 0.24
  const bike = isHoverBike(model)
  for (let i = 0; i < source.length; i += 3) {
    const a = source[i]
    if (surface.getW(a) !== deckPaint[1] && (!panels || a < panels.deckStart || a >= panels.deckEnd)) continue
    const x = position.getX(a)
    // Include the lip underneath the arched lower windscreen seal.
    if (bike || position.getZ(a) < wind + 0.055 + x * x * bow) index.push(a, source[i + 1], source[i + 2])
  }
  return indexed(body, index)
}

// A side view can see both ends of the car at once. Carry the rear
// screen surround, wing, roll hoops and fairings across from the exact
// exterior. Stop at the rear header so its door skins cannot cover the
// detailed door cards. Build only the index, on first inspection.
function parkedDeck(model: number, bonnet: BufferGeometry, exterior: BufferGeometry) {
  const { roof, deck } = profiles[model]
  const start = roof[2] - 0.025
  const { position } = exterior.attributes
  const source = exterior.getIndex()!.array
  const visible = Array.from(bonnet.getIndex()!.array)
  for (let i = 0; i < exterior.drawRange.count; i += 3) {
    const a = source[i],
      b = source[i + 1],
      c = source[i + 2]
    if (position.getY(a) < deck - 0.12) continue
    if (position.getZ(a) >= start && position.getZ(b) >= start && position.getZ(c) >= start) visible.push(a, b, c)
  }
  return indexed(exterior, visible)
}

// One bank of exhaust pipes casts a single pool on the tarmac. Preserve
// the mounting height for the reflection of a high or low diffuser.
function mounts(model: number) {
  if (isHoverBike(model)) return hoverEmitters
  const { section } = groundProfile(shell(model))
  const fit = ([x, y, z]: V): V => [x, section(z, y).height, z]
  // Start light trails at the lens, closer to the LED than the soft
  // photographic flare used by the exhibition camera.
  return { front: fit(headlight(model)), rear: fit(taillight(model, 0.025)), outlets: exhausts(model).map(fit) }
}

export const emitters = profiles.map((_, m) => {
  const lamps = mounts(m)
  const { outlets } = lamps
  const center = (axis: number) => outlets.reduce((sum, p) => sum + p[axis], 0) / outlets.length
  return { ...lamps, exhaustX: center(0), exhaustY: center(1), exhaustZ: center(2) }
})

// Local -Z is forward. The same moulds are used by the showroom, races,
// opponents, ghosts and replays. Only the finish varies per instance.
export function carGeometry(model: number, distant = false) {
  if (!models.has(model)) models.set(model, buildBody(model))
  return models.get(model)![distant ? 'far' : 'near']
}

export function hasBody(model: number) {
  return models.has(model)
}

export function cacheBody(model: number, geometry: BodyGeometry) {
  // A race or a one-off room cover may have needed this car synchronously.
  // Never replace the attributes already bound to a live mesh.
  if (!models.has(model)) models.set(model, geometry)
}

export function buildBody(model: number): BodyGeometry {
  const b = new VehicleBatch(),
    windows = new VehicleBatch(),
    wheels = new VehicleBatch(true)
  const panels = isHoverBike(model) ? null : assembleBody(model, b, windows)
  const exteriorEnd = panels?.exteriorEnd ?? hoverBike(b, windows)
  if (panels) driver(b, model)
  else hoverRider(b)
  const body = b.geometry(),
    glass = windows.geometry()
  if (panels) {
    const { form } = groundProfile(panels.skin)
    jointDistances(body, panels.skin, panels)
    form(body)
    form(glass)
    body.computeBoundingSphere()
    glass.computeBoundingSphere()
  }
  // A rolling tyre starts round. Apply the load in axle space after spin,
  // so the flattened patch always stays in contact with the road.
  const wheel = panels && wheelAssembly(model, wheels)
  const rearWheel = wheel && model === 4 ? reverseCaliper(wheel.clone()) : null
  const near = { body, glass, wheel, rearWheel }
  const far = {
    body: b.distant(body),
    glass: windows.distant(glass),
    wheel: wheel && wheels.distant(wheel),
    rearWheel: rearWheel && wheels.distant(rearWheel),
  }
  const exterior = indexed(body, body.index)
  exterior.setDrawRange(0, exteriorEnd)
  return { near, far, exterior, bonnet: frontDeck(body, model, panels), air: airBounds(model, near) }
}

export function bonnetGeometry(model: number, parked = false) {
  carGeometry(model)
  const parts = models.get(model)!
  if (!parked) return parts.bonnet
  if (isHoverBike(model)) return parts.exterior
  parts.parked ??= parkedDeck(model, parts.bonnet, parts.exterior)
  return parts.parked
}

export function rearViewGeometry(model: number) {
  const { body } = carGeometry(model)
  return isHoverBike(model) ? body : models.get(model)!.exterior
}

export function airProfile(model: number) {
  carGeometry(model)
  return models.get(model)!.air
}

export function disposeModels() {
  for (const { near, far, exterior, bonnet, parked } of models.values()) {
    bonnet.dispose()
    parked?.dispose()
    exterior.dispose()
    for (const level of [near, far]) {
      level.body.dispose()
      level.glass.dispose()
      level.wheel?.dispose()
      level.rearWheel?.dispose()
    }
  }
  models.clear()
}
