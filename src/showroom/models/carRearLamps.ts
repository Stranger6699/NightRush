import { mix, TAU } from '../../game/math'
import { topSteps } from '../../graphics/carProfile'
import { carbon, darkMetal, gap } from './carShell'
import type { Batch, Surface, V } from '../../graphics/mesh'
import { VehicleBatch } from '../../graphics/vehicleBatch'

export type Patch = (u: number, v: number, lift?: number) => V
export const ruby: Surface = [0x970817, 7, 0.94]
export const red: Surface = [0xff1216, 7, 1.68]
export const led: Surface = [0xff3430, 7, 2.03]
const filament: Surface = [0xff8e71, 7, 1.91]
const glass: Surface = [0x48151c, 19]
const reverse: Surface = [0x8a97af, 27]

// Build the four edge returns and the back of a small captured light,
// reflector or bracket, rather than leaving a single suspended face.
export function insert(
  b: Batch,
  patch: Patch,
  nx: number,
  ny: number,
  depth: number,
  face: Surface,
  wall: Surface = carbon
) {
  b.grid(nx, ny, patch, face)
  b.grid(nx, ny, (u, v) => patch(u, v, -depth), wall)
  for (const end of [0, 1]) {
    b.grid(nx, 1, (u, v) => patch(u, end, -depth * v), wall)
    b.grid(1, ny, (u, v) => patch(end, v, -depth * u), wall)
  }
}

// Centres of the outer light guides, in the local coordinates of the rear panel.
export const lightCenters = [
  [0.703, 0.699],
  [0.692, 0.744],
  [0.59, 0.738],
  [0.77, 0.738],
  [0.706, 0.787],
  [0.694, 0.688],
  [0.589, 0.702],
  [0.711, 0.697],
] as const

// A machined radial section. The bezel, reflector and clear cover use
// the same azimuths, including the hub triangle fan after subdivision.
function radialOptic(segments: number, point: (u: number, r: number, h: number) => V) {
  function band(b: Batch, a: number, z: number, h: number, k: number, mat: Surface) {
    b.grid(segments, 1, (u, v) => point(u, mix(a, z, v), mix(h, k, v)), mat)
  }
  function dome(b: Batch, radius: number, lip: number, crown: number, mat: Surface) {
    const at = (u: number, t: number) => point(u, radius * t, mix(crown, lip, t * t))
    const end = 0.07
    b.grid(segments, 8, (u, v) => at(u, mix(1, end, v)), mat)
    const n = segments * 2
    for (let i = 0; i < n; i++) b.tri(at(0, 0), at(i / n, end), at((i + 1) / n, end), mat)
  }
  return { band, dome }
}

// SP. Keep nearly the same *physical* thickness along the long and
// short arcs of the oval light pipe. The clear central cell is wider
// in proportion than the outer gasket.
export function roadsterSocket(u: number, r: number, lift: number, face: Patch) {
  const [x, y] = lightCenters[6]
  const angle = Math.PI * 2 * u
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const dx = r * (0.176 + 0.066 * (1 - r)) * c * (1 + 0.219 * s * s)
  return face(x + dx, y - 0.07 + 0.098 * r * s * (1 + 0.396 * c * c) + 0.049 * dx, lift)
}

export function roadsterLamps(b: Batch, face: Patch, lenses: Batch) {
  const [x, y] = lightCenters[6]
  const lamp = radialOptic(36, (u, r, h) => roadsterSocket(u, r, h, face))
  const band = (a: number, z: number, h: number, k: number, mat: Surface) => lamp.band(b, a, z, h, k, mat)
  // The flange curls into a dark seat. One shallow lens encloses the
  // red annulus and the fluted reversing cell at its centre.
  band(1, 0.968, 0, -0.006, gap)
  band(0.968, 0.933, -0.006, 0.007, darkMetal)
  band(0.933, 0.912, 0.007, 0.009, [0x51404a, 5])
  lamp.dome(lenses, 0.912, 0.009, 0.029, glass)
  band(0.912, 0.892, 0.009, -0.004, [0x260813, 5])
  band(0.892, 0.837, -0.004, -0.002, [0x6f0711, 5])
  band(0.837, 0.786, -0.002, 0.003, ruby)
  band(0.786, 0.731, 0.003, 0.007, red)
  band(0.731, 0.708, 0.007, 0.008, led)
  band(0.708, 0.68, 0.008, 0.008, [0xff9260, 7, 1.83])
  band(0.68, 0.65, 0.008, 0.007, [0xff3814, 7, 1.84])
  band(0.65, 0.6, 0.007, 0.004, red)
  band(0.6, 0.548, 0.004, 0, ruby)
  band(0.548, 0.459, 0, -0.012, [0x4a0510, 5])
  band(0.459, 0.41, -0.012, -0.004, [0x301a23, 5])
  band(0.41, 0.381, -0.004, -0.001, [0x726369, 5])
  lamp.dome(b, 0.381, -0.001, -0.012, [0x352b34, 5])
  // A row of pressed prisms gives the reverse optic its own highlight
  // even when the running lights are switched off.
  for (let i = -5; i <= 5; i++) {
    const rib: Patch = (u, v, d = 0) => {
      const dx = 0.0137 * i + 0.0129 * (u - 0.5)
      const dy = 0.058 * (v - 0.5) * (1 - 0.48 * (dx / 0.076) ** 4)
      const h = 0.002 * Math.sin(Math.PI * u) - 0.002 * (2 * v - 1) ** 2
      return face(x + dx, y - 0.07 + dy + 0.049 * dx, h + d)
    }
    insert(b, rib, 3, 3, 0.016, [0x61525a, 27], darkMetal)
  }
}

// An opening is cut from the lamp panel first. The same curve then
// locates the seal, lens rim and walls of the reflector cavity. At the
// centre of a spanning light there is no wall between the two halves.
const blackChrome: Surface = [0x2b2631, 5]
const claret: Surface = [0x350918, 5]
const smoked: Surface = [0x160f17, 2]
export const trayRows = 10

type Tray = { b: Batch; lenses: Batch; face: Patch; panel: Patch }

function border(
  b: Batch,
  nx: number,
  ny: number,
  steps: number,
  point: (u: number, v: number, t: number) => V,
  mat: Surface,
  spans = false
) {
  for (const e of [0, 1]) {
    b.grid(nx, steps, (u, t) => point(u, e, t), mat)
    if (e || !spans) b.grid(ny, steps, (v, t) => point(e, v, t), mat)
  }
}

function opening(tray: Tray, start: number, end: number, rim?: Patch, spans = false) {
  const { b, face, panel } = tray
  const nx = end - start
  const outer = (u: number, v: number) => panel(mix(start, end, u) / topSteps, v)
  if (!rim) return b.grid(nx, trayRows, outer, smoked)
  border(
    b,
    nx,
    trayRows,
    5,
    (u, v, t) => {
      const a = outer(u, v)
      const c = rim(u, v)
      return face(mix(a[0], c[0], t), mix(a[1], c[1], t))
    },
    smoked,
    spans
  )
}

// Boxed optics use a continuous cover, including the ends. Recess
// depth is independent of the thickness of the glass edge.
function chamber(
  b: Batch,
  lenses: Batch,
  rim: Patch,
  nx: number,
  ny: number,
  dx: number,
  dy: number,
  depth: number,
  height: number,
  back: Surface = smoked
) {
  const at = (u: number, v: number, t: number, h: number) =>
    rim(mix(dx * t, 1 - dx * t, u), mix(dy * t, 1 - dy * t, v), h)
  const ledge = 0.42 * height
  border(b, nx, ny, 1, (u, v, t) => at(u, v, 0.47 * t, -0.002 * t), gap)
  border(b, nx, ny, 1, (u, v, t) => at(u, v, 0.47 + 0.53 * t, mix(-0.002, ledge, t)), blackChrome)
  const inner: Patch = (u, v, h = 0) => at(u, v, 1, h)
  border(b, nx, ny, 2, (u, v, t) => inner(u, v, mix(ledge, -depth, t)), blackChrome)
  b.grid(nx, ny, (u, v) => inner(u, v, -depth), back)
  lenses.grid(
    nx,
    ny,
    (u, v) => {
      const crown = (1 - (2 * u - 1) ** 4) * (1 - (2 * v - 1) ** 2)
      return inner(u, v, mix(ledge, height, crown))
    },
    glass
  )
  return inner
}

// Subtle compound corner radii on the face and on its returns. The
// map keeps a positive Jacobian even at the four corner vertices.
function roundRect(u: number, v: number, n: number) {
  const x = 2 * u - 1,
    y = 2 * v - 1
  const r = (1 + 0.87 * (x * y) ** n) ** (-1 / n)
  return [r * x, r * y]
}

// A row of individual folded reflectors beneath a single cover. Each
// vane seats in the back wall and has its own narrow prismatic centre.
function louvre(b: Batch, unit: Patch, shine: Surface = led, tint: Surface = ruby) {
  insert(b, unit, 2, 3, 0.018, tint, claret)
  insert(
    b,
    (u, v, h = 0) => unit(0.19 + 0.62 * u, 0.057 + 0.886 * v, 0.002 + 0.002 * Math.sin(Math.PI * u) + h),
    3,
    2,
    0.006,
    shine,
    claret
  )
}

// Horizontal and diagonal light guides share a moulded red reflector
// under a larger cover. Close both ends with the *same* cross-section.
function guide(b: Batch, path: Patch, steps: number) {
  const shape = [
    [0, -0.006, claret],
    [0.067, -0.002, ruby],
    [0.216, 0, red],
    [0.389, 0.0011, red],
    [0.45, 0.0016, led],
    [0.541, 0.0016, filament],
    [0.639, 0.0012, led],
    [0.815, 0.0006, red],
    [0.947, -0.002, ruby],
    [1, -0.006, claret],
  ] as const
  const seat = -0.023
  for (let j = 1; j < shape.length; j++) {
    const [a, h] = shape[j - 1],
      [c, k, material] = shape[j]
    b.grid(steps, 1, (u, v) => path(u, mix(a, c, v), mix(h, k, v)), material)
    b.grid(steps, 1, (u, v) => path(u, mix(a, c, v), seat), gap)
    for (const e of [0, 1]) b.grid(1, 1, (u, v) => path(e, mix(a, c, v), mix(seat, mix(h, k, v), u)), claret)
  }
  for (const e of [0, 1]) b.grid(steps, 1, (u, v) => path(u, e, mix(-0.006, seat, v)), claret)
}

// The little outboard flick is an independent lamp, not the cut end of
// the main strip. Shape it in the actual double-curved quarter coordinates.
export function markerLamp(b: Batch, lenses: Batch, m: number, quarter: Patch) {
  const nx = 8
  const length = [0.943, 0.928, 0.922, 0.954, 0.927, 0.891, 0, 0.899][m]
  const land = [0.045, 0.014, 0.031, 0.022, 0.016, 0.009, 0, 0.009][m]
  const arc = [0.007, 0.004, 0.011, 0.004, 0.003, 0.001, 0, 0.004][m]
  const width = [0.036, 0.019, 0.032, 0.045, 0.021, 0.023, 0, 0.028][m]
  // Both edges of the seal follow the quarter's upper shoulder. A
  // constant absolute height on the high rear fenders would cross
  // the aluminium lip as it rolls into the centre of the tail.
  const start = quarter(0.055, 1)[1] - quarter(0.055, 0.5)[1] - 0.145 * width
  const uv = (u: number, v: number) => {
    const x = mix(0.055, length, u)
    const low = quarter(x, 0)[1],
      span = quarter(x, 1)[1] - low
    const w = width * (0.29 + 0.37 * Math.sin(Math.PI * u) + (m === 3 ? 0.632 : 0.493) * u)
    const gap = mix(start, land, u) - 0.4 * arc * Math.sin(Math.PI * u)
    return [x, 1 - (gap + (1 - v) * w) / span]
  }
  border(
    b,
    nx,
    trayRows,
    4,
    (u, v, t) => {
      const [x, y] = uv(u, v)
      return quarter(mix(u, x, t), mix(v, y, t))
    },
    smoked
  )
  const socket: Patch = (u, v, h = 0) => {
    const [x, y] = uv(u, v)
    return quarter(x, y, h)
  }
  const inner = chamber(b, lenses, socket, nx, trayRows, 0.027, 0.067, 0.012, 0.01, claret)
  guide(b, (u, v, d = 0) => inner(0.025 + 0.95 * u, 0.079 + 0.842 * v, d - 0.003), nx)
}

// R7. Each circle has a true pierced surround and a nested dark pupil.
// Six horizontal and ten vertical grid intervals give 32 stations around
// the aperture, with matching ring and lens samples after subdivision.
function roundLamps(tray: Tray) {
  const { b, lenses, face } = tray
  const [outer, y] = lightCenters[0]
  const nx = 6
  const n = 2 * (nx + trayRows)
  for (const [start, x, radius] of [
    [nx, 0.447, 0.105],
    [2 * nx, outer, 0.119],
  ]) {
    const point = (u: number, r: number, h: number) =>
      face(x + radius * r * Math.cos(TAU * u), y + radius * r * Math.sin(TAU * u), h)
    opening(tray, start, start + nx, (u, v) => {
      const a = ((u - 0.5) * nx) / n
      const t =
        v === 0
          ? 0.75 + a
          : v === 1
            ? 0.25 - a
            : u === 0
              ? 0.5 + ((0.5 - v) * trayRows) / n
              : 1 + ((v - 0.5) * trayRows) / n
      return point(t, 1, 0)
    })
    const lamp = radialOptic(n, point)
    const band = (r: number, t: number, h: number, k: number, mat: Surface) => {
      if (!(b instanceof VehicleBatch) || typeof mat === 'number' || mat[1] !== 7)
        return lamp.band(b, r, t, h, k, mat)
      // Project the whole illuminated section into one continuous disc.
      // Its tiny prisms become a filtered pattern in the chase camera.
      b.grid(
        n,
        1,
        (u, v) => point(u, mix(r, t, v), mix(h, k, v)),
        mat,
        p => [3 + (p[0] - x) / radius, 3 + (p[1] - y) / radius]
      )
    }
    band(1, 0.975, 0, -0.004, gap)
    band(0.975, 0.941, -0.004, 0.009, blackChrome)
    band(0.941, 0.915, 0.009, 0.011, [0x443642, 5])
    lamp.dome(lenses, 0.915, 0.011, 0.028, glass)
    band(0.915, 0.877, 0.011, -0.006, claret)
    band(0.877, 0.837, -0.006, 0.001, ruby)
    band(0.837, 0.803, 0.001, 0.004, red)
    band(0.803, 0.672, 0.004, 0.004, [0xc30a10, 7, 1.11])
    band(0.672, 0.631, 0.004, 0.007, red)
    band(0.631, 0.603, 0.007, 0.008, [0xff6244, 7, 1.79])
    band(0.603, 0.568, 0.008, 0.006, red)
    band(0.568, 0.525, 0.006, -0.002, ruby)
    band(0.525, 0.37, -0.002, -0.016, claret)
    band(0.37, 0.333, -0.016, -0.012, [0x65242d, 5])
    band(0.333, 0.286, -0.012, -0.008, blackChrome)
    band(0.286, 0.267, -0.008, -0.015, gap)
    lamp.dome(b, 0.267, -0.015, -0.007, [0x1b0d14, 2])
    if (b instanceof VehicleBatch) continue
    for (let i = 0; i < n; i++) {
      const diode: Patch = (u, v, h = 0) => {
        const [a, c] = roundRect(u, v, 4)
        return point((i + 0.5 + 0.343 * a) / n, 0.736 + 0.047 * c, 0.006 + 0.0014 * (1 - a * a) + h)
      }
      insert(b, diode, 3, 2, 0.004, [0xff4f3c, 7, 1.44], ruby)
    }
  }
  const window: Patch = (u, v, h = 0) => {
    const [a, c] = roundRect(u, v, 8)
    return face(0.247 + 0.047 * a + 0.004 * c, 0.655 + 0.022 * c + 0.0016 * a, h)
  }
  opening(tray, 0, nx, window)
  const socket = chamber(b, lenses, window, nx, trayRows, 0.046, 0.116, 0.014, 0.009, blackChrome)
  for (let i = 0; i < 10; i++)
    insert(
      b,
      (u, v, h = 0) =>
        socket(0.1 * i + 0.008 + 0.084 * u, 0.066 + 0.868 * v, -0.006 + 0.0017 * Math.sin(Math.PI * u) + h),
      3,
      2,
      0.011,
      reverse,
      blackChrome
    )
}

// GT. The three pressed-steel sockets have the same rake, including
// the gaps between them. A narrow rectangular guide surrounds a deep
// dark centre. A rounded transparent blade seals each unit separately.
function verticalLamps(tray: Tray) {
  const { b, lenses, face } = tray
  const [cx, cy] = lightCenters[2]
  opening(tray, 0, 6)
  for (let j = -1; j <= 1; j++) {
    const nx = 4
    const socket: Patch = (u, v, h = 0) => {
      const [x, y] = roundRect(u, v, 12)
      return face(cx + 0.143 * j + 0.026 * y + 0.054 * x, cy + 0.114 * y + 0.004 * j + 0.002 * x, h)
    }
    const start = 10 + 4 * j
    opening(tray, start, start + nx, socket)
    const at = (u: number, v: number, r: number, h: number) =>
      socket(mix(r, 1 - r, u), mix(0.474 * r, 1 - 0.474 * r, v), h)
    let r = 0,
      h = 0
    const band = (edge: number, height: number, material: Surface) => {
      border(b, nx, trayRows, 1, (u, v, t) => at(u, v, mix(r, edge, t), mix(h, height, t)), material)
      r = edge
      h = height
    }
    band(0.031, -0.004, gap)
    band(0.065, 0.009, blackChrome)
    band(0.092, 0.011, [0x756670, 5])
    const lensEdge = r
    lenses.grid(
      nx,
      trayRows,
      (u, v) => at(u, v, lensEdge, 0.011 + 0.012 * (1 - (2 * u - 1) ** 2) * (1 - (2 * v - 1) ** 6)),
      glass
    )
    band(0.127, 0, claret)
    band(0.149, 0.002, ruby)
    band(0.192, 0.004, red)
    band(0.207, 0.005, led)
    band(0.232, 0.006, [0xff7a51, 7, 1.74])
    band(0.26, 0.005, red)
    band(0.278, 0.001, ruby)
    band(0.304, -0.009, claret)
    band(0.327, -0.013, [0x351419, 5])
    b.grid(nx, trayRows, (u, v) => at(u, v, r, h - 0.003 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v)), [
      0x340911,
      j === -1 && b instanceof VehicleBatch ? 27 : 2,
    ])
  }
}

// RS. Nine optical cells in a single sealed square carrier. Two smoked
// clear cells occupy the middle row. Each red pixel has a faceted cup
// around a smaller, round source, also visible through the short inboard bar.
function pixelLamps(tray: Tray) {
  const { b, lenses, face } = tray
  const [outer, cy] = lightCenters[3]
  const tower: Patch = (u, v, h = 0) => {
    const [x, y] = roundRect(u, v, 10)
    return face(outer - 0.083 + 0.137 * x + 0.004 * y, cy + 0.14 * y, h)
  }
  opening(tray, 11, 18, tower)
  const base = chamber(b, lenses, tower, 7, trayRows, 0.022, 0.021, 0.018, 0.019, gap)
  function pixel(cell: Patch, clear: boolean) {
    const at = (u: number, v: number, r: number, h: number) => {
      const [x, y] = roundRect(u, v, 8)
      return cell(0.5 + 0.5 * r * x, 0.5 + 0.5 * r * y, h)
    }
    b.grid(3, 3, (u, v) => at(u, v, 1, -0.021), gap)
    border(b, 3, 3, 1, (u, v, t) => at(u, v, 1 - 0.065 * t, mix(-0.021, -0.004, t)), clear ? blackChrome : claret)
    border(b, 3, 3, 1, (u, v, t) => at(u, v, 0.935 - 0.071 * t, mix(-0.004, -0.001, t)), clear ? darkMetal : ruby)
    border(
      b,
      3,
      3,
      1,
      (u, v, t) => at(u, v, 0.864 - 0.135 * t, -0.001 - 0.002 * t),
      clear ? [0x51464d, 27] : [0xe50816, 7, 1.17]
    )
    border(
      b,
      3,
      3,
      2,
      (u, v, t) => at(u, v, 0.729 - 0.446 * t, -0.003 - 0.006 * t * t),
      clear ? [0x64565d, 27] : [0xff2232, 7, 1.14]
    )
    border(
      b,
      3,
      3,
      1,
      (u, v, t) => at(u, v, 0.283 - 0.114 * t, mix(-0.009, 0.001, t)),
      clear ? blackChrome : [0xfa2534, 7, 1.32]
    )
    b.grid(
      3,
      3,
      (u, v) => at(u, v, 0.169, 0.001 + 0.002 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v)),
      clear ? reverse : [0xff574a, 7, 1.73]
    )
  }
  for (let row = 0; row < 3; row++)
    for (let column = 0; column < 3; column++) {
      const cell: Patch = (u, v, h = 0) => base((column + 0.031 + 0.938 * u) / 3, (row + 0.031 + 0.938 * v) / 3, h)
      pixel(cell, row === 1 && column < 2)
    }
  const lateral: Patch = (u, v, h = 0) => {
    const [x, y] = roundRect(u, v, 10)
    return face(0.384 + 0.125 * x, 0.813 + 0.025 * y + 0.001 * x, h)
  }
  opening(tray, 0, 11, lateral)
  const row = chamber(b, lenses, lateral, 11, trayRows, 0.012, 0.07, 0.018, 0.013, gap)
  for (let i = 0; i < 3; i++) pixel((u, v, h = 0) => row((i + 0.039 + 0.922 * u) / 3, 0.034 + 0.932 * v, h), false)
}

// S9. The rounded returns are part of the same aperture as the rails.
// Reserve two stations on each straight side for the start of the turn.
// The horizontal rails and rounded end then share their corner vertices.
function racetrackLamps(tray: Tray) {
  const { b, lenses, face } = tray
  const [cx, top] = lightCenters[4]
  const cy = top - 0.09
  const at = (u: number, v: number, r: number, h: number) => {
    const q = u * topSteps,
      end = topSteps - 2,
      y = 2 * v - 1
    if (q <= end) return face((cx * q) / end, cy + y * r, h)
    const t = (q - end) / 2,
      a = (Math.PI * t) / 6,
      c = (Math.PI * y) / 3
    const dx = Math.sin(a) + t * (Math.cos(c) - 0.5)
    const dy = y * Math.cos(a) + t * (Math.sin(c) - y * Math.cos(Math.PI / 6))
    return face(cx + r * dx, cy + r * dy, h)
  }
  let r = 0.118,
    h = 0
  opening(tray, 0, topSteps, (u, v) => at(u, v, r, h), true)
  const band = (next: number, z: number, m: Surface) => {
    border(b, topSteps, trayRows, 1, (u, v, t) => at(u, v, mix(r, next, t), mix(h, z, t)), m, true)
    r = next
    h = z
  }
  band(0.116, -0.003, gap)
  band(0.112, 0.006, blackChrome)
  border(
    lenses,
    topSteps,
    trayRows,
    6,
    (u, v, t) => at(u, v, mix(0.112, 0.068, t), 0.006 + 0.01 * Math.sin(Math.PI * t)),
    glass,
    true
  )
  band(0.11, -0.003, claret)
  band(0.107, 0, ruby)
  band(0.097, 0.002, red)
  band(0.092, 0.004, led)
  band(0.088, 0.004, [0xff8656, 7, 1.87])
  band(0.084, 0.003, led)
  band(0.073, 0, red)
  band(0.07, -0.003, ruby)
  band(0.068, 0.006, claret)
  band(0.065, 0.003, blackChrome)
  lenses.grid(
    topSteps,
    trayRows,
    (u, v) => at(u, v, 0.065, 0.003 + 0.011 * (1 - (2 * v - 1) ** 4) * (1 - u ** 12)),
    glass
  )
  band(0.063, -0.008, gap)
  b.grid(topSteps, trayRows, (u, v) => at(u, v, r, h), smoked)
  for (let i = 0; i < 8; i++) {
    const x = 0.332 + 0.048 * i
    const vane: Patch = (u, v, d = 0) =>
      face(x + u * 0.017 + v * 0.032, cy - 0.039 + 0.078 * v, -0.006 + 0.002 * u + d)
    const tint: Surface = i < 5 ? [0x8d2920, 5] : [0x5a4844, 5]
    const light: Surface = i < 5 ? [0xff735c, 7, 1.42] : [0xb08072, b instanceof VehicleBatch ? 27 : 5]
    louvre(b, vane, light, tint)
  }
}

// Each wedge has two distinct silhouettes: the opening in the black
// carrier, then the much narrower optical guides under its clear cover.
// All secondary blades and prisms are laid out in that opening's own
// coordinates, so that even the outer tips follow the quarter in depth.
function sweptLamps(tray: Tray, m: number) {
  const { b, lenses, face } = tray
  const vx = m === 1,
    lm = m === 5
  const box: Patch = (u, v, h = 0) => {
    const start = vx ? 0.019 + 0.135 * (1 - v) : lm ? 0.195 + 0.049 * (1 - v) : 0.158 + 0.028 * v
    const end = vx ? 0.876 : 0.902
    const bevel = ((2 * u - 1) * (2 * v - 1)) ** 8
    const x = mix(start, end, u - 0.0041 * (2 * u - 1) * bevel)
    const r = x / end
    const low = vx ? 0.636 + 0.059 * r ** 5 : lm ? 0.592 + 0.006 * r ** 5 : 0.562 + 0.012 * r ** 5
    const high = (vx ? 0.765 : lm ? 0.741 : 0.735) + 0.012 * r * r
    return face(x, mix(low, high, v - 0.018 * (2 * v - 1) * bevel), h)
  }
  opening(tray, 0, topSteps, box)
  const inner = chamber(
    b,
    lenses,
    box,
    topSteps,
    trayRows,
    0.005,
    0.023,
    0.021,
    0.017,
    vx ? [0x25232a, 13] : smoked
  )
  const optic: Patch = (u, v, h = 0) => inner(u, v, h - 0.005)
  const line = (x: number) => (vx ? 0.633 + 0.083 * x : lm ? 0.508 + 0.361 * x * x : 0.555 + 0.241 * x)
  const width = (x: number) => (vx ? 0.329 - 0.118 * x : lm ? 0.251 - 0.12 * x : 0.241 - 0.097 * x)
  const lip = (x: number) => line(x) - 0.5 * width(x)
  guide(
    b,
    (u, v, h = 0) => {
      const x = mix(
        vx ? 0.024 + 0.07 * (1 - v) : lm ? 0.033 + 0.098 * (1 - v) : 0.022 + 0.057 * v,
        0.985 - 0.043 * (1 - v),
        u
      )
      return optic(x, lip(x) + v * width(x), h)
    },
    28
  )
  if (!lm) {
    const inside = vx ? 0.59 : 0.481
    guide(
      b,
      (u, v, h = 0) => {
        const x = mix(inside + (vx ? 0.026 : -0.068) * v, 0.922 + 0.022 * v, u)
        const f = (x - inside) / (0.944 - inside)
        const height = mix(vx ? 0.111 : 0.212, 0.034, f)
        const y = lip(x) - 0.021 - (vx ? 0.382 : 0.249) * (1 - f) - height * (1 - v)
        return optic(x, y, h)
      },
      17
    )
  }
  const count = vx ? 7 : lm ? 8 : 3
  for (let i = 0; i < count; i++) {
    const vane: Patch = (u, v, h = 0) => {
      const x = vx
        ? 0.26 + 0.041 * i + 0.016 * u + 0.047 * (1 - v)
        : lm
          ? 0.16 + 0.073 * i + 0.041 * u + (0.094 + 0.004 * i) * v
          : 0.156 + 0.066 * i + 0.035 * u + 0.043 * v
      const lower = vx ? 0.188 - 0.017 * i : lm ? 0.116 - 0.0038 * i : 0.063
      const upper = vx ? lip(x) - 0.043 : lm ? lip(x) - 0.053 - 0.007 * i : 0.324
      return optic(x, mix(lower, upper, v), h - 0.001 + 0.0015 * u)
    }
    louvre(b, vane, [0xff4539, 7, lm ? 1.56 : 1.32], red)
  }
  // A reversing projector tucks under the outer end of each swept
  // guide. VX has separate clear units built into the diffuser.
  if (!vx && b instanceof VehicleBatch)
    for (let i = 0; i < 6; i++) {
      const rib: Patch = (u, v, h = 0) =>
        optic(
          0.846 + 0.016 * (i + 0.93 * u) + 0.008 * v,
          0.098 + 0.148 * v,
          -0.003 + 0.002 * Math.sin(Math.PI * u) + h
        )
      insert(b, rib, 3, 2, 0.016, reverse, darkMetal)
    }
}

export function lampModules(b: Batch, lenses: Batch, m: number, face: Patch, panel: Patch) {
  const tray = { b, lenses, face, panel }
  if (m === 0) return roundLamps(tray)
  if (m === 2) return verticalLamps(tray)
  if (m === 3) return pixelLamps(tray)
  if (m === 4) return racetrackLamps(tray)
  return sweptLamps(tray, m)
}

// Adapt the relatively coarse trailing edge of a foil to the finer
// stop-light rim. Both skins terminate on this edge; no cap is hidden
// behind the lens. XR and VX use the same seal on their undertray lights.
export function stopLamp(
  b: Batch,
  lenses: Batch,
  outer: Patch,
  columns: number,
  options: { full?: boolean; diffuser?: boolean; clear?: boolean } = {}
) {
  const { full, diffuser, clear } = options
  const margin = diffuser ? 0.152 : 0.102
  const rim = (u: number, v: number, t: number, d: number) => {
    const x = full ? 2 * u - 1 : u
    const corner = (x * (2 * v - 1)) ** 4
    const edge = (0.018 + 0.003 * corner) * t
    const inset = (margin + 0.009 * corner) * t
    const p = outer(mix(full ? edge : 0, 1 - edge, u), mix(inset, 1 - inset, v))
    p[2] += d
    return p
  }
  const lip = (u: number, v: number) => rim(u, v, 1, 0.001)
  const joint = (n: number, path: (s: number, inside: boolean) => V) => {
    for (let i = 0; i < n; i++) {
      const a = i / n,
        c = (i + 1) / n
      const left = path(a, false),
        right = path(c, false),
        mid = path(0.5 * (a + c), true)
      b.tri(left, right, mid, blackChrome)
      b.tri(left, mid, path(a, true), blackChrome)
      b.tri(right, path(c, true), mid, blackChrome)
    }
  }
  for (const e of [0, 1]) {
    joint(columns, (u, inside) => (inside ? lip : outer)(u, e))
    if (e || full) {
      if (diffuser) b.grid(2, 1, (v, t) => rim(e, v, t, 0.001 * t), blackChrome)
      else joint(1, (v, inside) => (inside ? lip : outer)(e, v))
    }
  }
  border(
    b,
    columns,
    2,
    1,
    (u, v, t) => rim(u, v, 1 + 0.129 * t, 0.001 - 0.004 * t),
    clear ? darkMetal : claret,
    !full
  )
  border(
    b,
    columns,
    2,
    1,
    (u, v, t) => rim(u, v, 1.129 + 0.227 * t, -0.003 + 0.001 * t),
    clear ? darkMetal : ruby,
    !full
  )
  for (let i = 0; i < columns * 2; i++) {
    const material: Surface = clear
      ? [0xa99da2, b instanceof VehicleBatch ? 27 : 5]
      : i % 2
        ? [0xfd2321, 7, 1.57]
        : red
    b.grid(
      1,
      2,
      (u, v) => rim((i + u) / (2 * columns), v, 1.356, -0.002 + 0.00043 * Math.sin(Math.PI * v)),
      material
    )
  }
  lenses.grid(
    columns,
    2,
    (u, v) => {
      const x = full ? 2 * u - 1 : u
      return rim(u, v, 1, 0.001 + 0.0018 * (1 - x ** 12) * (1 - (2 * v - 1) ** 2))
    },
    clear ? [0x8892a2, 19] : glass
  )
}
