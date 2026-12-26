import { mix, TAU } from '../game/math'
import { instrumentScale } from './carProfile'
import { surround, type Mount } from './dashboard'
import { accent, carbon, face, finish, light, panelWrap, steel } from './interior'
import type { Batch, Surface, V } from './mesh'

const silver = [0xd5d3d0, 1] satisfies Surface
const nickel: Surface = [0xe3dfd7, 1]
const champagne = [0xe4caa7, 1] satisfies Surface
const cavity: Surface = [0x0f1016, finish.cavity]
const satin: Surface = [0x484a54, 1]

// A cell in a stamped spoke extends from the curved cut edge out to the
// perimeter of the plate. Adjacent cells meet on a shared cross-section.
// Only the S9 has a closed recess with a painted strip in the bottom.
function opening(
  b: Batch,
  model: number,
  at: Mount,
  width: (r: number) => number,
  start: number,
  end: number,
  center: number,
  rx: number,
  ry: number,
  paint: number,
  taper = 0
) {
  const slot = model === 4
  const n = rx === ry ? 24 : 40
  const contour = (u: number, lip: number, z: number) => {
    const c = Math.cos(TAU * u),
      s = Math.sin(TAU * u)
    const x = slot ? Math.sign(c) * Math.pow(Math.abs(c), 0.5) : c
    const y = slot ? Math.sign(s) * Math.pow(Math.abs(s), 0.64) : s
    return at(center + (rx + lip) * x, (ry + lip) * y * (1 - taper * x), z)
  }
  const outer = (u: number) => {
    const c = Math.cos(TAU * u),
      s = Math.sin(TAU * u)
    const boundary = Math.max(Math.abs(c), Math.abs(s))
    const r = mix(start, end, 0.5 + (0.5 * c) / boundary)
    return at(r, (width(r) * s) / boundary, 0)
  }
  // Brushing follows the length of each blank, even on the vertical spoke.
  // The same basis spans all the holes without a restart in the grain.
  const along = at(1, 0, 0),
    across = at(0, 1, 0)
  const scale = instrumentScale(model)
  b.grid(
    n,
    3,
    (u, v) => {
      const p = outer(u),
        q = contour(u, 0.0018, 0)
      return [mix(p[0], q[0], v), mix(p[1], q[1], v), mix(p[2], q[2], v)]
    },
    [paint, panelWrap + 1],
    ([x, y]) => [(along[0] * x + along[1] * y) * scale, (across[0] * x + across[1] * y) * scale * 1.65]
  )
  if (slot)
    for (let j = 0; j < n; j++)
      b.tri(at(center, 0, -0.006), contour(j / n, 0, -0.006), contour((j + 1) / n, 0, -0.006), cavity)
  b.grid(n, 1, (u, v) => contour(u, 0.0018 - v * 0.0009, 0.00065 * v), nickel)
  b.grid(n, 1, (u, v) => contour(u, 0.0009 * (1 - v), 0.00065 - 0.002 * v), satin)
  if (model === 6) {
    // A deep, rolled black liner hides the raw edge of the SP's three
    // champagne-alloy cutouts. Keep the back open to the footwell.
    b.grid(n, 2, (u, v) => contour(u, -0.0027 * v, -0.00135 - 0.001 * v * v), [0x201c1d, finish.rubber])
    b.grid(n, 1, (u, v) => contour(u, -0.0027, -0.00235 - 0.014 * v), cavity)
  } else {
    b.grid(n, 1, (u, v) => contour(u, 0, mix(-0.00135, slot ? -0.006 : -0.012, v)), cavity)
  }
  if (!slot) return
  b.grid(1, 1, (u, v) => at(center + 0.084 * (u - 0.5), (v - 0.5) * 0.005, -0.0047), [accent[4], 15, 1.4])
  // Each end of the S9's slot has a countersunk cap with a dark socket.
  for (const d of [-1, 1]) {
    const x = center + d * 0.042
    const rim = (u: number, r: number, z: number) => at(x + r * Math.cos(TAU * u), r * Math.sin(TAU * u), z)
    b.grid(20, 1, (u, v) => rim(u, 0.0123, mix(-0.006, 0.001, v)), satin)
    b.grid(20, 1, (u, v) => rim(u, 0.0123 - 0.0018 * v, 0.001 + 0.001 * v), nickel)
    b.grid(20, 1, (u, v) => rim(u, 0.0105 - 0.002 * v, 0.002 - 0.001 * v), satin)
    b.grid(20, 1, (u, v) => rim(u, mix(0.0085, 0.0001, v), 0.001), cavity)
    b.grid(6, 1, (u, v) => rim(u, 0.005 - v * 0.0013, 0.0014 + 0.0006 * v), [0x44434b, 1])
  }
}

function pressedSpoke(b: Batch, model: number, radius: number, direction: number) {
  const gt = model === 2,
    sp = model === 6
  const paint = sp ? champagne : silver
  const start = 0.028,
    end = radius - 0.005
  const slope = gt ? 0.114 : sp ? 0.188 : 0.203
  const c = Math.cos(slope),
    s = Math.sin(slope)
  const at: Mount = (r, w, z) => {
    const depth = 0.021 - 0.084 * r + z
    return direction ? [direction * (r * c + w * s), -r * s + w * c, depth] : [w, -r, depth]
  }
  const wide = direction ? (sp ? 0.026 : gt ? 0.0284 : 0.031) : sp ? 0.027 : 0.048
  const narrow = direction ? (sp ? 0.018 : gt ? 0.0187 : 0.021) : sp ? 0.016 : 0.018
  const width = (r: number) => mix(wide, narrow, (r - start) / (end - start))
  for (const side of [-1, 1]) {
    const edge = (offset: number, depth: number, to: number, z: number, material: Surface) =>
      b.grid(
        1,
        1,
        (u, v) => {
          const r = mix(start, end, u)
          return at(r, side * (width(r) + mix(offset, to, v)), mix(depth, z, v))
        },
        material
      )
    edge(0, 0, 0.002, 0.0005, paint)
    edge(0.002, 0.0005, 0.0038, -0.0015, nickel)
    edge(0.0038, -0.0015, 0.0046, -0.004, satin)
    // Roll the back edge away from the gauge at full lock.
    edge(0.0046, -0.004, 0.0014, -0.012, satin)
  }
  if (sp) opening(b, model, at, width, start, end, 0.114, 0.044, 0.0106, paint[0], 0.17)
  else if (!direction) opening(b, model, at, width, start, end, 0.121, 0.037, 0.0074, paint[0], 0.37)
  else if (gt) {
    const cuts = [start, 0.102, 0.13, end]
    for (let i = 0; i < 3; i++) {
      const r = 0.0109 - 0.00065 * i
      opening(b, model, at, width, cuts[i], cuts[i + 1], 0.088 + 0.028 * i, r, r, paint[0])
    }
  } else opening(b, model, at, width, start, end, 0.111, 0.055, 0.0127, paint[0])
}

// The dual lower webs flare into the flattened lower rim of each competition
// wheel. Their chamfers continue all the way into the grip on either side.
function lowerFork(b: Batch, model: number, bottom: number) {
  const muscle = model === 4
  const outer = [0.044, 0.066, 0, 0.031, 0.052, 0.066, 0, 0.081][model]
  const inner = [0.044, 0.041, 0, 0.033, 0.041, 0.045, 0, 0.031][model]
  const width = [0.012, 0.016, 0, 0.018, 0.014, 0.016, 0, 0.014][model]
  const paint: Surface = muscle ? [silver[0], panelWrap + 1] : model === 3 ? [0x373d43, 15] : carbon
  const line: Surface = model === 0 || model === 3 || muscle ? nickel : [accent[model], 15, 1.38]
  for (const d of [-1, 1]) {
    const section = (u: number, v: number, h: number): V => {
      const bow = Math.sin(u * Math.PI)
      const x = mix(inner, outer, u) - (model === 0 ? 0.009 : 0.002) * bow
      const length = muscle ? bottom + 0.013 : bottom + 0.002
      return [d * (x + (width + 0.002 * (1 - bow)) * v), mix(-0.031, length, u), 0.016 - u * 0.011 + h]
    }
    const strip = (from: number, z: number, to: number, h: number, mat: Surface) =>
      b.grid(
        8,
        1,
        (u, v) => section(u, mix(from, to, v), mix(z, h, v)),
        mat,
        (_, u, v) => [u * 0.127, v * 0.042]
      )
    strip(-1, 0, 1, 0, paint)
    for (const side of [-1, 1]) {
      strip(side, 0, side * 1.15, -0.0014, (side > 0 && model !== 7) || muscle ? line : satin)
      strip(side * 1.15, -0.0014, side * 1.23, -0.0035, satin)
      strip(side * 1.23, -0.0035, side * 1.23, -0.017, satin)
    }
    if (model === 1 || model === 5) strip(0.8, 0.0003, 1, 0.0003, line)
    if (model === 7) strip(-0.53, 0.0003, -0.07, 0.0003, line)
  }
}

function numberPlate(b: Batch, model: number) {
  const h = model === 5 ? -0.078 : -0.081
  const width = [0.078, 0.097, 0.055, 0.062, 0.089, 0.12][model]
  const at: Mount = (x, y, z) => [x, h + y, z]
  const plate = model === 4 ? silver : model === 0 ? satin : carbon
  if (model !== 2 && model !== 3)
    surround(
      b,
      at,
      width,
      model === 5 ? 0.038 : 0.027,
      0.007,
      -0.005,
      [
        [0.002, 0.014, satin],
        [0.004, 0.016, plate],
      ],
      plate
    )
  surround(
    b,
    at,
    0.055,
    0.025,
    0.006,
    0.01,
    [
      [0.001, 0.018, model === 2 || model === 4 ? steel : satin],
      [0.002, 0.0186, cavity],
    ],
    light(0x05070c)
  )
  face(b, 0, h, 0.019, 0.041, 0.0205, [accent[model], 4, 1.12], [0.04, 0.28, 0.24, 0.47])
}

export function steeringSpokes(b: Batch, model: number, radius: number, bottom: number) {
  if (model === 2 || model === 4 || model === 6) for (const d of [-1, 1]) pressedSpoke(b, model, radius, d)
  if (model === 2 || model === 6) pressedSpoke(b, model, radius, 0)
  else lowerFork(b, model, bottom)
  if (model < 6) numberPlate(b, model)
}
