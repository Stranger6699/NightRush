import { mix, smooth, TAU } from '../game/math'
import { endSection, profiles, sideSteps, sillHeight, span, topSteps } from './carProfile'
import {
  alloy as steel,
  carbon,
  crown,
  darkMetal as graphite,
  deckPaint,
  gap as dark,
  outer,
  paint,
  type Shell,
} from './carShell'
import { cross, sub, type Batch, type Surface, type V } from './mesh'

const glass: Surface = [0x0e1623, 2],
  lens: Surface = [0x1a2532, 19],
  mesh: Surface = [0x282b34, 13],
  diode: Surface = [0xc4efff, 8, 1.09],
  amber: Surface = [0xff8a15, 6, 1.48]

type Panel = (u: number, v: number) => V
type Opening = (u: number, v: number, recess?: number) => V
const along = (t: number) => mix(t, smooth(0, 1, t), 0.45)
const parting = 0.082 / sideSteps
const seamLift = 0.0021

// The aperture's coordinates also locate the flare. Keeping the split on
// an even column preserves the join with the bonnet at both detail levels.
type Headlamp = {
  column: number
  joint: number
  outline: (u: number, v: number) => [number, number]
}
const streetLamp: Headlamp = {
  column: 8,
  joint: 8.58,
  outline: (u, v) => [
    mix(0.49 - 0.033 * v, 0.873 + 0.084 * v, u),
    mix(0.617 + 0.124 * u ** 2, 0.914 + 0.061 * u, v),
  ],
}
const hyperLamp: Headlamp = {
  column: 6,
  joint: 8.28,
  outline: (u, v) => [mix(0.461 - 0.113 * v, 0.883 + 0.081 * v, u), mix(0.57 + 0.104 * u, 0.892 + 0.084 * u, v)],
}
const rallyLamp: Headlamp = {
  column: 8,
  joint: 7.36,
  outline: (u, v) => [mix(0.488 - 0.016 * v, 0.949 + 0.019 * v, u), mix(0.603 + 0.042 * u ** 4, 0.937, v)],
}
const touringLamp: Headlamp = {
  column: 10,
  joint: 7.69,
  outline: (u, v) => [
    mix(0.612 - 0.032 * v, 0.911 + 0.053 * v, u),
    mix(0.589 + 0.082 * u ** 4, 0.874 + 0.069 * u, v),
  ],
}
const enduranceLamp: Headlamp = {
  column: 10,
  joint: 7.69,
  outline: (u, v) => [mix(0.57 + 0.062 * v, 0.888 + 0.077 * v, u), mix(0.53 + 0.046 * u, 0.931 + 0.046 * u, v)],
}
const spyderLamp: Headlamp = {
  column: 8,
  joint: 8.06,
  outline: (u, v) => [mix(0.469 + 0.111 * v, 0.824 + 0.133 * v, u), mix(0.552 + 0.088 * u, 0.903 + 0.07 * u, v)],
}

// In metres, plan measures projection from the shell, sweep towards the
// lights and return around the corner. Section sets the lower and upper
// setbacks and the side inset. Brow gives the drop under the bonnet and
// fender, and the radius above the lamp. Rake sets the distance from the
// swept corner to the shell, vertical lift, and the transverse interval
// of the arch above a low grille. Reach is the exposed splitter.
// Joint is the bumper parting line: start row, drop and sag.
const designs = [
  {
    plan: [0.456, 0.089, 0.127],
    section: [0.062, 0.039, 0.055],
    brow: [0.131, 0.02, 0.049],
    rake: [0.043, 0.16, 0.347, 0.938],
    joint: [streetLamp.joint, 0.059, 0.047],
    arch: [1.185, 0.042],
    marker: [0.787, 0.033],
    reach: 0.034,
    badge: [0.788, 0.009],
    lamp: streetLamp.outline(0.353, 0.393),
  },
  {
    plan: [0.394, 0.111, 0.103],
    section: [0.055, 0.052, 0.055],
    brow: [0.198, 0.038, 0.05],
    rake: [0.048, 0.31, 0.126, 0.94],
    joint: [hyperLamp.joint, 0.041, 0.026],
    arch: [1.295, 0.053],
    marker: [0.787, 0.056],
    reach: 0.043,
    badge: null,
    lamp: hyperLamp.outline(0.533, 0.499),
  },
  {
    plan: [0.252, 0.018, 0.117],
    section: [0.053, 0.018, 0.027],
    brow: [0.046, 0.021, 0.029],
    rake: [0, 0, 0, 0],
    joint: [5 - parting * sideSteps * 0.5, 0.006, 0.008],
    arch: [1.419, 0.027],
    marker: [0.592, 0.004],
    reach: 0.019,
    badge: [0.723, 0.026],
    lamp: [0.792, 0.738],
  },
  {
    plan: [0.25, 0.029, 0.103],
    section: [0.043, 0.019, 0.032],
    brow: [0.064, 0.036, 0.027],
    rake: [0, 0, 0, 0],
    joint: [rallyLamp.joint, 0.063, 0.024],
    arch: [1.29, 0.031],
    marker: [0.704, 0.009],
    reach: 0.027,
    badge: [0.785, 0.009],
    lamp: rallyLamp.outline(0.442, 0.5),
  },
  {
    plan: [0.282, 0.025, 0.113],
    section: [0.074, 0.026, 0.037],
    brow: [0.067, 0.035, 0.043],
    rake: [0.086, 0, 0, 0],
    joint: [touringLamp.joint, 0.079, 0.015],
    arch: [1.345, 0.038],
    marker: [0.727, 0.052],
    reach: 0.048,
    badge: [0.75, 0.026],
    lamp: touringLamp.outline(0.532, 0.535),
  },
  {
    plan: [0.434, 0.142, 0.094],
    section: [0.051, 0.056, 0.067],
    brow: [0.241, 0.036, 0.059],
    rake: [0.059, 0.31, 0.126, 0.94],
    joint: [enduranceLamp.joint, 0.01, 0.052],
    arch: [1.231, 0.058],
    marker: [0.771, 0.059],
    reach: 0.088,
    badge: null,
    lamp: enduranceLamp.outline(0.382, 0.52),
  },
  {
    plan: [0.264, 0.076, 0.071],
    section: [0.06, 0.051, 0.044],
    brow: [0.156, 0.035, 0.053],
    rake: [0.048, 0.092, 0.243, 0.92],
    joint: [7, 0.065, 0.078],
    arch: [1.389, 0.028],
    marker: [0.661, 0.022],
    reach: 0.022,
    badge: [0.764, -0.006],
    lamp: [0.749, 0.705],
  },
  {
    plan: [0.408, 0.098, 0.099],
    section: [0.057, 0.049, 0.059],
    brow: [0.205, 0.039, 0.051],
    rake: [0.048, 0.31, 0.126, 0.94],
    joint: [spyderLamp.joint, 0.032, 0.043],
    arch: [1.263, 0.07],
    marker: [0.768, 0.067],
    reach: 0.048,
    badge: null,
    lamp: spyderLamp.outline(0.486, 0.575),
  },
] as const

// One half of the front pressing. Form the bumper around the beam between
// the optics and brake ducts, with a separate return for the valance.
function fascia(model: number): Panel {
  const end = endSection(model, -1)
  const { plan, section, brow, rake } = designs[model]
  const [lead, sweep, turn] = plan,
    [lower, upper, inset] = section,
    [centre, shoulder, roll] = brow,
    [rear, lift, inner, outer] = rake
  const crown = end.height - centre
  const wing = end.top(1)[1] - shoulder
  const square = model === 2 || model === 3 || model === 4
  const wedge = model === 1 || model === 5 || model === 7
  const roundLamp = model === 6
  const riseAt = roundLamp ? 0.293 : 0.436
  const skin: Panel = (u, v) => {
    const width = end.width - inset - 0.043 * (1 - v) ** 3 - 0.005 * v ** 5
    const x = width * u * (1 + (square ? 0.072 : 0.086) * (1 - u ** 8))
    // Flare the low centre up to the lamp crowns on the sports cars.
    // On the taller cars, a flatter arch sits over a continuous grille.
    const rise = lift ? smooth(inner, outer, u) : u * u
    const arch = mix(crown, wing + roll, rise) - roll * u ** 10
    const bridge = (wedge ? 0.021 : square ? 0.007 : 0.013) * (1 - u * u) ** 3
    const y = mix(sillHeight + bridge + 0.012 * u ** 6, arch, v + lift * v * (1 - v))
    let round = sweep * u * u + turn * u ** (square ? 10 : 8)
    if (model === 7) round += 0.031 * smooth(0.082, 0.484, u)
    let setback = lower * (1 - v) ** 3 + upper * v ** (wedge ? 2.5 : 4) + round
    if (!rear) return [x, y, end.z - lead + setback]

    // Sweep the lamp, its lens and the adjoining skin together. The outer
    // tip runs back onto the fender while the bottom feeds the brake duct.
    const run =
      wedge || roundLamp
        ? 0.72 * smooth(0.157, 0.964, u) + 0.28 * u ** 3
        : 0.73 * smooth(0.481, 0.973, u) + 0.27 * u ** 4
    const slope = Math.max(0, (v - riseAt) / (1 - riseAt)) ** (roundLamp ? 1.48 : 2) * smooth(0.188, 0.623, u)
    setback += ((lead - upper - rear) * run - round) * slope
    if (wedge) {
      const blade = smooth(0.165, 0.014, Math.abs(u - 0.329 - 0.107 * v))
      setback -= blade * (model === 5 ? 0.019 : 0.013) * smooth(0.12, 0.81, v)
    }
    const edge = span(u) * end.width - (model === 0 ? 0.013 : 0.017) * u
    return [mix(x, edge, slope), y, end.z - lead + setback]
  }
  if (model !== 0 && model !== 2 && model !== 6) return skin
  // Snap odd rows and the SP's four-row fog lamps to the same chords as
  // the simplified side panels. Keep the painted side of each lamp flush.
  const steps = sideSteps / 2
  return (u, v) => {
    const p = skin(u, v)
    const edge = model === 6 && u < 0.8 ? 10 / topSteps : 1
    if (Math.abs(u - edge) > 0.029 || v <= 0 || v >= (model === 6 ? 4 / sideSteps : 1)) return p
    const step = Math.floor(v * steps)
    const a = skin(u, step / steps),
      e = skin(u, (step + 1) / steps)
    // Match odd samples halfway along the chord while retaining a smooth
    // tangent through each even row where the next strip starts.
    const t = v * steps - step,
      weight = smooth(0.029, 0, Math.abs(u - edge)) * 4 * t * (1 - t)
    p[0] = mix(p[0], mix(a[0], e[0], t), weight)
    p[1] = mix(p[1], mix(a[1], e[1], t), weight)
    p[2] = mix(p[2], mix(a[2], e[2], t), weight)
    return p
  }
}

// A Hermite bridge between the actual tangent planes of the bumper and
// shell. At the centre the tangent rolls over the brow. At the outer edge
// it turns back around the lamp, using the same corner for both panels.
function nose(s: Shell) {
  const end = endSection(s.m, -1)
  const face = fascia(s.m)
  const step = 0.001,
    next = end.z + step
  const wedge = s.m === 1 || s.m === 5 || s.m === 7
  function finish(u: number, v: number, e: V, after: V, corner: number, t: number): V {
    const a = face(u, v)
    const length = e[2] - a[2]
    const rise = (e[1] - a[1]) * mix(wedge ? 1.62 : 1.89, 0.68, corner)
    const adjacent = face(u, v < step ? v + step : v - step)
    const dx = (a[0] - adjacent[0]) / (a[1] - adjacent[1]),
      dz = (a[2] - adjacent[2]) / (a[1] - adjacent[1])
    let across = dx * rise,
      sweep = dz * rise
    if (corner > 0) {
      // Subtract the vertical component of the transverse tangent before
      // adding its sweep, preserving the chosen rise on a sloping lamp.
      const left = face(u - step, v)
      const dy = a[1] - left[1]
      const run = (length - sweep) * corner
      across += (run * (a[0] - left[0] - dy * dx)) / (a[2] - left[2] - dy * dz)
      sweep += run
    }
    const run = length * (1.26 - 0.26 * corner)
    const h = t * (1 - t),
      k = t * t * (3 - 2 * t)
    const bridge = (i: number, initial: number) =>
      mix(a[i], e[i], k) + h * mix(initial, (e[i] - after[i]) * (run / step), t)
    return [bridge(0, across), bridge(1, rise), bridge(2, sweep)]
  }
  const deck: Panel = (u, t) => finish(u, 1, end.top(u), s.top(next, u), smooth(0.84, 1, u), t)
  const cheek: Panel = (v, t) =>
    finish(1, v, end.side(v), s.side(next, mix(sillHeight, s.sideHeight(next), v)), 1, t)
  // Roll the last two columns of bonnet into the tangent plane of the
  // cheek. The panels then share a highlight as well as a row of vertices.
  const hood: Panel = (u, t) => {
    const p = deck(u, t)
    if (u > 0.8 && u < 1 && t > 0 && t < 1) {
      const edge = cheek(1, t)
      const along = sub(cheek(1, t + step), cheek(1, t - step))
      const n = cross(sub(edge, cheek(1 - step, t)), along)
      const [x, y, z] = sub(edge, deck(1 - step, t))
      const slope = (x + (n[1] * y + n[2] * z) / n[0]) / step
      // Fade the correction out with zero slope at both end sections.
      // A residual offset here would break the fender normal at the join.
      p[0] += slope * (1 - u) * u ** 18 * smooth(0.8, 0.92, u) * smooth(0, 1 / 7, Math.min(t, 1 - t))
    }
    return p
  }
  return { face, hood, cheek }
}

// Cut a real opening out of the skin. A cell occupies an integral number of
// panel steps so adjacent cells meet even when the lights and intakes have
// different widths. Centre openings continue across the car without a divider.
function recess(
  b: Batch,
  face: Panel,
  [left, right, bottom, top]: [number, number, number, number],
  outline: (u: number, v: number) => [number, number],
  depth: number,
  back: Surface,
  rim: Surface = graphite,
  { joint = 0, flank = false } = {}
): Opening {
  const nx = right - left,
    ny = top - bottom
  const centre = left === 0 && !flank
  const columns = flank ? nx : topSteps
  const mouth = depth > 0.075 ? 0.007 : 0.003
  const inset = (u: number, v: number, d: number) => {
    const p = face(u, v)
    if (flank) p[0] -= d
    else p[2] += d
    return p
  }
  const corners = (u: number, v: number, d: number) => {
    const x = centre ? u : 2 * u - 1,
      y = 2 * v - 1
    const bevel = smooth(0, 0.012, d)
    const r = (x * y) ** 6 * (joint ? 0.72 : 1) + 0.48 * bevel + (0.57 * Math.max(d, 0)) / depth
    return outline(u - x * r * (0.25 / nx), v - y * r * (0.29 / ny))
  }
  const opening: Opening = (u, v, d = 0) => inset(...corners(u, v, d), d + mouth)
  const strip = (edge: 0 | 1, vertical: boolean) => {
    const n = vertical ? ny : nx
    const panel: Panel = (t, f) => {
      const [q, h] = vertical ? corners(edge, along(t), 0) : corners(along(t), edge, 0)
      // Keep even partitions along the bumper and splitter for the
      // distant mesh. Bow the shared divider around the brake duct.
      const column = left + nx * (vertical ? edge : t)
      const bow = vertical && bottom === 0 && column === 12 ? 1 - (2 * t - 1) ** 4 : 0
      // Keep the painted panel on the base surface. Rolling the full
      // patch inwards would leave four diagonal highlights at its corners.
      return face(mix((column - bow) / columns, q, f), mix((bottom + ny * (vertical ? t : edge)) / sideSteps, h, f))
    }
    b.grid(n, 3, panel, paint)
    if (joint && vertical && edge) {
      // Sweep the parting line out of the lower lens corner onto the
      // cheek. Sample the chords of the painted surround at each column.
      b.grid(
        3,
        1,
        (u, v) => {
          const row = mix(1, joint - bottom, u) + (v - 0.5) * parting * sideSteps
          const i = Math.floor(row)
          const a = panel(i / n, 1 - u),
            e = panel((i + 1) / n, 1 - u)
          return [
            mix(a[0], e[0], row - i) + seamLift,
            mix(a[1], e[1], row - i),
            mix(a[2], e[2], row - i) - 0.0017 * (1 - u),
          ]
        },
        dark
      )
    }
    const wall = (t: number, d: number) => (vertical ? opening(edge, along(t), d) : opening(along(t), edge, d))
    b.grid(n, 1, (u, v) => wall(u, mix(-mouth, 0.012, v)), rim)
    b.grid(n, 1, (u, v) => wall(u, mix(0.012, depth, v)), carbon)
  }
  strip(0, false)
  strip(1, false)
  if (!centre) strip(0, true)
  strip(1, true)
  b.grid(nx, ny, (u, v) => opening(along(u), along(v), depth), back)
  return opening
}

function louvre(b: Batch, vent: Opening, row: number) {
  // Seat the blades a millimetre or two into the faceted duct walls.
  const middle = vent(0, row)[0] === 0
  const blade = (u: number, y: number, d: number) =>
    vent(mix(middle ? 0 : -0.006, middle ? 1.003 : 1.006, u), row + y, d)
  b.grid(10, 1, (u, v) => blade(u, 0.046 * v, 0.021 - 0.002 * v), graphite)
  b.grid(10, 1, (u, v) => blade(u, 0.046 + 0.042 * v, 0.019 + 0.039 * v), carbon)
  b.grid(10, 1, (u, v) => blade(u, 0.042 * v, 0.021 + 0.037 * v), dark)
  b.grid(10, 1, (u, v) => blade(u, 0.042 + 0.046 * v, 0.058), dark)
}

// Back the narrow leading edge of each strut with a tapered web through
// the duct. Its depth is especially apparent in the wheel-arch view.
function strut(b: Batch, vent: Opening, foot: number, rake: number, width: number, depth: number) {
  const back = Math.max(0.075, depth + 0.029)
  const web = (u: number, v: number, d: number) =>
    vent(foot + rake * v + width * mix(u, 0.5, d * 0.52), 1.024 * v - 0.012, mix(depth, back, d))
  b.grid(1, 6, (u, v) => web(u, v, 0), graphite)
  b.grid(1, 6, (u, v) => web(u, v, 1), dark)
  for (const edge of [0, 1]) b.grid(1, 6, (u, v) => web(edge, v, u), carbon)
}

function intakes(b: Batch, m: number, face: Panel) {
  const wedge = m === 1,
    classic = m === 2
  const last = wedge ? 8 : 12,
    top = m === 0 ? 7 : classic ? 5 : 6
  const central = recess(
    b,
    face,
    [0, last, 0, top],
    (u, v) => {
      const width = wedge
        ? 0.304 + 0.108 * v
        : classic
          ? 0.56 - 0.064 * v
          : 0.494 + 0.044 * v - 0.024 * (2 * v - 1) ** 4
      const low = wedge ? 0.048 : classic ? 0.044 : 0.067
      const high = wedge ? 0.462 - 0.036 * u : classic ? 0.351 : 0.541 - 0.022 * u ** 6
      return [u * width, mix(low + 0.024 * u ** 4, high, v)]
    },
    0.102,
    mesh,
    wedge ? carbon : graphite
  )
  const corner = recess(
    b,
    face,
    [last, topSteps, 0, top],
    (u, v) => {
      if (wedge)
        return [mix(0.461 + 0.057 * v, 0.923 + 0.047 * v, u), mix(0.047 + 0.041 * u ** 4, 0.415 + 0.071 * u, v)]
      if (classic) return [mix(0.67 - 0.047 * v, 0.915, u), mix(0.083 + 0.034 * u, 0.313, v)]
      return [
        mix(0.646 + 0.034 * (2 * v - 1) ** 4, 0.91 + 0.063 * v, u),
        mix(0.068 + 0.071 * u ** 4, 0.456 + 0.107 * u, v),
      ]
    },
    0.081,
    mesh,
    carbon
  )
  if (wedge) {
    // A full-depth, rising airfoil inside each side duct.
    const vane = (u: number, height: number, d: number) => corner(1.012 * u - 0.006, height + u ** 3 * 0.48, d)
    b.grid(13, 2, (u, v) => vane(u, 0.19 + 0.126 * v, 0.016 - 0.014 * v), paint)
    b.grid(13, 2, (u, v) => vane(u, 0.316 + 0.042 * v, 0.002 + v * 0.064), graphite)
    b.grid(13, 1, (u, v) => vane(u, 0.19 + 0.059 * v, 0.016 + v * 0.05), carbon)
    b.grid(13, 1, (u, v) => vane(u, 0.249 + 0.109 * v, 0.066), dark)
    strut(b, corner, 0.411, 0.236, 0.054, 0.03)
    strut(b, central, 0.198, 0.058, 0.039, 0.021)
  } else if (classic) {
    // Rounded body-colour impact bar with a polished upper rubbing strip.
    const bar = (u: number, v: number): V => {
      const lower = face(u, 5 / sideSteps),
        upper = face(u, 6 / sideSteps)
      const roll = 0.026 * Math.sin(v * Math.PI) ** 2 * (1 - u ** 12) ** 2
      return [mix(lower[0], upper[0], v), mix(lower[1], upper[1], v), mix(lower[2], upper[2], v) - roll]
    }
    const trim = (u: number, v: number) => 0.7495 + 0.062 * u ** 8 + 0.127 * (v - 0.5) * (1 - 0.93 * u ** 11)
    b.grid(topSteps, 4, (u, v) => bar(u, trim(u, 0) * v), paint)
    b.grid(topSteps, 1, (u, v) => bar(u, trim(u, v)), steel)
    b.grid(topSteps, 2, (u, v) => bar(u, mix(trim(u, 1), 1, v)), paint)
    for (const y of [0.16, 0.42, 0.68]) louvre(b, central, y)
    louvre(b, corner, 0.27)
    const housing = (u: number, v: number, d: number) => corner(0.093 + 0.822 * u, 0.51 + v * 0.412, d)
    b.grid(9, 2, (u, v) => housing(u, v, 0.015), graphite)
    for (const edge of [0, 1]) {
      b.grid(9, 1, (u, v) => housing(u, edge, 0.015 + v * 0.067), carbon)
      b.grid(1, 2, (u, v) => housing(edge, v, 0.015 + u * 0.067), carbon)
    }
    for (let j = 0; j < 9; j++)
      b.grid(1, 1, (u, v) => corner(0.124 + 0.084 * j + 0.077 * u, 0.588 + 0.24 * v, 0.011), amber)
  } else {
    louvre(b, central, 0.342)
    strut(b, central, 0.627, 0.054, 0.034, 0.043)
    for (const y of [0.14, 0.39, 0.64]) louvre(b, corner, y)
    strut(b, corner, 0.718, 0.084, 0.067, 0.011)
    b.grid(2, 6, (u, v) => corner(0.737 + 0.035 * u + 0.084 * v, 0.212 + 0.705 * v, 0.008), diode)
  }
}

// Domed GT and RS projectors have a large barrel with a glass cover.
// The compact R7 optics sit behind a single cover for the whole bank.
function projector(b: Batch, [x, y, z]: V, r: number, windows?: Batch, fog = false) {
  const n = windows ? 24 : 16
  const point = (u: number, radius: number, depth: number): V => [
    x + r * radius * Math.cos(TAU * u),
    y + r * radius * Math.sin(TAU * u),
    z + depth * r,
  ]
  let radius = 1,
    depth = windows ? 1.21 : 1.68
  const band = (to: number, into: number, s: Surface) => {
    b.grid(n, 1, (u, v) => point(u, mix(radius, to, v), mix(depth, into, v)), s)
    radius = to
    depth = into
  }
  band(1, 0.19, dark)
  band(1.014, 0.076, graphite)
  band(0.94, 0, steel)
  band(0.868, 0.038, dark)
  band(0.73, 0.061, fog ? [0xffb02e, 6, 1.19] : windows ? [0xffedc9, 8, 1.15] : [0x6ca9ef, 8, 0.83])
  band(0.632, 0.156, graphite)
  band(0.443, 0.047, glass)
  band(0.355, 0.012, steel)
  for (let i = 0; i < n; i++)
    b.tri(
      point(i / n, radius, depth),
      point((i + 1) / n, radius, depth),
      point(0, 0, -0.049),
      fog ? [0xffdc77, 6, 1.32] : windows ? [0xfff1d2, 8, 1.32] : [0xc3ebff, 8, 1.66]
    )
  if (windows) {
    const dome = (u: number, v: number) => point(u, 0.94 * v, -0.18 * (1 - v * v))
    windows.grid(n, 2, (u, v) => dome(u, 1 - 0.79 * v), lens)
    for (let i = 0; i < n; i++) windows.tri(dome(i / n, 0.21), dome((i + 1) / n, 0.21), dome(0, 0), lens)
  }
}

// The clear cover shares all four sampled edges with the aperture.
function lensCover(windows: Batch, lamp: Opening, columns: number, rows: number) {
  windows.grid(
    columns,
    rows,
    (u, v) => {
      const p = lamp(along(u), along(v))
      p[2] -= 0.008 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v)
      return p
    },
    lens
  )
}

// A pair of points across each mitre, in the lens's local coordinates.
// Both sides of the light guide run back into the lamp housing.
function guide(b: Batch, lamp: Opening, ...path: [number, number, number, number][]) {
  for (let j = 1; j < path.length; j++) {
    const a = path[j - 1],
      e = path[j]
    const point = (u: number, v: number, d: number) =>
      lamp(mix(mix(a[0], e[0], u), mix(a[2], e[2], u), v), mix(mix(a[1], e[1], u), mix(a[3], e[3], u), v), d)
    const n = Math.max(5, Math.ceil(Math.abs(a[0] - e[0]) * 16))
    b.grid(n, 1, (u, v) => point(u, v, 0.011), diode)
    for (const edge of [0, 1]) {
      b.grid(n, 1, (u, v) => point(u, edge, 0.011 + 0.049 * v), graphite)
      if (edge ? j === path.length - 1 : j === 1)
        b.grid(1, 1, (u, v) => point(edge, u, 0.011 + 0.049 * v), graphite)
    }
  }
}

function lighting(b: Batch, m: number, face: Panel, windows: Batch) {
  if (m === 2) {
    const grille = recess(
      b,
      face,
      [0, topSteps, 6, sideSteps],
      (u, v) => [u * (0.916 + 0.046 * v), mix(0.53 + 0.016 * u ** 6, 0.945, v)],
      0.091,
      mesh,
      steel
    )
    for (const y of [0.19, 0.455, 0.72]) {
      b.grid(11, 1, (u, v) => grille(u * 0.546, y + v * 0.038, 0.048 - 0.005 * v), y === 0.455 ? steel : graphite)
      b.grid(11, 1, (u, v) => grille(u * 0.546, y + 0.038 + 0.033 * v, 0.043 + 0.048 * v), carbon)
    }
    b.grid(12, 5, (u, v) => grille(0.532 + u * 0.468, v, 0.056), dark)
    b.grid(1, 5, (u, v) => grille(0.532 + 0.012 * u, v, 0.037 + u * 0.02), graphite)
    for (const j of [0, 1]) projector(b, grille(0.633 + 0.222 * j, 0.5, 0.035), 0.081 + j * 0.007, windows)
    return
  }
  const wedge = m === 1
  if (wedge) {
    b.grid(6, 6, (u, v) => face(u / 3, (v + 1) * 0.5), paint)
    // Enamel crest and a brushed V on the point of the nose.
    const crest = (u: number, v: number, rise: number) => {
      const p = face(u * (0.007 + 0.053 * v - 0.017 * v ** 9), 0.613 + 0.226 * v)
      p[2] -= rise
      return p
    }
    b.grid(3, 5, (u, v) => crest(u, v, 0.004), steel)
    for (const edge of [0, 1]) b.grid(3, 1, (u, v) => crest(u, edge, 0.004 * v), graphite)
    b.grid(1, 5, (u, v) => crest(1, v, 0.004 * u), graphite)
    b.grid(3, 5, (u, v) => crest(u * 0.921, 0.062 + 0.856 * v, 0.006), dark)
    b.grid(1, 4, (u, v) => crest(0.18 + 0.416 * v + 0.203 * u, 0.193 + 0.581 * v, 0.008), steel)
  } else {
    const upper = recess(
      b,
      face,
      [0, streetLamp.column, 7, sideSteps],
      (u, v) => [u * (0.329 + 0.094 * v), mix(0.632 + 0.016 * u ** 6, 0.946 - 0.019 * u, v)],
      0.084,
      mesh
    )
    // The upper grille rises into the lower corners of the lamps.
    // A brushed leading edge caps the louvre behind the nameplate.
    louvre(b, upper, 0.459)
    b.grid(10, 1, (u, v) => upper(u, 0.469 + 0.026 * v, 0.017 - 0.001 * v), steel)
    strut(b, upper, 0.822, 0.056, 0.038, 0.031)
  }
  const lamp = coveredLamp(b, windows, face, wedge ? hyperLamp : streetLamp, wedge ? 6 : 7)
  if (wedge) {
    // Split light guide and a bank of individually hooded matrix projectors.
    guide(
      b,
      lamp,
      [0.706, 0.271, 0.67, 0.374],
      [0.119, 0.133, 0.148, 0.247],
      [0.029, 0.879, 0.085, 0.742],
      [0.965, 0.879, 0.921, 0.744]
    )
    b.grid(10, 1, (u, v) => lamp(0.209 + 0.632 * u, 0.361 + 0.292 * v, 0.032 + v * 0.024), carbon)
    for (let i = 0; i < 5; i++) {
      const x = 0.238 + 0.121 * i
      b.grid(2, 2, (u, v) => lamp(x + 0.107 * u, 0.389 + 0.271 * v, 0.035 - 0.013 * v), steel)
      b.grid(2, 2, (u, v) => lamp(x + 0.018 + 0.071 * u, 0.424 + 0.193 * v, 0.026 - 0.013 * v), [0x9ad4ff, 8, 1.1])
    }
  } else {
    for (const x of [0.216, 0.489]) projector(b, lamp(x, 0.395, 0.033), 0.0385)
    guide(b, lamp, [0.941, 0.892, 0.925, 0.758], [0.04, 0.892, 0.073, 0.758], [0.042, 0.257, 0.076, 0.28])
    for (const i of [0, 1, 2])
      b.grid(2, 2, (u, v) => lamp(0.746 + 0.057 * i + 0.033 * u, 0.342 + 0.317 * v, 0.021), steel)
  }
  b.grid(5, 1, (u, v) => lamp(0.795 + 0.187 * u, 0.123 + 0.202 * v, 0.029), graphite)
  for (let i = 0; i < 5; i++)
    b.grid(1, 1, (u, v) => lamp(0.804 + 0.034 * i + 0.031 * u, 0.168 + 0.12 * v, 0.018), amber)
}

function coveredLamp(b: Batch, windows: Batch, face: Panel, { column, joint, outline }: Headlamp, bottom = 6) {
  const lamp = recess(b, face, [column, topSteps, bottom, sideSteps], outline, 0.063, glass, graphite, { joint })
  lensCover(windows, lamp, topSteps - column, sideSteps - bottom)
  return lamp
}

function rally(b: Batch, windows: Batch, face: Panel) {
  const cooler = recess(
    b,
    face,
    [0, 12, 0, 6],
    (u, v) => [u * (0.587 - 0.034 * v), mix(0.046 + 0.024 * u ** 6, 0.467 - 0.037 * u ** 8, v)],
    0.111,
    mesh
  )
  for (let i = 0; i < 5; i++) louvre(b, cooler, 0.075 + 0.184 * i)
  strut(b, cooler, 0.338, 0, 0.029, 0.012)
  const duct = recess(
    b,
    face,
    [12, topSteps, 0, 6],
    (u, v) => [mix(0.655 + 0.009 * v, 0.942, u), mix(0.062 + 0.018 * u, 0.458 - 0.016 * u, v)],
    0.108,
    mesh,
    carbon
  )
  // Yellow spot lamps with two curved stone guards over each glass dome.
  const pod = duct(0.448, 0.505, 0.004)
  projector(b, pod, 0.087, windows, true)
  for (const height of [-0.029, 0.029]) {
    b.grid(
      12,
      1,
      (u, v) => [
        pod[0] + 0.166 * (u - 0.5),
        pod[1] + height + 0.007 * (v - 0.5),
        pod[2] - 0.018 + 0.024 * (2 * u - 1) ** 2,
      ],
      graphite
    )
  }
  const grille = recess(
    b,
    face,
    [0, rallyLamp.column, 6, sideSteps],
    (u, v) => [u * (0.389 + 0.024 * v), mix(0.657 + 0.028 * u ** 4, 0.913, v)],
    0.076,
    mesh,
    carbon
  )
  louvre(b, grille, 0.458)
  b.grid(12, 1, (u, v) => grille(u, 0.072 + 0.058 * v, 0.008), steel)
  const lamp = coveredLamp(b, windows, face, rallyLamp)
  // Interrupted rectangular running light and three square optical cells.
  guide(
    b,
    lamp,
    [0.055, 0.628, 0.101, 0.628],
    [0.055, 0.893, 0.101, 0.781],
    [0.828, 0.893, 0.782, 0.781],
    [0.828, 0.107, 0.782, 0.219],
    [0.055, 0.107, 0.101, 0.219],
    [0.055, 0.372, 0.101, 0.372]
  )
  for (let i = 0; i < 3; i++) {
    const x = 0.17 + 0.197 * i
    b.grid(2, 4, (u, v) => lamp(x + 0.151 * u, 0.325 + 0.35 * v, 0.046 - 0.018 * v), steel)
    b.grid(2, 4, (u, v) => lamp(x + 0.022 + 0.107 * u, 0.377 + 0.246 * v, 0.032 - 0.012 * v), [0xb6e4ff, 8, 1.2])
    b.grid(2, 1, (u, v) => lamp(0.86 + 0.093 * u, 0.211 + 0.212 * i + 0.14 * v, 0.023), amber)
  }
}

// A single, offset tow eye is bolted through the lower grille to the beam.
function recoveryEye(b: Batch, face: Panel) {
  const [x, y, z] = face(0.425, 0.284)
  const red: Surface = [0xf93926, 5]
  b.tube([x, y, z + 0.088], [x, y, z - 0.02], 0.022, graphite, 8)
  b.tube([x, y, z - 0.02], [x, y, z - 0.042], 0.016, red, 8)
  b.grid(
    24,
    6,
    (u, v) => {
      const r = 0.043 + 0.008 * Math.cos(TAU * v)
      return [x + r * Math.cos(TAU * u), y - 0.042 + r * Math.sin(TAU * u), z - 0.034 + 0.008 * Math.sin(TAU * v)]
    },
    red
  )
}

function touring(b: Batch, windows: Batch, face: Panel) {
  const lower = recess(
    b,
    face,
    [0, 10, 0, 6],
    (u, v) => [u * (0.47 + 0.049 * v), mix(0.048 + 0.052 * u ** 6, 0.358 + 0.021 * u ** 4, v)],
    0.104,
    mesh,
    carbon
  )
  for (const h of [0.27, 0.637]) louvre(b, lower, h)
  const duct = recess(
    b,
    face,
    [10, topSteps, 0, 6],
    (u, v) => [mix(0.598 + 0.064 * v, 0.949 - 0.018 * v, u), mix(0.105 + 0.051 * u, 0.418 - 0.016 * u, v)],
    0.093,
    mesh,
    graphite
  )
  for (const x of [0.141, 0.358, 0.575]) strut(b, duct, x, 0.079, 0.049, 0.015)
  b.grid(10, 2, (u, v) => duct(u, 0.781 + 0.118 * v, 0.008), carbon)
  for (let i = 0; i < 6; i++)
    b.grid(1, 1, (u, v) => duct(0.121 + 0.127 * i + 0.115 * u, 0.803 + 0.074 * v, 0.005), amber)
  const grille = recess(
    b,
    face,
    [0, touringLamp.column, 6, sideSteps],
    (u, v) => [u * (0.501 + 0.036 * v), mix(0.552 + 0.044 * u ** 4, 0.948 - 0.055 * u ** 6, v)],
    0.108,
    mesh,
    steel
  )
  // Sloped, bright leading edges over black vertical vanes.
  for (let i = 0; i < 8; i++) {
    const x = 0.041 + 0.121 * i
    strut(b, grille, x, 0, 0.032, 0.038)
    b.grid(1, 6, (u, v) => grille(x + 0.006 + 0.019 * u, 0.031 + 0.938 * v, 0.036 - 0.007 * v), steel)
  }
  const lamp = coveredLamp(b, windows, face, touringLamp)
  // Three raked light blades rise off a common sill under the S9's brow.
  guide(b, lamp, [0.086, 0.132, 0.094, 0.214], [0.869, 0.132, 0.842, 0.214])
  for (let i = 0; i < 3; i++) {
    const blade = (u: number, v: number, d: number) =>
      lamp(0.147 + 0.272 * i + 0.138 * v + u * (0.117 - 0.062 * v), 0.273 + v * (0.435 + 0.081 * i), d)
    b.grid(3, 6, (u, v) => blade(u, v, 0.012), [0xfff1dc, 8, 1.08])
    for (const edge of [0, 1]) {
      b.grid(1, 6, (u, v) => blade(edge + (edge * 2 - 1) * 0.23 * u, v, 0.012 + 0.037 * u), steel)
      b.grid(3, 1, (u, v) => blade(u, edge, 0.012 + 0.045 * v), graphite)
    }
  }
}

function endurance(b: Batch, windows: Batch, face: Panel) {
  const lower = recess(
    b,
    face,
    [0, 8, 0, 6],
    (u, v) => [u * (0.385 - 0.104 * v), mix(0.049 + 0.023 * u ** 4, 0.445 - 0.045 * u ** 2, v)],
    0.115,
    mesh,
    carbon
  )
  strut(b, lower, 0.491, 0.092, 0.043, 0.008)
  const duct = recess(
    b,
    face,
    [8, topSteps, 0, 6],
    (u, v) => [mix(0.461 + 0.081 * v, 0.938 + 0.036 * v, u), mix(0.041 + 0.049 * u ** 6, 0.452 + 0.035 * u, v)],
    0.109,
    mesh,
    carbon
  )
  // Two converging fences turn air past a suspended, tapered splitter.
  for (const x of [0.25, 0.76]) strut(b, duct, x, (0.5 - x) * 0.48, 0.033, 0.032)
  const foil = (u: number, v: number) =>
    duct(
      1.012 * u - 0.006,
      0.247 + 0.369 * u ** 2 + 0.073 * Math.sin(TAU * v),
      0.024 - 0.022 * u + 0.036 * (1 - Math.cos(TAU * v))
    )
  b.grid(16, 8, foil, paint)
  b.grid(enduranceLamp.column, 6, (u, v) => face((u * enduranceLamp.column) / topSteps, 0.5 + 0.5 * v), paint)
  // A pair of swept metal chevrons follow the point of the nose.
  for (const height of [0.634, 0.743]) {
    b.grid(
      6,
      1,
      (u, v) => {
        const p = face(u * (0.092 + 0.013 * v), height + 0.104 * u + (0.061 - 0.039 * u) * v)
        p[2] -= 0.003
        return p
      },
      steel
    )
  }
  const lamp = coveredLamp(b, windows, face, enduranceLamp)
  guide(b, lamp, [0.074, 0.115, 0.104, 0.179], [0.521, 0.115, 0.491, 0.179])
  guide(b, lamp, [0.143, 0.896, 0.187, 0.832], [0.928, 0.896, 0.863, 0.832], [0.928, 0.219, 0.863, 0.284])
  // Four separate optics in the deep housing. The machined apertures
  // follow the fender's rake, including the return around the outer edge.
  for (const x of [0.307, 0.648])
    for (const y of [0.348, 0.646]) {
      const unit = (u: number, radius: number, depth: number) => {
        const c = Math.cos(TAU * u),
          s = Math.sin(TAU * u)
        const r = radius / Math.pow(c ** 4 + s ** 4, 0.25)
        return lamp(x + 0.138 * r * c, y + 0.105 * r * s, depth)
      }
      const ring = (r0: number, r1: number, d0: number, d1: number, mat: Surface) =>
        b.grid(16, 1, (u, v) => unit(u, mix(r0, r1, v), mix(d0, d1, v)), mat)
      ring(1, 1, 0.064, 0.02, graphite)
      ring(1, 0.81, 0.02, 0.016, steel)
      ring(0.81, 0.67, 0.016, 0.022, dark)
      ring(0.67, 0.48, 0.022, 0.017, [0x69b3f4, 8, 0.97])
      for (let i = 0; i < 16; i++)
        b.tri(unit(i / 16, 0.48, 0.017), unit((i + 1) / 16, 0.48, 0.017), unit(0, 0, 0.013), [0xd9f3ff, 8, 1.21])
    }
}

// The SP's round lamp sits in a flared eyebrow. Map each side of an 8x8
// rectangular patch to one quadrant of the socket, so the seams meet the
// neighbouring panels at their normal subdivisions at both detail levels.
function roadster(b: Batch, windows: Batch, face: Panel) {
  const grille = recess(
    b,
    face,
    [0, 10, 0, sideSteps],
    (u, v) => [
      u * (0.428 + 0.105 * v - 0.046 * (2 * v - 1) ** 6),
      mix(0.089 + 0.027 * u ** 6, 0.647 - 0.075 * u ** 2, v),
    ],
    0.095,
    mesh,
    steel
  )
  for (const y of [0.182, 0.456, 0.73]) {
    louvre(b, grille, y)
    b.grid(10, 1, (u, v) => grille(u, y + 0.009 + 0.028 * v, 0.019 - 0.003 * v), steel)
  }
  for (const x of [0.321, 0.669]) strut(b, grille, x, -0.014, 0.029, 0.047)
  const fog = recess(
    b,
    face,
    [10, topSteps, 0, 4],
    (u, v) => [mix(0.614 + 0.026 * v, 0.883 + 0.023 * v, u), 0.076 + 0.046 * u + 0.152 * v],
    0.082,
    mesh
  )
  b.grid(8, 2, (u, v) => fog(u, 0.387 + 0.227 * v, 0.024), graphite)
  for (let i = 0; i < 7; i++)
    b.grid(2, 1, (u, v) => fog(0.057 + i * 0.131 + u * 0.107, 0.403 + 0.195 * v, 0.021), amber)
  const [cx, cy] = designs[6].lamp
  // Counter the shear of the sloping fender so the bezel stays round in
  // front elevation. Use its inverse to measure the flare in the pressing.
  const rx = 0.155,
    ry = 0.251,
    shear = 0.116
  const socket = (a: number, r = 1): [number, number] => {
    const x = r * Math.cos(a),
      y = r * Math.sin(a)
    return [cx + rx * (x - shear * y), cy + ry * (y - shear * x)]
  }
  const arc = (u: number, r: number, lift: number) => {
    const p = face(...socket(u * TAU, r))
    p[2] -= lift
    return p
  }
  const perimeter = [
    [topSteps, 4],
    [topSteps, sideSteps],
    [10, sideSteps],
    [10, 4],
  ]
  for (let i = 0; i < 4; i++) {
    const [c0, h0] = perimeter[i],
      [c1, h1] = perimeter[(i + 1) % 4]
    const patch = (u: number, v: number): V => {
      // The flare is radial in the pressing, so neither the four square
      // limits nor the diagonals between the quadrants show in the paint.
      const a = ((i + u - 0.5) * TAU) / 4
      const [edge, top] = socket(a)
      const q = mix(mix(c0, c1, u) / topSteps, edge, v)
      const h = mix(mix(h0, h1, u) / sideSteps, top, v)
      const p = face(q, h)
      const x = (q - cx) / rx,
        y = (h - cy) / ry
      const radius = Math.hypot(x + shear * y, y + shear * x) / (1 - shear * shear)
      p[2] -= 0.016 * smooth(1.15, 1, radius)
      return p
    }
    b.grid(8, 4, patch, paint)
    if (i === 0)
      b.grid(
        4,
        1,
        (u, v) => {
          const p = patch((3 + (v - 0.5) * parting * sideSteps) / 8, u)
          p[0] += seamLift
          p[2] -= 0.002 * u
          return p
        },
        dark
      )
  }
  const ring = (r0: number, r1: number, d0: number, d1: number, finish: Surface) =>
    b.grid(32, 1, (u, v) => arc(u, mix(r0, r1, v), mix(d0, d1, v)), finish)
  ring(1, 0.962, 0.016, 0.021, graphite)
  ring(0.962, 0.895, 0.021, 0.027, steel)
  ring(0.895, 0.803, 0.027, 0.001, glass)
  ring(0.803, 0.662, 0.001, 0.004, [0xffefd8, 8, 1.34])
  ring(0.662, 0.628, 0.004, 0.001, steel)
  ring(0.628, 0.476, 0.001, -0.032, graphite)
  ring(0.476, 0.001, -0.032, -0.058, dark)
  projector(b, arc(0, 0, -0.011), 0.054)
  const dome = (u: number, r: number) => arc(u, 0.907 * r, 0.044 - 0.017 * r * r)
  windows.grid(32, 6, (u, v) => dome(u, 1 - 0.974 * v), lens)
  for (let i = 0; i < 32; i++) windows.tri(dome(i / 32, 0.026), dome((i + 1) / 32, 0.026), dome(0, 0), lens)
}

function spyder(b: Batch, windows: Batch, face: Panel) {
  const central = recess(
    b,
    face,
    [0, 6, 0, 6],
    (u, v) => [u * (0.271 - 0.077 * v), mix(0.042 + 0.059 * u, 0.471 - 0.071 * u, v)],
    0.097,
    mesh,
    carbon
  )
  for (const x of [0.303, 0.696]) strut(b, central, x, -0.114, 0.084, 0.018)
  const duct = recess(
    b,
    face,
    [6, topSteps, 0, 6],
    (u, v) => [mix(0.359 + 0.105 * v, 0.911 + 0.059 * v, u), mix(0.041 + 0.099 * u ** 4, 0.417 + 0.065 * u, v)],
    0.122,
    mesh,
    carbon
  )
  // The splitters converge to a point on the outboard wall. Their
  // elliptical cross-sections leave the hexagonal duct visible in between.
  for (const d of [-1, 1])
    b.grid(
      20,
      8,
      (u, v) =>
        duct(
          -0.006 + u * 1.012,
          0.49 + d * (0.274 - 0.207 * u) + 0.071 * Math.sin(v * TAU),
          0.043 - 0.033 * Math.cos(v * TAU)
        ),
      d < 0 ? graphite : paint
    )
  strut(b, duct, 0.45, -0.298, 0.044, 0.081)
  strut(b, duct, 0.595, -0.071, 0.036, 0.081)
  b.grid(spyderLamp.column, 6, (u, v) => face((u * spyderLamp.column) / topSteps, 0.5 + 0.5 * v), paint)
  // Small two-colour crest at the point of the nose.
  for (let j = 0; j < 2; j++)
    b.grid(
      6,
      2,
      (u, v) => {
        const p = face(u * (0.045 + 0.016 * v), 0.626 + 0.103 * j + 0.091 * u + (0.074 - 0.029 * u) * v)
        p[2] -= 0.004
        return p
      },
      j ? steel : [0xe22116, 5]
    )
  const lamp = coveredLamp(b, windows, face, spyderLamp)
  guide(b, lamp, [0.956, 0.876, 0.901, 0.772], [0.32, 0.876, 0.358, 0.772], [0.053, 0.144, 0.135, 0.222])
  guide(b, lamp, [0.053, 0.144, 0.135, 0.222], [0.77, 0.144, 0.706, 0.222])
  for (let i = 0; i < 4; i++) {
    const guide = (u: number, v: number, d: number) =>
      lamp(0.291 + 0.129 * i + 0.105 * u + 0.107 * v, 0.353 + 0.284 * v, d)
    b.grid(2, 4, (u, v) => guide(u, v, 0.026 - 0.009 * v), steel)
    b.grid(2, 2, (u, v) => guide(0.157 + 0.616 * u, 0.142 + 0.711 * v, 0.014), [0xade7ff, 8, 1.16])
  }
  for (let i = 0; i < 3; i++)
    b.grid(2, 2, (u, v) => lamp(0.853 + 0.065 * u + 0.015 * i, 0.166 + 0.169 * i + 0.113 * v, 0.019), amber)
}

// Continue the bumper joint from the lamps to the rolled lip of the arch.
function fenderJoint(b: Batch, s: Shell, face: Panel, cheek: Panel) {
  const [row, drop, sag] = designs[s.m].joint
  const base = row / sideSteps
  if (s.m === 2) {
    // The chrome bumper on the GT has its own full-width lower edge.
    b.grid(
      topSteps,
      1,
      (u, v) => {
        const p = face(u, base + (v - 0.5) * parting)
        p[0] += seamLift * smooth(0.68, 1, u)
        p[2] -= 0.002 * (1 - u ** 6)
        return p
      },
      dark
    )
  }
  const [angle, bend] = designs[s.m].arch
  const rim = (t: number, v: number): V => {
    const a = angle + (0.5 - v) * 0.0086 - bend * t
    const r = mix(outer, s.opening, t)
    const z = s.p.frontAxle - r * Math.sin(a)
    const y = crown + r * Math.cos(a)
    const fold = 0.008 * Math.sin(Math.PI * t) - 0.003 * t ** 4
    return s.side(z, y, fold + seamLift)
  }
  // Match the tangent of the crease to the straight run towards the arch.
  // The cheek is already rising here, so account for its own slope too.
  const join = cheek(base - drop, 1),
    before = cheek(base - drop, 0.999),
    wheel = rim(0, 0.5)
  const slope = (wheel[1] - join[1]) / (wheel[2] - join[2])
  const rise =
    (before[1] - join[1] + (join[2] - before[2]) * slope) / (0.001 * (s.sideHeight(s.start) - sillHeight))
  const shoulder = (t: number, v: number) => {
    const low = base - drop * t * (2 - t) - mix(sag, rise, t) * t * (1 - t)
    const p = cheek(low + (v - 0.5) * parting, t)
    p[0] += seamLift
    return p
  }
  b.grid(14, 1, shoulder, dark)
  b.grid(
    16,
    1,
    (u, v) => {
      const a = shoulder(1, v),
        e = rim(0, v)
      // Leave room for the wider fender chord on distant cars. Both ends
      // still join their respective seam strips at exactly the same depth.
      const lift = seamLift + (s.m >= 3 ? 0.0014 * Math.sin(Math.PI * u) : 0)
      return s.side(mix(a[2], e[2], u), mix(a[1], e[1], u), lift)
    },
    dark
  )
  b.grid(4, 1, rim, dark)
}

// An air curtain discharges ahead of the wheel. Replace the lower half
// of the cheek with a real opening. Keep all seven fore/aft stations and
// the six vertical intervals on the split so both detail levels fit.
function airCurtain(b: Batch, m: number, cheek: Panel) {
  const street = m === 0
  const outlet = recess(
    b,
    (u, v) => cheek(v, u),
    [0, 7, 0, 6],
    (u, v) => {
      const left = street ? 0.267 + 0.144 * v : 0.302 + 0.247 * v
      const right = street ? 0.743 + 0.096 * v : 0.704 + 0.175 * v
      const top = street ? 0.462 - 0.019 * u : 0.439 + 0.02 * u
      return [mix(left, right, u), mix(0.193 + 0.047 * u, top, v)]
    },
    0.023,
    [0x272f37, 20],
    carbon,
    { flank: true }
  )
  if (street) {
    for (const row of [0.21, 0.469, 0.728]) {
      b.grid(5, 1, (u, v) => outlet(u, row + 0.043 * v, 0.003), graphite)
      b.grid(5, 1, (u, v) => outlet(u, row + 0.043 + 0.03 * v, 0.003 + 0.02 * v), carbon)
    }
  } else {
    // A narrow vane tips into the airstream clear of the arched surround.
    b.grid(1, 6, (u, v) => outlet(0.443 + u * 0.085, v, 0.005), graphite)
    for (const side of [0, 1])
      b.grid(1, 6, (u, v) => outlet(0.443 + side * 0.085 + 0.113 * u, v, 0.005 + 0.018 * u), carbon)
  }
}

function bonnet(b: Batch, m: number, hood: Panel, cheek: Panel) {
  // Cut across the crown between the lamp corners. Measure along the
  // actual surface so the gap keeps its gauge even on a steep nose.
  const seam = profiles[m].shutLine
  const corner = [0.421, 0.371, 0.608, 0.503, 0.562, 0.385, 0.489, 0.454][m]
  const lip = [0.117, 0.087, 0.215, 0.169, 0.144, 0.181, 0.203, 0.094][m]
  const radius = m === 6 ? 0.074 : m === 0 || m === 5 ? 0.036 : 0.018
  b.grid(topSteps, 7, hood, deckPaint, (p, u, v) => {
    const cut = lip + radius * Math.min(1, u / corner) ** 2
    const edge = hood(u, cut)
    const t = (1 - v) / (1 - cut)
    const side = mix(seam, corner, t * (0.76 + 0.24 * t))
    const across = Math.sign(cut - v) * Math.hypot(edge[1] - p[1], edge[2] - p[2])
    return [u - side, across - 1]
  })
  if (m === 0 || m === 1) {
    b.grid(sideSteps / 2, 7, (u, v) => cheek(0.5 + 0.5 * u, v), paint)
    airCurtain(b, m, cheek)
  } else b.grid(sideSteps, 7, cheek, paint)
  const [base, angle] = designs[m].marker
  const height = m === 2 ? 0.059 : 0.036
  const marker = (u: number, v: number, depth: number) => {
    const y = base + angle * u + (v - 0.5) * height * (1 - 0.48 * (2 * u - 1) ** 8)
    const p = cheek(y, 0.242 + 0.606 * u)
    p[0] += Math.sign(p[0]) * depth
    return p
  }
  b.grid(10, 2, (u, v) => marker(u, v, 0.0025), graphite)
  for (const edge of [0, 1]) {
    b.grid(10, 1, (u, v) => marker(u, edge, 0.003 * v - 0.0005), carbon)
    b.grid(1, 2, (u, v) => marker(edge, v, 0.003 * u - 0.0005), carbon)
  }
  b.grid(10, 2, (u, v) => marker(0.035 + 0.93 * u, 0.078 + 0.844 * v, 0.0035), [0x8a370c, 6, 0.85])
  for (let i = 0; i < 6; i++)
    b.grid(1, 1, (u, v) => marker(0.057 + 0.15 * i + 0.13 * u, 0.218 + 0.564 * v, 0.0048), [0xff8217, 6, 1.16])
}

function splitter(b: Batch, m: number, face: Panel, cheek: Panel) {
  const { reach } = designs[m]
  const wedge = m === 1 || m === 5 || m === 7
  const floor: V = [0, 0.13, cheek(0, 1)[2]]
  for (const side of [false, true]) {
    const lip = (t: number, outward: number, down: number): V => {
      const [x, y, z] = side ? cheek(0, t) : face(t, 0)
      const corner = side ? 1 : smooth(0.659, 1, t)
      const end = side ? smooth(1, 0, t) : 1
      // At the rear of the return the stepped cross-section matches
      // rockers() exactly, including the 25 mm outer flange.
      const wing = (0.025 + 0.009 * end) * corner
      // A shallow cut-in under the radiator separates the corner planes.
      const centre = side ? 0 : smooth(wedge ? 0.542 : 0.71, 0.17, t)
      const overhang = 1 - 0.46 * corner - (m === 5 ? 0.138 : wedge ? 0.52 : 0.216) * centre
      const depth = mix(1, 0.94 - 0.18 * centre, end)
      return [
        x + Math.sign(x) * wing * outward,
        y - down * depth - end * 0.004 * (1 - corner) * outward,
        z - reach * overhang * end * outward,
      ]
    }
    const n = side ? 7 : topSteps
    b.grid(n, 1, (u, v) => lip(u, v, 0.005 * v), carbon)
    b.grid(n, 1, (u, v) => lip(u, 1 - v * 0.086, 0.005 + 0.006 * v), graphite)
    b.grid(n, 1, (u, v) => lip(u, 0.914 - v * 0.114, 0.011 + 0.025 * v), carbon)
    if (m === 3 && !side) {
      // Brushed, replaceable skid plate with countersunk bolts.
      b.grid(12, 2, (u, v) => lip(0.611 * u, 0.962 + 0.078 * v, 0.009 + 0.024 * v), steel)
      for (const u of [0.103, 0.349, 0.572]) b.tube(lip(u, 0.997, 0.02), lip(u, 1.081, 0.02), 0.005, graphite, 6)
    }
    if (m === 4 && !side) {
      const foot = lip(0.618, 0.697, 0.004)
      const mount = face(0.552, 0.344)
      b.tube(lip(0.618, 0.697, 0.011), lip(0.618, 0.697, -0.005), 0.014, graphite, 10)
      b.tube(foot, mount, 0.006, steel, 8)
      b.tube(mount, [mount[0], mount[1], mount[2] - 0.012], 0.017, graphite, 10)
    }
    if (m === 5 && side) {
      // Two curved carbon dive planes blend into the LM's bumper cheeks.
      for (const h of [0.137, 0.332]) {
        const vane = (u: number, v: number, depth = 0) => {
          const p = cheek(h + 0.145 * u ** 2, 0.076 + 0.869 * u)
          p[0] += v * (0.029 + 0.058 * u) - 0.003
          p[1] += 0.027 * v ** 3 - depth
          p[2] -= 0.076 * v * (1 - u)
          return p
        }
        for (const edge of [0, 1]) {
          b.grid(10, 4, (u, v) => vane(u, v, 0.009 * edge), carbon)
          b.grid(4, 1, (u, v) => vane(edge, u, 0.009 * v), graphite)
        }
        b.grid(10, 1, (u, v) => vane(u, 1, 0.009 * v), graphite)
      }
    }
    for (let i = 0; i < n; i++) b.tri(lip(i / n, 0.8, 0.036), lip((i + 1) / n, 0.8, 0.036), floor, dark)
    if (side) {
      const end = lip(1, 0.8, 0.036)
      const p = profiles[m]
      const x = Math.sign(end[0]) * (p.trackHalf - p.tireHalfWidth - 0.069)
      const heel: V = [x, 0.126, end[2]]
      b.tri(floor, end, heel, dark)
      b.tri(floor, heel, [x, floor[1], end[2]], dark)
    }
  }
}

export function front(b: Batch, windows: Batch, s: Shell) {
  const { m } = s
  const start = b.count,
    lens = windows.count
  const { face, hood, cheek } = nose(s)
  if (m === 3) rally(b, windows, face)
  else if (m === 4) touring(b, windows, face)
  else if (m === 5) endurance(b, windows, face)
  else if (m === 6) roadster(b, windows, face)
  else if (m === 7) spyder(b, windows, face)
  else {
    intakes(b, m, face)
    lighting(b, m, face, windows)
  }
  bonnet(b, m, hood, cheek)
  fenderJoint(b, s, face, cheek)
  splitter(b, m, face, cheek)
  b.mirrorX(start)
  windows.mirrorX(lens)
  if (m === 3) recoveryEye(b, face)
  const { badge } = designs[m]
  if (badge) {
    const [, y, z] = face(0, badge[0])
    const mount = z + badge[1]
    b.box(0, y, mount + 0.025, 0.177, 0.027, 0.05, dark)
    b.box(0, y, mount + 0.003, 0.221, 0.046, 0.006, steel)
    b.box(0, y, mount - 0.001, 0.217, 0.04, 0.003, dark)
    b.quad(
      [0.101, y - 0.018, mount - 0.004],
      [-0.101, y - 0.018, mount - 0.004],
      [-0.101, y + 0.018, mount - 0.004],
      [0.101, y + 0.018, mount - 0.004],
      [0xffffff, 10],
      [0.089, 0.197, 0.911, 0.77]
    )
  }
}

// Lamp flares sit just ahead of the clear cover, including the GT's
// recessed circular lenses. EffectsSystem retains each model's anchor.
export function headlight(m: number): V {
  const [u, v] = designs[m].lamp
  const p = fascia(m)(u, v)
  p[2] += m === 2 ? 0.011 : m === 6 ? -0.05 : -0.016
  return p
}
