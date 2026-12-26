import { mix, smooth, TAU } from '../../game/math'
import { mirrorMount, profiles } from '../../graphics/carProfile'
import { alloy, carbon, darkMetal, deckPaint, fair, gap, paint, rubber } from './carShell'
import { bikeHub } from '../../graphics/hoverControls'
import { VehicleBatch } from '../../graphics/vehicleBatch'
import { add, cross, mul, sub, unit, type Batch, type Surface, type V } from '../../graphics/mesh'

// Roll off the corners of the short windscreen to keep the centre
// nearly level over the instrument tray.
export function hoverScreen(u: number, v: number): V {
  const [base, top] = profiles[8].roof
  const t = 2 * v - 1
  return [
    t * (0.226 - 0.064 * u + 0.011 * Math.sin(Math.PI * u)),
    0.95 + 0.342 * u + 0.024 * Math.sin(Math.PI * u) - mix(0.054, 0.021 + 0.039 * t * t, u) * t * t,
    mix(base, top, u) + (0.074 - 0.045 * u) * t * t,
  ]
}

export const hoverRearCamera: V = [0, 0.956, 1.342]
export const hoverEmitters: { front: V; rear: V; outlets: V[] } = {
  front: [0.279, 0.787, -1.488],
  rear: [0.154, 1.014, 1.324],
  outlets: [[0.397, 0.641, 1.578]],
}

const iris: Surface = [0xffffff, 11]
const gunmetal: Surface = [0x6e717b, 5]
const bronze: Surface = [0x906143, 5]
const leather: Surface = [0x2e2c32, 3]
const glass: Surface = [0x192841, 19]
const enamel: Surface = [0x0b172c, 2]
const grille: Surface = [0x3b465b, 13]
const headlight: Surface = [0xc6f6ff, 8, 1.45]
const red: Surface = [0xff1623, 7, 2.04]
const pulse = (strength = 1): Surface => [0xffffff, 28, strength]

type Station = [z: number, x: number, y: number, halfWidth: number, halfHeight: number]
type Skin = (u: number, v: number, offset: number) => V

// A natural cubic through the measured cross sections keeps both slope
// and curvature continuous. The end slopes are left free at the seams.
function rail(frames: number[][], component: number) {
  const last = frames.length - 1
  const k = frames.map(() => 0),
    upper = k.slice()
  for (let i = 1; i < last; i++) {
    const a = frames[i - 1],
      p = frames[i],
      b = frames[i + 1]
    const h = p[0] - a[0],
      l = b[0] - p[0]
    const divisor = 2 * (h + l) - h * upper[i - 1]
    const bend = (b[component] - p[component]) / l - (p[component] - a[component]) / h
    upper[i] = l / divisor
    k[i] = (6 * bend - h * k[i - 1]) / divisor
  }
  for (let i = last - 1; i > 0; i--) k[i] -= upper[i] * k[i + 1]
  return (z: number) => {
    let i = 0
    while (i < last - 1 && z > frames[i + 1][0]) i++
    const a = frames[i],
      b = frames[i + 1]
    const h = b[0] - a[0],
      t = (z - a[0]) / h
    return mix(a[component], b[component], t) - (h * h * t * (1 - t) * ((2 - t) * k[i] + (1 + t) * k[i + 1])) / 6
  }
}

type Opening = {
  from: number
  to: number
  low: number
  high: number
  skew: number
  slots: number
  columns: number
  rows: number
  build: (surface: Skin) => void
}
type Duct = {
  rim: Skin
  start: [radius: number, depth: number]
  rings: [radius: number, depth: number, material: Surface][]
  face?: Surface
  // A lamp pocket can share the entire forward shoulder with the intake.
  apron?: {
    split: number
    rows: number
    build: (angle: (v: number) => number, rows: number, shoulder: Skin) => void
  }
}
type Loft = {
  columns?: number
  start?: number
  openBack?: boolean
  mouth?: Duct
  shape?: (p: V, angle: number) => V
  turn?: (z: number, angle: number) => number
  lift?: (z: number, angle: number) => number
  opening?: Opening
}

// Each shell has one continuous mould. The vent strip is left out of
// the skin and replaced by its rolled edges, duct walls and recessed bed.
function fairing(b: Batch, material: Surface, frames: Station[], flat = 0.34, sides = 32, options: Loft = {}) {
  const [x, y, width, height] = [1, 2, 3, 4].map(i => rail(frames, i))
  const start = options.start ?? frames[0][0],
    end = frames[frames.length - 1][0]
  const section = (z: number, a: number, offset: number): V => {
    a += options.turn?.(z, a) ?? 0
    const c = Math.cos(a),
      s = Math.sin(a)
    const d = offset + (options.lift?.(z, a) ?? 0)
    const p: V = [
      x(z) + s * ((1 + flat * c * c) * width(z) + d),
      y(z) + c * ((1 + flat * s * s) * height(z) + d),
      z,
    ]
    return options.shape ? options.shape(p, a) : p
  }
  const { mouth } = options
  const point = (z: number, a: number, offset = 0): V => {
    const p = section(z, a, offset)
    if (!mouth || mouth.apron || z > start + 0.184) return p
    // The intake plane is tilted relative to the hull. Blend the offset
    // from its lip back into the loft, using the exact same boundary.
    const delta = sub(mouth.rim(a, ...mouth.start), section(start, a, 0))
    return add(p, mul(delta, smooth(start + 0.184, start, z)))
  }
  const columns = options.columns ?? (frames.length - 1) * 7
  const aperture = options.opening
  const patch = (lo: number, hi: number, rows: number, center: boolean) => {
    const angle = (v: number) => mix(lo, hi, v)
    const panel = (z: number, v: number, depth = 0) => {
      const a = angle(v)
      if (!aperture) return point(z, a, depth)
      const { from, to, low, high, skew } = aperture
      const shift = center
        ? v - 0.5
        : hi <= low
          ? -0.5 * smooth(low - 0.9, low, a)
          : 0.5 * smooth(high + 0.9, high, a)
      return point(z + skew * shift * smooth(start, from, z) * smooth(end, to, z), a, depth)
    }
    const run = (from: number, to: number) =>
      b.grid(
        Math.max(4, Math.ceil((columns * (to - from)) / (end - start))),
        rows,
        (u, v) => panel(mix(from, to, u), v),
        material
      )
    if (!aperture) run(start, end)
    else {
      const { from, to, slots } = aperture
      run(start, from)
      for (let j = 0; j < slots; j++) {
        const part: Skin = (u, v, depth) => panel(mix(from, to, (j + u) / slots), v, depth)
        if (center) aperture.build(part)
        else b.grid(aperture.columns, rows, (u, v) => part(u, v, 0), material)
      }
      run(to, end)
    }
    if (mouth) {
      mouth.apron?.build(angle, rows, point)
      let [r, d] = mouth.start
      for (const [radius, depth, mat] of mouth.rings) {
        b.grid(rows, 2, (v, u) => mouth.rim(angle(v), mix(r, radius, u), mix(d, depth, u)), mat)
        r = radius
        d = depth
      }
      const edge = (i: number) => mouth.rim(angle(i / (2 * rows)), r, d)
      for (let i = 0; i < 2 * rows; i++) b.tri(edge(i), edge(i + 1), mouth.rim(0, 0, d), mouth.face ?? grille)
    }
    for (const z of mouth ? [end] : [start, end]) {
      if (options.openBack && z === end) continue
      const pole: V = [x(z), y(z), z]
      const n = rows * 2
      for (let i = 0; i < n; i++) b.tri(pole, panel(z, i / n), panel(z, (i + 1) / n), material)
    }
  }
  if (aperture) {
    const { low, high, rows } = aperture
    const apron = mouth?.apron
    if (apron) patch(-Math.PI, apron.split, Math.ceil((sides * (apron.split + Math.PI)) / TAU), false)
    patch(apron?.split ?? -Math.PI, low, apron?.rows ?? Math.ceil((sides * (low + Math.PI)) / TAU), false)
    patch(low, high, rows, true)
    patch(high, Math.PI, Math.ceil((sides * (Math.PI - high)) / TAU), false)
  } else patch(-Math.PI, Math.PI, sides, false)
  return point
}

// Four matching edges between parametric sections. Corners share the
// same curve so the return never stops short of the top face.
function edges(b: Batch, nx: number, ny: number, surface: Skin, material: Surface, steps = 1) {
  for (const e of [0, 1]) {
    b.grid(nx, steps, (u, d) => surface(u, e, d), material)
    b.grid(steps, ny, (d, v) => surface(e, v, d), material)
  }
}

function trim(
  b: Batch,
  nx: number,
  ny: number,
  face: Skin,
  material: Surface,
  depth: number,
  base = -0.002,
  side = material
) {
  b.grid(nx, ny, (u, v) => face(u, v, depth), material)
  edges(b, nx, ny, (u, v, d) => face(u, v, mix(depth, base, d)), side)
}

function ductBed(
  b: Batch,
  panel: Skin,
  nx: number,
  ny: number,
  padX: number,
  padY: number,
  depth: number,
  bottom: Surface,
  skin = paint
) {
  const corner = (u: number, v: number, d: number, h = 0) => {
    const c = 2 * u - 1,
      s = 2 * v - 1
    return panel(
      u - d * (padX * c + 0.022 * (1 - 2 * padX) * c ** 7 * s ** 6),
      v - d * (padY * s + 0.022 * (1 - 2 * padY) * s ** 7 * c ** 6),
      h
    )
  }
  const inset: Skin = (u, v, h) => corner(u, v, 1, h)
  edges(b, nx, ny, corner, skin, 3)
  const wall = (u: number, v: number, t: number) =>
    inset(mix(u, 0.5, 0.037 * t), mix(v, 0.5, 0.088 * t), -depth * t)
  edges(b, nx, ny, (u, v, t) => wall(u, v, 0.17 * t), darkMetal)
  edges(b, nx, ny, (u, v, t) => wall(u, v, 0.17 + 0.83 * t), carbon)
  b.grid(nx, ny, (u, v) => wall(u, v, 1), bottom)
  return inset
}

function louvres(b: Batch, panel: Skin, n: number, material: Surface) {
  const vent = ductBed(b, panel, 22, 12, 0.023, 0.048, 0.023, [0x485066, 21])
  for (let j = 0; j < n; j++) {
    // Both ends key into the duct walls. The lower edge remains below
    // the fairing while the free trailing lip sits just above it.
    const vane: Skin = (u, v, h) =>
      vent(
        (j + 0.279 + 0.429 * u) / n + (n === 4 ? 0.037 * (2 * v - 1) ** 2 : 0),
        v,
        -0.014 + 0.015 * u + 0.002 * Math.sin(Math.PI * u) + h
      )
    trim(b, 3, 12, vane, material, 0, -0.003, n === 4 ? carbon : bronze)
    b.grid(3, 12, (u, v) => vane(u, v, -0.003), carbon)
  }
}

// Smooth lathed parts share the same axis, including the return faces
// where neighbouring diameters change abruptly.
function spindle(b: Batch, start: V, end: V, segments = 10) {
  const length = sub(end, start)
  const axis = unit(length)
  const up = unit(cross(axis, Math.abs(axis[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1]))
  const side = cross(up, axis)
  const center = (t: number) => add(start, mul(length, t))
  const point = (u: number, t: number, r: number) =>
    add(center(t), add(mul(side, r * Math.cos(TAU * u)), mul(up, r * Math.sin(TAU * u))))
  const band = (a: number, z: number, r: number, s: number, material: Surface) =>
    b.grid(segments, 1, (u, v) => point(u, mix(a, z, v), mix(r, s, v)), material)
  return { center, point, band }
}

// One compact, unpowered instrument pod sits behind the windscreen.
// Its face tilts up towards the saddle. All rings share the same rounded
// corners, from the tapered rear case through to the recessed dial glass.
function instrumentPod(b: Batch) {
  const tilt = 0.431
  const c = Math.cos(tilt),
    s = Math.sin(tilt)
  const at = (x: number, y: number, depth: number): V => [
    0.74 * x,
    1.105 + 0.85 * y * c + 0.82 * depth * s,
    -0.827 - 0.85 * y * s + 0.82 * depth * c,
  ]
  const rim = (u: number, r: number, depth: number) => {
    const x = Math.cos(TAU * u),
      y = Math.sin(TAU * u)
    const k = (x ** 4 + y ** 4) ** (-1 / 4)
    return at((0.14 + 0.009 * y * k) * x * k * r, 0.066 * y * k * r, depth)
  }
  const band = (r0: number, z0: number, r1: number, z1: number, material: Surface) =>
    b.grid(40, 1, (u, v) => rim(u, mix(r0, r1, v), mix(z0, z1, v)), material)
  const cap = (r: number, z: number, material: Surface) => {
    for (let i = 0; i < 80; i++) b.tri(rim(i / 80, r, z), rim((i + 1) / 80, r, z), at(0, 0, z), material)
  }
  cap(0.545, -0.103, rubber)
  band(0.545, -0.103, 0.673, -0.097, carbon)
  band(0.673, -0.097, 0.852, -0.074, carbon)
  band(0.852, -0.074, 0.948, -0.057, carbon)
  band(0.948, -0.057, 1, -0.042, carbon)
  band(1, -0.042, 1, -0.023, rubber)
  band(1, -0.023, 1.015, -0.018, darkMetal)
  band(1.015, -0.018, 1.015, -0.009, darkMetal)
  band(1.015, -0.009, 0.97, -0.004, gunmetal)
  band(0.97, -0.004, 0.86, -0.004, rubber)
  band(0.86, -0.004, 0.834, -0.008, darkMetal)
  cap(0.834, -0.008, [0x122432, 2])

  // Slim cooling slots on the forward casing, with a return at each lip.
  for (const y of [-0.014, 0, 0.014]) {
    const lip = (u: number, v: number, d: number) =>
      at((0.106 - Math.abs(y)) * (u - 0.5), y + 0.005 * v, -0.104 - d)
    b.grid(1, 1, (u, v) => lip(u, v, 0), gap)
    b.grid(1, 1, (u, v) => lip(u, 1, 0.003 * v), darkMetal)
  }
  // Flush smoked indicator lenses in the upper bezel.
  for (let i = -4; i <= 4; i++)
    b.grid(1, 1, (u, v) => at(i * 0.013 + 0.009 * (u - 0.5), 0.058 + 0.003 * v, -0.003), [
      i < 2 ? 0x497684 : 0x8a394a,
      2,
    ])

  // A bridge over the steering head carries a transverse pivot. Its
  // two forged stays run back to the existing fork clamps.
  const pivot: V = [0.087, 1.034, -0.854]
  b.tube([-pivot[0], pivot[1], pivot[2]], pivot, 0.026, carbon, 20)
  const start = b.count
  const stay = spindle(b, add(bikeHub(), [0.128, -0.018, -0.029]), [0.077, pivot[1], pivot[2]])
  stay.band(0, 0.31, 0.021, 0.019, darkMetal)
  stay.band(0.31, 0.36, 0.019, 0.014, gunmetal)
  stay.band(0.36, 0.87, 0.014, 0.014, carbon)
  stay.band(0.87, 1, 0.014, 0.019, darkMetal)
  b.beam([0.056, 0.958, -0.961], [0.056, pivot[1], pivot[2]], 0.038, 0.032, carbon)
  b.beam([0.056, 0.958, -0.874], [0.056, pivot[1], pivot[2]], 0.037, 0.035, carbon)
  b.beam([0.056, pivot[1], pivot[2]], at(0.076, -0.039, -0.056), 0.038, 0.039, darkMetal)
  const pin = (offset: number) => add(pivot, [offset, 0, 0])
  b.tube(pin(-0.005), pin(0.004), 0.023, darkMetal, 20, 0.018)
  b.tube(pin(0.004), pin(0.007), 0.012, alloy, 12)
  b.tube(pin(0.007), pin(0.008), 0.007, gap, 6)
  for (const y of [-0.031, 0.031]) {
    const screw = (z: number) => at(0.127 + y * 0.15, y, z)
    b.tube(screw(-0.007), screw(-0.003), 0.004, gunmetal, 10)
    b.tube(screw(-0.003), screw(-0.002), 0.002, gap, 6)
  }
  b.mirrorX(start)
  // The forward nacelle rises from the tray and encloses the pivot.
  // Its trailing edge sits below the display, clear of the sightline.
  fairing(
    b,
    carbon,
    [
      [-1.112, 0, 0.959, 0.051, 0.012],
      [-1.052, 0, 0.979, 0.078, 0.035],
      [-0.977, 0, 0.988, 0.105, 0.063],
      [-0.903, 0, 1.007, 0.117, 0.071],
      [-0.858, 0, 1.019, 0.111, 0.053],
      [-0.834, 0, 1.017, 0.088, 0.035],
    ],
    0.24,
    24
  )
}

// Preserve the riding position and lever reach of the driving model.
// The display bike has bare grips and self-supporting hydraulic hoses.
function handlebars(b: Batch) {
  const origin = bikeHub()
  const at = (x: number, y: number, z: number) => add(origin, [x, y, z])
  const cyan: Surface = [0x53e9fa, 6]
  const hub = (y: number) => at(0, y, 0)
  b.tube(hub(-0.157), hub(-0.094), 0.048, darkMetal, 28, 0.055)
  b.tube(hub(-0.094), hub(-0.089), 0.055, rubber, 28, 0.068)
  b.tube(hub(-0.089), hub(0.004), 0.068, carbon, 28, 0.046)
  b.tube(hub(0.004), hub(0.019), 0.04, alloy, 32)
  b.tube(hub(0.019), hub(0.022), 0.033, rubber, 32)
  b.tube(hub(0.022), hub(0.024), 0.029, cyan, 32)
  b.tube(hub(0.024), hub(0.025), 0.027, darkMetal, 32)
  b.tube(hub(0.025), hub(0.027), 0.023, rubber, 24)
  const start = b.count
  b.beam(at(0.016, -0.014, 0), at(0.157, 0.014, -0.02), 0.052, 0.029, darkMetal)
  const fork = spindle(b, at(0.118, -0.133, -0.03), at(0.137, 0.056, -0.026))
  fork.band(0, 0.86, 0.034, 0.034, carbon)
  fork.band(0.86, 0.88, 0.034, 0.027, gunmetal)
  fork.band(0.88, 0.953, 0.027, 0.027, alloy)
  b.tube(fork.center(0.953), fork.center(0.979), 0.027, rubber, 20, 0.02)
  b.tube(fork.center(0.979), fork.center(0.995), 0.011, darkMetal, 6)
  b.tube(fork.center(0.995), fork.center(1), 0.006, gap, 6)
  // A cross section perpendicular to the tangent keeps the hose round
  // even where it turns back under the lever towards the steering head.
  const hose = (v: number) => {
    const dip = Math.sin(Math.PI * v)
    return at(0.206 - 0.167 * v, 0.062 - 0.077 * v - 0.036 * dip, -0.031 + 0.013 * v - 0.021 * dip)
  }
  b.grid(
    7,
    12,
    (u, v) => {
      const tangent = unit(sub(hose(v + 0.001), hose(v - 0.001)))
      const side = unit(cross(tangent, [0, 0, 1]))
      return add(
        hose(v),
        add(mul(side, 0.005 * Math.cos(TAU * u)), mul(cross(tangent, side), 0.005 * Math.sin(TAU * u)))
      )
    },
    rubber
  )
  for (const end of [0, 1]) {
    const dir = 1 - 2 * end
    b.tube(hose(end), hose(end + 0.089 * dir), 0.008, gunmetal, 12, 0.007)
    b.tube(hose(end + 0.089 * dir), hose(end + 0.107 * dir), 0.007, alloy, 12, 0.006)
  }
  b.tube(at(0.135, 0.007, -0.023), at(0.215, 0.069, 0), 0.021, alloy, 20)
  const grip = spindle(b, at(0.196, 0.069, -0.008), at(0.38, 0.057, 0.045))
  grip.band(0, 0.191, 0.022, 0.022, rubber)
  b.grid(
    10,
    32,
    (u, v) => grip.point(u, 0.191 + 0.659 * v, 0.022 + 0.0008 * Math.sin(14 * Math.PI * v) ** 2),
    rubber
  )
  grip.band(0.85, 0.875, 0.022, 0.024, gunmetal)
  grip.band(0.875, 0.94, 0.024, 0.024, darkMetal)
  grip.band(0.94, 0.95, 0.024, 0.019, gunmetal)
  b.tube(grip.center(0.95), grip.center(1), 0.019, alloy, 20, 0.014)
  b.tube(grip.center(1), grip.center(1.006), 0.006, darkMetal, 6)
  b.tube(at(0.187, 0.071, -0.011), at(0.223, 0.069, -0.001), 0.041, carbon, 24, 0.037)
  b.tube(at(0.223, 0.069, -0.001), at(0.226, 0.069, 0), 0.036, cyan, 24, 0.034, false)
  b.tube(at(0.226, 0.069, 0), at(0.231, 0.069, 0.001), 0.034, darkMetal, 24, 0.028)
  b.tube(at(0.206, 0.055, -0.017), at(0.221, 0.067, -0.079), 0.014, darkMetal, 16)
  b.tube(at(0.221, 0.052, -0.079), at(0.221, 0.082, -0.079), 0.013, gunmetal, 16)
  b.tube(at(0.221, 0.082, -0.079), at(0.221, 0.084, -0.079), 0.006, carbon, 6)
  b.tube(at(0.221, 0.067, -0.079), at(0.36, 0.067, -0.034), 0.008, alloy, 16, 0.006)
  b.tube(at(0.36, 0.067, -0.034), at(0.374, 0.064, -0.026), 0.011, alloy, 16, 0.009)
  b.box(...at(0.204, 0.108, -0.006), 0.034, 0.008, 0.032, rubber)
  b.box(...at(0.204, 0.088, 0.026), 0.027, 0.013, 0.009, darkMetal)
  b.box(...at(0.204, 0.066, 0.029), 0.024, 0.011, 0.009, rubber)
  b.mirrorX(start)
  for (const d of [-1, 1])
    b.box(...at(d * 0.204, 0.113, -0.006), 0.024, 0.008, 0.025, [d === 1 ? 0xff2448 : 0x48dfef, 5])
}

function mirror(b: Batch) {
  const mount = mirrorMount(8, 1)
  const root: V = [0.249, 1.024, -0.82]
  const tip = mount.point(-0.068, -0.015, -0.032)
  const delta = sub(tip, root)
  const stem = (u: number, v: number, scale = 1): V => {
    const bow: V = [0.014, 0.024, -0.021]
    const center = add(add(root, mul(delta, v)), mul(bow, Math.sin(Math.PI * v)))
    const axis = unit(add(delta, mul(bow, Math.PI * Math.cos(Math.PI * v))))
    const side = unit(cross(axis, [0, 0, 1]))
    const r = scale * mix(0.012, 0.009, v)
    return add(center, add(mul(side, r * Math.cos(TAU * u)), mul(cross(axis, side), 1.27 * r * Math.sin(TAU * u))))
  }
  b.grid(8, 12, stem, carbon)
  // Seat the stalk in a flanged socket through the shoulder, including
  // on its outboard edge where the blue shell drops away sharply.
  b.grid(
    8,
    4,
    (u, v) => {
      const t = (1 - v) ** 2
      return add(stem(u, -0.14 + 0.154 * v, 2.39 - 0.16 * v), [-0.01 * t, -0.039 * t, -0.023 * t])
    },
    carbon
  )
  b.grid(8, 1, (u, v) => stem(u, 0.014 + 0.006 * v, 2.23 - 0.12 * v), gunmetal)
  b.grid(8, 1, (u, v) => stem(u, 0.02, 2.11 - 0.24 * v), rubber)
  b.grid(8, 2, (u, v) => stem(u, 0.02 + 0.164 * v, 1.87 - 0.53 * v), rubber)
  b.grid(8, 1, (u, v) => stem(u, 0.184 + 0.026 * v, 1.34 - 0.34 * v), alloy)
  b.grid(8, 2, (u, v) => stem(u, 0.811 + 0.18 * v, 1 + 0.95 * v), gunmetal)
  const joint = stem(0, 0.17, 0)
  b.tube(add(joint, [0, 0, -0.02]), add(joint, [0, 0, 0.02]), 0.011, alloy, 12)
  b.tube(add(joint, [0, 0, -0.021]), add(joint, [0, 0, 0.021]), 0.006, gap, 6)

  // The convex mirror, narrow polished return, gasket and two-piece
  // painted bowl all follow the same rounded rectangular opening.
  const section = (u: number, r: number, depth?: number) => {
    const c = Math.cos(TAU * u),
      s = Math.sin(TAU * u)
    const x = 0.089 * r * c * (1 + 0.29 * s * s)
    const y = 0.043 * r * s * (1 + 0.346 * c * c) + 0.079 * x
    return mount.point(x, y, depth ?? mount.surface(x, y))
  }
  const bowl = (u: number, v: number) => {
    const a = mix(0.014, Math.PI * 0.5, v)
    return section(u, 1.115 * Math.sin(a), 0.009 - 0.078 * Math.cos(a))
  }
  for (const half of [0, 0.5]) b.grid(10, 7, (u, v) => bowl(half + 0.5 * u, v), half ? carbon : paint)
  b.grid(20, 1, (u, v) => section(u, 1.115 - 0.017 * v, 0.009 + 0.006 * v), gunmetal)
  b.grid(20, 2, (u, v) => section(u, 1.098 - 0.082 * v, 0.015 + 0.008 * v), rubber)
  b.grid(20, 1, (u, v) => section(u, 1.016 - 0.028 * v, 0.023), alloy)
  b.grid(
    20,
    1,
    (u, v) => {
      const p = section(u, 0.988)
      return add(p, mul(sub(section(u, 0.988, 0.023), p), v))
    },
    rubber
  )
  const reflector: Surface = [0xbfc9d6, 29]
  b.grid(20, 5, (u, v) => section(u, 0.016 + 0.972 * v), reflector)
  for (let i = 0; i < 40; i++) {
    b.tri(bowl(i / 40, 0), bowl((i + 1) / 40, 0), section(0, 0, -0.069), carbon)
    b.tri(section(i / 40, 0.016), section((i + 1) / 40, 0.016), section(0, 0), reflector)
  }
}

function suspension(b: Batch) {
  const hip: V = [0.18, 0.711, 0.221]
  const heel: V = [0.194, 0.421, 0.351]
  const forward: V = [0.16, 0.524, -0.52]
  const rail = spindle(b, forward, hip)
  rail.band(0, 0.91, 0.042, 0.028, iris)
  rail.band(0.91, 0.935, 0.032, 0.032, bronze)
  rail.band(0.935, 1, 0.032, 0.025, gunmetal)
  const lower = spindle(b, forward, heel)
  lower.band(0, 1, 0.037, 0.031, gunmetal)
  b.grid(2, 8, (u, v) => lower.point(0.043 + 0.047 * u, v, 0.038 - 0.006 * v), alloy)
  // Coil-over with a polished piston sliding through the seal in the
  // damper body. Each spring seat projects beyond the end of the coil.
  const damper = spindle(b, lower.center(0.523), [0.186, 0.715, 0.389])
  damper.band(0, 0.23, 0.024, 0.024, alloy)
  damper.band(0.23, 0.26, 0.024, 0.016, gunmetal)
  damper.band(0.26, 0.65, 0.016, 0.016, [0xe3e7ee, 5])
  damper.band(0.635, 0.67, 0.017, 0.023, rubber)
  damper.band(0.67, 1, 0.023, 0.031, gunmetal)
  for (const t of [0.184, 0.79]) {
    damper.band(t, t + 0.012, 0.023, 0.043, bronze)
    damper.band(t + 0.012, t + 0.036, 0.043, 0.043, iris)
    damper.band(t + 0.036, t + 0.05, 0.043, 0.023, bronze)
  }
  for (let i = 0; i < 3; i++) {
    const t = 0.849 + i * 0.023
    damper.band(t - 0.003, t, 0.026, 0.033, gunmetal)
    damper.band(t, t + 0.011, 0.033, 0.033, alloy)
    damper.band(t + 0.011, t + 0.014, 0.033, 0.026, gunmetal)
  }
  b.grid(
    68,
    6,
    (u, v) => {
      const t = 0.217 + 0.592 * u + 0.016 * Math.sin(TAU * v)
      return damper.point(6 * u, t, 0.034 + 0.0088 * Math.cos(TAU * v))
    },
    iris
  )
  b.beam(damper.center(1), [0.133, 0.796, 0.435], 0.062, 0.047, carbon)
  // Offset the link outboard of the spring. Both bosses are supported
  // by short transverse shafts; the spring passes behind the entire link.
  const outboard = (p: V, x = 0.246): V => [x, p[1], p[2]]
  for (const p of [hip, heel]) b.tube(p, outboard(p), 0.035, darkMetal, 16)
  b.beam(outboard(hip), outboard(heel), 0.028, 0.049, gunmetal)
  b.beam(outboard(hip, 0.26), outboard(heel, 0.26), 0.003, 0.029, darkMetal)
  // A machined socket and recessed hex cap are visible at each pivot.
  for (const [x, y, z] of [outboard(hip), outboard(heel), lower.center(0.143), damper.center(0.98)]) {
    const pin = (h: number): V => [x + h, y, z]
    b.tube(pin(-0.019), pin(0.032), 0.041, carbon, 20)
    b.tube(pin(0.032), pin(0.037), 0.036, alloy, 20, 0.031)
    b.tube(pin(0.037), pin(0.039), 0.026, rubber, 16)
    b.tube(pin(0.039), pin(0.043), 0.019, gunmetal, 8)
    b.tube(pin(0.043), pin(0.044), 0.011, gap, 6)
  }
  const peg = spindle(b, heel, outboard(heel, 0.344))
  peg.band(0, 0.55, 0.024, 0.028, darkMetal)
  b.grid(8, 18, (u, v) => peg.point(u, 0.54 + 0.4 * v, 0.028 - 0.002 * Math.cos(12 * Math.PI * v)), rubber)
  b.tube(peg.center(0.94), peg.center(1), 0.029, alloy, 16, 0.024)
  b.tube(peg.center(1), peg.center(1.014), 0.017, darkMetal, 12, 0.014)
  b.tube(peg.center(1.014), peg.center(1.019), 0.009, gap, 6)
}

// The three central shells overlap along a load-bearing carbon spine.
// Leave openings for the rider's knees and the exposed swing links.
function frame(b: Batch) {
  fairing(
    b,
    carbon,
    [
      [-1.49, 0, 0.605, 0.124, 0.102],
      [-1.416, 0, 0.603, 0.143, 0.114],
      [-1.325, 0, 0.574, 0.17, 0.128],
      [-1.13, 0, 0.51, 0.205, 0.144],
      [-0.51, 0, 0.493, 0.188, 0.173],
      [0.071, 0, 0.481, 0.132, 0.139],
      [0.59, 0, 0.533, 0.159, 0.16],
      [1.26, 0, 0.563, 0.085, 0.058],
    ],
    0.348,
    32,
    {
      // Recessed access cover in the graphite chin between both intakes.
      mouth: {
        rim: (a, r, d) => {
          const x = Math.sin(a),
            y = Math.cos(a)
          const inset = smooth(1, 0.763, r)
          // A sloping, flush service cover in the bridge. Bend its
          // shoulders back into the lower casting between both ducts.
          const u = 0.125 * r * x * (1 + (0.327 + 0.095 * inset) * y * y + (0.128 - 0.243 * inset) * y)
          return [
            u,
            0.6 - 0.031 * inset + (0.102 - 0.029 * inset) * r * y * (1 + (0.366 + 0.058 * inset) * x * x),
            -1.507 + d - 0.011 * r * y + 0.012 * (1 - inset) * x * x,
          ]
        },
        start: [1, 0.026],
        rings: [
          [0.94, 0.006, carbon],
          [0.886, 0, darkMetal],
          [0.763, -0.009, darkMetal],
          [0.741, -0.011, darkMetal],
          [0.71, -0.009, gap],
          [0.689, -0.011, rubber],
        ],
        face: [0x292b32, 3],
      },
    }
  )
  fairing(
    b,
    rubber,
    [
      [-0.91, 0, 0.651, 0.216, 0.144],
      [-0.46, 0, 0.682, 0.204, 0.19],
      [0.157, 0, 0.682, 0.139, 0.16],
      [0.57, 0, 0.73, 0.155, 0.153],
      [1.18, 0, 0.848, 0.172, 0.082],
    ],
    0.43
  )
  // A high, pinched tank and deep saddle keep the waist readable in profile.
  const tank = fairing(b, paint, [
    [-0.702, 0, 0.824, 0.144, 0.083],
    [-0.481, 0, 0.868, 0.225, 0.115],
    [-0.242, 0, 0.858, 0.24, 0.129],
    [-0.074, 0, 0.831, 0.182, 0.097],
    [0.091, 0, 0.793, 0.109, 0.055],
  ])
  trim(b, 26, 8, (u, v, h) => tank(-0.611 + 0.641 * u, (v - 0.5) * 0.49, h), carbon, 0.0027)
  // Seat the twist lock on a recessed concentric shoulder.
  const crown = tank(-0.341, 0, 0.003)
  const filler = spindle(b, add(crown, [0, -0.022, 0]), add(crown, [0, 0.013, 0]), 24)
  filler.band(0, 0.846, 0.069, 0.066, rubber)
  filler.band(0.846, 0.917, 0.066, 0.063, gunmetal)
  filler.band(0.917, 0.917, 0.063, 0.053, darkMetal)
  filler.band(0.917, 0.802, 0.053, 0.051, rubber)
  b.tube(filler.center(0.802), filler.center(0.938), 0.051, iris, 40, 0.048)
  b.tube(filler.center(0.938), filler.center(0.965), 0.043, bronze, 40)
  b.box(0, crown[1] + 0.012, -0.341, 0.056, 0.0026, 0.011, gap)
  for (const d of [-1, 1])
    b.tube(add(crown, [d * 0.028, 0.011, 0]), add(crown, [d * 0.028, 0.0133, 0]), 0.0055, gap, 12)
  for (let j = 0; j < 6; j++) {
    const bolt = (t: number) => filler.point(j / 6, t, 0.058)
    b.tube(bolt(0.909), bolt(0.936), 0.0036, alloy, 12)
    b.tube(bolt(0.936), bolt(0.947), 0.0017, gap, 6)
  }
  const seat = fairing(
    b,
    [0x292730, 26],
    [
      [-0.034, 0, 0.824, 0.116, 0.048],
      [0.205, 0, 0.815, 0.145, 0.054],
      [0.397, 0, 0.814, 0.169, 0.064],
      [0.531, 0, 0.846, 0.179, 0.077],
      [0.638, 0, 0.901, 0.15, 0.057],
    ],
    0.414,
    32,
    {
      columns: 85,
      // Compress the leather at each stitched seam. The ribs and the
      // side bolster remain a single continuous surface over the saddle.
      lift: (z, a) => {
        const t = Math.abs(a)
        const v = (z - 0.049 - 0.024 * t * t) / 0.048
        const ribs = v > 0 && v < 10 ? Math.sin(Math.PI * v) ** 2 : 0
        const wing = smooth(0.754, 1.05, t) * smooth(1.52, 1.094, t)
        return (
          0.009 * ribs * smooth(0.849, 0.596, t) + 0.009 * wing * smooth(0.025, 0.091, z) * smooth(0.612, 0.545, z)
        )
      },
    }
  )
  const start = b.count
  trim(
    b,
    38,
    3,
    (u, v, h) => seat(0.048 + 0.542 * u, 0.829 + 0.052 * v, h + 0.001 * Math.sin(v * Math.PI)),
    leather,
    0.0013
  )
  for (let i = 0; i < 53; i++) {
    const thread = (u: number, v: number) => seat(0.054 + 0.01 * i + 0.005 * u, 0.847 + 0.012 * v, 0.0027)
    b.grid(1, 1, thread, [0x867865, 26])
  }
  suspension(b)
  // Slotted inverter casing behind the knee cut-out.
  const casing = (u: number, v: number, h = 0): V => {
    const t = 2 * u - 1,
      q = 2 * v - 1
    return [
      0.229 + h,
      0.622 + 0.084 * q * (1 - 0.097 * t ** 6),
      -0.221 + 0.141 * t * (1 - 0.068 * q ** 6) + 0.042 * q,
    ]
  }
  const slots = 8
  const bezel: Skin = (u, v, h) => casing(0.02 + 0.96 * u, 0.024 + 0.952 * v, h)
  for (let i = 0; i < slots; i++)
    ductBed(b, (u, v, d) => bezel((i + u) / slots, v, d), 2, 7, 0.197, 0.124, 0.016, gap, gunmetal)
  edges(
    b,
    slots * 2,
    7,
    (u, v, t) => casing(mix(0.02 + 0.96 * u, u, t), mix(0.024 + 0.952 * v, v, t), -0.005 * t),
    darkMetal
  )
  edges(b, slots * 2, 7, (u, v, t) => casing(u, v, -0.005 - 0.08 * t), carbon)
  b.grid(slots * 2, 7, (u, v) => casing(u, v, -0.085), carbon)
  b.mirrorX(start)
}

function nose(b: Batch, windows: Batch) {
  const first = b.count
  const deck = fairing(
    b,
    deckPaint,
    [
      [-1.615, 0, 0.723, 0.058, 0.036],
      [-1.576, 0, 0.744, 0.096, 0.055],
      [-1.503, 0, 0.776, 0.139, 0.082],
      [-1.31, 0, 0.828, 0.243, 0.118],
      [-1.065, 0, 0.845, 0.286, 0.137],
      [-0.864, 0, 0.856, 0.294, 0.15],
      [-0.728, 0, 0.827, 0.221, 0.116],
      [-0.662, 0, 0.823, 0.159, 0.081],
    ],
    0.306,
    48,
    {
      mouth: {
        rim: (a, r, d) => {
          const s = Math.sin(a),
            c = Math.cos(a)
          return [0.058 * r * s * (1 + 0.306 * c * c), 0.723 + 0.036 * r * c * (1 + 0.306 * s * s), -1.615 + d]
        },
        start: [1, 0],
        rings: [
          [0.962, -0.003, deckPaint],
          [0.947, -0.006, carbon],
          [0.91, -0.008, iris],
          [0.824, -0.008, iris],
          [0.781, -0.006, darkMetal],
          [0.751, 0.002, rubber],
        ],
        face: enamel,
      },
      // The two upper shoulders are pressed into the same skin instead
      // of additional fairings intersecting the headstock.
      shape: ([x, y, z], a) => {
        const rise = smooth(-1.33, -0.874, z) * smooth(-0.662, -0.866, z)
        return [x, y + 0.421 * rise * Math.sin(a) ** 4 * Math.max(0, Math.cos(a)) ** 2, z]
      },
    }
  )
  // Constant seam coordinates keep the composite nose free of a bonnet split.
  b.setUVFrom(first, 0, 1, 22)
  windows.grid(16, 24, hoverScreen, [0x1a202c, 16])
  b.grid(4, 24, (u, v) => hoverScreen(0.078 * u, v), rubber)
  // Rolled return and two mounting rails follow the actual visor, including
  // its arched corners.
  b.grid(
    8,
    24,
    (u, v) => {
      const [x, y, z] = hoverScreen(1, v)
      return [x, y + 0.006 * Math.cos(TAU * u), z + 0.006 * Math.sin(TAU * u)]
    },
    darkMetal
  )
  // Raised crest ends below the tip of the screen.
  trim(b, 28, 9, (u, v, h) => deck(-1.574 + 0.402 * u, (v - 0.5) * (0.7 - 0.24 * u), h), carbon, 0.0028)
  b.grid(14, 6, (u, v) => deck(-1.49 + 0.083 * v, (0.5 - u) * 0.69, 0.0034), [0xffffff, 10], [0.025, 0, 0.975, 1])
  // Matte instrument tray inside the visor, rolled down onto the blue
  // shoulders. The front arc sits under the bottom windscreen gasket.
  const tray: Skin = (u, v, h) => {
    const t = 2 * v - 1
    const z = mix(-1.183 + 0.062 * t * t, -0.775 - 0.025 * t ** 4, u)
    return deck(z, (0.661 - 0.147 * u) * t, h)
  }
  trim(b, 22, 22, tray, carbon, 0.005, -0.002, rubber)
  trim(b, 21, 20, (u, v, h) => tray(0.025 + 0.944 * u, 0.023 + 0.954 * v, h), rubber, 0.007, 0.004)
  b.box(0, 0.723, -1.615, 0.057, 0.007, 0.005, pulse(1.59))
  const start = b.count
  b.grid(16, 2, (u, v) => hoverScreen(u, 1 - v * (0.06 - 0.046 * u)), carbon)
  b.grid(
    16,
    8,
    (u, v) => {
      const [x, y, z] = hoverScreen(u, 1)
      const r = 0.014 - 0.008 * u
      return [x + r * Math.cos(TAU * v), y - 0.73 * r * Math.sin(TAU * v), z + 0.69 * r * Math.sin(TAU * v)]
    },
    darkMetal
  )
  for (const t of [0.28, 0.51, 0.72]) {
    const [x, y, z] = hoverScreen(t, 1)
    b.tube([x + 0.004, y, z], [x + 0.014, y + 0.005, z - 0.005], 0.009, alloy, 8)
    b.tube([x + 0.014, y + 0.005, z - 0.005], [x + 0.015, y + 0.006, z - 0.006], 0.004, gap, 6)
  }
  // Sweep the marker into a pointed foot, with its own thin
  // moulded seal and a rounded light guide over the crown.
  const brow: Skin = (u, v, h) => {
    const t = 2 * u - 1,
      y = 2 * v - 1
    const taper = 1 - 0.548 * t ** 8
    return deck(-1.508 + 0.35 * u - 0.0023 * t * y * y, 0.718 + 0.114 * u + 0.057 * y * taper, h)
  }
  trim(b, 24, 3, brow, rubber, 0.0026)
  trim(
    b,
    24,
    3,
    (u, v, h) => brow(0.008 + 0.984 * u, 0.153 + 0.694 * v, h + 0.0012 * Math.sin(Math.PI * v)),
    pulse(0.84),
    0.0036,
    0.0019,
    enamel
  )
  b.mirrorX(start)
}

// Two continuous rings run around each front pod. The space between
// their upper arcs is the lamp opening. Below the lamp they describe
// the rounded cheeks and the return onto the lift bell.
function frontRings() {
  const sections = [
    // shoulder angle, lower x/y/z, upper x/y/z
    [-Math.PI, 0.293, 0.503, -1.403, 0.311, 0.467, -1.291],
    [-2.33, 0.135, 0.551, -1.467, 0.149, 0.517, -1.324],
    [-1.755, 0.077, 0.661, -1.556, 0.092, 0.699, -1.449],
    [-1.426, 0.0866, 0.6924, -1.5847, 0.1185, 0.7503, -1.5299],
    [-1.26, 0.1084, 0.7024, -1.58, 0.1382, 0.7638, -1.5395],
    [-0.885, 0.1921, 0.7313, -1.5721, 0.231, 0.79, -1.4965],
    [-0.51, 0.2711, 0.7577, -1.5271, 0.2923, 0.8027, -1.4407],
    [-0.135, 0.3492, 0.7842, -1.4543, 0.3763, 0.8154, -1.3397],
    [0.239, 0.4331, 0.7995, -1.3257, 0.4355, 0.8453, -1.2215],
    [0.557, 0.452, 0.7843, -1.2238, 0.4442, 0.8008, -1.1722],
    [1.18, 0.474, 0.708, -1.26, 0.496, 0.702, -1.185],
    [1.754, 0.455, 0.612, -1.322, 0.483, 0.594, -1.239],
    [2.402, 0.394, 0.542, -1.375, 0.436, 0.501, -1.269],
    [Math.PI, 0.293, 0.503, -1.403, 0.311, 0.467, -1.291],
  ]
  // Repeat neighbouring stations so both sides have the same tangent
  // where they meet underneath the pod.
  for (const [a, ...p] of sections.slice(-5, -1).reverse()) sections.unshift([a - TAU, ...p])
  for (const [a, ...p] of sections.slice(5, 9)) sections.push([a + TAU, ...p])
  const [x, y, z, X, Y, Z] = [1, 2, 3, 4, 5, 6].map(k => rail(sections, k))
  return (a: number): [V, V] => [
    [x(a), y(a), z(a)],
    [X(a), Y(a), Z(a)],
  ]
}

// The complete grille follows the turn from the tip to the shoulder,
// including the inner plenum, web, blades and lip.
function intakeSweep(u: number) {
  return (
    -1.531 + u * (0.475 + u * (2.025 + 3 * u)) + 0.0085 * smooth(0.02, -0.094, u) - 0.0054 * smooth(0.019, 0.114, u)
  )
}

// Forward stations of the intake fairing. The shoulder grows in
// section as it rolls off the lip, then runs into the main nacelle.
const podSeam = -1.119
const frontPod: Station[] = [
  [-1.59, 0.112, 0.671, 0.04, 0.056],
  [-1.54, 0.149, 0.669, 0.094, 0.104],
  [-1.478, 0.202, 0.663, 0.129, 0.144],
  [-1.421, 0.242, 0.658, 0.151, 0.166],
  [-1.337, 0.283, 0.655, 0.169, 0.186],
  [-1.253, 0.308, 0.654, 0.178, 0.199],
  [podSeam, 0.329, 0.655, 0.18, 0.207],
  [-0.932, 0.343, 0.656, 0.18, 0.209],
  [-0.718, 0.328, 0.661, 0.177, 0.203],
  [-0.529, 0.289, 0.681, 0.155, 0.171],
  [-0.369, 0.214, 0.725, 0.102, 0.092],
  [-0.288, 0.174, 0.739, 0.021, 0.015],
]
const podFlat = 0.198
function podCrown() {
  const [cx, cy, width, height] = [1, 2, 3, 4].map(i => rail(frontPod, i))
  // Match the section of the long fairing even as the rails turn around
  // the tilted mouth. Solve the section angle from its normalised slope.
  return (p: V, d: number): V => {
    const z = p[2]
    // The lateral cheek must remain convex once it leaves the last
    // return on the outboard grille lip. Finish the short blend on a
    // common transverse plane, independent of the local mouth angle.
    const rim = 1 - smooth(-1.443, -1.455, z) * smooth(0.064, 0, d)
    const blend = smooth(-1.56, -1.456, z) * rim * smooth(0.477, 0.565, p[1])
    if (!blend || z >= podSeam - 1e-9) return p
    const x = cx(z),
      y = cy(z),
      f = podFlat + 0.086 * smooth(podSeam, -1.411, z)
    const u = (p[0] - x) / width(z),
      v = (p[1] - y) / height(z)
    // t = sin²(angle). Restoring the flat sides of the section
    // changes its polar angle. Nine iterations converge to float precision.
    let t = (u * u) / (u * u + v * v)
    for (let j = 0; j < 9; j++) {
      const a = u * (1 + f * t),
        b = v * (1 + f * (1 - t))
      t = (a * a) / (a * a + b * b)
    }
    const scale = mix(1, 1 / Math.hypot(u / (1 + f * (1 - t)), v / (1 + f * t)), blend)
    return [x + (p[0] - x) * scale, y + (p[1] - y) * scale, z]
  }
}

function intake(b: Batch, windows: Batch) {
  const rim: Skin = (angle, r, d) => {
    const a = angle + 0.43 * (1 + Math.cos(angle))
    const c = Math.sin(a),
      s = Math.cos(a)
    const u = 0.103 * c * (1 + 0.386 * s * s - 0.031 * s) * r
    return [0.249 + u, 0.644 + 0.066 * s * (1 + 0.362 * c * c) * r + 0.009 * c * r, intakeSweep(u) + d]
  }
  const ring = frontRings()
  const crown = podCrown()
  const split = -1.26,
    high = 0.239,
    steps = 28
  const span = (u: number) => mix(split, high, u)
  // At both ends of the pocket the surface must turn onto the lens
  // with the same tangent as the rest of the mould. At the rear seam
  // use the tangent from the main shoulder loft.
  const curves = new Map<number, (t: number) => V>()
  const apron = (shoulder: Skin, a: number, t: number): V => {
    let at = curves.get(a)
    if (!at) {
      const p = rim(a, 1.05, 0.001)
      const [low, top] = ring(a)
      const q = shoulder(podSeam, a, 0)
      const from = sub(low, p),
        to = sub(q, top)
      const h1 = Math.hypot(...from),
        h2 = h1 + Math.hypot(...sub(top, low)),
        h3 = h2 + Math.hypot(...to)
      const tangent = unit(sub(shoulder(podSeam + 0.0001, a, 0), q))
      const [x, y, z] = [0, 1, 2].map(i =>
        fair(from[i] / h1, tangent[i], [0, p[i]], [h1, low[i]], [h2, top[i]], [h3, q[i]])
      )
      at = u => {
        const d = u < 1 ? u * h1 : u < 2 ? mix(h1, h2, u - 1) : mix(h2, h3, u - 2)
        return crown([x(d), y(d), z(d)], d)
      }
      curves.set(a, at)
    }
    return at(t)
  }
  const cheek = fairing(b, paint, frontPod, podFlat, 52, {
    start: podSeam,
    columns: 54,
    // Feed the upswept light into the outer shoulder, keeping its
    // trailing corner level with the shoulder.
    turn: (z, a) => 0.388 * smooth(-2.21, -0.56, a) * smooth(1.46, 0.397, a) * smooth(-0.994, podSeam, z),
    mouth: {
      rim,
      start: [1.05, 0.001],
      rings: [
        [1.022, -0.001, paint],
        [0.996, -0.0019, rubber],
        [0.962, -0.0051, carbon],
        [0.935, -0.0064, carbon],
        [0.887, -0.0061, rubber],
        [0.856, -0.0047, gunmetal],
        [0.837, -0.0012, darkMetal],
        [0.813, 0.019, gap],
        [0.803, 0.031, rubber],
      ],
      face: gap,
      apron: {
        split,
        rows: steps,
        build: (angle, rows, shoulder) => {
          for (const [phase, n] of [
            [0, 14],
            [1, 6],
            [2, 13],
          ]) {
            if (phase === 1 && angle(0) === split) continue
            b.grid(n, rows, (u, v) => apron(shoulder, angle(v), phase + u), paint)
          }
        },
      },
    },
    opening: {
      from: -1.016,
      to: -0.713,
      low: high,
      high: 0.889,
      skew: -0.091,
      slots: 3,
      columns: 6,
      rows: 12,
      build: panel => {
        const lip = ductBed(b, panel, 6, 12, 0.256, 0.071, 0.024, grille)
        const flap: Skin = (u, v, h) => lip(0.636 + 0.384 * u, v, -0.012 + 0.012 * u + h)
        trim(b, 3, 12, flap, darkMetal, 0, -0.003, carbon)
        b.grid(3, 12, (u, v) => flap(u, v, -0.003), carbon)
      },
    },
  })
  const eye: Skin = (u, v, h) => {
    const n = unit([0.1 + 0.55 * u, 0.63 + 0.091 * u, -0.81 + 0.461 * u])
    return add(apron(cheek, span(u), 1 + v), mul(n, h))
  }
  headlamp(b, windows, eye, steps)
  // The intake sill turns into a continuous carbon chine. Its leading
  // edge keys under the lip, its underside returns onto the lift collar.
  const strake: Skin = (u, v, h) => {
    const nose = smooth(0.32, 0, u)
    const a = 2.263 + (v - 0.5) * (0.493 + 0.163 * nose) + 0.257 * nose - 0.032 * u
    const p = u < 0.38 ? apron(cheek, a, (3 * u) / 0.38) : cheek(mix(podSeam, -0.395, (u - 0.38) / 0.62), a, 0)
    return add(p, mul([Math.sin(a), Math.cos(a), -nose], h))
  }
  const blade: Skin = (u, v, h) => {
    const depth = 0.008 + 0.006 * smooth(0.28, 0.042, u)
    return strake(u, v, depth * (1 - 0.64 * (2 * v - 1) ** 6) + h)
  }
  b.grid(56, 12, (u, v) => blade(u, v, 0), carbon)
  edges(b, 56, 12, (u, v, d) => add(mul(blade(u, v, 0), 1 - d), mul(strake(u, v, -0.003), d)), carbon)
  trim(b, 52, 2, (u, v, h) => blade(0.027 + 0.898 * u, 0.339 + 0.126 * v, h), pulse(), 0.0029, -0.002, rubber)
  trim(b, 52, 2, (u, v, h) => blade(0.165 + 0.751 * u, 0.588 + 0.056 * v, h), iris, 0.0019, -0.002)
  intakeMesh(b, rim)
  for (let j = -1; j <= 1; j++) {
    // Each horizontal blade carries a turned leading edge and tapers into
    // the bezel. Leave the expanded metal behind it visible at oblique angles.
    const blade = (u: number, y: number, d: number): V => {
      const t = (2 * u - 1) * (1 - 0.034 * j * j)
      const x = 0.089 * t
      return [0.249 + x, 0.642 + 0.088 * x + 0.025 * j + 0.0008 * (1 - t * t) + y, intakeSweep(x) + d]
    }
    const edge = (y0: number, y1: number, d0: number, d1: number, m: Surface) =>
      b.grid(9, 1, (u, v) => blade(u, mix(y0, y1, v), mix(d0, d1, v)), m)
    edge(-0.0023, -0.0018, 0.009, 0.0007, carbon)
    edge(-0.0018, -0.001, 0.0007, -0.0004, darkMetal)
    edge(-0.001, 0.00036, -0.0004, -0.0007, darkMetal)
    edge(0.00036, 0.00129, -0.0007, 0.0005, gunmetal)
    edge(0.00129, 0.0019, 0.0005, 0.009, darkMetal)
    edge(0.0019, -0.0023, 0.009, 0.009, gap)
  }
}

// The expanded grille sits behind the blades. Trim the last row of
// hexagons inside the bezel so the wire neither pokes through the cheek
// nor ends in mid-air at an oblique viewing angle.
function intakeMesh(b: Batch, rim: Skin) {
  // Use the same swept face and filter individual cells in the fragment
  // shader when the bike is moving.
  if (b instanceof VehicleBatch) {
    const edge = (i: number) => rim((TAU * i) / 32, 0.869, 0.011)
    for (let i = 0; i < 32; i++) b.tri(rim(0, 0, 0.011), edge(i), edge(i + 1), [0x3f4147, 13])
    return
  }
  const border = Array.from({ length: 32 }, (_, i) => rim((TAU * i) / 32, 0.869, 0))
  const face = (vertices: V[], finish: Surface) => {
    for (let j = 0; j < border.length; j++) {
      const origin = border[j],
        dir = sub(border[(j + 1) % border.length], origin)
      const side = (p: V) => dir[1] * (p[0] - origin[0]) - dir[0] * (p[1] - origin[1])
      if (vertices.every(p => side(p) >= 0)) continue
      const clipped: V[] = []
      let a = vertices[vertices.length - 1],
        d = side(a)
      for (const p of vertices) {
        const e = side(p)
        if (d < 0 !== e < 0) clipped.push(add(a, mul(sub(p, a), d / (d - e))))
        if (e >= 0) clipped.push(p)
        d = e
        a = p
      }
      if (clipped.length < 3) return
      vertices = clipped
    }
    for (let i = 2; i < vertices.length; i++) b.tri(vertices[0], vertices[i - 1], vertices[i], finish)
  }
  const web: Surface = [0x3f4147, 5],
    bevel: Surface = [0x55575e, 5]
  const pitch = 0.0195
  for (let j = -4; j <= 4; j++)
    for (let i = -6; i <= 6; i++) {
      const x = pitch * (i + 0.5 * (j % 2)),
        y = (j * pitch * Math.sqrt(3)) / 2
      const corner = (k: number, r: number, h: number): V => {
        const a = (TAU * k) / 6
        const u = x + (pitch * r * Math.sin(a)) / Math.sqrt(3)
        const v = y + (pitch * r * Math.cos(a)) / Math.sqrt(3)
        return [0.249 + u, 0.644 + v * 0.86 + 0.088 * u, intakeSweep(u) + h]
      }
      for (let k = 0; k < 6; k++) {
        const band = (r0: number, r1: number, h0: number, h1: number, s: Surface) =>
          face([corner(k, r0, h0), corner(k + 1, r0, h0), corner(k + 1, r1, h1), corner(k, r1, h1)], s)
        band(1, 0.908, 0.011, 0.011, web)
        band(0.908, 0.831, 0.011, 0.01185, bevel)
        band(0.831, 0.831, 0.01185, 0.024, carbon)
      }
    }
}

// The projector buckets sit below the seal, behind a common curved
// shield. The outermost painted edge shares all vertices with the cowl.
function headlamp(b: Batch, windows: Batch, eye: Skin, steps: number) {
  const edge = (u: number, v: number, t: number, h: number) => {
    const x = 2 * u - 1,
      y = 2 * v - 1
    return eye(u - t * x * (0.012 + 0.008 * y ** 6), v - t * y * (0.058 + 0.024 * x ** 8), h)
  }
  const ring = (from: number, to: number, h0: number, h1: number, s: Surface) =>
    edges(b, steps, 6, (u, v, t) => edge(u, v, mix(from, to, t), mix(h0, h1, t)), s, 2)
  ring(0, 0.47, 0, 0.0005, paint)
  ring(0.47, 0.91, 0.0005, -0.0014, darkMetal)
  ring(0.91, 1, -0.0014, -0.0025, rubber)
  ring(1, 1.32, -0.0025, -0.016, carbon)
  b.grid(steps, 6, (u, v) => edge(u, v, 1.32, -0.016), enamel)
  windows.grid(
    steps,
    6,
    (u, v) => edge(u, v, 0.91, -0.0014 + 0.0032 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI)),
    glass
  )

  const pipe = (x: number, y: number, dx: number, dy: number, count: number) =>
    trim(
      b,
      count,
      3,
      (u, v, h) => eye(x + dx * u, y + dy * v, h + 0.00085 * Math.sin(Math.PI * v)),
      headlight,
      -0.0055,
      -0.0164,
      alloy
    )
  pipe(0.046, 0.787, 0.91, 0.105, steps)
  pipe(0.046, 0.14, 0.672, 0.105, 20)
  trim(b, 2, 6, (u, v, h) => eye(0.046 + 0.031 * u, 0.245 + 0.542 * v, h), headlight, -0.0058, -0.0164, alloy)
  for (let i = 0; i < 3; i++) {
    const centre = 0.256 + 0.181 * i
    // Set the matrix modules across the optical axis. A lane of constant
    // u runs diagonally up the lens and would squash the outermost diode.
    const dx = sub(eye(centre + 0.005, 0.5, 0), eye(centre - 0.005, 0.5, 0))
    const dy = sub(eye(centre, 0.505, 0), eye(centre, 0.495, 0))
    const shear = (dx[0] * dy[0] + dx[1] * dy[1] + dx[2] * dy[2]) / (dx[0] ** 2 + dx[1] ** 2 + dx[2] ** 2)
    const projector = (u: number, r: number, h: number) => {
      const c = Math.cos(u * TAU),
        s = Math.sin(u * TAU)
      const y = 0.189 * r * s * (1 + 0.349 * c * c)
      const x = 0.073 * r * c * (1 + 0.36 * s * s) - 0.71 * shear * y
      return eye(centre + x, 0.507 + y, h)
    }
    const band = (r0: number, r1: number, d0: number, d1: number, s: Surface) =>
      b.grid(18, 2, (u, v) => projector(u, mix(r0, r1, v), mix(d0, d1, v)), s)
    band(1, 0.919, -0.0163, -0.0062, darkMetal)
    band(0.919, 0.824, -0.0062, -0.0056, gunmetal)
    band(0.824, 0.768, -0.0056, -0.0104, alloy)
    band(0.768, 0.689, -0.0104, -0.0074, [0x8293ad, 8, 0.72])
    b.grid(18, 3, (u, v) => projector(u, 0.689 - 0.614 * v, -0.0074 + 0.003 * v * (2 - v)), headlight)
    for (let k = 0; k < 36; k++)
      b.tri(
        projector(k / 36, 0.075, -0.0044),
        projector((k + 1) / 36, 0.075, -0.0044),
        projector(0, 0, -0.0044),
        headlight
      )
  }
  trim(
    b,
    6,
    2,
    (u, v, h) => eye(0.718 + 0.209 * u, 0.409 + (0.162 - 0.068 * u) * v + 0.056 * u, h),
    headlight,
    -0.008,
    -0.0165,
    darkMetal
  )
}

// A flared, fluted bell is clamped to the hull by a dark collar. One
// continuous light guide separates the rolled lip from the rubber skirt.
function liftPod(b: Batch, z: number, x: number, y: number, w: number, len: number) {
  const at = (u: number, r: number, h: number): V => {
    const a = u * TAU,
      c = Math.cos(a),
      s = Math.sin(a)
    return [x + w * r * c * (1 + 0.191 * s * s), y + h, z + len * r * s * (1 + 0.316 * c * c)]
  }
  const band = (r0: number, r1: number, h0: number, h1: number, s: Surface) =>
    b.grid(48, 1, (u, v) => at(u, mix(r0, r1, v), mix(h0, h1, v)), s)
  band(0.66, 0.819, 0.253, 0.203, carbon)
  band(0.819, 0.844, 0.203, 0.198, iris)
  band(0.844, 0.844, 0.198, 0.186, bronze)
  band(0.844, 0.81, 0.186, 0.183, rubber)
  const flute = (u: number) => 0.007 * Math.cos(12 * TAU * u)
  b.grid(48, 1, (u, v) => at(u, 0.81 + flute(u) * v, 0.183 - 0.004 * v), bronze)
  b.grid(48, 1, (u, v) => at(u, 0.81 + flute(u) + 0.156 * v, 0.179 - 0.087 * v), iris)
  b.grid(48, 1, (u, v) => at(u, mix(0.966 + flute(u), 0.987, v), 0.092 - 0.004 * v), bronze)
  // A thin cylindrical light pipe sits in a recess between two turned
  // copper beads. Its centre projects just past the lip of the casing.
  b.grid(48, 3, (u, v) => at(u, 0.987 + 0.018 * Math.sin(Math.PI * v), 0.088 - 0.015 * v), iris)
  band(0.987, 0.983, 0.073, 0.069, darkMetal)
  b.grid(48, 3, (u, v) => at(u, 0.983 + 0.025 * Math.sin(Math.PI * v), 0.069 - 0.019 * v), pulse(1.77))
  b.grid(48, 3, (u, v) => at(u, 0.983 + 0.014 * Math.sin(Math.PI * v), 0.05 - 0.009 * v), bronze)
  band(0.983, 0.955, 0.041, 0.016, rubber)
  band(0.955, 0.889, 0.016, 0.004, carbon)
  band(0.889, 0.756, 0.004, 0, iris)
  band(0.756, 0.683, 0, 0.013, pulse(1.72))
  band(0.683, 0.437, 0.013, 0.043, gap)
  band(0.437, 0.281, 0.043, 0.05, pulse(1.35))
  for (let i = 0; i < 96; i++)
    b.tri(at(i / 96, 0.281, 0.05), at((i + 1) / 96, 0.281, 0.05), at(0, 0, 0.052), [0x3b465b, 21])
}

const tailSeam = 1.218,
  tailSlot = 0.492,
  tailRows = 12,
  tailSides = 80

// Roll the last station of the deck around the split tail lights. The
// top, outside and bottom rails share vertices with the lid, the rim and
// the sealing bead. Only the camera bridge crosses the centreline.
function tailLight(b: Batch, windows: Batch, cap: Skin) {
  const panel: Skin = (u, v, d) => {
    const s = 2 * v - 1
    const turn = u ** 8
    const x = 0.257 * u - 0.008 * turn * s ** 4
    const rise = 0.029 * u * u * (2.36 - 1.36 * u)
    const y = 0.955 + rise + (0.081 - 0.012 * u * u) * v - 0.0037 * turn * s ** 5
    return [x, y, 1.321 - 0.031 * u * u + 0.005 * v + d]
  }
  const seam = tailSeam
  // Reuse the angular stations on the end of the vented tail loft,
  // including the six spans from the centreline to the edge of the vent.
  const outside = Math.ceil(((Math.PI - tailSlot) * tailSides) / TAU)
  const step = (Math.PI - tailSlot) / outside
  const centre = tailRows / 2,
    upper = 14,
    side = outside + centre - 2 * upper
  const top = (u: number) =>
    u < centre / upper ? (tailSlot * u * upper) / centre : tailSlot + step * (upper * u - centre)
  const rim = (u: number, v: number, ang: number, t: number): V => {
    const p = cap(seam, ang, 0),
      q = panel(u, v, 0)
    const slope = mul(sub(p, cap(seam - 0.0001, ang, 0)), ((q[2] - seam) * 1.38) / 0.0001)
    const turn: V = [-0.021 * Math.sin(ang), -0.027 * Math.cos(ang), 0.018]
    const h = t * (1 - t)
    const k = t * t * (3 - 2 * t)
    const at = (j: number) => mix(p[j], q[j], k) + h * mix(slope[j], -turn[j], t)
    return [at(0), at(1), at(2)]
  }
  b.grid(upper, 9, (u, t) => rim(u, 1, top(u), t), paint)
  b.grid(side, 9, (v, t) => rim(1, v, top(1) + side * (1 - v) * step, t), paint)
  b.grid(upper, 9, (u, t) => rim(u, 0, Math.PI - upper * u * step, t), paint)

  const seat = (u: number, v: number, r: number, d: number): V => {
    const x = 2 * u - 1,
      y = 2 * v - 1
    const end = 0.016 * x ** 5 * y ** 4
    return panel(u - r * (0.072 * x - 0.003 + 0.012 * y + end), v - r * (0.121 * y + 0.032 * y ** 5 * x ** 4), d)
  }
  const band = (r0: number, r1: number, d0: number, d1: number, s: Surface) =>
    edges(b, upper, side, (u, v, t) => seat(u, v, mix(r0, r1, t), mix(d0, d1, t)), s, 2)
  band(0, 0.42, 0, 0.001, paint)
  band(0.42, 0.6, 0.001, 0.0006, paint)
  band(0.6, 0.79, 0.0006, -0.0009, rubber)
  band(0.79, 1, -0.0009, -0.002, carbon)
  band(1, 1.14, -0.002, -0.015, carbon)
  const lamp: Skin = (u, v, h) => seat(u, v, 1.14, h - 0.015)
  b.grid(upper, side, (u, v) => lamp(u, v, 0), [0x411023, 2])
  windows.grid(
    upper,
    side,
    (u, v) => seat(u, v, 1, -0.002 + 0.0028 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI)),
    glass
  )
  // Red perimeter guide over eight individual brake cells and polished bezels.
  for (const y of [0.083, 0.777]) {
    const guide: Skin = (u, v, h) => lamp(0.03 + 0.94 * u, y + 0.14 * v, h + 0.0007 * Math.sin(v * Math.PI))
    trim(b, 18, 3, guide, red, 0.007, -0.0006, [0x661625, 2])
  }
  for (const x of [0.03, 0.936])
    trim(b, 2, 5, (u, v, h) => lamp(x + 0.034 * u, 0.223 + 0.554 * v, h), red, 0.007, -0.0006)
  for (let i = 0; i < 8; i++) {
    const cell: Skin = (u, v, h) => {
      const x = 2 * u - 1,
        y = 2 * v - 1
      return lamp(0.126 + 0.107 * i + 0.031 * x * (1 - 0.165 * y ** 4), 0.5 + 0.135 * y * (1 - 0.164 * x ** 4), h)
    }
    trim(b, 4, 3, cell, [0xa92533, 2], 0.005, -0.0003)
    const diode: Skin = (u, v, h) =>
      cell(0.082 + 0.836 * u, 0.094 + 0.812 * v, h + 0.0011 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v))
    trim(b, 4, 3, diode, [0xff3941, 7, 2.24], 0.0084, 0.0045)
    b.grid(2, 2, (u, v) => diode(0.192 + 0.616 * u, 0.256 + 0.488 * v, 0.0088), [0xff9281, 7, 1.64])
  }
}

// The swept rear cowl is separate from the nacelles below it. Its outer
// tips carry the brake LEDs, leaving a clear corridor for the camera.
function tail(b: Batch, windows: Batch) {
  fairing(b, carbon, [
    [0.439, 0, 0.774, 0.12, 0.066],
    [0.687, 0, 0.846, 0.201, 0.094],
    [1.064, 0, 0.909, 0.231, 0.088],
    [1.282, 0, 0.934, 0.152, 0.046],
  ])
  const cap = fairing(
    b,
    paint,
    [
      [0.568, 0, 0.892, 0.158, 0.056],
      [0.742, 0, 0.934, 0.236, 0.091],
      [1.071, 0, 0.972, 0.263, 0.089],
      [tailSeam, 0, 0.991, 0.261, 0.073],
    ],
    0.324,
    tailSides,
    {
      openBack: true,
      opening: {
        from: 0.635,
        to: 1.034,
        low: -tailSlot,
        high: tailSlot,
        skew: 0,
        slots: 1,
        columns: 22,
        rows: tailRows,
        build: panel => louvres(b, panel, 4, darkMetal),
      },
    }
  )
  b.grid(12, 8, (u, v) => cap(1.204 - 0.085 * v, (u - 0.5) * 0.636, 0.0008), [0xffffff, 10], [0.025, 0, 0.975, 1])
  const [x, y, z] = hoverRearCamera
  b.tube([x, y, z - 0.1], [x, y, z - 0.006], 0.032, carbon, 16, 0.027)
  b.tube([x, y, z - 0.007], [x, y, z - 0.002], 0.022, alloy, 16)
  b.tube([x, y, z - 0.002], [x, y, z], 0.018, enamel, 16)
  b.ring([x, y, z + 0.0004], 0.012, 0.009, [0x28698a, 6], 16)
  const start = b.count,
    glassStart = windows.count
  tailLight(b, windows, cap)
  // White reversing bars lie below the brake lamp, on the camera bridge.
  const reverse: Skin = (u, v, h) => {
    const p = 2 * u - 1,
      q = 2 * v - 1
    const x = 0.101 + 0.064 * p * (1 - 0.072 * q ** 6)
    const y = 0.936 + 0.021 * q * (1 - 0.098 * p ** 8) + 0.009 * u
    return [x, y, 1.313 - 0.017 * u * u + h]
  }
  trim(b, 12, 6, reverse, carbon, 0, -0.072)
  const reflector: Skin = (u, v, h) => reverse(0.091 + 0.818 * u, 0.197 + 0.606 * v, h)
  trim(b, 10, 4, reflector, darkMetal, 0.0045, -0.0005)
  trim(b, 10, 4, (u, v, h) => reflector(0.04 + 0.92 * u, 0.106 + 0.788 * v, h), [0xb8c9de, 27], 0.007, 0.0037)
  for (let i = 1; i < 14; i++)
    b.grid(
      1,
      2,
      (u, v) => reflector(0.04 + (0.92 * (i + 0.13 * u)) / 14, 0.106 + 0.788 * v, 0.0073),
      [0x545c69, 27]
    )
  b.tube([0.162, 0.81, 0.783], [0.294, 0.714, 1.153], 0.045, darkMetal, 10)
  b.tube([0.114, 0.836, 1.055], [0.258, 0.637, 1.273], 0.035, iris, 10)
  b.beam([0.123, 0.914, 1.157], [0.095, 0.771, 1.299], 0.027, 0.03, carbon)
  b.mirrorX(start)
  windows.mirrorX(glassStart)
  // Narrow plate bracket hangs between, and clear of, the two jets.
  b.box(0, 0.794, 1.31, 0.315, 0.123, 0.037, carbon)
  b.box(0, 0.794, 1.328, 0.303, 0.112, 0.012, darkMetal)
  b.quad(
    [-0.146, 0.744, 1.339],
    [0.146, 0.744, 1.339],
    [0.146, 0.844, 1.339],
    [-0.146, 0.844, 1.339],
    [0xffffff, 9]
  )
  b.box(0, 0.852, 1.336, 0.101, 0.005, 0.012, [0xc4dcff, 6])
}

// Annular nozzle with a recessed fan and individually scalloped vectoring
// petals. The last rolled lip and the renderer share an exhaust anchor.
function nozzle(b: Batch) {
  const [x, y, z] = hoverEmitters.outlets[0]
  const ring = (u: number, r: number, d: number): V => [x + r * Math.cos(u * TAU), y + r * Math.sin(u * TAU), z + d]
  const layer = (r0: number, r1: number, d0: number, d1: number, material: Surface) =>
    b.grid(48, 1, (u, v) => ring(u, mix(r0, r1, v), mix(d0, d1, v)), material)
  layer(0.167, 0.176, -0.221, -0.168, darkMetal)
  layer(0.176, 0.176, -0.168, -0.143, iris)
  layer(0.176, 0.171, -0.143, -0.126, pulse(1.19))
  layer(0.171, 0.176, -0.126, -0.119, bronze)
  layer(0.176, 0.173, -0.119, -0.105, iris)
  layer(0.173, 0.157, -0.105, -0.012, carbon)
  layer(0.157, 0.145, -0.012, 0, iris)
  layer(0.145, 0.131, 0, -0.005, bronze)
  layer(0.131, 0.125, -0.005, -0.019, rubber)
  layer(0.125, 0.116, -0.019, -0.022, pulse(1.48))
  layer(0.116, 0.121, -0.022, -0.098, gap)
  layer(0.121, 0.041, -0.098, -0.111, gap)
  // Each blade twists into the dark throat. A turned edge catches the
  // light along one side without filling the gaps between the blades.
  for (let i = 0; i < 16; i++) {
    const vane = (u: number, v: number, thickness = 0): V => {
      const a = i + 0.15 * v + 0.22 * v * v + (0.54 - 0.19 * v) * u
      return ring(a / 16, 0.041 + 0.079 * v, -0.083 + 0.016 * v + (0.016 + 0.012 * v) * u - thickness)
    }
    b.grid(1, 6, (u, v) => vane(0.8 * u, v), bronze)
    b.grid(1, 6, (u, v) => vane(0.8 + 0.2 * u, v), iris)
    b.grid(1, 6, (u, v) => vane(1, v, 0.009 * u), bronze)
    b.grid(1, 6, (u, v) => vane(u, v, 0.009 * u), darkMetal)
  }
  for (let j = 0; j < 12; j++) {
    const plate = (u: number, v: number, h = 0) => {
      const arch = Math.sin(Math.PI * u)
      const r = 0.174 - 0.015 * v + 0.006 * arch
      const d = -0.109 + (0.085 + 0.021 * arch) * v
      return ring((j + 0.03 + 0.94 * u) / 12, r + h, d)
    }
    b.grid(8, 3, (u, v) => plate(u, v), iris)
    b.grid(8, 1, (u, v) => plate(u, 1, -0.016 * v), bronze)
    for (const side of [0, 1]) b.grid(1, 3, (u, v) => plate(side, v, -0.009 * u), bronze)
    const pin = (d: number) => ring(j / 12, 0.145, d)
    b.tube(pin(-0.007), pin(0.003), 0.008, bronze, 6, 0.006)
  }
  layer(0.047, 0.05, -0.112, -0.051, darkMetal)
  layer(0.05, 0.041, -0.051, -0.04, bronze)
  layer(0.041, 0.034, -0.04, -0.039, pulse(1.74))
  layer(0.034, 0.019, -0.039, -0.05, enamel)
  b.tube([x, y, z - 0.056], [x, y, z - 0.042], 0.019, pulse(1.58), 16, 0.014)
  b.tube([x, y, z - 0.043], [x, y, z - 0.039], 0.009, iris, 8)
}

function nacelle(b: Batch) {
  const cowling = fairing(
    b,
    paint,
    [
      [0.562, 0.323, 0.615, 0.074, 0.145],
      [0.628, 0.332, 0.621, 0.137, 0.173],
      [0.718, 0.355, 0.636, 0.18, 0.196],
      [0.99, 0.398, 0.654, 0.211, 0.217],
      [1.267, 0.407, 0.656, 0.197, 0.187],
      [1.409, 0.397, 0.641, 0.168, 0.166],
    ],
    0.157,
    40,
    {
      mouth: {
        rim: (a, r, d) => [
          0.323 + 0.061 * Math.sin(a) * r,
          0.615 + 0.119 * Math.cos(a) * r,
          0.535 + d + 0.01 * Math.cos(a) * r,
        ],
        start: [1.22, 0.027],
        rings: [
          [1.089, -0.017, carbon],
          [1, -0.027, darkMetal],
          [0.849, -0.03, iris],
          [0.684, -0.012, rubber],
        ],
      },
      opening: {
        from: 0.753,
        to: 1.314,
        low: -0.005,
        high: 0.588,
        skew: 0.042,
        slots: 1,
        columns: 22,
        rows: 12,
        build: panel => louvres(b, panel, 6, iris),
      },
    }
  )
  // A recessed vane stack seals the leading face of the nacelle. Its
  // short duct projects forward of the blue shoulder and clears the boot.
  for (let j = -2; j <= 2; j++) {
    const h = 0.615 + 0.028 * j,
      w = 0.042 - 0.003 * j * j
    b.box(0.323, h, 0.513 + j * 0.002, w * 2, 0.008, 0.012, j ? darkMetal : pulse(0.78))
  }
  trim(b, 32, 12, (u, v, h) => cowling(0.578 + 0.809 * u, 2.041 + 1.941 * v, h), carbon, 0.0038)
  trim(b, 32, 3, (u, v, h) => cowling(0.595 + 0.77 * u, 2.172 + 0.097 * v, h), pulse(0.85), 0.007, 0.003, rubber)
  // One recessed light guide follows the shut line below the intake.
  const rail = (u: number, v: number, h: number) => cowling(0.681 + 0.679 * u, 1.126 - 0.294 * u + 0.036 * v, h)
  trim(b, 28, 3, (u, v, h) => rail(u, 2 * v - 1, h), rubber, 0.0028)
  trim(
    b,
    28,
    3,
    (u, v, h) => rail(0.018 + 0.964 * u, v - 0.5, h + 0.0012 * Math.sin(v * Math.PI)),
    pulse(0.94),
    0.0038,
    0.0019,
    enamel
  )
  // The lower braces and outer tail vane make each thruster read as an
  // independent unit, including in the straight-on chase view.
  // Bury both ends behind the cast housings. In profile the front of
  // the intake should be the leading edge, clear of the diagonal stay.
  const link = spindle(b, [0.1, 0.579, 0.571], [0.346, 0.591, 0.793], 14)
  link.band(0, 0.31, 0.056, 0.047, darkMetal)
  link.band(0.31, 0.35, 0.047, 0.043, iris)
  link.band(0.35, 1, 0.043, 0.05, carbon)
  b.tube([0.129, 0.52, 0.903], [0.388, 0.503, 1.098], 0.042, darkMetal, 12)
  const fin = fairing(
    b,
    carbon,
    [
      [0.967, 0.548, 0.61, 0.013, 0.015],
      [1.044, 0.57, 0.614, 0.046, 0.036],
      [1.19, 0.577, 0.636, 0.06, 0.055],
      [1.389, 0.562, 0.68, 0.056, 0.082],
      [1.523, 0.55, 0.706, 0.031, 0.083],
    ],
    0.428,
    16
  )
  const shield = (u: number, v: number, h: number) => fin(1.029 + 0.489 * u, v, h)
  trim(b, 22, 7, (u, v, h) => shield(u, 0.074 + 0.873 * v, h), iris, 0.0036, -0.002, bronze)
  trim(b, 22, 4, (u, v, h) => shield(u, 1.032 + 0.377 * v, h), rubber, 0.002)
  trim(
    b,
    22,
    4,
    (u, v, h) => shield(0.016 + 0.968 * u, 1.105 + 0.214 * v, h + 0.002 * Math.sin(Math.PI * v)),
    pulse(1.05),
    0.003,
    0.001,
    enamel
  )
  // Return the exposed trailing face into a second carbon skin. The two
  // flush fittings sit on the side cheek, clear of the exhaust petals.
  trim(b, 22, 2, (u, v, h) => shield(u, 2.02 + 0.041 * v, h), darkMetal, 0.0017)
  for (const t of [0.234, 0.882]) {
    const [x, y, z] = shield(t, 1.76, 0)
    b.tube([x - 0.004, y, z], [x + 0.003, y, z], 0.008, darkMetal, 12, 0.007)
    b.tube([x + 0.003, y, z], [x + 0.004, y, z], 0.004, gap, 6)
  }
  nozzle(b)
}

export function hoverBike(b: Batch, windows: Batch) {
  frame(b)
  nose(b, windows)
  tail(b, windows)
  const start = b.count,
    glassStart = windows.count
  intake(b, windows)
  nacelle(b)
  liftPod(b, -1.011, 0.309, 0.281, 0.148, 0.39)
  liftPod(b, 0.997, 0.386, 0.29, 0.181, 0.37)
  b.mirrorX(start)
  windows.mirrorX(glassStart)
  // In the garage the close-up controls and the live mirrors replace
  // these parts. Keep the complete painted frame in one index range.
  const frameEnd = b.indexCount
  instrumentPod(b)
  handlebars(b)
  const post = b.count
  mirror(b)
  b.mirrorX(post)
  return frameEnd
}
