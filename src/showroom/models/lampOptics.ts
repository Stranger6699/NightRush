import { mix, TAU } from '../../game/math'
import { sub, type Batch, type Surface, type V } from '../../graphics/mesh'
import { gap as black, darkMetal as graphite, alloy } from './carShell'
import { cap, stripSegments, type Opening } from './frontFittings'

const bright: Surface = [0xd8dce2, 5]
const satin: Surface = [0x726f72, 5]
const bezel: Surface = [0x292d36, 5]
const lacquer: Surface = [0x16202e, 2]
const iris: Surface = [0x354760, 2]
const mould: Surface = [0x10141b, 3]
const opal: Surface = [0x718dad, 8, 0.49]
const edge: Surface = [0xacc6e4, 8, 0.67]
const ice: Surface = [0xe1eeff, 8, 0.81]
const white: Surface = [0xfffaf5, 8, 0.84]
export const lens: Surface = [0x17253a, 19]

// The domed amber lenses are captive in a copper-coloured rim. Each
// cell is solid all the way back to the rail, even on a sloping duct.
export function amberStrip(
  b: Batch,
  count: number,
  cell: (i: number, u: number, v: number, depth: number) => V,
  base = 0.006
) {
  for (let i = 0; i < count; i++) {
    const point = (u: number, r: number, depth: number) => {
      const x = Math.cos(TAU * u),
        y = Math.sin(TAU * u)
      const k = 0.5 * r * (x ** 4 + y ** 4) ** -0.25
      return cell(i, 0.5 + k * x, 0.5 + k * y, depth)
    }
    let r = 1,
      d = base
    const band = (radius: number, depth: number, material: Surface) => {
      const n = stripSegments(b, 12, (u, v) => point(u, mix(r, radius, v), mix(d, depth, v)), material)
      r = radius
      d = depth
      return n
    }
    const n = band(1, 0.0026, bezel)
    cap(b, n, u => point(u, 1, base), point(0, 0, base), black)
    band(0.948, 0.0012, [0xb16d2d, 5])
    band(0.879, 0.0006, [0xff7409, 6, 0.79])
    band(0.772, -0.0004, [0xff8b0d, 6, 0.97])
    band(0.507, -0.0015, [0xffa124, 6, 1.05])
    const core: Surface = [0xffca57, 6, 1.13]
    band(0.263, -0.002, core)
    cap(b, n, u => point(u, r, d), point(0, 0, -0.0022), core)
  }
}

// All four walls, the rolled chrome surround and the polycarbonate cover
// are sampled from the same cut edge. Keep the sweep of the glass while
// moving the bulb carriers into the aperture along the vehicle axis.
export function bucket(
  b: Batch,
  windows: Batch,
  mouth: Opening,
  nx: number,
  ny: number,
  along: (v: number) => number
) {
  const span = Math.hypot(...sub(mouth(1, 0.5), mouth(0, 0.5)))
  const height = Math.hypot(...sub(mouth(0.5, 1), mouth(0.5, 0)))
  const at = (u: number, v: number, seam: number, depth: number) =>
    mouth(u + (1 - 2 * u) * (seam / span), v + (1 - 2 * v) * (seam / height), depth)
  // A recessed gasket, a bright shoulder, the lens seat and the dark
  // return. The rear face continues the same silhouette behind the cups.
  const section: [number, number, Surface][] = [
    [0, 0, black],
    [0.0018, 0.0013, mould],
    [0.0034, -0.0006, satin],
    [0.0047, -0.0015, bright],
    [0.006, -0.0014, alloy],
    [0.007, -0.001, bezel],
    [0.0073, 0.003, lacquer],
    [0.0085, 0.007, graphite],
    [0.01, 0.009, bezel],
    [0.011, 0.014, black],
    [0.011, 0.054, mould],
    [0.015, 0.062, bezel],
  ]
  const strip = (n: number, path: (t: number) => [number, number]) => {
    for (let i = 1; i < section.length; i++) {
      const [a, z] = section[i - 1],
        [c, d, material] = section[i]
      b.grid(n, 1, (u, v) => at(...path(along(u)), mix(a, c, v), mix(z, d, v)), material)
    }
  }
  for (const end of [0, 1]) {
    strip(nx, t => [t, end])
    strip(ny, t => [end, t])
  }
  b.grid(nx, ny, (u, v) => at(along(u), along(v), 0.015, 0.062), mould)
  // The lens departs from the bumper tangentially on all four edges.
  // Its shallow crown depends on the aperture height, so a narrow LED
  // slit never acquires the deep, separate bubble of a round projector.
  const crown = Math.min(0.005, height * 0.031)
  windows.grid(
    nx,
    ny,
    (u, v) => {
      const bulge = crown * (16 * u * (1 - u) * v * (1 - v)) ** 2
      return at(along(u), along(v), 0.007, -0.001 - bulge)
    },
    lens
  )
}

export type Mount = { centre: V; dx: number; dy: number }

// The socket is tilted on two axes. The front rim and the retaining
// gasket follow this tangent plane, including the outer GT headlamps.
export function mount(opening: Opening, u: number, v: number, depth: number): Mount {
  const centre = opening(u, v, depth)
  const a = sub(opening(u + 0.036, v, depth), opening(u - 0.036, v, depth))
  const b = sub(opening(u, v + 0.063, depth), opening(u, v - 0.063, depth))
  const det = a[0] * b[1] - a[1] * b[0]
  return { centre, dx: (a[2] * b[1] - a[1] * b[2]) / det, dy: (a[0] * b[2] - a[2] * b[0]) / det }
}

// Form the circular recess directly out of the headlight tray. Projecting
// the perimeter radially keeps the shared divider between the GT lamps
// intact. The collar overlaps the large rear step on the cast barrel.
export function roundSocket(b: Batch, frame: Opening, seat: Mount, radius: number) {
  const {
    centre: [x, y, z],
    dx,
    dy,
  } = seat
  const strip = (n: number, path: (t: number) => V) => {
    const ring = (u: number, r: number, h: number): V => {
      const p = path(u)
      const k = (radius * r) / Math.hypot(p[0] - x, p[1] - y)
      const a = (p[0] - x) * k,
        c = (p[1] - y) * k
      return [x + a, y + c, z + dx * a + dy * c + h]
    }
    b.grid(
      n,
      5,
      (u, v) => {
        const p = path(u),
          q = ring(u, 1.086, 0.018)
        return [mix(p[0], q[0], v), mix(p[1], q[1], v), mix(p[2], q[2], v * v * (3 - 2 * v))]
      },
      mould
    )
    b.grid(n, 1, (u, v) => ring(u, 1.086 - 0.009 * v, 0.018 - 0.003 * v), bezel)
    b.grid(n, 1, (u, v) => ring(u, 1.077 - 0.012 * v, 0.015 + 0.003 * v), satin)
    b.grid(n, 1, (u, v) => ring(u, 1.065 - 0.034 * v, 0.018 + 0.019 * v), black)
  }
  for (const side of [0, 1]) {
    strip(13, u => frame(u, side))
    strip(13, v => frame(side, v))
  }
}

// A metal retainer holds the stepped light guide over a dark reflector.
// The central condenser has a separate field lens, iris and luminous core.
export function projector(b: Batch, seat: Mount, r: number, windows?: Batch, variant?: 'fog' | 'roadster') {
  const fog = variant === 'fog',
    spot = variant === 'roadster'
  const n = windows ? 36 : 26
  const {
    centre: [x, y, z],
    dx,
    dy,
  } = seat
  const point = (u: number, radius: number, depth: number): V => {
    const a = r * radius * Math.cos(TAU * u),
      c = r * radius * Math.sin(TAU * u)
    return [x + a, y + c, z + depth * r + a * dx + c * dy]
  }
  const flange = windows ? 1.077 : 1.063
  let radius = flange,
    depth = windows ? 1.19 : 1.66
  const band = (to: number, into: number, material: Surface, flute = 0) => {
    const path = (u: number, v: number) =>
      point(
        u,
        mix(radius, to, v),
        mix(depth, into, v) + flute * Math.cos(n * TAU * u * 0.5) * Math.sin(Math.PI * v)
      )
    const steps = stripSegments(b, n, path, material, flute ? 3 : 1)
    radius = to
    depth = into
    return steps
  }
  const base = depth
  const segments = band(flange, 0.22, mould)
  cap(b, segments, u => point(u, flange, base), point(0, 0, base), black)
  band(1.052, 0.134, bezel)
  band(1.036, 0.124, black)
  band(1.024, 0.059, mould)
  band(0.998, 0.024, graphite)
  band(0.963, 0.002, fog ? satin : bright)
  band(0.944, 0, alloy)
  band(0.918, 0.031, black)
  band(0.901, 0.041, lacquer)
  band(0.863, 0.063, bezel)
  band(0.839, 0.051, fog ? [0xb27416, 5] : satin)
  band(0.819, 0.034, fog ? [0xe4970b, 6, 0.84] : spot ? bezel : opal)
  band(0.792, 0.022, fog ? [0xffbb0b, 6, 1.04] : spot ? graphite : edge)
  band(0.703, 0.022, fog ? [0xffd421, 6, 1.08] : spot ? iris : windows ? white : ice)
  band(0.684, 0.035, fog ? [0xfcaf13, 6, 0.89] : spot ? bezel : edge)
  band(0.658, 0.071, fog ? [0x79501b, 5] : bezel)
  band(0.583, 0.186, fog ? [0xaa721b, 5] : graphite, 0.006)
  band(0.538, 0.197, black)
  const aperture = fog ? 1 : windows ? 1.14 : spot ? 1.11 : 1
  band(0.519, 0.168, lacquer)
  band(0.487, 0.099, satin)
  band(0.467, 0.081, fog ? [0xdf9a2e, 5] : spot ? bezel : bright)
  band(0.447, 0.077, bezel)
  band(0.386 * aperture, 0.103, lacquer)
  band(0.355 * aperture, 0.075, fog ? [0xb08020, 6, 0.82] : iris)
  band(0.318 * aperture, 0.044, fog ? [0xffbd25, 6, 1.1] : windows ? edge : opal)
  band(0.261 * aperture, 0.013, fog ? [0xffdd59, 6, 1.08] : windows ? ice : edge)
  const core: Surface = fog ? [0xffeb96, 6, 1.15] : windows ? white : ice
  band(0.187 * aperture, -0.012, core)
  band(0.09 * aperture, -0.026, core)
  cap(b, segments, u => point(u, radius, depth), point(0, 0, -0.031), core)
  if (fog) {
    // Four short clips protect the yellow halo without masking its pupil.
    for (let i = 0; i < 4; i++) {
      // Tuck the foot back over the outside step on the barrel.
      const clip: Opening = (u, v, d = 0) =>
        point((i + 0.5) / 4 + 0.022 * (u - 0.5), 0.646 + v * 0.392, -0.19 + 0.166 * v * v + 0.181 * v ** 12 + d)
      b.grid(2, 6, (u, v) => clip(u, v, 0), graphite)
      b.grid(2, 6, (u, v) => clip(u, v, 0.067), mould)
      for (const end of [0, 1]) {
        b.grid(2, 1, (u, v) => clip(u, end, 0.067 * v), bezel)
        b.grid(1, 6, (u, v) => clip(end, v, 0.067 * u), bezel)
      }
    }
  }
  if (windows) {
    const dome = (u: number, v: number) => point(u, 0.944 * v, -0.165 * (1 - v * v))
    windows.grid(n, 7, (u, v) => dome(u, 1 - 0.938 * v), lens)
    cap(windows, segments, u => dome(u, 0.062), dome(0, 0), lens)
  }
}

// A rounded, rectangular projector with a pressed aluminium bowl. The
// shallow front optic follows the raked lamp glass. The rear of the cup
// carries on through the support behind it, without scaling the aperture.
export function matrixOptic(b: Batch, cell: Opening, exponent: 4 | 6 | 8 = 6) {
  const n = 14
  const right = sub(cell(1, 0.5), cell(0, 0.5)),
    up = sub(cell(0.5, 1), cell(0.5, 0))
  const shear = (right[0] * up[0] + right[1] * up[1]) / (right[0] ** 2 + right[1] ** 2)
  const barrel = (u: number, radius: number, d: number) => {
    const c = Math.cos(TAU * u),
      s = Math.sin(TAU * u)
    const k = (0.5 * radius) / (c ** exponent + s ** exponent) ** (1 / exponent)
    return cell(0.5 + k * (c - 0.72 * shear * s), 0.5 + k * s, d)
  }
  let r = 1,
    d = 0.066
  const band = (to: number, depth: number, mat: Surface) => {
    const steps = stripSegments(b, n, (u, v) => barrel(u, mix(r, to, v), mix(d, depth, v)), mat)
    r = to
    d = depth
    return steps
  }
  const steps = band(1, 0.025, bezel)
  cap(b, steps, u => barrel(u, 1, 0.066), barrel(0, 0, 0.066), black)
  band(0.978, 0.021, graphite)
  band(0.94, 0.018, alloy)
  band(0.898, 0.017, bright)
  band(0.845, 0.019, bezel)
  band(0.777, 0.028, iris)
  band(0.736, 0.026, satin)
  band(0.688, 0.017, opal)
  band(0.591, 0.012, edge)
  band(0.454, 0.009, ice)
  band(0.223, 0.007, white)
  cap(b, steps, u => barrel(u, r, d), barrel(0, 0, 0.006), white)
}

// Each cross-section spans the two sides of a mitre. The metal rail
// holds a convex, frosted diffuser with a cooler return on both edges.
type Cut = [number, number, number, number]
const profile: [number, number, Surface][] = [
  [0, 0.065, mould],
  [0, 0.02, bezel],
  [0.061, 0.016, alloy],
  [0.105, 0.016, satin],
  [0.105, 0.011, opal],
  [0.175, 0.008, edge],
  [0.321, 0.006, ice],
  [0.679, 0.006, white],
  [0.825, 0.008, ice],
  [0.895, 0.011, edge],
  [0.895, 0.016, opal],
  [0.939, 0.016, satin],
  [1, 0.02, alloy],
  [1, 0.065, bezel],
]
export function guide(b: Batch, lamp: Opening, ...path: Cut[]) {
  const closed = path[0] === path[path.length - 1]
  for (let j = 1; j < path.length; j++) {
    const a = path[j - 1],
      c = path[j]
    const point = (u: number, v: number, z: number) =>
      lamp(mix(mix(a[0], c[0], u), mix(a[2], c[2], u), v), mix(mix(a[1], c[1], u), mix(a[3], c[3], u), v), z)
    const n = Math.max(3, Math.ceil(Math.hypot(a[0] - c[0], a[1] - c[1]) * 14))
    for (let i = 0; i < profile.length; i++) {
      const [lo, z0] = profile[(i + profile.length - 1) % profile.length],
        [hi, z1, mat] = profile[i]
      b.grid(n, 1, (u, v) => point(u, mix(lo, hi, v), mix(z0, z1, v)), mat)
      for (const end of [0, 1]) {
        if (closed || (end ? j !== path.length - 1 : j !== 1)) continue
        b.tri(point(end, lo, z0), point(end, hi, z1), point(end, 0.5, 0.029), bezel)
      }
    }
  }
}
