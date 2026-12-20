import { mix, smooth, TAU } from '../game/math'
import { endSection, profiles, sideSteps, sillHeight, topSteps } from './carProfile'
import {
  finLamps,
  glass,
  led,
  lightCenters,
  pixelLamps,
  racetrackLamps,
  red,
  roadsterLamps,
  ruby,
  spyderLamps,
  type Patch,
} from './carRearLamps'
import { crown, deckPaint, gap, outer, paint, type Shell } from './carShell'
import { type Batch, type Surface, type V } from './mesh'

const graphite: Surface = [0x17191f, 4]
const trim: Surface = [0x343746, 5]
const steel: Surface = [0x9dabb9, 5]
const smoked: Surface = [0x240e19, 2]
const mesh: Surface = [0x353545, 13]
const black = 0x07070d
const reverse: Surface = [0xaf9da2, 5]
const rows = sideSteps * 2
const apron = 5 / 24

// Each return from the last shell section has its own plan and elevation.
// Wheel and seam heights locate the two ends of the bumper joint.
const bumpers = [
  { drop: 0.062, plate: 0.06, inset: 0.085, radius: 0.048, lift: 0.088, wheelY: 0.491, seamY: 0.536 },
  { drop: 0.062, plate: 0.018, inset: 0.088, radius: 0.048, lift: 0.088, wheelY: 0.508, seamY: 0.592 },
  { drop: 0.019, plate: 0.083, inset: 0.073, radius: 0.026, lift: 0.152, wheelY: 0.521, seamY: 0.554 },
  { drop: 0.042, plate: 0.079, inset: 0.063, radius: 0.033, lift: 0.061, wheelY: 0.541, seamY: 0.564 },
  { drop: 0.034, plate: 0.092, inset: 0.083, radius: 0.039, lift: 0.132, wheelY: 0.496, seamY: 0.529 },
  { drop: 0.062, plate: 0.013, inset: 0.078, radius: 0.041, lift: 0.078, wheelY: 0.511, seamY: 0.569 },
  { drop: 0.053, plate: 0.048, inset: 0.064, radius: 0.068, lift: 0.066, wheelY: 0.467, seamY: 0.501 },
  { drop: 0.058, plate: 0.019, inset: 0.078, radius: 0.057, lift: 0.097, wheelY: 0.512, seamY: 0.55 },
]

const diffusers = [
  { lip: 0.102, reach: 0.157, height: 0.213, fins: [0.087, 0.264, 0.435] },
  { lip: 0.145, reach: 0.198, height: 0.257, fins: [0.131, 0.31, 0.518, 0.723] },
  { lip: 0.102, reach: 0.157, height: 0.185, fins: [0.201, 0.442] },
  { lip: 0.077, reach: 0.14, height: 0.201, fins: [0.222, 0.608] },
  { lip: 0.113, reach: 0.169, height: 0.219, fins: [0.127, 0.314, 0.785] },
  { lip: 0.177, reach: 0.235, height: 0.275, fins: [0.084, 0.268, 0.429, 0.63, 0.81] },
  { lip: 0.073, reach: 0.115, height: 0.182, fins: [0.146, 0.32] },
  { lip: 0.163, reach: 0.224, height: 0.275, fins: [0.066, 0.219, 0.465, 0.492, 0.738, 0.846] },
]

// Positions on the right half of the car. Mirror for the left-hand flares.
export function taillight(m: number): V {
  const [x, y] = lightCenters[m]
  return rearPanel(m).face(x, y, 0.069)
}

export function exhausts(m: number): V[] {
  const z = profiles[m].length
  if (m === 1) return [[0.43, 0.515, z + 0.099]]
  if (m === 2) return [[0.646, 0.237, z + 0.124]]
  if (m === 3) return [[0.103, 0.241, z + 0.183]]
  if (m === 4)
    return [
      [0.513, 0.241, z + 0.155],
      [0.675, 0.241, z + 0.141],
    ]
  if (m === 5) return [[0.442, 0.474, z + 0.084]]
  if (m === 6) return [[0.525, 0.229, z + 0.127]]
  if (m === 7) return [[0.408, 0.441, z + 0.093]]
  return [
    [0.572, 0.242, z + 0.135],
    [0.708, 0.242, z + 0.119],
  ]
}

function rearPanel(m: number) {
  const section = endSection(m, 1)
  const { drop, plate, inset, radius } = bumpers[m]
  const z = profiles[m].length
  const bottom = sillHeight
  const cap = section.height - drop
  const yAt = (v: number) => mix(bottom, cap, v)
  const plateY = yAt(10 / 24)
  const plateZ = z + plate
  const w = section.width - inset
  const width = (y: number) => w - 0.042 * (1 - (y - bottom) / (cap - bottom)) ** 3
  const face: Patch = (x, y, lift = 0) => {
    const a = x / width(y)
    const corner = radius * a * a + 0.058 * a ** 9
    const ledge = smooth(cap - 0.068, cap, y)
    // The fastback carries its undercut up to the engine exhausts. On the
    // muscle car the chrome bumper sits farther back than the light panel.
    const bumper =
      m === 2
        ? smooth(0.215, 0.36, y) * (1 - smooth(0.506, 0.598, y))
        : smooth(0.16, 0.391, y) * (1 - smooth(0.447, 0.574, y))
    let depth = 0.052 + 0.08 * bumper + (m === 2 ? 0.077 : 0.041) * ledge
    if (m === 1) depth = 0.027 + 0.089 * smooth(0.14, 0.32, y) - 0.108 * smooth(0.347, 0.498, y) + 0.065 * ledge
    if (m === 3) depth = 0.047 + 0.089 * bumper + 0.034 * ledge + 0.014 * smooth(0.48, 0.82, y)
    if (m === 4) depth = 0.044 + 0.094 * bumper + 0.079 * ledge
    if (m === 5)
      depth =
        0.035 + 0.065 * smooth(0.15, 0.264, y) - 0.112 * smooth(0.279, 0.396, y) + 0.048 * smooth(0.59, 0.76, y)
    if (m === 6) depth = 0.039 + 0.069 * bumper + 0.026 * ledge
    if (m === 7)
      depth =
        0.018 + 0.072 * smooth(0.14, 0.295, y) - 0.104 * smooth(0.29, 0.394, y) + 0.061 * smooth(0.487, 0.729, y)
    // Finish the S9 plate recess below its low, continuous light guide.
    const well = smooth(0.322, 0.232, x) * smooth(m === 4 ? 0.107 : 0.122, 0.087, Math.abs(y - plateY))
    return [x, y, mix(z + depth - corner, plateZ, well) + lift]
  }
  return { w, z, cap, plateY, plateZ, face, width, yAt }
}

// A cubic return from the last transverse section to the back of the car.
// Match the tangent of each longitudinal strip at the first control point.
function rearSkin(body: Shell) {
  const { m, finish, sideHeight, side, top } = body
  const panel = rearPanel(m)
  const { face, width, yAt, cap, w } = panel
  const step = 0.001
  const bridge = (p: V, prev: V, q: V, edge: number, t: number): V => {
    const dx = p[0] - q[0]
    const a = t * t * (3 - 2 * t)
    const b = (3 * t * (1 - t) ** 2 * 0.53 * (q[2] - p[2])) / step
    const c = 3 * t * t * (1 - t)
    const rise = bumpers[m].lift * (1 - edge)
    return [
      mix(p[0], q[0], a) + ((p[0] - prev[0]) * b + 0.55 * dx * edge * c),
      mix(p[1], q[1], a) + (p[1] - prev[1]) * b + rise * c,
      mix(p[2], q[2], a) + step * b + mix(0.017, -0.036, edge) * c,
    ]
  }
  const deck: Patch = (u, t, lift = 0) => {
    const p = bridge(top(finish, u), top(finish - step, u), face(u * w, cap), u ** 8, t)
    p[1] += lift
    p[2] += t ** 4 * lift
    return p
  }
  // The bumper needs twice as many rows as the quarter panel. Its extra
  // vertices land exactly on the straight edges of the neighbouring mesh.
  const seam = (z: number) => {
    const h = sideHeight(z)
    const x = Array.from({ length: sideSteps + 1 }, (_, i) => side(z, mix(sillHeight, h, i / sideSteps))[0])
    return (v: number): V => {
      const i = Math.min(sideSteps - 1, Math.floor(v * sideSteps))
      const t = v * sideSteps - i
      const y = mix(sillHeight, h, v)
      // Keep the panel tangent at both ends and its chord at the midpoint.
      const chord = mix(x[i], x[i + 1], t)
      return [mix(chord, side(z, y)[0], (2 * t - 1) ** 2), y, z]
    }
  }
  const atEdge = seam(finish),
    before = seam(finish - step)
  const quarter: Patch = (t, v, lift = 0) => {
    const y = yAt(v)
    const p = bridge(atEdge(v), before(v), face(width(y), y), 1, t)
    p[0] += (1 - t * t) * lift
    p[2] += t * lift
    return p
  }
  return { ...panel, quarter, deck }
}
type Skin = ReturnType<typeof rearSkin>

function coachwork(b: Batch, s: Skin, body: Shell) {
  const { width, face, quarter, deck, yAt } = s
  const panel: Patch = (u, v) => {
    const y = yAt(v)
    return face(u * width(y), y)
  }
  // Identical rows on both sides of the corner keep the far mesh closed.
  const skin = (nx: number, patch: Patch, lower: Surface) => {
    const split = Math.round(apron * rows)
    b.grid(nx, split, (u, v) => patch(u, v * apron), lower)
    b.grid(nx, rows - split, (u, v) => patch(u, mix(apron, 1, v)), paint)
  }
  skin(topSteps, panel, graphite)
  skin(8, quarter, paint)
  const start = body.seam(body.finish)
  const end = 0.724
  b.grid(8, topSteps, (u, v) => deck(v, u), deckPaint, [start, 0, end, 1])
  b.grid(
    4,
    1,
    (u, v) => {
      const y = s.cap + 0.003 - 0.039 * u
      return face((end + 0.004 * (v - 0.5)) * s.w, y, 0.003)
    },
    gap
  )
  if (body.m === 2) {
    // Divide the ducktail at the same shut line as the boot lid.
    for (const tip of [false, true]) {
      const lip: Patch = (u, v, depth = 1) => {
        const t = 0.56 + v * 0.315
        const edge = mix(start, end, t)
        const x = tip ? mix(edge + 0.0035, 1, u) : (edge - 0.0035) * u
        const h = 0.004 + 0.009 * v * (1 - 0.62 * x ** 4)
        return deck(x, t, mix(-0.018, h, depth))
      }
      const steps = tip ? 5 : 13
      b.grid(steps, 4, lip, graphite)
      for (const edge of [0, 1]) {
        if (!tip && edge === 1) {
          // The centre stop lamp sits flush in the carbon trailing edge.
          const split = 3 / steps
          b.grid(3, 1, (u, v) => lip(u * split, 1, v * 0.58), graphite)
          b.grid(3, 1, (u, v) => lip(u * split, 1, 0.58 + v * 0.42), red)
          b.grid(steps - 3, 1, (u, v) => lip(mix(split, 1, u), 1, v), graphite)
        } else b.grid(steps, 1, (u, v) => lip(u, edge, v), graphite)
        if (tip || edge === 1) b.grid(1, 4, (u, v) => lip(edge, v, u), graphite)
      }
    }
  }
}

// Start at the rolled wheel opening. The two strips share an endpoint
// on the transverse seam and run just under the edge of the lamp housing.
function bumperSeam(b: Batch, body: Shell, s: Skin) {
  const { m, finish, p, side, sideHeight, opening } = body
  const { wheelY, seamY } = bumpers[m]
  const atWheel = (radius: number, y: number) => p.rearAxle + Math.sqrt(radius ** 2 - (y - crown) ** 2)
  const width = (v: number) => 0.0037 * (v - 0.5)
  const turn: Patch = (u, v) => {
    const a = (seamY + width(v) - sillHeight) / (sideHeight(finish) - sillHeight)
    const end = (lampBottom(m, 1) + 0.002 + width(v) - sillHeight) / (s.cap - sillHeight)
    // Follow the actual triangles over the abrupt return of the chrome bumper.
    const h = mix(a, end, u * (0.82 + 0.18 * u)) * rows
    const i = Math.floor(h)
    const lo = s.quarter(u, i / rows, 0.003)
    const hi = s.quarter(u, (i + 1) / rows, 0.003)
    return [mix(lo[0], hi[0], h - i), mix(lo[1], hi[1], h - i), mix(lo[2], hi[2], h - i)]
  }
  b.grid(8, 1, turn, gap)
  if (m === 6)
    b.grid(
      8,
      1,
      (u, v) => {
        const edge = turn(1, v)
        return u === 0 ? edge : s.face(mix(edge[0], 0.675, u), edge[1] + 0.025 * u, 0.003)
      },
      gap
    )
  b.grid(
    12,
    1,
    (u, v) => {
      if (u === 1) return turn(0, v)
      const y = mix(wheelY, seamY, u * (1.12 - 0.12 * u)) + width(v)
      const z = mix(atWheel(outer, wheelY + width(v)), finish, u)
      return side(z, y, 0.003)
    },
    gap
  )
  b.grid(
    4,
    1,
    (u, v) => {
      const y = wheelY + width(v)
      const z = atWheel(mix(outer, opening, u), y)
      return side(z, y, 0.003 + 0.008 * Math.sin(Math.PI * u) - 0.003 * u ** 4)
    },
    gap
  )
}

function registration(b: Batch, s: Skin) {
  const { plateY: y, plateZ: z } = s
  const plate = (x: number, h: number, d: number): V => [x, y + h, z + d]
  b.box(0, y, z + 0.005, 0.452, 0.17, 0.018, graphite)
  b.box(0, y, z + 0.014, 0.438, 0.157, 0.006, trim)
  b.quad(
    plate(-0.214, -0.073, 0.018),
    plate(0.214, -0.073, 0.018),
    plate(0.214, 0.073, 0.018),
    plate(-0.214, 0.073, 0.018),
    [0xffffff, 9]
  )
  for (const d of [-1, 1]) {
    const x = d * 0.188
    b.tube(plate(x, 0.048, 0.018), plate(x, 0.048, 0.022), 0.006, steel, 6)
    b.box(d * 0.117, y + 0.087, z + 0.006, 0.088, 0.012, 0.02, graphite)
    b.box(d * 0.117, y + 0.087, z + 0.011, 0.071, 0.006, 0.015, [0xbcd9ff, 6, 0.96])
  }
}

function badging(b: Batch, s: Skin, m: number) {
  const y = [0.707, 0.641, 0.728, 0.749, 0.691, 0.664, 0.632, 0.629][m]
  const z = s.face(0, y, 0.015)[2]
  b.quad(
    [-0.191, y - 0.043, z],
    [0.191, y - 0.043, z],
    [0.191, y + 0.043, z],
    [-0.191, y + 0.043, z],
    [0xffffff, 10],
    m === 6 || m === 7 ? [0.012, 0.012, 0.988, 0.988] : undefined
  )
  // Small right-hand model script. Dimensions of the strokes are in mm.
  const start = [0.355, 0.586, 0.354, 0.389, 0.353, 0.59, 0.352, 0.56][m]
  const base = [0.453, 0.471, 0.405, 0.505, 0.43, 0.45, 0.459, 0.449][m]
  const enamel: Surface = [0xde182a, 6, 0.86]
  const stroke = (color: Surface, ...points: [number, number][]) => {
    const p = points.map(([x, h]) =>
      s.face(start + (x + 0.2 * h) / 1000, base + h / 1000, m === 1 || m === 5 || m === 7 ? 0.024 : 0.004)
    )
    for (let i = 1; i < p.length; i++) b.beam(p[i - 1], p[i], 0.007, 0.007, color)
  }
  const letterS = (x: number) =>
    stroke(
      steel,
      [x + 35, 37],
      [x + 5, 37],
      [x, 32],
      [x, 23],
      [x + 5, 18],
      [x + 30, 18],
      [x + 35, 13],
      [x + 35, 5],
      [x + 30, 0],
      [x, 0]
    )
  if (m === 0 || m === 3) {
    stroke(enamel, [0, 0], [0, 37], [31, 37], [35, 32], [35, 23], [31, 18], [0, 18])
    stroke(enamel, [15, 18], [33, 0])
    if (m === 3) letterS(44)
    else stroke(steel, [44, 37], [79, 37], [56, 0])
  } else if (m === 1) {
    stroke(steel, [0, 35], [20, 0], [39, 35])
    stroke(enamel, [45, 35], [82, 0])
    stroke(enamel, [45, 0], [82, 35])
  } else if (m === 2) {
    stroke(steel, [36, 37], [7, 37], [0, 30], [0, 7], [7, 0], [36, 0], [36, 16], [21, 16])
    stroke(steel, [44, 37], [85, 37])
    stroke(steel, [64, 37], [64, 0])
  } else if (m === 4) {
    letterS(0)
    stroke(enamel, [77, 17], [48, 17], [44, 21], [44, 33], [48, 37], [73, 37], [77, 33], [77, 5], [72, 0], [44, 0])
  } else if (m === 6) {
    letterS(0)
    stroke(steel, [44, 0], [44, 37], [74, 37], [79, 32], [79, 23], [74, 18], [44, 18])
  } else if (m === 7) {
    stroke(steel, [0, 37], [35, 0])
    stroke(steel, [0, 0], [35, 37])
    stroke(enamel, [44, 0], [44, 37], [75, 37], [79, 32], [79, 23], [75, 18], [44, 18])
    stroke(enamel, [59, 18], [77, 0])
  } else {
    stroke(steel, [0, 37], [0, 0], [32, 0])
    stroke(enamel, [42, 0], [42, 37], [63, 14], [84, 37], [84, 0])
  }
}

// Each lens follows the curve of the quarter. A stepped return gives the
// light guides real depth when seen from the showroom's oblique angle.
function roundLamps(b: Batch, face: Patch, lenses: Batch) {
  const [outer, y] = lightCenters[0]
  const segments = 28
  const step = TAU / segments
  for (const [x, radius] of [
    [0.451, 0.1],
    [outer, 0.117],
  ]) {
    const p = (a: number, r: number, z: number) => face(x + r * Math.cos(a), y + r * Math.sin(a), z)
    const annulus = (r0: number, r1: number, z0: number, z1: number, surface: Surface) =>
      b.grid(segments, 1, (u, v) => p(u * TAU, radius * mix(r0, r1, v), mix(z0, z1, v)), surface)
    annulus(1.06, 1, 0.006, 0.027, trim)
    annulus(1, 0.946, 0.027, 0.031, black)
    annulus(0.946, 0.873, 0.031, 0.035, ruby)
    annulus(0.873, 0.654, 0.035, 0.036, red)
    annulus(0.654, 0.596, 0.036, 0.032, led)
    annulus(0.596, 0.52, 0.032, 0.024, ruby)
    annulus(0.52, 0.298, 0.024, 0.017, [0x481421, 5])
    annulus(0.298, 0.257, 0.017, 0.018, trim)
    const lens = (a: number, r: number) => p(a, radius * r, 0.056 - 0.026 * r ** 4)
    lenses.grid(segments, 2, (u, v) => lens(u * TAU, 0.982 - 0.59 * v), glass)
    for (let j = 0; j < segments; j++)
      lenses.tri(lens(0, 0), lens(j * step, 0.392), lens((j + 1) * step, 0.392), glass)
    for (let i = 0; i < segments; i++) {
      const a = i * step
      const c = a + step
      b.tri(p(0, 0, 0.021), p(a, radius * 0.257, 0.018), p(c, radius * 0.257, 0.018), 0x30121a)
      b.quad(
        p(a, radius * 0.836, 0.038),
        p(c - 0.052, radius * 0.836, 0.038),
        p(c - 0.081, radius * 0.693, 0.038),
        p(a - 0.029, radius * 0.693, 0.038),
        led
      )
    }
  }
}

function verticalLamps(b: Batch, face: Patch, lenses: Batch) {
  const [cx, cy] = lightCenters[2]
  for (let j = -1; j <= 1; j++) {
    const blade: Patch = (u, v, lift = 0) => {
      const x = cx + 0.149 * j + 0.058 * (v - 0.5) + (u - 0.5) * (0.126 - 0.023 * (2 * v - 1) ** 8)
      const y = cy + 0.236 * (v - 0.5) + j * 0.007 + 0.01 * (u - 0.5)
      const bevel = (1 - (2 * u - 1) ** 2) * (1 - (2 * v - 1) ** 10)
      return face(x, y, 0.009 + 0.026 * bevel + lift)
    }
    // A formed steel socket surrounds the stepped light channel. The
    // nested bevels meet edge-to-edge under one continuous clear cover.
    const inset = (u: number, v: number, r: number, h: number) =>
      blade(mix(r, 1 - r, u), mix(0.44 * r, 1 - 0.44 * r, v), h)
    let r = 0,
      h = -0.003
    for (const [edge, height, material] of [
      [0.055, 0.004, trim],
      [0.106, 0.006, black],
      [0.17, 0.009, ruby],
      [0.263, 0.011, red],
      [0.356, 0.012, led],
    ] as const) {
      for (const side of [0, 1]) {
        b.grid(6, 1, (u, v) => inset(u, side, mix(r, edge, v), mix(h, height, v)), material)
        b.grid(1, 6, (u, v) => inset(side, v, mix(r, edge, u), mix(h, height, u)), material)
      }
      r = edge
      h = height
    }
    b.grid(6, 6, (u, v) => inset(u, v, r, h), ruby)
    lenses.grid(8, 8, (u, v) => blade(u, v, 0.026 * (1 - (2 * u - 1) ** 6) * (1 - (2 * v - 1) ** 6)), glass)
  }
}

function blades(b: Batch, s: Skin, lenses: Batch) {
  const { face, w } = s
  const [cx, cy] = lightCenters[1]
  const vent: Patch = (u, v, lift = 0) => {
    const x = mix(0.191 + 0.136 * (1 - v), w - 0.017 - 0.145 * (1 - v), u)
    return face(x, mix(0.379 + 0.052 * u, 0.685 + 0.043 * u, v), 0.017 + lift)
  }
  b.grid(16, 12, vent, mesh)
  b.grid(16, 2, (u, v) => vent(u, v * 0.103, 0.004 + v * 0.013), graphite)
  b.grid(16, 1, (u, v) => vent(u, 0, 0.004 - v * 0.029), graphite)
  b.grid(2, 12, (u, v) => vent(0.932 + 0.068 * u, v, 0.011 - 0.009 * u), graphite)
  b.grid(2, 12, (u, v) => vent(0.046 * u, v, 0.003 + 0.007 * u), graphite)
  for (const edge of [0, 1]) b.grid(1, 12, (u, v) => vent(edge, v, 0.002 - 0.027 * u), graphite)
  const strip: Patch = (u, v, lift = 0) => {
    const x = mix(0.021 + 0.179 * (1 - v), w, u)
    const y = cy + 0.055 * (x - cx) + (0.06 - u * 0.017) * (v - 0.57)
    return face(x, y, 0.026 + lift)
  }
  b.grid(24, 2, strip, smoked)
  for (const edge of [0, 1]) {
    b.grid(24, 1, (u, v) => strip(u, edge, 0.006 - 0.024 * v), trim)
    b.grid(1, 3, (u, v) => strip(edge, v, 0.006 - 0.024 * u), trim)
  }
  lenses.grid(16, 3, (u, v) => strip(u, v, 0.012 + 0.009 * Math.sin(Math.PI * v)), glass)
  b.grid(24, 1, (u, v) => strip(u, 0.214 + 0.694 * v, 0.006), red)
  b.grid(24, 1, (u, v) => strip(u, 0.61 + 0.227 * v, 0.01), led)
  // Sweep the diagonal guide underneath the main light at the outer corner.
  const blade: Patch = (u, v, lift = 0) =>
    face(
      mix(0.582 + v * 0.064, w - 0.023, u),
      0.562 + 0.172 * u + v * (0.081 - 0.067 * u),
      0.041 - 0.0175 * u ** 3 + lift
    )
  b.grid(13, 2, blade, smoked)
  for (const edge of [0, 1]) {
    b.grid(13, 1, (u, v) => blade(u, edge, 0.001 - 0.032 * v), graphite)
    b.grid(1, 3, (u, v) => blade(edge, v, 0.001 - 0.032 * u), graphite)
  }
  lenses.grid(12, 3, (u, v) => blade(u, v, 0.003 + 0.013 * Math.sin(v * Math.PI)), glass)
  b.grid(13, 1, (u, v) => blade(u, 0.27 + 0.54 * v, 0.005), red)
  b.grid(13, 1, (u, v) => blade(u, 0.37 + 0.19 * v, 0.008), led)
  for (let i = 0; i < 7; i++) {
    const x = 0.347 + i * 0.032
    b.grid(1, 2, (u, v) => face(x + 0.015 * u + 0.051 * v, 0.648 + 0.062 * x - (0.025 + 0.006 * i) * v, 0.026), red)
  }
}

function lampBottom(m: number, u: number) {
  if (m === 3) return 0.655 - 0.081 * smooth(0.546, 0.643, u) + 0.009 * u ** 5
  if (m === 4) return 0.557 + 0.009 * u ** 5
  if (m === 5) return 0.578 + 0.006 * u ** 5
  if (m === 6) return 0.512 + 0.018 * u ** 5
  if (m === 7) return 0.549 + 0.012 * u ** 5
  return [0.55, 0.58, 0.571][m] + (m === 1 ? 0.105 : 0.013) * u ** 5
}

function lighting(b: Batch, s: Skin, m: number, lenses: Batch) {
  const { face, quarter, width, cap } = s
  if (m === 6) return roadsterLamps(b, face, lenses)
  const panel: Patch = (u, v, lift = 0) => {
    const y = mix(lampBottom(m, u), cap - 0.026 - 0.017 * (1 - u), v)
    return face(u * width(y), y, 0.01 + lift)
  }
  // Preserve the S9's final row below the raised lip at both LODs.
  b.grid(topSteps, m === 4 ? 7 : 6, panel, smoked)
  b.grid(
    topSteps,
    2,
    (u, v) => panel(u, 0.047 * v, 0.004 * (1 - v) + 0.01 * Math.sin(Math.PI * v)),
    m === 2 ? steel : graphite
  )
  b.grid(topSteps, 1, (u, v) => panel(u, 0.966 + v * 0.034, 0.007 - 0.006 * v), trim)
  const wrap: Patch = (u, v, lift = 0) => {
    const end = panel(1, v)[1]
    const y = mix(0.902 + 0.031 * v, (end - sillHeight) / (cap - sillHeight), u ** 3)
    return quarter(0.141 + 0.859 * u, y, 0.01 + lift)
  }
  b.grid(8, 6, wrap, smoked)
  b.grid(1, 6, (u, v) => wrap(0, v, 0.004 - 0.02 * u), graphite)
  for (const edge of [0, 1]) {
    b.grid(topSteps, 1, (u, v) => panel(u, edge, 0.004 - 0.02 * v), graphite)
    b.grid(8, 1, (u, v) => wrap(u, edge, 0.004 - 0.02 * v), graphite)
  }
  b.grid(
    8,
    1,
    (u, v) => {
      const t = 0.07 + 0.93 * u
      const center = [0.708, 0.681, 0.708, 0.805, 0.804, 0.768, 0, 0.777][m]
      return wrap(
        t,
        center + (v - 0.5) * mix(0.53, m === 1 ? 0.29 : 0.087, t),
        0.004 + (m === 1 ? 0.018 * t ** 4 : 0)
      )
    },
    m === 2 ? ruby : red
  )
  if (m === 3) return pixelLamps(b, face, lenses)
  if (m === 4) return racetrackLamps(b, face, lenses)
  if (m === 5) return finLamps(b, face, lenses)
  if (m === 7) return spyderLamps(b, face, lenses)
  if (m === 0) roundLamps(b, face, lenses)
  else if (m === 1) blades(b, s, lenses)
  else verticalLamps(b, face, lenses)
  if (m !== 1) {
    const lens: Patch = (u, v, lift = 0) =>
      face(0.209 + 0.11 * u + v * 0.012, 0.629 + 0.044 * v + 0.003 * u, 0.013 + lift)
    b.grid(5, 1, lens, graphite)
    b.grid(5, 1, (u, v) => lens(0.057 + 0.886 * u, 0.171 + 0.658 * v, 0.004), reverse)
    for (let i = 1; i < 9; i++) b.grid(1, 1, (u, v) => lens(i / 9 + u * 0.028, 0.19 + 0.62 * v, 0.005), trim)
  } else {
    b.grid(8, 1, (u, v) => face(0.165 + 0.099 * u, 0.245 + 0.016 * v, 0.013), reverse)
  }
}

function exhaust(b: Batch, m: number) {
  const segments = [22, 6, 28, 24, 24, 8, 24, 6][m]
  const rx = [0.057, 0.1, 0.099, 0.069, 0.071, 0.122, 0.068, 0.119][m]
  const ry = [0.057, 0.075, 0.067, 0.069, 0.063, 0.074, 0.068, 0.089][m]
  const phase = m === 5 ? TAU / 16 : 0
  for (const [x, y, z] of exhausts(m)) {
    const p = (a: number, r: number, offset: number): V => {
      const dx = rx * r * Math.cos(a + phase)
      const dy = ry * r * Math.sin(a + phase)
      return [x + dx, y + dy, z + offset - 0.146 * dx + 0.216 * dy]
    }
    const wall = (r0: number, r1: number, z0: number, z1: number, material: Surface) => {
      if (m !== 1 && m !== 5 && m !== 7) {
        b.grid(segments, 1, (u, v) => p(u * TAU, mix(r0, r1, v), mix(z0, z1, v)), material)
        return
      }
      // Preserve all facets of the VX and LM tips at both detail levels.
      for (let i = 0; i < segments; i++) {
        const a = (i * TAU) / segments,
          c = ((i + 1) * TAU) / segments
        b.quad(p(a, r0, z0), p(c, r0, z0), p(c, r1, z1), p(a, r1, z1), material)
      }
    }
    wall(0.924, 1, -0.183, -0.008, trim)
    wall(1, 0.936, -0.008, 0, steel)
    wall(0.936, 0.849, 0, -0.002, steel)
    wall(0.849, 0.794, -0.002, -0.021, trim)
    for (let i = 0; i < segments; i++)
      b.tri(
        p(0, 0, -0.039),
        p((i * TAU) / segments, 0.794, -0.021),
        p(((i + 1) * TAU) / segments, 0.794, -0.021),
        black
      )
  }
}

// A closed, tapered plate used for the diffuser vanes and wing brackets.
function fin(b: Batch, corners: [V, V, V, V], thickness: number, material: Surface = graphite) {
  const edge = (i: number, d: number): V => {
    const [x, y, z] = corners[i % 4]
    return [x + d * thickness * 0.5, y, z]
  }
  for (const d of [-1, 1]) b.quad(edge(0, d), edge(1, d), edge(2, d), edge(3, d), material)
  for (let i = 0; i < 4; i++)
    b.quad(edge(i, -1), edge(i + 1, -1), edge(i + 1, 1), edge(i, 1), i === 1 ? trim : material)
}

function reflectors(b: Batch, s: Skin, m: number) {
  const { face, width, quarter, cap } = s
  if (m === 3) {
    // RS. Make the tailgate a separate stamping and return the pull
    // underneath its lip, above the licence plate recess.
    b.grid(10, 1, (u, v) => face(0.504 - 0.027 * u + 0.004 * v, 0.633 - 0.208 * u, 0.004), gap)
    b.grid(16, 1, (u, v) => face(0.477 * u, 0.425 - 0.061 * (1 - u ** 6) + 0.004 * v, 0.006), gap)
    const pull: Patch = (u, v, h = 0) => {
      const round = u ** 8
      return face(
        (0.171 + v * 0.017) * u,
        0.581 + 0.052 * v + round * (0.013 - 0.023 * v),
        h * (1 - round) - 0.002 * round
      )
    }
    b.grid(12, 3, (u, v) => pull(u, 0.59 * v, 0.005 + 0.016 * v * v), graphite)
    b.grid(12, 3, (u, v) => pull(u, 0.59 + 0.41 * v, 0.021 - 0.023 * v * v), paint)
    const duct: Patch = (u, v, d = 0) =>
      face(0.592 + u * (0.203 - 0.019 * v) + 0.027 * v, 0.332 + 0.018 * u + 0.166 * v, 0.009 + d)
    b.grid(8, 8, duct, mesh)
    for (const e of [0, 1]) {
      b.grid(8, 1, (u, v) => duct(u, e, 0.012 - 0.024 * v), graphite)
      b.grid(1, 8, (u, v) => duct(e, v, 0.012 - 0.024 * u), graphite)
    }
    for (const t of [0.16, 0.4, 0.64])
      b.grid(
        8,
        2,
        (u, v) => duct(u, t + 0.132 * v, 0.012 + 0.007 * Math.sin(v * Math.PI)),
        t === 0.16 ? ruby : trim
      )
    const guard: Patch = (u, v, d = 0) =>
      face(0.244 + u * 0.31 + 0.049 * v, 0.168 + 0.08 * v + 0.016 * u, 0.024 + d)
    b.grid(10, 4, guard, steel)
    for (let i = 0; i < 5; i++)
      b.grid(1, 4, (u, v) => guard(0.061 + 0.185 * i + 0.124 * u, 0.18 + 0.63 * v, 0.003), graphite)
  } else if (m === 4) {
    const socket: Patch = (u, v, d = 0) =>
      face(0.472 + 0.319 * u + 0.026 * v, 0.384 + 0.024 * u + 0.064 * v, 0.007 + d)
    b.grid(12, 4, socket, graphite)
    b.grid(12, 2, (u, v) => socket(0.059 + 0.882 * u, 0.219 + 0.51 * v, 0.006), ruby)
    b.grid(12, 1, (u, v) => socket(0.067 + 0.866 * u, 0.62 + 0.136 * v, 0.007), red)
    b.grid(12, 2, (u, v) => socket(u, 0.911 + 0.12 * v, 0.014 - v * 0.021), steel)
  } else if (m === 5) {
    // Deep side screens behind the high-mounted octagonal exhaust tips.
    const screen: Patch = (u, v, d = 0) => {
      const x = mix(0.313 - 0.047 * v, 0.775 + 0.109 * v, u)
      const base = 0.357 + 0.046 * smooth(0, 0.43, u) + 0.009 * u * u
      return face(x, mix(base, 0.563 + 0.009 * u, v), 0.014 + d)
    }
    b.grid(18, 14, screen, mesh)
    for (const e of [0, 1]) {
      b.grid(18, 1, (u, v) => screen(u, e, 0.022 - v * 0.042), graphite)
      b.grid(1, 14, (u, v) => screen(e, v, 0.022 - u * 0.042), graphite)
    }
    for (let i = 0; i < 3; i++) {
      const t = 0.772 + i * 0.076
      b.grid(
        2,
        12,
        (u, v) => screen(t + 0.024 * u + 0.029 * v, 0.16 + 0.84 * v, 0.032 * Math.sin(Math.PI * u)),
        trim
      )
    }
    b.grid(14, 2, (u, v) => screen(0.563 + 0.405 * u, 0.048 + 0.075 * v, 0.015), red)
  } else if (m === 6) {
    // Chrome bumperette with a slim reflector slotted underneath.
    const bar: Patch = (u, v, lift = 0) =>
      face(0.32 + 0.439 * u, 0.383 + 0.048 * v + 0.012 * u ** 2, 0.025 * Math.sin(v * Math.PI) - 0.004 + lift)
    b.grid(14, 8, bar, steel)
    for (const e of [0, 1]) b.grid(1, 8, (u, v) => bar(e, v, -0.023 * u), trim)
    b.grid(12, 2, (u, v) => face(0.547 + 0.168 * u, 0.343 + 0.03 * v + 0.009 * u, 0.012), ruby)
    b.grid(12, 1, (u, v) => face(0.562 + 0.138 * u, 0.357 + 0.01 * v + 0.009 * u, 0.014), red)
  } else if (m === 7) {
    const outlet: Patch = (u, v, d = 0) =>
      face(mix(0.322 - 0.069 * v, 0.763 + 0.111 * v, u), mix(0.342 + 0.038 * u, 0.541 + 0.008 * u, v), 0.014 + d)
    b.grid(18, 12, outlet, mesh)
    for (const e of [0, 1]) {
      b.grid(18, 1, (u, v) => outlet(u, e, 0.021 - 0.042 * v), graphite)
      b.grid(1, 12, (u, v) => outlet(e, v, 0.021 - 0.042 * u), graphite)
    }
    for (let i = 0; i < 3; i++) {
      const x = 0.733 + i * 0.096
      b.grid(2, 10, (u, v) => outlet(x + 0.046 * u - 0.069 * v, v, 0.021 * Math.sin(Math.PI * u)), trim)
    }
    b.grid(12, 2, (u, v) => outlet(0.405 + u * 0.524, 0.052 + 0.107 * v, 0.016), ruby)
    b.grid(14, 1, (u, v) => face(0.159 * u, 0.209 + 0.022 * v, 0.026), red)
  } else if (m === 0) {
    // Slotted corner inlets, with the passive reflector in the lower blade.
    const duct: Patch = (u, v, d = 0) =>
      face(mix(0.536 + 0.118 * v, 0.794 + 0.042 * v, u), 0.362 + 0.022 * u + v * (0.082 + 0.034 * u), 0.006 + d)
    b.grid(9, 5, duct, graphite)
    b.grid(9, 1, (u, v) => duct(0.079 + u * 0.862, 0.134 + v * 0.191, 0.006), red)
    for (const t of [0.516, 0.779])
      b.grid(6, 2, (u, v) => duct(0.08 + u * 0.855, t + v * 0.121, 0.016 * Math.sin(Math.PI * v)), trim)
  } else if (m === 1) {
    const blade: Patch = (u, v, d = 0) =>
      face(0.526 + 0.242 * u + v * 0.023, 0.312 + 0.047 * u + (0.038 - 0.009 * u) * v, 0.008 + d)
    b.grid(10, 2, blade, graphite)
    b.grid(10, 1, (u, v) => blade(0.063 + u * 0.882, 0.218 + 0.503 * v, 0.006), red)
  } else {
    // Roll both ends of the brightwork back into the GT bumper.
    const y = (v: number) => 0.492 + v * 0.022
    const polish = (u: number, v: number) => 0.016 - 0.025 * ((2 * v - 1) ** 2 + (1 - u) ** 14)
    b.grid(14, 4, (u, v) => face(mix(0.315, width(y(v)), u), y(v), polish(u, v)), steel)
    b.grid(
      7,
      4,
      (u, v) => quarter(0.303 + 0.697 * u, (y(v) - sillHeight) / (cap - sillHeight), polish(u, v)),
      steel
    )
    const lens: Patch = (u, v, d = 0) => {
      const end = (2 * u - 1) ** 8,
        rim = (2 * v - 1) ** 6
      return face(
        0.6745 + (u - 0.5) * (0.175 - 0.012 * rim),
        0.412 + (v - 0.5) * (0.052 - 0.009 * end) + 0.003 * (u - 0.5),
        0.009 - 0.012 * (end + rim) + d
      )
    }
    b.grid(12, 4, lens, trim)
    b.grid(8, 4, (u, v) => lens(0.058 + 0.884 * u, 0.134 + 0.732 * v, 0.004), ruby)
    b.grid(8, 1, (u, v) => lens(0.079 + 0.842 * u, 0.619 + 0.149 * v, 0.006), red)
  }
}

function valance(b: Batch, s: Skin, m: number) {
  const { z, face, quarter, yAt, width } = s
  const vx = m === 1
  const cowl: Patch = (u, v, lift = 0) => {
    let rise = vx
      ? 0.064 * smooth(0.268, 0.4, u) * smooth(0.656, 0.44, u)
      : 0.051 * smooth(0.521, 0.656, u) * smooth(0.995, 0.89, u)
    if (m === 3) rise = 0.036 * smooth(0.335, 0.196, u)
    if (m === 4) rise = 0.051 * smooth(0.428, 0.544, u) * smooth(0.962, 0.855, u)
    if (m === 5) rise = 0.107 * smooth(0.234, 0.476, u) * smooth(1, 0.859, u)
    if (m === 7) rise = 0.059 * smooth(0.182, 0.372, u) * smooth(1, 0.903, u)
    const y = mix(0.233, yAt(apron) + rise, v)
    return face(width(y) * u, y, 0.009 + lift)
  }
  b.grid(18, m === 5 ? 8 : 3, cowl, graphite)
  b.grid(18, 1, (u, v) => cowl(u, 0.91 + 0.09 * v, 0.015 * (1 - v)), trim)
  // Continue the bevel around the corner, tapering into the sill.
  const height = yAt(apron) - sillHeight
  const bevel = 1 - ((yAt(apron) - 0.233) * 0.09) / height
  const side: Patch = (u, v, lift = 0) => {
    const t = 0.004 + 0.996 * u * (0.52 + 0.48 * u)
    return quarter(u, t * v * apron, 0.003 + t * (0.006 + lift))
  }
  b.grid(8, 2, side, graphite)
  b.grid(8, 1, (u, v) => side(u, mix(bevel, 1, v), 0.015 * (1 - v)), trim)
  reflectors(b, s, m)

  // Fold a continuous lower lip out from the valance and around each end.
  const edge = quarter(0, 0)
  const center: V = [0, 0.13, edge[2]]
  const skirt = (steps: number, path: (t: number) => V, spread: (t: number) => V) => {
    const rim = (u: number, t: number, y: number): V => {
      const [x, , z] = path(u),
        [dx, , dz] = spread(u)
      return [x + dx * t, y, z + dz * t]
    }
    // Match the three facets of the rocker at the end of each quarter.
    b.grid(steps, 1, (u, v) => rim(u, v, mix(sillHeight, spread(u)[1], v)), graphite)
    b.grid(steps, 1, (u, v) => rim(u, 1 - 0.086 * v, spread(u)[1] - 0.006 * v), trim)
    b.grid(steps, 1, (u, v) => rim(u, 0.914 - 0.114 * v, mix(spread(u)[1] - 0.006, 0.109, v)), graphite)
    for (let i = 0; i < steps; i++)
      b.tri(center, rim(i / steps, 0.8, 0.109), rim((i + 1) / steps, 0.8, 0.109), black)
  }
  const { lip, reach, height: finHeight, fins } = diffusers[m]
  skirt(
    topSteps,
    u => face(width(sillHeight) * u, sillHeight),
    u => [0.034 * u ** 6, 0.124 + 0.016 * u ** 4, mix(lip, 0.04, u ** 4)]
  )
  skirt(
    8,
    u => quarter(u, 0),
    u => [0.025 + 0.009 * u, 0.14, 0.04 * u * u]
  )
  const p = profiles[m]
  const heel: V = [p.trackHalf - p.tireHalfWidth - 0.069, 0.126, edge[2]]
  b.tri(center, [edge[0] + 0.02, 0.109, edge[2]], heel, black)
  b.tri(center, heel, [heel[0], 0.13, edge[2]], black)
  for (const x of fins) {
    const h = finHeight + (vx ? -0.035 * x : m === 5 ? 0.055 * smooth(0.232, 0.438, x) - 0.037 * x : 0)
    const rear = z + reach - 0.112 * x * x
    fin(
      b,
      [
        [x, 0.121, z - 0.095],
        [x, 0.106, rear - 0.015],
        [x, h - 0.021, rear],
        [x, h + 0.026, z - 0.038],
      ],
      0.014
    )
  }
  exhaust(b, m)
}

// The S9 spoiler grows out of the boot lid. Close the body-colour
// ramp with a carbon cap, with the stop light inset along its centre.
function ducktail(b: Batch, s: Skin) {
  const lip: Patch = (u, v, depth = 1) => {
    const [x, y, z] = s.deck(0.964 * u, 0.115 + v * (0.664 - 0.058 * u ** 4))
    const rise = (0.005 + 0.081 * v ** 1.46) * (1 - 0.688 * u ** 6)
    return [x, y + mix(-0.018, rise, depth), z + 0.038 * depth * v ** 2]
  }
  b.grid(18, 10, lip, paint)
  b.grid(18, 1, (u, v) => lip(u, 0, v), paint)
  b.grid(1, 10, (u, v) => lip(1, v, u), graphite)
  b.grid(18, 3, (u, v) => lip(u, 1, 0.735 * v), paint)
  for (let i = 0; i < 18; i++) {
    const a = i / 18,
      e = (i + 1) / 18
    b.quad(lip(a, 1, 0.735), lip(e, 1, 0.735), lip(e, 1), lip(a, 1), i < 4 ? red : graphite)
  }
}

// LM. Twin inverted foils, hung from above to leave a continuous surface
// underneath. The uprights touch the rear deck aft of the engine window.
function prototypeWing(b: Batch, s: Skin) {
  const half = 0.943
  const foil = (u: number, v: number, flap: boolean): V => {
    const a = (0.55 + 0.9 * v) * TAU
    const t = 0.5 - 0.5 * Math.cos(a)
    const sweep = u ** 4
    const rise = flap ? 0.052 + 0.038 * t * t : 0.015 * t * t
    const y = 1.146 + 0.032 * sweep + rise + (flap ? 0.011 : 0.019) * Math.sin(a)
    const z = s.z - 0.066 * sweep + (flap ? -0.039 + 0.133 * t : -0.309 + 0.29 * t)
    return [u * half, y, z]
  }
  for (const flap of [false, true]) {
    b.grid(12, 12, (u, v) => foil(u, v, flap), graphite)
    for (let i = 0; i < 12; i++) {
      const a = i / 12,
        e = (i + 1) / 12
      b.quad(foil(a, 0, flap), foil(e, 0, flap), foil(e, 1, flap), foil(a, 1, flap), flap && i < 3 ? led : trim)
    }
  }
  const anchor: Patch = (u, v, lift = 0.013) => s.deck(0.493 + 0.084 * u, 0.048 + 0.414 * v, lift)
  b.grid(4, 6, anchor, trim)
  for (const e of [0, 1]) {
    b.grid(4, 1, (u, v) => anchor(u, e, -0.007 + 0.02 * v), graphite)
    b.grid(1, 6, (u, v) => anchor(e, v, -0.007 + 0.02 * u), graphite)
  }
  const x = anchor(0.5, 0.5)[0]
  const bracket = (y: number, z: number): V => [x, y, s.z + z]
  const elbow = bracket(1.056, -0.274),
    knee = bracket(1.069, -0.36)
  const upper = bracket(1.206, -0.373),
    lower = bracket(1.163, -0.321)
  const bolt = foil(x / half, 0.65, false)
  fin(b, [anchor(0.5, 0.056), anchor(0.5, 0.951), elbow, knee], 0.037)
  fin(b, [knee, elbow, lower, upper], 0.037)
  fin(b, [upper, lower, bracket(bolt[1] + 0.007, -0.229), bracket(1.196, -0.182)], 0.037)
  b.box(x, bolt[1] + 0.017, s.z - 0.22, 0.038, 0.051, 0.065, trim)
  for (const z of [-0.242, -0.201])
    b.tube(bracket(bolt[1] + 0.043, z), bracket(bolt[1] + 0.049, z), 0.007, steel, 6)

  const tip = (y: number, z: number, offset = 0): V => [half + 0.006 + offset, y, s.z + z]
  fin(b, [tip(1.116, -0.336), tip(1.236, -0.431), tip(1.317, 0.061), tip(1.138, 0.048)], 0.015)
  b.quad(
    tip(1.22, -0.381, 0.008),
    tip(1.229, -0.389, 0.008),
    tip(1.291, 0.04, 0.008),
    tip(1.267, 0.039, 0.008),
    paint
  )
  for (const [y, z] of [
    [1.184, -0.293],
    [1.208, -0.13],
    [1.239, -0.013],
  ])
    b.tube(tip(y, z, 0.007), tip(y, z, 0.011), 0.006, steel, 6)
}

function spoiler(b: Batch, s: Skin, m: number) {
  const vx = m === 1
  const w = vx ? 0.817 : 0.879
  const chord = vx ? 0.159 : 0.249
  const airfoil = (u: number, v: number): V => {
    const x = 2 * u - 1
    const t = 0.5 - 0.5 * Math.cos(v * TAU)
    const h = vx ? 0.924 + 0.05 * x ** 4 : 1.134 + 0.024 * x * x
    const y = h + (vx ? 0.022 : 0.037) * t * t + (vx ? 0.013 : 0.018) * Math.sin(v * TAU)
    return [w * x, y, s.z + 0.061 - chord * (1 - t) - (vx ? 0.109 : 0.028) * x * x]
  }
  // The stop lamp closes the trailing edge between the two wing skins.
  const wing: Patch = (u, v) => airfoil(u, 0.55 + 0.9 * v)
  b.grid(20, 12, wing, graphite)
  for (let i = 0; i < 20; i++) {
    const a = i / 20,
      c = (i + 1) / 20
    b.quad(wing(a, 0), wing(c, 0), wing(c, 1), wing(a, 1), i >= 8 && i < 12 ? red : trim)
  }
  for (const d of [-1, 1]) {
    // Follow the deck crown all the way around the pedestal. Each upright
    // terminates inside the underside of the wing, between the two skins.
    const base: Patch = (u, v, lift = 0.009) => {
      const t = 0.084 + (vx ? 0.243 : 0.364) * v
      const x = (vx ? 0.505 : 0.574) + 0.073 * u + 0.031 * v
      const [px, py, pz] = s.deck(x, t, lift)
      return [d * px, py, pz]
    }
    b.grid(2, 3, base, trim)
    for (const side of [0, 1]) {
      b.grid(3, 1, (u, v) => base(side, u, 0.013 * v - 0.004), graphite)
      b.grid(2, 1, (u, v) => base(u, side, 0.013 * v - 0.004), graphite)
    }
    const seat = (v: number) => base(0.5, v, 0.006)
    const tip = (v: number): V => {
      const [x, y, z] = airfoil(0.5 + d * 0.353, v)
      return [x, y + 0.007, z]
    }
    fin(b, [seat(0.096), seat(vx ? 0.898 : 0.409), tip(vx ? 0.676 : 0.735), tip(0.82)], vx ? 0.053 : 0.035)
    if (vx) {
      const end = d > 0 ? 1 : 0
      const center = airfoil(end, 0.75)
      center[1] += 0.013
      for (let i = 0; i <= 12; i++) b.tri(center, wing(end, i / 12), wing(end, ((i + 1) % 13) / 12), trim)
    } else {
      fin(b, [seat(0.702), seat(0.921), tip(0.679), tip(0.728)], 0.027, trim)
      const end = (y: number, z: number): V => [d * (w + 0.006), y, s.z + z]
      fin(b, [end(1.096, -0.174), end(1.178, -0.251), end(1.226, 0.052), end(1.107, 0.069)], 0.014)
      b.beam([d * (w + 0.014), 1.121, s.z - 0.157], [d * (w + 0.014), 1.159, s.z + 0.026], 0.004, 0.014, paint)
      for (const [y, z] of [
        [1.157, -0.165],
        [1.182, -0.026],
      ]) {
        b.tube(end(y, z), [d * (w + 0.016), y, s.z + z], 0.005, steel, 6)
      }
    }
  }
}

export function rear(b: Batch, lenses: Batch, body: Shell) {
  const { m } = body
  const start = b.count,
    lens = lenses.count
  const s = rearSkin(body)
  coachwork(b, s, body)
  lighting(b, s, m, lenses)
  bumperSeam(b, body, s)
  valance(b, s, m)
  if (m === 4) ducktail(b, s)
  if (m === 5) prototypeWing(b, s)
  b.mirrorX(start)
  lenses.mirrorX(lens)
  registration(b, s)
  badging(b, s, m)
  if (m === 0 || m === 1) spoiler(b, s, m)
}
