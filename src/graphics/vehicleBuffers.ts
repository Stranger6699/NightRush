import { Box3, BufferAttribute, BufferGeometry, Float16BufferAttribute, Sphere, type TypedArray } from 'three'
import type { BodyGeometry } from './body'
import type { CabinGeometry } from './cabinGeometry'
import { indexed } from './vehicleBatch'

// Send the original typed arrays by ownership transfer. Far views, bonnet
// and rear view only need indices into the full-detail vertex buffers.
function buffers(transfer: ArrayBuffer[]) {
  function take(array: TypedArray) {
    transfer.push(array.buffer as ArrayBuffer)
    return array
  }
  function index(mesh: BufferGeometry) {
    return take(mesh.index!.array)
  }
  function mesh(g: BufferGeometry) {
    return {
      attributes: Object.entries(g.attributes).map(([name, a]) => ({
        name,
        array: take(a.array),
        size: a.itemSize,
        normalized: a.normalized,
        half: a instanceof Float16BufferAttribute,
      })),
      index: index(g),
      sphere: g.boundingSphere!,
      box: g.boundingBox,
    }
  }
  return { mesh, index }
}

export function packBody({ near, far, exterior, bonnet, air }: BodyGeometry, transfer: ArrayBuffer[]) {
  const { mesh, index } = buffers(transfer)
  function part(detail: BufferGeometry, distant: BufferGeometry) {
    return { ...mesh(detail), far: index(distant) }
  }
  return {
    body: part(near.body, far.body),
    glass: part(near.glass, far.glass),
    wheel: near.wheel && part(near.wheel, far.wheel!),
    rearWheel: near.rearWheel && part(near.rearWheel, far.rearWheel!),
    exteriorEnd: exterior.drawRange.count,
    bonnet: index(bonnet),
    air,
  }
}

export function packCabin({ dash, rear, wheel, rightGlass, bareBars }: CabinGeometry, transfer: ArrayBuffer[]) {
  const { mesh } = buffers(transfer)
  return { dash: mesh(dash), rear: mesh(rear), wheel: mesh(wheel), rightGlass, bareBars }
}

function restore(data: ReturnType<typeof packCabin>['dash']) {
  const g = new BufferGeometry().setIndex(new BufferAttribute(data.index, 1))
  for (const { name, array, size, normalized, half } of data.attributes) {
    const a = half
      ? new Float16BufferAttribute(array.buffer as ArrayBuffer, size, normalized)
      : new BufferAttribute(array, size, normalized)
    g.setAttribute(name, a)
  }
  g.boundingSphere = new Sphere().copy(data.sphere)
  if (data.box) g.boundingBox = new Box3().copy(data.box)
  return g
}

export function unpackBody(data: ReturnType<typeof packBody>): BodyGeometry {
  const body = restore(data.body)
  const glass = restore(data.glass)
  const wheel = data.wheel && restore(data.wheel)
  const rearWheel = data.rearWheel && restore(data.rearWheel)
  const exterior = indexed(body, body.index)
  exterior.setDrawRange(0, data.exteriorEnd)
  return {
    near: { body, glass, wheel, rearWheel },
    far: {
      body: indexed(body, new BufferAttribute(data.body.far, 1)),
      glass: indexed(glass, new BufferAttribute(data.glass.far, 1)),
      wheel: wheel && indexed(wheel, new BufferAttribute(data.wheel!.far, 1)),
      rearWheel: rearWheel && indexed(rearWheel, new BufferAttribute(data.rearWheel!.far, 1)),
    },
    exterior,
    bonnet: indexed(body, new BufferAttribute(data.bonnet, 1)),
    air: data.air,
  }
}

export function unpackCabin(data: ReturnType<typeof packCabin>): CabinGeometry {
  return { ...data, dash: restore(data.dash), rear: restore(data.rear), wheel: restore(data.wheel) }
}

export type VehicleJob = { model: number; cabin: boolean }
export type VehicleResult =
  | { model: number; body: ReturnType<typeof packBody> }
  | { model: number; cabin: ReturnType<typeof packCabin> }
