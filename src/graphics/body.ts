import { BufferGeometry } from 'three'
import { cabin } from './carCabin'
import { decks } from './carDeck'
import { front, headlight } from './carFront'
import { profiles } from './carProfile'
import { exhausts, rear, taillight } from './carRear'
import { bodyShell, shell } from './carShell'
import { sideTrim } from './carTrim'
import { wheel, brakes } from './carWheels'
import { Batch } from './mesh'

type Geometry = { body: BufferGeometry; glass: BufferGeometry; wheel: BufferGeometry }
const models = new Map<number, { near: Geometry; far: Geometry }>()

// The point sprites and road illumination use the same lamp positions.
// Each bank of exhaust pipes casts a single diffuse pool on the tarmac.
export const emitters = profiles.map((_, m) => {
  const outlets = exhausts(m)
  const center = (axis: number) => outlets.reduce((sum, p) => sum + p[axis], 0) / outlets.length
  return { front: headlight(m), rear: taillight(m), outlets, exhaustX: center(0), exhaustZ: center(2) }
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
    const result = new BufferGeometry().setIndex(reduced)
    for (const [name, attr] of Object.entries(source.attributes)) result.setAttribute(name, attr)
    result.boundingSphere = source.boundingSphere
    return result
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
  const skin = shell(model)
  bodyShell(b, skin)
  front(b, windows, skin)
  rear(b, windows, skin)
  cabin(b, windows, skin)
  decks(b, windows, skin)
  sideTrim(b, skin)

  const w = new CarBatch()
  wheel(w, model)
  const caliperStart = w.count
  brakes(w, model)
  const assembly = w.geometry()
  // Mark the fixed parts for the axle transform in mesh.vert.
  const surface = assembly.getAttribute('surface')
  for (let i = caliperStart; i < surface.count; i++) surface.setW(i, surface.getW(i) + 32)
  const near = { body: b.geometry(), glass: windows.geometry(), wheel: assembly }
  const far = { body: b.distant(near.body), glass: windows.distant(near.glass), wheel: w.distant(assembly) }
  const geometry = { near, far }
  models.set(model, geometry)
  return geometry[level]
}

export function disposeModels() {
  for (const { near, far } of models.values())
    for (const level of [near, far]) {
      level.body.dispose()
      level.glass.dispose()
      level.wheel.dispose()
    }
  models.clear()
}
