import { clamp, mix, smooth, TAU } from '../../game/math'
import { rolledShoulder } from './carFront'
import { endSection, profiles, sideSteps, sillHeight, topSteps } from '../../graphics/carProfile'
import { VehicleBatch } from '../../graphics/vehicleBatch'
import {
  insert,
  lampModules,
  lightCenters,
  markerLamp,
  red,
  roadsterLamps,
  roadsterSocket,
  ruby,
  stopLamp,
  trayRows,
  type Patch,
} from './carRearLamps'
import { crown, deckPaint, gap, outer, paint, type Shell } from './carShell'
import { type Batch, type Surface, type V } from '../../graphics/mesh'

const graphite: Surface = [0x17191f, 4]
const trim: Surface = [0x343746, 5]
const steel: Surface = [0xb7bec5, 5]
const polished: Surface = [0xf4f0e9, 5]
const mesh: Surface = [0x353545, 13]
const black = 0x07070d

// Each return from the last shell section has its own plan and elevation.
// Wheel and seam heights locate the two ends of the bumper joint.
const bumpers = [
  { drop: 0.062, plate: 0.06, inset: 0.085, radius: 0.048, lift: 0.088, wheelY: 0.491, seamY: 0.536 },
  { drop: 0.062, plate: 0.018, inset: 0.088, radius: 0.048, lift: 0.088, wheelY: 0.508, seamY: 0.592 },
  { drop: 0.019, plate: 0.083, inset: 0.073, radius: 0.026, lift: 0.152, wheelY: 0.521, seamY: 0.554 },
  { drop: 0.042, plate: 0.079, inset: 0.063, radius: 0.033, lift: 0.061, wheelY: 0.541, seamY: 0.564 },
  { drop: 0.034, plate: 0.092, inset: 0.083, radius: 0.039, lift: 0.132, wheelY: 0.496, seamY: 0.529 },
  { drop: 0.062, plate: 0.013, inset: 0.078, radius: 0.041, lift: 0.078, wheelY: 0.511, seamY: 0.569 },
  { drop: 0.053, plate: 0.034, inset: 0.064, radius: 0.068, lift: 0.066, wheelY: 0.467, seamY: 0.501 },
  { drop: 0.058, plate: 0.019, inset: 0.078, radius: 0.057, lift: 0.097, wheelY: 0.512, seamY: 0.55 },
]

// Belt stations are the land under the plate, the raised shoulders
// beside it and the height where the lip turns into the side shoe.
const diffusers = [
  { belt: [0.304, 0.342, 0.272], lip: 0.077, reach: 0.153, height: 0.231, fins: [0.087, 0.264, 0.435] },
  { belt: [0.279, 0.318, 0.247], lip: 0.013, reach: 0.16, height: 0.257, fins: [0.131, 0.31, 0.518, 0.723] },
  { belt: [0.302, 0.348, 0.265], lip: 0.077, reach: 0.142, height: 0.186, fins: [0.201, 0.442] },
  { belt: [0.346, 0.295, 0.199], lip: 0.072, reach: 0.136, height: 0.201, fins: [0.222, 0.608] },
  { belt: [0.302, 0.352, 0.268], lip: 0.107, reach: 0.163, height: 0.225, fins: [0.127, 0.314] },
  {
    belt: [0.282, 0.334, 0.236],
    lip: 0.011,
    reach: 0.188,
    height: 0.275,
    fins: [0.084, 0.268, 0.429, 0.63, 0.788],
  },
  { belt: [0.271, 0.333, 0.254], lip: 0.058, reach: 0.111, height: 0.181, fins: [0.146, 0.32] },
  {
    belt: [0.276, 0.299, 0.239],
    lip: 0.012,
    reach: 0.166,
    height: 0.275,
    fins: [0.08, 0.239, 0.438, 0.625, 0.769],
  },
]

// Positions on the right half of the car. Mirror for the left-hand flares.
export function taillight(m: number, lift = 0.069): V {
  const [x, y] = lightCenters[m]
  return rearPanel(m).face(x, y, lift)
}

export function exhausts(m: number): V[] {
  const z = profiles[m].length
  if (m === 1) return [[0.462, 0.51, z + 0.063]]
  if (m === 2) return [[0.646, 0.237, z + 0.124]]
  if (m === 3) return [[0.103, 0.241, z + 0.151]]
  if (m === 4)
    return [
      [0.513, 0.241, z + 0.155],
      [0.675, 0.241, z + 0.141],
    ]
  if (m === 5) return [[0.479, 0.47, z + 0.052]]
  if (m === 6) return [[0.525, 0.229, z + 0.107]]
  if (m === 7) return [[0.463, 0.438, z + 0.056]]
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
  const center = section.height - drop
  // The deck curls over in two directions on the roadster. Lower the
  // entire outer station so the sweep continues into the lamp surround.
  const capAt = (u: number) =>
    m === 6 ? center - 0.006 * u ** 2 - 0.034 * u ** 6 : center - (m === 0 ? 0.015 : m === 2 ? 0.017 : 0) * u ** 8
  const cap = capAt(1)
  const yAt = (v: number) => mix(bottom, cap, v)
  const plateY = mix(bottom, center, 10 / 24)
  const plateZ = z + plate
  const w = section.width - inset
  const width = (y: number) =>
    w -
    0.042 * (1 - (y - bottom) / (cap - bottom)) ** 3 -
    (m === 6 ? 0.035 * Math.max(0, (y - 0.44) / 0.29) ** 2 : 0)
  const face: Patch = (x, y, lift = 0) => {
    const a = x / width(y)
    const square = m === 2 || m === 3
    // The SP upper station contracts as the deck rolls over. Take the
    // plan radius from the widest section instead of pulling the whole
    // corner forwards again at the top of the lamp.
    const corner =
      m === 6
        ? 0.048 * (x / w) ** 2 + 0.094 * (x / w) ** 6
        : radius * a * a + (square ? 0.046 : 0.058) * a ** (square ? 12 : 9)
    const ledge = smooth(capAt(a) - 0.068, capAt(a), y)
    // The fastback carries its undercut up to the engine exhausts. On the
    // muscle car the chrome bumper sits farther back than the light panel.
    const bumper =
      m === 6
        ? Math.exp(-(((y - 0.404) / 0.155) ** 2))
        : m === 2
          ? smooth(0.215, 0.36, y) * (1 - smooth(0.506, 0.598, y))
          : smooth(0.16, 0.391, y) * (1 - smooth(0.447, 0.574, y))
    let depth = 0.052 + 0.08 * bumper + (m === 2 ? 0.077 : 0.041) * ledge
    if (m === 1) depth = 0.027 + 0.089 * smooth(0.14, 0.32, y) - 0.108 * smooth(0.347, 0.498, y) + 0.065 * ledge
    if (m === 3) depth = 0.047 + 0.089 * bumper + 0.034 * ledge + 0.014 * smooth(0.48, 0.82, y)
    if (m === 4) depth = 0.044 + 0.094 * bumper + 0.079 * ledge
    if (m === 5)
      depth =
        0.035 + 0.065 * smooth(0.15, 0.264, y) - 0.112 * smooth(0.279, 0.396, y) + 0.048 * smooth(0.59, 0.76, y)
    if (m === 6) depth = 0.044 + 0.06 * bumper + 0.009 * Math.exp(-(((y - 0.758) / 0.06) ** 2))
    if (m === 7)
      depth =
        0.018 + 0.072 * smooth(0.14, 0.295, y) - 0.104 * smooth(0.29, 0.394, y) + 0.061 * smooth(0.487, 0.729, y)
    // A shoulder wraps the impact beam back towards the wheel arch.
    // Only a fraction of its projection reaches the outer quarter.
    const shoulder = 0.049 + 0.019 * bumper + (m === 6 ? 0 : 0.012) * ledge
    return [x, y, z + mix(depth, shoulder, smooth(0.39, 1, a)) - corner + lift]
  }
  return { w, z, cap, capAt, plateY, plateZ, face, width, yAt }
}

// The centre and corner panels share a measured transverse station. Extra
// columns bracket the two pipes on a twin outlet, and die out before the
// lamp panel so the deck keeps its regular pitch.
const plateEdge = 6 / topSteps
const firstPipe = 10 / topSteps
const divider = 14 / topSteps
const lowerRows = 6,
  bumperRows = 14,
  lampRows = 6,
  crownRows = 4
const highOutlet = (m: number) => m === 1 || m === 5 || m === 7

function rearSkin(body: Shell) {
  const { m, finish, sideHeight, side, top } = body
  const panel = rearPanel(m)
  const { face, width, yAt, cap, capAt, w } = panel
  const step = 0.00001
  const xAt = (u: number, y: number) => {
    const end = width(y)
    let x = u < plateEdge ? (0.305 * u) / plateEdge : mix(0.305, end, (u - plateEdge) / (1 - plateEdge))
    if ((m === 0 || m === 4) && u >= plateEdge) {
      const a = m === 0 ? 0.475 : 0.414,
        b = m === 0 ? 0.64 : 0.594
      if (u < firstPipe) x = mix(0.305, a, (u - plateEdge) / (firstPipe - plateEdge))
      else if (u < divider) x = mix(a, b, (u - firstPipe) / (divider - firstPipe))
      else x = mix(b, end, (u - divider) / (1 - divider))
    }
    return mix(x, u * end, smooth(0.496, 0.75, y))
  }
  const [base, peak, heel] = diffusers[m].belt
  const belt = (u: number) => {
    // Stay clear of the pipe collars and the lower edge of the screens.
    // The arch of the outlet continues down to the shoe on the quarter.
    const a = m === 3 ? 0.188 : m === 0 || m === 2 ? 0.457 : 0.334
    const b = m === 3 ? 0.405 : m === 0 || m === 2 ? 0.656 : 0.514
    const fall = [0.883, 0.774, 0.85, 0.84, 0.862, 0.812, 0.749, 0.831][m]
    return mix(mix(base, peak, smooth(a, b, u)), heel, Math.max(0, (u - fall) / (1 - fall)) ** 2)
  }
  const header = (u: number) => capAt(u) - (m === 6 ? 0.014 : 0.034 - 0.013 * u * u)
  // The quarter and the deck both reach the rear face on its actual
  // tangent plane. The corner tangent has both a downward and an inward
  // component. A purely horizontal tangent would fold the last deck cell.
  const cornerScale = m === 6 ? 1.24 : m === 2 || m === 3 ? 0.84 : 1
  // Even the squared hatch needs enough bend radius to clear the full
  // depth of the folded tailgate seal on its way down the rear face.
  const rise = m === 3 ? 0.112 : (0.054 + bumpers[m].lift * 0.46) * cornerScale
  // Carry the outboard crown down to the upper lens seal on the
  // same tangent. The boot centre and quarter have different radii.
  const roll = (u: number) =>
    (m === 6 ? 0.154 - 0.094 * u ** 4 : rise) + [0, 0.016, 0.016, 0.016, 0.016, 0.013, 0.009, 0.016][m] * u * u
  const bridge = (p: V, prev: V, q: V, dx: number, dy: number, t: number): V => {
    const a = t * t * (3 - 2 * t)
    const initial = (t * (1 - t) ** 2 * 1.18 * (q[2] - p[2])) / step
    const end = t * t * (1 - t)
    const dz = (face(q[0] + dx * step, q[1] + dy * step)[2] - q[2]) / step
    return [
      mix(p[0], q[0], a) + (p[0] - prev[0]) * initial + end * dx,
      mix(p[1], q[1], a) + (p[1] - prev[1]) * initial + end * dy,
      mix(p[2], q[2], a) + step * initial + end * dz,
    ]
  }
  const reach =
    [0, 0.005, 0, -0.015, -0.004, 0.002, 0.003, 0.003][m] + (0.049 + 0.67 * (body.p.rearWidth - w)) * cornerScale
  const roof = (u: number, t: number) => {
    const y = capAt(u)
    return bridge(top(finish, u), top(finish - step, u), face(xAt(u, y), y), reach * u ** 7, roll(u), t)
  }
  const flank = (v: number, t: number) => {
    const at = (z: number) => side(z, mix(sillHeight, sideHeight(z), v))
    const y = yAt(v)
    return bridge(at(finish), at(finish - step), face(width(y), y), reach, roll(1) * v ** 9, t)
  }
  const rolled = rolledShoulder(roof, flank)
  const deck: Patch = (u, t, lift = 0) => {
    const p = rolled.deck(u, t)
    p[1] += lift
    p[2] += t ** 4 * lift
    return p
  }
  const quarter: Patch = (t, v, lift = 0) => {
    const p = rolled.flank(v, t)
    p[0] += (1 - t * t) * lift
    p[2] += t * lift
    return p
  }
  // Each strip of the quarter terminates at matching panel corners. Let
  // the lens return narrow before it ends short of the wheel opening.
  // On the lower return, continue the shoulder of the exhaust surround
  // along the same tangent as the painted panel on the rear face.
  const stationScale = (y: number) => (reach * step) / (xAt(1, y) - xAt(1 - step, y))
  const riseAtEdge = (stationScale(heel) * (belt(1 - step) - heel)) / step
  const slope = riseAtEdge / (heel - sillHeight - 0.003 * (cap - sillHeight))
  // Let both rolled edges of the lamp tray turn the corner on their
  // actual rear-face tangents. A flat height ramp puts a second peak
  // into the outboard end of the lamp, particularly on the squared GT.
  const lipSlope = (height: (u: number) => number) => {
    const y = height(1)
    const down = roll(1) * ((y - sillHeight) / (cap - sillHeight)) ** 9
    const across = reach - (down * (width(y) - width(y - step))) / step
    const rise = (across * (height(1 - step) - y)) / (xAt(1, y) - xAt(1 - step, y))
    return (rise + down) / (cap - sillHeight)
  }
  const lowerSlope = lipSlope(u => lampBottom(m, u))
  const upperSlope = lipSlope(header)
  const sideAt = (u: number, v: number, zone: number, lift = 0) => {
    const turn = smooth(1 / 3, 1, u)
    const base = (height: number) => (height - sillHeight) / (cap - sillHeight)
    const lo = mix(0.003, base(heel), u * u * (3 - slope + (slope - 2) * u))
    const fillet = m === 6 ? 0 : (u - 1) * turn
    const bottom = mix(mix(18 / 24, 0.877, smooth(0, 1 / 3, u)), base(lampBottom(m, 1)), turn) + lowerSlope * fillet
    const top = mix(22 / 24, base(header(1)), turn) + upperSlope * fillet
    const stations = [0, lo, bottom, top, 1]
    return quarter(u, mix(stations[zone], stations[zone + 1], v), lift)
  }
  const region = (u: number, v: number, zone: number, lift = 0) => {
    const stations = [sillHeight, belt(u), lampBottom(m, u), header(u), capAt(u)]
    const y = mix(stations[zone], stations[zone + 1], v)
    return face(xAt(u, y), y, lift)
  }
  return { ...panel, p: body.p, quarter, deck, sideAt, region, xAt, belt, header, stationScale }
}
type Skin = ReturnType<typeof rearSkin>

// Every side of the hole shares its vertices with the surrounding skin.
// The fourth side is omitted only for a well crossing the centreline.
function surround(
  b: Batch,
  nx: number,
  ny: number,
  rows: number,
  point: (u: number, v: number, t: number) => V,
  finish: Surface,
  center = false
) {
  for (const edge of [0, 1]) {
    b.grid(nx, rows, (u, t) => point(u, edge, t), finish)
    if (!center || edge) b.grid(ny, rows, (v, t) => point(edge, v, t), finish)
  }
}

function between(a: V, c: V, t: number): V {
  return [mix(a[0], c[0], t), mix(a[1], c[1], t), mix(a[2], c[2], t)]
}

// Start the press at the actual aperture instead of pulling an entire
// patch of paint down towards the registration plate. The rebate has a
// narrow outer radius, a deeper wall and a flat land for the bracket.
function plateWell(b: Batch, s: Skin, m: number) {
  const nx = 6,
    ny = bumperRows
  const top = Math.min(s.plateY + 0.116, lampBottom(m, 0) - 0.003)
  const bottom = Math.max(s.plateY - 0.111, s.belt(plateEdge) + 0.006)
  const round = (u: number, v: number, n: number) => {
    const x = u * (1.65 - 0.65 * u),
      y = 2 * v - 1
    const k = (1 + (x * y) ** n) ** (-1 / n)
    return [x * k, 0.5 + 0.5 * y * k]
  }
  const outline = (u: number, v: number) => {
    const [x, y] = round(u, v, 10)
    return s.face(0.272 * x, mix(bottom, top, y))
  }
  const back = (u: number, v: number): V => {
    const [x, y] = round(u, v, 16)
    return [0.241 * x, s.plateY + 0.092 * (2 * y - 1), s.plateZ]
  }
  surround(
    b,
    nx,
    ny,
    6,
    (u, v, t) => {
      const p = between(s.region(u * plateEdge, v, 1), outline(u, v), t)
      return s.face(p[0], p[1])
    },
    paint,
    true
  )
  surround(
    b,
    nx,
    ny,
    8,
    (u, v, t) => {
      const p = between(outline(u, v), back(u, v), t)
      p[2] = mix(s.face(p[0], p[1])[2], s.plateZ, smooth(0, 1, t))
      return p
    },
    paint,
    true
  )
  b.grid(nx, ny, back, paint)
}

function coachwork(b: Batch, s: Skin, body: Shell, lenses: Batch) {
  const m = body.m
  plateWell(b, s, m)
  // The rear lamp tray, the lower valance and all vents take the place
  // of their own part of the sheet metal. No paint spans these openings.
  b.grid(topSteps, crownRows, (u, v) => s.region(u, v, 3), paint)
  b.grid(12, crownRows, (u, v) => s.sideAt(u, v, 3), paint)
  const flank = (u: number, v: number) => {
    if (b instanceof VehicleBatch) {
      // The return has 14 intervals below the lamp but meets 9 on the
      // quarter. Split the end intervals in half so both race meshes
      // include every station at the join, above the narrow sill lip.
      const row = v * bumperRows
      const station = (row + clamp(row - 4, 0, 4)) / (2 * sideSteps)
      const start = (station - 0.003 * Math.min(row, 1)) / (18 / 24 - 0.003)
      v = mix(start, v, smooth(0, 1, u))
    }
    return s.sideAt(u, v, 1)
  }
  b.grid(12, bumperRows, flank, paint)
  const { face, deck } = s
  const start = body.seam(body.finish)
  const end = m === 6 ? 0.748 : 0.724
  b.grid(12, topSteps, (u, v) => deck(v, u), deckPaint, [start, 0, end, 1])
  b.grid(
    4,
    1,
    (u, v) => {
      const y = s.capAt(end) + 0.003 - 0.039 * u
      return face((end + 0.004 * (v - 0.5)) * (m === 6 ? s.width(y) : s.w), y, 0.003)
    },
    gap
  )
  if (m === 2) gtLip(b, s, start, end, lenses)
}

// The GT's body-coloured ramp rises from the boot and carries a narrow
// carbon trailing edge. Split the two outboard pieces at the boot joints.
function gtLip(b: Batch, s: Skin, start: number, end: number, lenses: Batch) {
  for (const tip of [false, true]) {
    const lip = (u: number, v: number, depth: number) => {
      const t = 0.19 + 0.708 * v
      const joint = mix(start, end, t)
      const x = tip ? mix(joint + 0.0035, 0.986, u) : (joint - 0.0035) * u
      const h = -0.003 + 0.069 * v * v * (1 - 0.64 * x ** 12)
      const p = s.deck(x, t, mix(-0.016, h, depth))
      // Tuck the last strip back over the rim and turn its outboard
      // corners down into the flanks rather than exposing a knife edge.
      p[0] -= 0.009 * x ** 12 * v ** 4 * depth
      p[2] += 0.017 * v * v * depth - 0.014 * v ** 9 * smooth(0.81, 1, depth)
      return p
    }
    const steps = tip ? 5 : 13
    const layers = [0, 0.59, 0.813, 0.94, 1]
    for (const [n, low, high] of [
      [8, 0, 0.804],
      [3, 0.804, 1],
    ]) {
      b.grid(steps, n, (u, v) => lip(u, mix(low, high, v), 1), low === 0 ? paint : graphite)
      b.grid(steps, n, (u, v) => lip(u, mix(low, high, v), 0), graphite)
      for (const edge of tip ? [0, 1] : [1])
        for (let i = 1; i < layers.length; i++)
          b.grid(
            1,
            n,
            (u, v) => lip(edge, mix(low, high, v), mix(layers[i - 1], layers[i], u)),
            i === 1 || !low ? paint : graphite
          )
    }
    for (let i = 1; i < layers.length; i++) {
      b.grid(steps, 1, (u, v) => lip(u, 0, mix(layers[i - 1], layers[i], v)), graphite)
      // Fit the lamp directly between the two edge strips, matching the
      // 2x subdivision of the top and underside at every bolt station.
      const stop = !tip && i === 2
      if (stop) stopLamp(b, lenses, (u, v) => lip((3 * u) / steps, 1, mix(layers[i - 1], layers[i], v)), 6)
      for (let j = stop ? 6 : 0; j < steps * 2; j++) {
        const a = j / (2 * steps),
          c = (j + 1) / (2 * steps)
        const finish = i === 1 ? paint : graphite
        b.quad(
          lip(a, 1, layers[i - 1]),
          lip(c, 1, layers[i - 1]),
          lip(c, 1, layers[i]),
          lip(a, 1, layers[i]),
          finish
        )
      }
    }
  }
}

// Start at the rolled wheel opening. The two strips share an endpoint
// on the transverse seam and run just under the edge of the lamp housing.
function bumperSeam(body: Shell, s: Skin) {
  const { m, finish, p, side, sideHeight, opening } = body
  const { wheelY, seamY } = bumpers[m]
  const atWheel = (radius: number) => p.rearAxle + Math.sqrt(radius ** 2 - (wheelY - crown) ** 2)
  const path: V[] = []
  const a = (seamY - sillHeight) / (sideHeight(finish) - sillHeight)
  const end = (lampBottom(m, 1) - 0.006 - sillHeight) / (s.cap - sillHeight)
  const edge = s.quarter(1, end)
  if (m === 6) {
    for (let i = 0; i < 12; i++) {
      const t = i / 12
      path.push(s.face(mix(0.675, edge[0], t), edge[1] + 0.025 * (1 - t)))
    }
  }
  for (let i = 24; i > 0; i--) {
    const u = i / 24
    path.push(s.quarter(u, mix(a, end, u * (0.82 + 0.18 * u))))
  }
  for (let i = 24; i >= 0; i--) {
    const t = i / 24
    const y = mix(wheelY, seamY, t * (1.12 - 0.12 * t))
    path.push(side(mix(atWheel(outer), finish, t), y))
  }
  if (m !== 3) path.push(side(atWheel(opening), wheelY))
  // Fit a single arc through the shoulder and continue it into the
  // quarter. Use the same plan coordinate as the stamping tool to
  // avoid kinks at either change of surface parameterization.
  const k = (p: V) => p[0] - p[2]
  const start = k(path[0])
  const span = k(path[path.length - 1]) - start
  const q = (k(side(finish, seamY)) - start) / span
  const lamp = m === 6 ? 0.546 : path[0][1]
  const bow = Math.min(0.88 * (lamp - wheelY), (seamY - mix(lamp, wheelY, q)) / (q * (1 - q)))
  for (const p of path) {
    const t = (k(p) - start) / span
    p[1] = mix(lamp, wheelY, t) + bow * t * (1 - t)
  }
  if (m !== 6) path.unshift(s.face(edge[0] - 0.015, edge[1] + 0.017))
  return path
}

function registration(b: Batch, s: Skin) {
  const { plateY: y, plateZ: z } = s
  const plate = (x: number, h: number, d: number): V => [x, y + h, z + d]
  // Press the surround around the plate, leaving the lettering as the only
  // face over the well. A backing just 1 mm behind it wins distant depth tests.
  const rim = (w: number, h: number, d: number) =>
    [plate(-w, -h, d), plate(w, -h, d), plate(w, h, d), plate(-w, h, d)] as const
  const edge = (a: ReturnType<typeof rim>, c: ReturnType<typeof rim>, material: Surface) => {
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      b.quad(a[i], a[j], c[j], c[i], material)
    }
  }
  const base = rim(0.227, 0.086, -0.006)
  const flange = rim(0.224, 0.083, 0.017)
  const crest = rim(0.218, 0.077, 0.022)
  const face = rim(0.214, 0.073, 0.019)
  edge(base, flange, graphite)
  edge(flange, crest, trim)
  edge(crest, face, steel)
  b.quad(...face, [0xffffff, 9])
  for (const d of [-1, 1]) {
    const x = d * 0.188
    b.tube(plate(x, 0.048, 0.018), plate(x, 0.048, 0.024), 0.006, steel, 6, 0.004)
    b.box(d * 0.117, y + 0.087, z + 0.006, 0.088, 0.012, 0.02, graphite)
    b.box(d * 0.117, y + 0.087, z + 0.011, 0.071, 0.006, 0.015, [0xbcd9ff, 6, 0.96])
  }
}

function badging(b: Batch, s: Skin, m: number) {
  const y = [0.707, 0.654, 0.728, 0.749, 0.691, 0.664, 0.632, 0.629][m]
  b.grid(
    18,
    5,
    (u, v) => {
      const x = 0.382 * (u - 0.5),
        h = y + 0.086 * (v - 0.5)
      const p = s.face(Math.abs(x), h, m === 6 ? 0.009 : m === 4 ? -0.006 : 0.002)
      p[0] = x
      return p
    },
    [0xffffff, 10],
    m === 6 || m === 7 ? [0.012, 0.012, 0.988, 0.988] : undefined
  )

  // The screen-mounted model letters sit on a recessed rail beside the
  // pipe, secured at both ends to the actual recessed grille.
  const start = [0.355, 0.589, 0.354, 0.389, 0.353, 0.622, 0.352, 0.608][m]
  const base = [0.453, 0.471, 0.405, 0.505, 0.43, 0.45, 0.459, 0.449][m]
  const stamp: Patch = highOutlet(m) ? (x, y, d = 0) => [x, y, s.z - 0.006 - 0.058 * (x - start) + d] : s.face
  if (highOutlet(m)) {
    insert(b, (u, v, d = 0) => stamp(start - 0.012 + 0.116 * u, base - 0.008 + 0.054 * v, d), 6, 2, 0.008, graphite)
    for (const dx of [0.001, 0.088]) {
      const x = start + dx,
        y = base + 0.019
      b.tube([x, y, s.z - 0.079], stamp(x, y, -0.006), 0.007, trim, 8)
    }
  }
  const enamel: Surface = [0xf9232b, 6, 1.02]
  const stroke = (color: Surface, ...points: [number, number][]) => {
    // Mitre the two sides at each bend so there are no gaps between
    // strokes. Seat the flared base in the paint or the radiator screen.
    const p = points.map(([x, y]) => [x + 0.2 * y, y])
    const normals = p.slice(1).map(([x, y], i) => {
      const dx = x - p[i][0],
        dy = y - p[i][1]
      const length = Math.hypot(dx, dy)
      return [-dy / length, dx / length]
    })
    const profile = p.map(([x, y], i) => {
      const a = normals[Math.max(0, i - 1)],
        c = normals[Math.min(normals.length - 1, i)]
      const scale = 1 / (1 + a[0] * c[0] + a[1] * c[1])
      const edge = (width: number, lift: number) =>
        stamp(
          start + (x + width * (a[0] + c[0]) * scale) / 1000,
          base + (y + width * (a[1] + c[1]) * scale) / 1000,
          lift
        )
      return [edge(-4.2, -0.004), edge(-3.5, 0.008), edge(3.5, 0.008), edge(4.2, -0.004)] as const
    })
    for (let i = 1; i < profile.length; i++) {
      const a = profile[i - 1],
        c = profile[i]
      b.quad(a[1], c[1], c[2], a[2], color)
      b.quad(a[0], c[0], c[1], a[1], trim)
      b.quad(a[2], c[2], c[3], a[3], trim)
      b.quad(a[3], c[3], c[0], a[0], trim)
    }
    b.quad(...profile[0], trim)
    b.quad(...profile[profile.length - 1], trim)
  }
  const letterS = (x: number) =>
    stroke(
      polished,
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
    else stroke(enamel, [44, 37], [79, 37], [56, 0])
  } else if (m === 1) {
    stroke(polished, [0, 35], [20, 0], [39, 35])
    stroke(enamel, [45, 35], [82, 0])
    stroke(enamel, [45, 0], [82, 35])
  } else if (m === 2) {
    stroke(polished, [36, 37], [7, 37], [0, 30], [0, 7], [7, 0], [36, 0], [36, 16], [21, 16])
    stroke(polished, [44, 37], [85, 37])
    stroke(polished, [64, 37], [64, 0])
  } else if (m === 4) {
    letterS(0)
    stroke(enamel, [77, 17], [48, 17], [44, 21], [44, 33], [48, 37], [73, 37], [77, 33], [77, 5], [72, 0], [44, 0])
  } else if (m === 6) {
    letterS(0)
    stroke(polished, [44, 0], [44, 37], [74, 37], [79, 32], [79, 23], [74, 18], [44, 18])
  } else if (m === 7) {
    stroke(polished, [0, 37], [35, 0])
    stroke(polished, [0, 0], [35, 37])
    stroke(enamel, [44, 0], [44, 37], [75, 37], [79, 32], [79, 23], [75, 18], [44, 18])
    stroke(enamel, [59, 18], [77, 0])
  } else {
    stroke(polished, [0, 37], [0, 0], [32, 0])
    stroke(enamel, [42, 0], [42, 37], [63, 14], [84, 37], [84, 0])
  }
}

function lampBottom(m: number, u: number) {
  if (m === 1) return 0.622 + 0.063 * u ** 5
  if (m === 3) return 0.655 - 0.081 * smooth(0.533, 0.622, u) + 0.009 * u ** 5
  if (m === 4) return 0.557 + 0.009 * u ** 5
  if (m === 5) return 0.578 + 0.006 * u ** 5
  if (m === 6) return 0.51 + 0.007 * u ** 5
  if (m === 7) return 0.549 + 0.012 * u ** 5
  return [0.555, 0.58, 0.585][m] + 0.013 * u ** 5
}

function lighting(b: Batch, s: Skin, m: number, lenses: Batch) {
  if (m === 6) {
    b.grid(12, lampRows, (u, v) => s.sideAt(u, v, 2), paint)
    b.grid(6, lampRows, (u, v) => s.region(u * plateEdge, v, 2), paint)
    // The oval socket maps onto 36 stations around the roadster lamp.
    surround(
      b,
      12,
      lampRows,
      5,
      (u, v, t) => {
        const a = v === 0 ? 21 + 12 * u : v === 1 ? 15 - 12 * u : u === 0 ? 21 - 6 * v : 33 + 6 * v
        const p = between(s.region(mix(plateEdge, 1, u), v, 2), roadsterSocket(a / 36, 1, 0, s.face), t)
        return s.face(p[0], p[1])
      },
      paint
    )
    return roadsterLamps(b, s.face, lenses)
  }
  // Start and end the rebate on the exact stations shared with the
  // bumper and boot lip. Between them the carrier has its own shallow
  // crown. It must not inherit the sharp undercut of a lip spoiler.
  const low = 0.033,
    high = b instanceof VehicleBatch ? 1 - low : 0.965
  const seat = 0.01
  const datum = [0.69, 0.692, 0.724, 0.732, 0.699, 0.678, 0, 0.654][m]
  const tilt = [0, 0.046, 0, 0.053, 0, 0.329, 0, 0.308][m]
  const face: Patch = (x, y, h = 0) => {
    const p = s.face(x, y)
    const t = y - datum
    const z = s.face(x, datum)[2] + t * (tilt - 0.087 * t)
    p[2] = mix(z, p[2], smooth(0.853, 1, x / s.width(y))) - seat + h
    return p
  }
  const panel: Patch = (u, v, h = 0) => {
    const [x, y] = s.region(u, mix(low, high, v), 2)
    const t = topSteps * u
    if (m === 0) {
      const q =
        t <= 6 ? (0.321 * t) / 6 : t <= 12 ? mix(0.321, 0.569, (t - 6) / 6) : mix(0.569, s.width(y), (t - 12) / 6)
      return face(q, y, h)
    }
    if (m !== 2) return face(x, y, h)
    // Between the GT blades each web runs parallel to the housing,
    // with its change of pitch hidden in the two rolled edge strips.
    const shift = 0.066 * (v - 0.5)
    const a = 0.373 + shift,
      c = 0.518 + shift,
      d = 0.662 + shift
    const q =
      t <= 6
        ? (a * t) / 6
        : t <= 10
          ? mix(a, c, (t - 6) / 4)
          : t <= 14
            ? mix(c, d, (t - 10) / 4)
            : mix(d, s.width(y), (t - 14) / 4)
    return face(q, y, h)
  }
  const tip = (v: number) => 1 / 3 - (m === 2 ? 0.024 : 0.062) * 4 * v * (1 - v)
  const quarter: Patch = (u, v, h = 0) => {
    const t = mix(tip(v), 1, u),
      w = smooth(0, 1, t)
    const p = s.sideAt(t, mix(low, high, v), 2)
    const lift = h - seat * smooth(0, 0.54, u)
    return [p[0] + (1 - w * w) * lift, p[1], p[2] + w * lift]
  }
  const patch: Patch = (u, v) => s.sideAt(u * tip(v), mix(low, high, v), 2)
  b.grid(4, trayRows, patch, paint)
  for (const e of [0, 1]) {
    const finish = e || m === 2 ? trim : graphite
    b.grid(topSteps, 2, (u, v) => between(s.region(u, e, 2), panel(u, e), v), finish)
    b.grid(8, 2, (u, v) => between(s.sideAt((1 + 2 * u) / 3, e, 2), quarter(u, e), v), finish)
    b.grid(4, 2, (u, v) => between(s.sideAt(u / 3, e, 2), patch(u, e), v), paint)
  }
  lampModules(b, lenses, m, face, panel)
  markerLamp(b, lenses, m, quarter)
}

function pipeSize(m: number) {
  const segments = [36, 6, 42, 36, 36, 8, 36, 6][m]
  const rx = [0.057, 0.1, 0.099, 0.069, 0.071, 0.122, 0.068, 0.119][m]
  const ry = [0.057, 0.075, 0.067, 0.069, 0.063, 0.074, 0.068, 0.089][m]
  const phase = m === 5 ? TAU / 16 : 0
  return { rx, ry, segments, phase }
}

function exhaust(b: Batch, m: number) {
  const { rx, ry, segments, phase } = pipeSize(m)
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
      // Preserve all facets of the VX, LM and XR tips at both detail levels.
      for (let i = 0; i < segments; i++) {
        const a = (i * TAU) / segments,
          c = ((i + 1) * TAU) / segments
        b.quad(p(a, r0, z0), p(c, r0, z0), p(c, r1, z1), p(a, r1, z1), material)
      }
    }
    // A stainless rolled lip catches both the softbox above and the road
    // below. Terminate the dark inner sleeve clear of the rear mesh.
    wall(0.932, 0.974, -0.169, -0.033, trim)
    wall(0.974, 1, -0.033, -0.006, steel)
    wall(1, 0.983, -0.006, -0.001, [0x978e86, 5])
    wall(0.983, 0.947, -0.001, 0.002, polished)
    wall(0.947, 0.912, 0.002, 0.003, [0xc8bdb3, 5])
    wall(0.912, 0.874, 0.003, -0.001, polished)
    wall(0.874, 0.847, -0.001, -0.011, [0x837066, 5])
    // Second heat-stained rolled sleeve and a dark baffle. Maintain an
    // open bore back to the recessed cap, even on the oblique hex tips.
    wall(0.847, 0.824, -0.011, -0.024, [0x30212b, 5])
    wall(0.824, 0.763, -0.024, -0.022, 0x1e1720)
    wall(0.763, 0.751, -0.022, -0.018, [0x716260, 5])
    wall(0.751, 0.725, -0.018, -0.016, [0x958681, 5])
    wall(0.725, 0.704, -0.016, -0.018, [0x635856, 5])
    wall(0.704, 0.672, -0.018, -0.042, 0x16151a)
    const count = m === 1 || m === 5 || m === 7 ? segments : segments * 2
    for (let i = 0; i < count; i++)
      b.tri(p(0, 0, -0.055), p((i * TAU) / count, 0.672, -0.042), p(((i + 1) * TAU) / count, 0.672, -0.042), black)
  }
}

// The rounded corners are formed in the plane of the endplate. Roll the
// outer skin into the perimeter so the rim is visible from straight behind.
function endplate(b: Batch, corners: [V, V, V, V]) {
  const x = corners[0][0]
  const y = corners.reduce((sum, c) => sum + c[1], 0) / 4
  const z = corners.reduce((sum, c) => sum + c[2], 0) / 4
  const rim: V[] = []
  for (let i = 0; i < corners.length; i++) {
    const c = corners[i]
    const trimTo = (a: V) => 0.026 / Math.hypot(a[1] - c[1], a[2] - c[2])
    const prev = corners[(i + 3) % 4],
      next = corners[(i + 1) % 4]
    for (const t of [0, 1 / 3, 2 / 3, 1]) {
      const point = (k: 1 | 2) =>
        c[k] + (prev[k] - c[k]) * trimTo(prev) * (1 - t) ** 2 + (next[k] - c[k]) * trimTo(next) * t ** 2
      rim.push([x, point(1), point(2)])
    }
  }
  for (const sign of [-1, 1]) {
    const side = (p: V): V => [x + sign * 0.008, mix(p[1], y, 0.046), mix(p[2], z, 0.015)]
    for (let i = 0; i < rim.length; i++) {
      const a = rim[i],
        c = rim[(i + 1) % rim.length]
      b.tri([x + sign * 0.008, y, z], side(a), side(c), graphite)
      b.quad(a, c, side(c), side(a), graphite)
    }
  }
}

// Each pipe passes through a real aperture. The flange transitions from
// sheet metal to the deep black heat shield. The centre stays open clear
// through to the second sleeve, even for the three polygonal pipes.
function outletHole(
  b: Batch,
  m: number,
  tip: V,
  nx: number,
  ny: number,
  outer: Patch,
  plane: Patch,
  finish: Surface
) {
  const [x, y, z] = tip
  const { rx, ry } = pipeSize(m)
  const gap = highOutlet(m) ? 0.008 : m === 0 || m === 4 ? 0.0075 : 0.009
  const ring = (u: number, v: number, r: number) => {
    const p = outer(u, v)
    const dx = (p[0] - x) / (rx + gap),
      dy = (p[1] - y) / (ry + gap)
    const k = 1 / Math.hypot(dx, dy)
    return plane(x + (rx + r) * dx * k, y + (ry + r) * dy * k)
  }
  surround(
    b,
    nx,
    ny,
    5,
    (u, v, t) => {
      const p = between(outer(u, v), ring(u, v, gap), t)
      return plane(p[0], p[1])
    },
    finish
  )
  surround(
    b,
    nx,
    ny,
    3,
    (u, v, t) => {
      const p = ring(u, v, gap - 0.003 * t)
      p[2] += 0.002 * Math.sin(Math.PI * t) - 0.003 * t * t
      return p
    },
    trim
  )
  const collar = (u: number, v: number, r: number) => {
    const p = ring(u, v, r)
    p[2] = z - 0.164 - (p[0] - x) * 0.146 + (p[1] - y) * 0.216
    return p
  }
  surround(
    b,
    nx,
    ny,
    2,
    (u, v, t) => {
      const p = ring(u, v, gap - 0.003)
      p[2] -= 0.003
      return between(p, collar(u, v, gap + 0.002), t)
    },
    graphite
  )
  surround(b, nx, ny, 1, (u, v, t) => collar(u, v, mix(gap + 0.002, -0.021, t)), black)
}

// Draw the diffuser directly between the body opening and the underfloor.
// Over a low tailpipe the surface is a heat shield, with the outlet pierced
// through it. Under a high tailpipe it is a continuous rising tunnel.
function diffuser(b: Batch, s: Skin, m: number) {
  const high = highOutlet(m)
  const edge = (u: number) => s.region(u, 1, 0)
  const floor = (u: number) => {
    const p = s.region(u, 0, 0)
    if (high) p[2] -= 0.089 * (1 - smooth(0.821, 1, u)) + 0.031 * smooth(1, 0, u)
    return p
  }
  // An almost cylindrical land rolls under the exhausts. The outer edge
  // rounds more tightly, returning to the painted corner of each bumper.
  const depth = [0.115, 0.133, 0.117, 0.124, 0.139, 0.151, 0.102, 0.129][m]
  const apron: Patch = (x, y, h = 0) => {
    const p = s.face(x, y)
    const r = x / s.width(y)
    const crown = s.z + depth - 0.074 * x * x - (m === 6 ? 0.104 * r ** 8 : 0.043 * r ** 10)
    const hold = high ? 1 : smooth(sillHeight, m === 6 ? 0.195 : 0.211, y)
    p[2] = mix(p[2], crown + (high ? 0 : 0.129 * (y - 0.236)), hold) + h
    return p
  }
  const crest = (u: number) => {
    const rise = s.belt(u) - sillHeight
    const drop = Math.min(high ? 0.021 : 0.015, 0.29 * rise)
    const [x, y] = s.region(u, 1 - drop / rise, 0)
    return apron(x, y)
  }
  const panel = (u: number, v: number): V => {
    const tip = crest(u)
    const y = mix(sillHeight, tip[1], v)
    const x = s.xAt(u, y)
    if (!high) return apron(x, y)
    // Flare the throat aft. Maintain a steep side wall as the last fin
    // gives way to the flange carried around the quarter panel.
    const root = floor(u)
    const flare = mix(v ** 1.72, smooth(0, 1, v), smooth(0.84, 1, u))
    return [x, y, mix(root[2], tip[2], flare)]
  }
  const sideFill = (crest(1)[1] - sillHeight) / (s.belt(1) - sillHeight)
  const flank = (u: number, v: number) => {
    const p = s.sideAt(u, v * sideFill, 0)
    const end = panel(1, v)
    const seam = s.sideAt(1, v * sideFill, 0)
    // Carry the tangent of the cut-back tunnel onto the side wall as
    // well. Displacement and derivative both vanish at the sill joint.
    const delta = 0.00001
    const q = panel(1 - delta, v)
    const prev = s.sideAt(1 - delta, v * sideFill, 0)
    const k = s.stationScale(end[1])
    for (let i = 0; i < 3; i++) {
      const slope = ((q[i] - end[i]) * k - (seam[i] - prev[i])) / delta
      p[i] += smooth(0, 1, u) * (end[i] - seam[i]) - u * u * (1 - u) * slope * smooth(0, 0.15, v)
    }
    return p
  }
  const rolled = (steps: number, mould: (u: number) => V, lip: (u: number) => V, side: boolean) => {
    const at = (u: number, t: number) => {
      const a = mould(u),
        c = lip(u)
      const weight = side ? smooth(0, 1, u) : 1
      const p = between(a, c, t * (0.74 + 0.26 * t))
      const sweep = Math.sin(Math.PI * t) * weight
      p[2] = mix(a[2], c[2], t * (1.56 - 0.56 * t)) + 0.006 * sweep
      if (side) p[0] += 0.006 * Math.sin(Math.PI * u) ** 2 * sweep
      return p
    }
    b.grid(steps, 4, at, graphite)
  }
  b.grid(12, lowerRows, flank, graphite)
  rolled(topSteps, edge, crest, false)
  rolled(
    12,
    u => s.sideAt(u, 1, 0),
    u => flank(u, 1),
    true
  )
  return { apron, panel, floor }
}

function undertray(b: Batch, s: Skin, m: number) {
  const skin = diffuser(b, s, m)
  const pipes = exhausts(m)
  const strip = (a: number, c: number, i?: number) => {
    const nx = Math.round((c - a) * topSteps)
    const panel: Patch = (u, v) => skin.panel(mix(a, c, u), v)
    if (i === undefined) b.grid(nx, lowerRows, panel, graphite)
    else outletHole(b, m, pipes[i], nx, lowerRows, panel, skin.apron, graphite)
  }
  if (highOutlet(m)) strip(0, 1)
  else if (m === 0 || m === 4) {
    strip(0, firstPipe)
    strip(firstPipe, divider, 0)
    strip(divider, 1, 1)
  } else if (m === 3) {
    strip(0, plateEdge, 0)
    // A folded metal guard around five open slots on either side of the
    // central exhaust. The webs run through to the mesh behind the sill.
    const guard = (u: number, v: number, t: number, h: number) => {
      const x = mix(u, 0.5, 0.092 * t),
        y = mix(v, 0.5, 0.315 * t)
      return skin.apron(0.33 + 0.259 * x + 0.038 * y, 0.17 + 0.071 * y + 0.009 * x, h)
    }
    surround(
      b,
      8,
      lowerRows,
      5,
      (u, v, t) => {
        const p = between(skin.panel(mix(plateEdge, divider, u), v), guard(u, v, 0, 0), t)
        return skin.apron(p[0], p[1])
      },
      graphite
    )
    surround(b, 8, lowerRows, 3, (u, v, t) => guard(u, v, t, 0.003 * Math.sin(Math.PI * t)), steel)
    surround(b, 8, lowerRows, 1, (u, v, t) => guard(u, v, 1, -0.042 * t), graphite)
    b.grid(8, lowerRows, (u, v) => guard(u, v, 1, -0.042), mesh)
    for (let i = 1; i < 5; i++)
      insert(
        b,
        (u, v, h = 0) => guard(0.2 * i + 0.061 * (u - 0.5), 1.02 * v - 0.01, 1, 0.001 + h),
        2,
        4,
        0.044,
        steel,
        trim
      )
    strip(divider, 1)
  } else {
    const edge = m === 2 ? firstPipe : plateEdge
    strip(0, edge)
    strip(edge, 1, 0)
  }
  return skin
}

// The side cut-out is bounded by the plate land, lamp channel and valance.
// Loft the opening into the skin, roll a black lip and carry the return to
// a separate radiator plane. The exhaust aperture belongs to that screen.
function bumperOutlet(b: Batch, s: Skin, m: number): Patch {
  const high = highOutlet(m)
  const nx = m === 0 ? 8 : m === 3 ? 6 : 12
  const start = 1 - nx / topSteps
  if (!high && nx < 12) b.grid(12 - nx, bumperRows, (u, v) => s.region(mix(plateEdge, start, u), v, 1), paint)
  const outer: Patch = (u, v) => s.region(mix(start, 1, u), v, 1)
  if (!high && m !== 0 && m !== 3) {
    b.grid(12, bumperRows, outer, paint)
    return outer
  }
  const limits = (u: number, v: number) => {
    if (m === 0) return [mix(0.532 + 0.113 * v, 0.791 + 0.041 * v, u), 0.365 + 0.018 * u + v * (0.083 + 0.031 * u)]
    if (m === 3) return [mix(0.578 + 0.033 * v, 0.803 + 0.006 * v, u), 0.329 + 0.015 * u + 0.178 * v]
    if (m === 1)
      return [mix(0.323 + 0.007 * v, 0.735 + 0.109 * v, u), mix(0.359 + 0.038 * u, 0.608 + 0.032 * u ** 3, v)]
    if (m === 5) return [mix(0.321 + 0.004 * v, 0.802 + 0.078 * v, u), mix(0.334 + 0.053 * u, 0.564 + 0.006 * u, v)]
    return [mix(0.318 + 0.004 * v, 0.789 + 0.077 * v, u), mix(0.312 + 0.049 * u, 0.541 + 0.008 * u, v)]
  }
  const wall: Patch = (x, y, d = 0) => [x, y, s.z + (high ? -0.038 : 0.018) - 0.094 * (x / s.w) ** 8 + d]
  const contour = (u: number, v: number, inset: number) => {
    const x = 2 * u - 1,
      y = 2 * v - 1
    const radius = (x * y) ** 8
    const [a, c] = limits(
      u - x * ((high ? 0.008 : 0.027) * radius + (high ? 0.011 : 0.028) * inset),
      v - y * (0.027 * radius + (high ? 0.021 : 0.047) * inset)
    )
    return s.face(a, c)
  }
  const skin = (u: number, v: number, t: number) => {
    const p = between(outer(u, v), contour(u, v, 0), t)
    return s.face(p[0], p[1])
  }
  if (m === 1) {
    // The VX lamp screen continues into the engine outlet. Keep the
    // pressed land between them black, including its outboard return.
    b.grid(nx, 7, (u, t) => skin(u, 1, t), mesh)
    b.grid(nx, 7, (u, t) => skin(u, 0, t), paint)
    for (const e of [0, 1]) b.grid(bumperRows, 7, (v, t) => skin(e, v, t), paint)
  } else surround(b, nx, bumperRows, 7, skin, paint)
  surround(
    b,
    nx,
    bumperRows,
    4,
    (u, v, t) => {
      const p = contour(u, v, t)
      p[2] += 0.003 * Math.sin(Math.PI * t) - 0.006 * t * t
      return p
    },
    graphite
  )
  const screen: Patch = (u, v, h = 0) => {
    const p = contour(u, v, 1)
    return wall(p[0], p[1], h)
  }
  surround(
    b,
    nx,
    bumperRows,
    3,
    (u, v, t) => {
      const p = contour(u, v, 1)
      p[2] -= 0.006
      return between(p, screen(u, v), t)
    },
    graphite
  )
  if (high) outletHole(b, m, exhausts(m)[0], 12, bumperRows, screen, wall, mesh)
  else b.grid(nx, bumperRows, screen, mesh)
  // A local reference just behind the rolled edge for the louvres.
  return (u, v, lift = 0) => {
    const p = contour(u, v, 1)
    p[2] += lift - 0.011
    return p
  }
}

// Closed vanes span the duct, with their mounting ends captured in the walls.
function ventBlade(b: Batch, duct: Patch, t: number, mat: Surface) {
  const blade: Patch = (u, v, h = 0) => duct(1.022 * u - 0.011, t + 0.116 * v, h + 0.006 * Math.sin(Math.PI * v))
  insert(b, blade, 10, 3, 0.028, mat)
}

function reflectors(b: Batch, s: Skin, m: number) {
  const { face, width, quarter, cap } = s
  const opening = bumperOutlet(b, s, m)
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
        h * (1 - 0.914 * round) - 0.002 * round
      )
    }
    b.grid(12, 6, (u, v) => pull(u, 0.59 * v, 0.005 + 0.016 * v * v), graphite)
    b.grid(12, 6, (u, v) => pull(u, 0.59 + 0.41 * v, 0.021 - 0.023 * v * v), paint)
    b.grid(12, 1, (u, v) => pull(u, 0, 0.005 - 0.014 * v), graphite)
    b.grid(12, 1, (u, v) => pull(u, 1, -0.002 - 0.007 * v), graphite)
    b.grid(12, 6, (u, v) => pull(u, 0.59 * v, -0.009), graphite)
    b.grid(12, 6, (u, v) => pull(u, 0.59 + 0.41 * v, -0.009), graphite)
    b.grid(1, 6, (u, v) => pull(1, 0.59 * v, mix(-0.009, 0.005 + 0.016 * v * v, u)), graphite)
    b.grid(1, 6, (u, v) => pull(1, 0.59 + 0.41 * v, mix(-0.009, 0.021 - 0.023 * v * v, u)), graphite)
    for (const row of [0.15, 0.426, 0.697]) ventBlade(b, opening, row, row === 0.15 ? ruby : trim)
  } else if (m === 4) {
    const socket: Patch = (u, v, d = 0) =>
      face(0.472 + 0.319 * u + 0.026 * v, 0.384 + 0.024 * u + 0.064 * v, 0.007 + d)
    insert(b, socket, 12, 4, 0.009, graphite)
    insert(b, (u, v, h = 0) => socket(0.059 + 0.882 * u, 0.219 + 0.51 * v, 0.004 + h), 12, 2, 0.005, ruby)
    insert(b, (u, v, h = 0) => socket(0.067 + 0.866 * u, 0.62 + 0.136 * v, 0.006 + h), 12, 1, 0.007, red)
    insert(b, (u, v, h = 0) => socket(u, 0.844 + 0.156 * v, 0.006 - 0.006 * v + h), 12, 2, 0.007, steel)
  } else if (m === 5) {
    for (let i = 0; i < 3; i++) {
      const t = 0.751 + i * 0.079
      const fin: Patch = (u, v, h = 0) =>
        opening(t + 0.026 * u + 0.025 * v, -0.01 + 1.02 * v, h + 0.003 * Math.sin(Math.PI * u))
      insert(b, fin, 3, 12, 0.041, trim)
    }
    insert(b, (u, v, h = 0) => opening(0.587 + 0.405 * u, 0.041 + 0.075 * v, h + 0.004), 14, 2, 0.025, red)
  } else if (m === 6) {
    // Chrome bumperette with a slim reflector slotted underneath.
    const bar: Patch = (u, v, lift = 0) => {
      const x = 2 * u - 1,
        y = 2 * v - 1
      const edge = x ** 14 * y ** 4
      const roll = (1 - x ** 20) * (1 - y * y)
      return face(
        0.542 + 0.216 * x * (1 - 0.012 * edge),
        0.403 + 0.013 * y * (1 - 0.114 * edge) + 0.004 * u * u,
        0.001 + 0.009 * roll + lift
      )
    }
    insert(b, bar, 20, 5, 0.014, steel, trim)
    const marker: Patch = (u, v, h = 0) => {
      const x = 2 * u - 1,
        y = 2 * v - 1
      const edge = x ** 6 * y ** 4
      return face(
        0.639 + 0.085 * x * (1 - 0.026 * edge),
        0.35 + 0.013 * y * (1 - 0.111 * edge) + 0.003 * x,
        0.002 + 0.003 * (1 - y * y) * (1 - x ** 8) + h
      )
    }
    insert(b, marker, 12, 4, 0.008, [0x500716, 5])
    insert(b, (u, v, h = 0) => marker(0.037 + 0.926 * u, 0.175 + 0.65 * v, 0.002 + h), 12, 2, 0.004, ruby)
    insert(b, (u, v, h = 0) => marker(0.08 + 0.84 * u, 0.467 + 0.203 * v, 0.003 + h), 12, 1, 0.003, red)
  } else if (m === 7) {
    for (let i = 0; i < 3; i++) {
      const x = 0.733 + i * 0.096
      const fin: Patch = (u, v, h = 0) =>
        opening(x + 0.036 * u - 0.067 * v, -0.008 + 1.016 * v, h + 0.004 * Math.sin(Math.PI * u))
      insert(b, fin, 3, 12, 0.037, graphite)
    }
    insert(b, (u, v, h = 0) => opening(0.536 + u * 0.448, 0.052 + 0.107 * v, h + 0.004), 12, 2, 0.029, ruby)
  } else if (m === 0) {
    for (const row of [0.15, 0.456, 0.725]) ventBlade(b, opening, row, row === 0.15 ? red : trim)
  } else if (m === 1) {
    const blade: Patch = (u, v, d = 0) =>
      face(0.526 + 0.242 * u + v * 0.023, 0.321 + 0.032 * u + (0.034 - 0.009 * u) * v, 0.005 + d)
    insert(b, blade, 10, 2, 0.008, graphite)
    insert(b, (u, v, h = 0) => blade(0.063 + u * 0.882, 0.218 + 0.503 * v, 0.004 + h), 10, 1, 0.006, red)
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
    insert(b, lens, 12, 4, 0.013, trim)
    insert(b, (u, v, h = 0) => lens(0.058 + 0.884 * u, 0.134 + 0.732 * v, 0.004 + h), 8, 4, 0.006, ruby)
    insert(b, (u, v, h = 0) => lens(0.079 + 0.842 * u, 0.619 + 0.149 * v, 0.006 + h), 8, 1, 0.003, red)
  }
}

function valance(b: Batch, s: Skin, m: number, lenses: Batch) {
  const { z, quarter } = s
  const high = highOutlet(m)
  const skin = undertray(b, s, m)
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
    return (u: number) => rim(u, 0.8, 0.109)
  }
  const { lip, reach, height: finHeight, fins } = diffusers[m]
  const rake = m === 6 ? 0.128 : high ? 0.103 : 0.085
  const across = skirt(topSteps, skin.floor, u => [0.034 * u ** 6, 0.124 + 0.016 * u ** 4, mix(lip, rake, u ** 4)])
  const side = skirt(
    12,
    u => quarter(u, 0),
    u => [0.025 + 0.009 * u * u, 0.14, rake * u * u]
  )
  const heel: V = [s.p.trackHalf - s.p.tireHalfWidth - 0.069, 0.126, edge[2]]
  // The cut-back throat makes the outline concave on three bodies. Loft
  // the floor in strips from the pan to the lip so it cannot fold over
  // itself at the outer strake. Continue along the edge of the sill shoe.
  const pan: V = [heel[0], center[1], edge[2]]
  const corner = between(heel, side(0), (across(1)[0] - 0.006 - heel[0]) / (side(0)[0] - heel[0]))
  b.grid(12, 1, (u, v) => between(between(center, pan, u), across((2 * u) / 3), v), black)
  b.grid(6, 1, (u, v) => between(between(heel, corner, u), across((2 + u) / 3), v), black)
  b.tri(pan, heel, across(2 / 3), black)
  for (let i = 0; i < 24; i++) b.tri(corner, side(i / 24), side((i + 1) / 24), black)
  if (m === 1 || m === 7) {
    // Vertical lenses stay visible from above. Key the reverse lamps
    // and the XR's centre stop light into their sloping tunnel roofs.
    const centerLamp = m === 7
    const lamp = (u: number, v: number, t: number) => {
      const x = centerLamp ? 0.162 * u : 0.165 + 0.099 * u
      const y = centerLamp ? 0.203 + 0.031 * v : 0.222 + 0.017 * v
      const back = skin.panel((x / 0.305) * plateEdge, 0.586 + 0.312 * v)
      back[2] -= 0.008
      return between([x, y, z + 0.117 - 0.075 * x * x], back, t)
    }
    surround(b, 14, 2, 2, lamp, graphite, centerLamp)
    stopLamp(b, lenses, (u, v) => lamp(u, v, 0), 28, { full: !centerLamp, diffuser: true, clear: !centerLamp })
    b.grid(14, 2, (u, v) => lamp(u, v, 1), graphite)
  }
  for (const x of fins) {
    const rear = z + reach - 0.112 * x * x
    // Taper the vertical strakes into the rising diffuser roof. The
    // chamfered trailing edge has two planes to pick up grazing light.
    const vane = (u: number, v: number, side: number): V => {
      const a = x + (0.0045 + 0.0035 * v * v) * side
      const Y = 0.117 - 0.013 * u
      if (high) {
        const t = a < 0.305 ? (plateEdge * a) / 0.305 : mix(plateEdge, 1, (a - 0.305) / (s.width(0.26) - 0.305))
        const upper = skin.panel(t, u * (m === 7 && x < 0.17 ? 0.476 : 0.975))
        const end = z + reach - 0.082 * a * a - 0.044 * (a / s.w) ** 8
        const back = mix(upper[2] - 0.008 - 0.019 * (1 - u), end, u ** 10)
        const bevel = 0.017 * (1 - v) ** 7 + 0.007 * v ** 6
        return [a, mix(Y, upper[1], v), back - bevel * u]
      }
      const tail = rear - 0.015 * (1 - v) ** 4 - 0.008 * v ** 6
      return [a, mix(Y, finHeight + 0.022 - 0.037 * u ** 1.6, v), mix(z - 0.063 + 0.014 * v, tail, u)]
    }
    for (const d of [-1, 1]) {
      b.grid(6, 6, (u, v) => vane(u, v, d), graphite)
      b.grid(
        1,
        6,
        (u, v) => {
          const p = vane(1, v, d * u)
          p[2] += 0.005 * (1 - u)
          return p
        },
        trim
      )
    }
    for (const e of [0, 1]) b.grid(6, 1, (u, v) => vane(u, e, 2 * v - 1), graphite)
    b.grid(1, 6, (u, v) => vane(0, v, 2 * u - 1), graphite)
    for (const end of [0, 1]) {
      const p = vane(1, end, 0)
      p[2] += 0.005
      b.tri(vane(1, end, -1), p, vane(1, end, 1), trim)
    }
  }
  exhaust(b, m)
}

// The S9 spoiler grows out of the boot lid. Close the body-colour
// ramp with a carbon cap, with the stop light inset along its centre.
function ducktail(b: Batch, s: Skin, lenses: Batch) {
  const lip: Patch = (u, v, depth = 1) => {
    const [x, y, z] = s.deck(0.932 * u, 0.115 + v * (0.664 - 0.058 * u ** 4))
    const rise = (-0.002 + 0.111 * v ** 1.74) * (1 - 0.65 * u ** 6)
    return [x, y + mix(-0.018, rise, depth), z + 0.038 * depth * v ** 2]
  }
  b.grid(18, 10, lip, paint)
  b.grid(18, 10, (u, v) => lip(u, v, 0), graphite)
  for (const [n, a, c] of [
    [3, 0, 0.735],
    [1, 0.735, 1],
  ]) {
    b.grid(18, n, (u, v) => lip(u, 0, mix(a, c, v)), paint)
    b.grid(n, 10, (u, v) => lip(1, v, mix(a, c, u)), paint)
  }
  b.grid(18, 3, (u, v) => lip(u, 1, 0.735 * v), paint)
  stopLamp(b, lenses, (u, v) => lip((8 * u) / 36, 1, mix(0.735, 1, v)), 8)
  for (let i = 8; i < 36; i++) {
    const a = i / 36,
      e = (i + 1) / 36
    b.quad(lip(a, 1, 0.735), lip(e, 1, 0.735), lip(e, 1), lip(a, 1), graphite)
  }
}

// The endplate fastens to a closed wing box. Cap the skin itself, including
// the short flat trailing edge, before fitting the separate endplate.
function capSection(b: Batch, count: number, edge: (v: number) => V, foil = false) {
  const center = foil ? between(edge(2 / 9), edge(7 / 9), 0.5) : between(edge(0), edge(0.5), 0.5)
  for (let i = 0; i < count; i++) b.tri(center, edge(i / count), edge((i + 1) / count), trim)
  if (foil) b.tri(center, edge(1), edge(0), trim)
}

// LM. Twin inverted foils, hung from above to leave a continuous surface
// underneath. The uprights touch the rear deck aft of the engine window.
function prototypeWing(b: Batch, s: Skin, lenses: Batch) {
  const half = 0.956,
    lift = 0.064
  const foil = (u: number, v: number, flap: boolean): V => {
    const a = (0.55 + 0.9 * v) * TAU
    const t = 0.5 - 0.5 * Math.cos(a)
    const sweep = u ** 4
    const rise = flap ? 0.052 + 0.038 * t * t : 0.015 * t * t
    const y = 1.162 + lift + 0.032 * sweep + rise + (flap ? 0.013 : 0.021) * (1.23 - 0.41 * t) * Math.sin(a)
    const z = s.z - 0.066 * sweep + (flap ? -0.039 + 0.133 * t : -0.309 + 0.29 * t)
    return [u * half, y, z]
  }
  for (const flap of [false, true]) {
    b.grid(12, 16, (u, v) => foil(u, v, flap), graphite)
    capSection(b, 32, v => foil(1, v, flap), true)
    if (flap) stopLamp(b, lenses, (u, v) => between(foil(u / 4, 0, flap), foil(u / 4, 1, flap), v), 6)
    for (let i = flap ? 6 : 0; i < 24; i++) {
      const a = i / 24,
        e = (i + 1) / 24
      b.quad(foil(a, 0, flap), foil(e, 0, flap), foil(e, 1, flap), foil(a, 1, flap), trim)
    }
  }
  const anchor: Patch = (u, v, lift = 0.013) => s.deck(0.493 + 0.084 * u, 0.048 + 0.414 * v, lift)
  b.grid(4, 6, anchor, trim)
  b.grid(4, 6, (u, v) => anchor(u, v, -0.007), graphite)
  for (const e of [0, 1]) {
    b.grid(4, 1, (u, v) => anchor(u, e, -0.007 + 0.02 * v), graphite)
    b.grid(1, 6, (u, v) => anchor(e, v, -0.007 + 0.02 * u), graphite)
    for (const u of [0.133, 0.867])
      b.tube(anchor(u, 0.13 + 0.74 * e, 0.011), anchor(u, 0.13 + 0.74 * e, 0.016), 0.004, steel, 6)
  }
  const x = anchor(0.5, 0.5)[0]
  const bracket = (y: number, z: number): V => [x, y, s.z + z]
  // Sweep an oval strut around a cubic swan neck. Its minor axis is fixed
  // along X, its chord gradually rotates from the deck into the upper shoe.
  const root = anchor(0.5, 0.5, 0.003)
  const bolt = foil(x / half, 0.71, false)
  const shoe = bolt[1] + 0.01
  const center = (t: number) => {
    const bezier = (a: number, b: number, c: number, d: number) =>
      a * (1 - t) ** 3 + 3 * t * (1 - t) ** 2 * b + 3 * t * t * (1 - t) * c + t ** 3 * d
    return bracket(
      bezier(root[1], 0.994 + lift * 0.74, 1.329 + lift, shoe),
      bezier(root[2] - s.z, -0.259, -0.565, -0.22)
    )
  }
  const neck: Patch = (u, v) => {
    const p = center(u)
    const a = center(u - 0.001),
      c = center(u + 0.001)
    const dy = c[1] - a[1],
      dz = c[2] - a[2]
    const length = Math.hypot(dy, dz)
    const bend = smooth(0, 0.38, u)
    const foot = (1 - u) ** 4
    const chord = (0.022 + 0.026 * foot) * Math.cos(TAU * v)
    p[0] += (0.017 + 0.009 * foot) * Math.sin(TAU * v)
    p[1] -= (chord * bend * dz) / length
    p[2] += chord * mix(1, dy / length, bend)
    return p
  }
  b.grid(24, 12, neck, graphite)
  for (const end of [0, 1]) capSection(b, 24, v => neck(end, v))
  b.box(x, shoe, s.z - 0.22, 0.044, 0.048, 0.07, trim)
  for (const z of [-0.242, -0.201]) b.tube(bracket(shoe + 0.024, z), bracket(shoe + 0.029, z), 0.007, steel, 6)

  const tip = (y: number, z: number, offset = 0): V => [half + 0.006 + offset, y + lift, s.z + z]
  endplate(b, [tip(1.126, -0.336), tip(1.244, -0.431), tip(1.317, 0.061), tip(1.14, 0.048)])
  for (const [y, z] of [
    [1.194, -0.293],
    [1.206, -0.13],
    [1.263, -0.013],
  ])
    b.tube(tip(y, z, 0.007), tip(y, z, 0.011), 0.006, steel, 6)
}

function spoiler(b: Batch, s: Skin, m: number, lenses: Batch) {
  const vx = m === 1
  const w = vx ? 0.817 : 0.879
  const chord = vx ? 0.159 : 0.249
  const airfoil = (u: number, v: number): V => {
    const x = 2 * u - 1
    const t = 0.5 - 0.5 * Math.cos(v * TAU)
    const h = vx ? 0.924 + 0.05 * x ** 4 : 1.134 + 0.024 * x * x
    const y = h + (vx ? 0.022 : 0.037) * t * t + (vx ? 0.013 : 0.022) * (1.17 - 0.34 * t) * Math.sin(v * TAU)
    return [w * x, y, s.z + 0.061 - chord * (1 - t) - (vx ? 0.109 : 0.028) * x * x]
  }
  // The stop lamp closes the trailing edge between the two wing skins.
  const wing: Patch = (u, v) => airfoil(u, 0.55 + 0.9 * v)
  b.grid(20, 12, wing, graphite)
  stopLamp(b, lenses, (u, v) => between(wing(0.4 + 0.2 * u, 0), wing(0.4 + 0.2 * u, 1), v), 8, { full: true })
  for (let i = 0; i < 40; i++) {
    if (i >= 16 && i < 24) continue
    const a = i / 40,
      c = (i + 1) / 40
    b.quad(wing(a, 0), wing(c, 0), wing(c, 1), wing(a, 1), trim)
  }
  for (const d of [-1, 1]) {
    // Follow the deck crown all the way around the pedestal. Each upright
    // terminates inside the underside of the wing, between the two skins.
    const base: Patch = (u, v, lift = 0.009) => {
      const t = vx ? 0.084 + 0.243 * v : 0.055 + 0.49 * v
      const x = vx ? 0.505 + 0.073 * u + 0.031 * v : 0.571 + 0.094 * u + 0.037 * v
      const [px, py, pz] = s.deck(x, t, lift)
      return [d * px, py, pz]
    }
    b.grid(2, 3, base, trim)
    b.grid(2, 3, (u, v) => base(u, v, -0.004), graphite)
    for (const side of [0, 1]) {
      b.grid(3, 1, (u, v) => base(side, u, 0.013 * v - 0.004), graphite)
      b.grid(2, 1, (u, v) => base(u, side, 0.013 * v - 0.004), graphite)
      const v = 0.079 + 0.842 * side
      b.tube(base(0.5, v, 0.007), base(0.5, v, 0.012), 0.004, steel, 6)
    }
    const pylon: Patch = (u, v) => {
      const t = 0.5 - 0.5 * Math.cos(TAU * v)
      const seat = base(0.5, vx ? 0.149 + 0.702 * t : 0.125 + 0.75 * t, 0.006)
      const tip = airfoil(0.5 + d * 0.353, vx ? 0.82 - 0.146 * t : 0.843 - 0.184 * t)
      const r = (vx ? 0.029 : 0.027) * (1 - (vx ? 0.21 : 0.092) * Math.sin(Math.PI * u))
      return [
        mix(seat[0], tip[0], u) + r * Math.sin(TAU * v),
        mix(seat[1], tip[1] + 0.007, u),
        mix(seat[2], tip[2], u) - (vx ? 0 : 0.009 * Math.sin(Math.PI * u)),
      ]
    }
    b.grid(8, 16, pylon, graphite)
    for (const end of [0, 1]) capSection(b, 32, v => pylon(end, v))
    capSection(b, 24, v => wing(d > 0 ? 1 : 0, v), true)
    if (!vx) {
      const end = (y: number, z: number): V => [d * (w + 0.006), y, s.z + z]
      endplate(b, [end(1.101, -0.211), end(1.184, -0.281), end(1.232, 0.071), end(1.103, 0.078)])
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
  coachwork(b, s, body, lenses)
  lighting(b, s, m, lenses)
  valance(b, s, m, lenses)
  if (m === 4) ducktail(b, s, lenses)
  if (m === 5) prototypeWing(b, s, lenses)
  b.mirrorX(start)
  lenses.mirrorX(lens)
  registration(b, s)
  badging(b, s, m)
  if (m === 0 || m === 1) spoiler(b, s, m, lenses)
  return bumperSeam(body, s)
}
