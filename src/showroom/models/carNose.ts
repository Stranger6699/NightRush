import { mix, smooth } from '../../game/math'
import { profiles, sillHeight } from '../../graphics/carProfile'
import { add, cross, sub, unit, type V } from '../../graphics/mesh'
import { frontSection, type Shell } from './carShell'
import type { Panel } from './frontFittings'

// In metres, plan measures projection from the shell, sweep towards the
// lights and return around the corner. Section sets the lower and upper
// setbacks and the side inset. Brow gives the drop under the bonnet and
// fender, and the radius above the lamp. Rake sets the distance from the
// swept corner to the shell, and the lift of each light
// above the leading edge.
// Corner sets the transverse roll, the lower lip correction and the
// inset above the lamp. Tangent scales the rise into the bonnet.
// Joint controls the straight portion and roll of the bumper shutline.
export const designs = [
  {
    plan: [0.456, 0.113, 0.105],
    section: [0.062, 0.039, 0.055],
    brow: [0.14, 0.039, 0.049],
    rake: [0.043, 0.16],
    corner: [0.074, 0.001, 0.013],
    tangent: 1.435,
    joint: [0.273, 3.86],
    arch: 1.185,
    marker: [0.787, 0.033],
    badge: [0.788, 0.009],
  },
  {
    plan: [0.394, 0.165, 0.052],
    section: [0.055, 0.052, 0.063],
    brow: [0.184, 0.102, 0.05],
    rake: [0.093, 0.31],
    corner: [0.066, 0.012, 0.043],
    tangent: 1.278,
    joint: [0.572, 2.87],
    arch: 1.295,
    marker: [0.787, 0.056],
    badge: null,
  },
  {
    plan: [0.252, 0.023, 0.106],
    section: [0.053, 0.018, 0.027],
    brow: [0.061, 0.039, 0.029],
    rake: [0, 0],
    corner: [0.057, 0.005, 0],
    tangent: 1.19,
    joint: [0.7, 1.78],
    arch: 1.479,
    marker: [0.592, 0.004],
    badge: [0.723, 0.026],
  },
  {
    plan: [0.254, 0.041, 0.112],
    section: [0.043, 0.019, 0.032],
    brow: [0.072, 0.058, 0.027],
    rake: [0, 0],
    corner: [0.059, 0.009, 0],
    tangent: 1.25,
    joint: [0.367, 6],
    arch: 1.29,
    marker: [0.704, 0.009],
    badge: [0.785, 0.009],
  },
  {
    plan: [0.282, 0.05, 0.089],
    section: [0.074, 0.026, 0.047],
    brow: [0.084, 0.052, 0.043],
    rake: [0.168, 0],
    corner: [0.071, 0.008, 0.03],
    tangent: 1.151,
    joint: [0.481, 5.9],
    arch: 1.345,
    marker: [0.727, 0.052],
    badge: [0.75, 0.026],
  },
  {
    plan: [0.434, 0.162, 0.074],
    section: [0.051, 0.056, 0.067],
    brow: [0.214, 0.084, 0.059],
    rake: [0.07, 0.31],
    corner: [0.065, 0.015, 0.032],
    tangent: 1.276,
    joint: [0.42, 3.8],
    arch: 1.231,
    marker: [0.771, 0.059],
    badge: null,
  },
  {
    oval: 0.284,
    tangent: 1.746,
    joint: [0.185, 5.63],
    arch: 1.389,
    marker: [0.661, 0.022],
    badge: [0.69, -0.011],
  },
  {
    plan: [0.408, 0.157, 0.072],
    section: [0.057, 0.049, 0.062],
    brow: [0.181, 0.089, 0.051],
    rake: [0.066, 0.31],
    corner: [0.065, 0.013, 0.031],
    tangent: 1.271,
    joint: [0.449, 3.21],
    arch: 1.263,
    marker: [0.768, 0.067],
    badge: null,
  },
] as const

// One half of the front pressing. Form the bumper around the beam between
// the optics and brake ducts, with a separate return for the valance.
export function fascia(model: number): Panel {
  const end = frontSection(model)
  const design = designs[model]
  if ('oval' in design) {
    const lead = design.oval + end.sweep
    return (u, v) => {
      // A continuously pitched oval section across the entire roadster nose.
      const wing = 0.142 - 0.024 * v ** 3 - 0.025 * (1 - v) ** 3
      const root = lead - 0.063 * (1 - v) ** 3 - 0.053 * v ** 3 - 0.062 * (v - 0.52)
      const shoulder = end.width - 0.043 - 0.068 * (1 - v) ** 3 - 0.043 * v ** 4
      const x = u * (1 + 0.104 * (1 - u ** 6))
      const along = u * u * (0.704 + 0.296 * u * u)
      const brow = 0.606 + 0.159 * u ** 2 - 0.131 * u ** 6
      const y = mix(sillHeight + 0.006 * (1 - u * u) ** 3, brow, v + 0.072 * v * (1 - v))
      return [shoulder * x, y, end.z - mix(root, wing, along)]
    }
  }
  const roundShoulder = [0.019, 0.023, 0.014, 0.015, 0.021, 0.022, 0, 0.023][model]
  const { plan, section, brow, rake, corner } = design
  const [planRoll, lowReturn, wingInset] = corner
  const lead = plan[0] + end.sweep
  const [, sweep, turn] = plan,
    [lower, upper, inset] = section,
    [centre, shoulder, roll] = brow,
    [rear, lift] = rake
  const crown = end.height - centre
  const wing = end.top(1)[1] - shoulder
  const square = model === 2 || model === 3 || model === 4
  const wedge = model === 1 || model === 5 || model === 7
  // Keep a long, almost planar beam between the corners of the GT and RS.
  const turnPower = square ? 9 : 8
  const skin: Panel = (u, v) => {
    const width =
      mix(profiles[model].frontWidth, end.width, 0.537) -
      inset -
      0.045 * (1 - v) ** 3 -
      (0.005 + roundShoulder) * v ** 5 +
      0.006 * v * (1 - v)
    const x = width * u * (1 + planRoll * (1 - u ** 8))
    // Flare the low centre up to the lamp crowns on the sports cars.
    // On the taller cars, a flatter arch sits over a continuous grille.
    const rise = lift ? (1.615 - 0.615 * u ** 2) * u ** 2 : u * u
    const arch = mix(crown, wing + roll, rise) - roll * u ** 10
    const bridge = (wedge ? 0.021 : square ? 0.007 : 0.013) * (1 - u * u) ** 3
    const shoulderRise = model === 2 ? smooth(0.475, 0.985, v) : 1
    const y = mix(sillHeight + bridge, mix(crown, arch, shoulderRise), v + lift * v * (1 - v))
    const round = sweep * u * u + turn * u ** turnPower - lowReturn * (1 - v) ** 3 * u ** 4
    let setback = lower * (1 - v) ** 3 + upper * v ** (wedge ? 2.5 : 4) + round
    if (!rear) return [x, y, end.z - lead + setback]

    // Keep a continuously increasing sweep through the headlamp surface.
    // A second eased step under the cover makes a false socket, most
    // visible in the bodywork directly under the low beam.

    const ramp = u ** 2 * (1.298 - 0.298 * u ** 2)
    const slope = v * v
    setback += (lead - upper - rear - sweep - turn) * ramp * slope
    // Keep a positive transverse tangent at the outer shoulder. Span's
    // vertical last tangent belongs at the bonnet, not on the light panel.
    const edge = (end.width - wingInset - roundShoulder) * u * (1 + 0.093 * (1 - u ** 8))
    return [mix(x, edge, slope * u ** 2), y, end.z - lead + setback]
  }
  return skin
}

// The rear patches meet along a curved line, from a vertical lamp surround
// to the crown of the wheel arch. Match tangent planes along the whole line
// without moving any of the boundary curves. A local cubic Hermite correction
// dies out before the centre of the deck or the belt of the side panel.
export function rolledShoulder(deck: Panel, flank: Panel) {
  const n = 64,
    step = 0.00025
  const stations = Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n,
      p = deck(1, t)
    const along = sub(deck(1, Math.min(1, t + step)), deck(1, Math.max(0, t - step)))
    const across = sub(p, deck(1 - step, t)),
      up = sub(p, flank(1 - step, t))
    const roofNormal = unit(cross(across, along))
    const sideNormal = unit(cross(along, up))
    const normal = unit(add(roofNormal, sideNormal))
    const residual = (v: V) => {
      const k = i === 0 || i === n ? 0 : (normal[0] * v[0] + normal[1] * v[1] + normal[2] * v[2]) / step
      return normal.map(a => a * k)
    }
    return [residual(across), residual(up)]
  })
  const patch =
    (raw: Panel, index: number, span: number): Panel =>
    (u, t) => {
      const p = raw(u, t)
      if (u <= 1 - span || u >= 1 || t <= 0 || t >= 1) return p
      const i = Math.floor(n * t)
      const fade = (1 - u) * (1 - (1 - u) / span) ** 2 * smooth(0, 0.058, Math.min(t, 1 - t))
      for (let k = 0; k < 3; k++) p[k] += fade * mix(stations[i][index][k], stations[i + 1][index][k], n * t - i)
      return p
    }
  return { deck: patch(deck, 0, 0.22), flank: patch(flank, 1, 0.18) }
}

// A Hermite bridge between the actual tangent planes of the bumper and
// shell. At the centre the tangent rolls over the brow. At the outer edge
// it turns back around the lamp, using the same corner for both panels.
export function frontPanels(s: Shell) {
  const end = frontSection(s.m)
  const face = fascia(s.m)
  const step = 0.00001,
    next = end.z + step
  const wedge = s.m === 1 || s.m === 5 || s.m === 7
  // The outer lamp stations on the low cars run diagonally upward.
  // Hold down the first return so it crosses them at a useful angle.
  const returnRise = s.m === 6 ? 1.24 : wedge ? 0.346 : 0.63
  function finish(u: number, v: number, e: V, after: V, corner: number, t: number): V {
    const a = face(u, v)
    const length = e[2] - a[2]
    const rise = (e[1] - a[1]) * mix(designs[s.m].tangent, returnRise, corner)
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
  const deck: Panel = (u, t) => finish(u, 1, s.top(end.z, u), s.top(next, u), smooth(0.84, 1, u), t)
  const cheek: Panel = (v, t) =>
    finish(
      1,
      v,
      s.side(end.z, mix(sillHeight, s.sideHeight(end.z), v)),
      s.side(next, mix(sillHeight, s.sideHeight(next), v)),
      1,
      t
    )
  const round = fairCorner(s, face, deck, cheek)
  return { face: round(face), hood: round(deck), cheek: round(cheek) }
}

// Fair the shoulder with a smooth envelope of supporting planes from
// all three panels. The plane weights add up to one in the outward
// direction (1,1,-1), so a single displacement is shared by the skin,
// the cut lamp aperture and the end of the bonnet. The transitions
// taper to zero on the bumper beam and before the arch section.
function fairCorner(s: Shell, face: Panel, hood: Panel, cheek: Panel) {
  const sample: V[] = []
  for (let i = 0; i <= 20; i++) {
    const t = i / 20
    for (let j = 0; j <= 24; j++) {
      const u = j / 24
      sample.push(face(0.34 + 0.66 * u, 0.11 + 0.89 * t), hood(0.32 + 0.68 * u, t), cheek(0.12 + 0.88 * u, t))
    }
    for (let j = 0; j <= 6; j++) {
      const z = s.start + (0.35 * j) / 6
      sample.push(s.top(z, 0.31 + 0.69 * t), s.side(z, mix(0.21, s.sideHeight(z), t)))
    }
  }
  const slopes: number[] = []
  const n = 12
  for (let i = 0; i <= n; i++)
    for (let j = -2; j + i <= n; j++) {
      const a = i / n,
        b = j / n,
        c = 1 - a - b
      let high = -10
      for (const p of sample) high = Math.max(high, a * p[0] + b * p[1] - c * p[2])
      slopes.push(a, b, high)
    }
  // Blend width and outward allowance (m), fraction of the cheek,
  // lateral taper distances from the tip, and lower/upper beam heights.
  const [k, shift, rad, start, stop, low, high] = [
    [0.001475, 0.001634, 0.52, 0.141, 0.032, 0.176, 0.359],
    [0.002181, 0.00391, 0.679, 0.161, 0.05, 0.176, 0.357],
    [0.002229, 0.001057, 0.52, 0.141, 0.032, 0.458, 0.568],
    [0.002379, 0.000764, 0.77, 0.141, 0.032, 0.176, 0.316],
    [0.004379, 0.000665, 0.96, 0.209, 0.097, 0.176, 0.403],
    [0.002584, 0.002623, 0.744, 0.163, 0.044, 0.176, 0.33],
    [0.005428, 0.010272, 0.812, 0.179, 0.066, 0.176, 0.281],
    [0.002065, 0.002298, 0.52, 0.169, 0.032, 0.176, 0.398],
  ][s.m]
  const o = face(1, 1)
  const radius = Math.min(0.147, (s.start - o[2]) * rad)

  // The crown, the upright cheek and the face have different grid
  // directions. Work in planes r = x - y cutting across all three.
  // Moving by (d,d,-d) alters height h=(x+y)/2 but leaves both r and
  // the station q=z+h fixed. The envelope gives h, dh/dq and d²h/dq²
  // at the lamp from the weighted mean and variance of its slopes.
  function envelope(q: number, r: number): V {
    const a = q + r * 0.5,
      b = q - r * 0.5
    let sum = 0,
      first = 0,
      second = 0
    for (let i = 0; i < slopes.length; i += 3) {
      const u = slopes[i],
        v = slopes[i + 1],
        slope = 1 - u - v
      const w = Math.exp((a * u + b * v - slopes[i + 2] - s.start) / k)
      sum += w
      first += w * slope
      second += w * slope * slope
    }
    const mean = first / sum
    return [q - s.start + shift - k * Math.log(sum), mean, (mean * mean - second / sum) / k]
  }

  // At the wheel end, intersect the very same plane with the actual
  // cross-section. Moving down the side or out from the centreline
  // increases r, including the part where the top rolls over.
  function station(z: number, r: number) {
    const [x, y] = s.top(z, 1)
    const side = r >= x - y
    let lo = 0,
      hi = 1,
      height = 0
    for (let j = 0; j < 40; j++) {
      const t = (lo + hi) * 0.5
      const [a, b] = side ? s.side(z, mix(y, sillHeight, t)) : s.top(z, t)
      height = (a + b) / 2
      if (a - b < r) lo = t
      else hi = t
    }
    return height
  }

  // A short blend of offsets creates two reversals in the reflection
  // over the repeater. Loft each diagonal over a longer interval with
  // explicit end tangents. Correct its second derivative at the arch
  // and ease in the curvature of the tighter lamp end independently.
  const length = 0.257,
    density = 320
  const sections = Array.from({ length: density + 5 }, (_, i) => {
    const r = (i - 2) / density - 0.25
    const end = station(s.start, r)
    const step = 0.0005
    const delta = station(s.start + step, r) - end
    const dd = station(s.start + 2 * step, r) - end - 2 * delta
    const grad = (delta - 0.5 * dd) / step
    // Convert derivatives measured along z to derivatives along q.
    const curve = dd / (step * step * (1 + grad) ** 3)
    const [begin, slope, bend] = envelope(s.start + end - length, r)
    const d0 = length * slope,
      d1 = (length * grad) / (1 + grad)
    const wheel = (curve * length * length - 6 * (begin - end) - 2 * d0 - 4 * d1) / 2
    const lamp = (bend * length * length - 6 * (end - begin) + 4 * d0 + 2 * d1) / 2
    return [end, begin, d0, d1, wheel, lamp]
  })

  function loft(q: number, r: number, z: number) {
    const index = (r + 0.25) * density + 2
    const i = Math.floor(index)
    if (i < 1 || i > density + 2) return envelope(q, r)[0]
    // Catmull-Rom interpolation keeps the derivatives continuous across
    // diagonal sections. Sample the exact section on the last seam where
    // the grid takes one-sided differences a fraction of a mm apart.
    const t = index - i
    const blend = (j: number) => {
      const a = sections[i - 1][j],
        b = sections[i][j],
        c = sections[i + 1][j],
        d = sections[i + 2][j]
      return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
    }
    const end = s.start - z < 0.0025 ? station(s.start, r) : blend(0)
    const u = 1 + (q - s.start - end) / length
    if (u <= 0) return envelope(q, r)[0]
    const v = 1 - u
    const basic = mix(blend(1), end, u * u * (3 - 2 * u)) + u * v * mix(blend(2), -blend(3), u)
    return basic + u ** 4 * v ** 2 * blend(4) + 0.72 * u ** 2 * v ** 5 * blend(5)
  }

  return (patch: Panel): Panel =>
    (u, v) => {
      const p = patch(u, v)
      const [x, y, z] = p
      const coverage = smooth(o[0] - start, o[0] - stop, x) * smooth(low, high, y)
      if (!coverage || z >= s.start - 1e-10) return p
      const h = (x + y) / 2,
        r = x - y,
        q = z + h
      // Preserve the short return and generous duct space below the beam.
      const upper = smooth(0.235, 0.436, y)
      let delta = upper > 0 ? upper * (loft(q, r, z) - h) : 0
      if (upper < 1) delta += (1 - upper) * smooth(0, radius, s.start - z) * (envelope(q, r)[0] - h)
      const d = coverage * delta
      return [x + d, y + d, z - d]
    }
}
