import type { BufferGeometry } from 'three'
import { isHoverBike } from '../game/catalog'
import { canopy } from '../showroom/models/carCabin'
import { shell } from '../showroom/models/carShell'
import { shadeCabin } from './cabinOcclusion'
import { cabinMounts, wheelMount } from './carProfile'
import { cockpitInstruments } from './cockpitInstruments'
import { cockpitRear } from './cockpitRear'
import { bucketSeats } from './cockpitSeats'
import { cockpitShell } from './cockpitShell'
import { hoverCockpit } from './hoverCockpit'
import { leftMirror, shoulderCheck } from './interior'
import { Batch } from './mesh'
import { steering } from './steering'
import { windscreen, wiperBlades } from './windscreen'

export type CabinGeometry = {
  dash: BufferGeometry
  rear: BufferGeometry
  wheel: BufferGeometry
  bareBars: number
  rightGlass: number[]
}

// Only the shape and baked shadows belong in the worker. Each viewport
// binds its own materials, instruments and lighting to these same buffers.
export function buildCabin(
  model: number,
  parked: boolean,
  windshield?: ReturnType<typeof windscreen> | null
): CabinGeometry {
  const cabin = new Batch(),
    backSeat = new Batch(),
    rim = new Batch()
  const bike = isHoverBike(model)
  let bareBars = Infinity
  if (bike) bareBars = hoverCockpit(cabin, backSeat, rim, parked)
  else {
    cockpitShell(cabin, model)
    wiperBlades(cabin, windshield ?? windscreen(model, canopy(shell(model))), cabinMounts[model].eye)
    cockpitInstruments(cabin, model)
    cockpitRear(backSeat, model)
    bucketSeats(backSeat, model, !parked)
    steering(rim, model)
  }
  const dash = cabin.geometry(),
    rear = backSeat.geometry(),
    wheel = rim.geometry()
  shadeCabin(dash)
  shadeCabin(rear, [bike ? 0 : shoulderCheck.x, shoulderCheck.y[model], shoulderCheck.z])
  const mount = wheelMount(model)
  const c = Math.cos(mount.tilt),
    s = Math.sin(mount.tilt)
  shadeCabin(wheel, [0, -mount.y * c - mount.z * s, mount.y * s - mount.z * c], 256)
  const rightGlass: number[] = []
  const { surface } = dash.attributes
  for (let i = 0; i < surface.count; i++) if (surface.getW(i) === leftMirror + 23) rightGlass.push(i)
  return { dash, rear, wheel, bareBars, rightGlass }
}
