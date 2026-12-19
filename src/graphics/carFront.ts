import { mix, smooth, TAU } from '../game/math'
import { endSection, profiles, sideSteps, sillHeight, topSteps } from './carProfile'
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
import type { Batch, Surface, V } from './mesh'

const glass: Surface = [0x0e1623, 2],
  lens: Surface = [0x1a2532, 19],
  mesh: Surface = [0x282b34, 13],
  diode: Surface = [0xc4efff, 8, 1.25],
  amber: Surface = [0xff8a15, 6, 1.48]

type Panel = (u: number, v: number) => V
type Opening = (u: number, v: number, recess?: number) => V
const along = (t: number) => mix(t, smooth(0, 1, t), 0.45)
const parting = 0.082 / sideSteps
const seamLift = 0.0021

// One half of the nose, from the centre line to the return at the fender.
// The three faces have different rake, corner radii and bonnet heights.
function fascia(model: number): Panel {
  const end = endSection(model, -1)
  const wedge = model === 1,
    classic = model === 2
  const skin: Panel = (u, v) => {
    const w = end.width - (classic ? 0.028 : 0.043) - 0.018 * (1 - v) ** 2 - 0.009 * v ** 5
    const x = w * u * (1 + (classic ? 0.062 : 0.093) * (1 - u ** 8))
    const crest = wedge
      ? 0.416 + 0.109 * u * u - 0.062 * u ** 12
      : classic
        ? 0.694 + 0.005 * u * u - 0.021 * u ** 8
        : 0.594 + 0.051 * u * u - 0.046 * u ** 10
    const y = mix(sillHeight - (wedge ? 0.013 : 0) + 0.011 * u ** 6, crest, v)
    const setback = wedge
      ? 0.093 * v * v + 0.101 * u * u + 0.064 * u ** 7
      : classic
        ? 0.032 - 0.025 * v * v + 0.019 * u * u + 0.174 * u ** 10
        : 0.017 * (1 - v) ** 3 + 0.042 * v ** 5 + 0.076 * u * u + 0.126 * u ** 7
    return [x, y, end.z - 0.35 + setback]
  }
  if (wedge) return skin
  // The R7 and GT use odd-height rows around the intakes. Snap their
  // outermost edge to the same chords as the simplified side panels.
  const steps = sideSteps / 2
  return (u, v) => {
    const p = skin(u, v)
    if (u < 0.971 || v <= 0 || v >= 1) return p
    const step = Math.floor(v * steps)
    const a = skin(u, step / steps),
      e = skin(u, (step + 1) / steps)
    const t = v * steps - step,
      weight = smooth(0.971, 1, u)
    p[0] = mix(p[0], mix(a[0], e[0], t), weight)
    p[2] = mix(p[2], mix(a[2], e[2], t), weight)
    return p
  }
}

// A Hermite bridge back to the shell. Match the actual fender and hood
// tangents at the joint so specular highlights cross it continuously.
function nose(s: Shell) {
  const end = endSection(s.m, -1)
  const face = fascia(s.m)
  const step = 0.001,
    next = end.z + step
  const rake = [0.46, 0.62, -0.09][s.m]
  function finish(a: V, e: V, after: V, corner: number, t: number): V {
    const length = e[2] - a[2]
    const run = length * (1.36 - 0.36 * corner)
    const lead = (e[1] - a[1]) * (s.m === 1 ? 1.52 : 1.93)
    const sweep = mix(lead * rake, length, corner)
    const h = t * (1 - t),
      k = t * t * (3 - 2 * t)
    const bridge = (i: number, initial: number) =>
      mix(a[i], e[i], k) + h * mix(initial, (e[i] - after[i]) * (run / step), t)
    return [bridge(0, length * 0.244 * corner), bridge(1, lead * (1 - corner)), bridge(2, sweep)]
  }
  const hood: Panel = (u, t) => finish(face(u, 1), end.top(u), s.top(next, u), smooth(0.833, 1, u), t)
  const cheek: Panel = (v, t) =>
    finish(face(1, v), end.side(v), s.side(next, mix(sillHeight, s.sideHeight(next), v)), 1, t)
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
  joinFender = false
): Opening {
  const nx = right - left,
    ny = top - bottom
  const mouth = depth > 0.075 ? 0.007 : 0.003
  const corners = (u: number, v: number, d: number) => {
    const x = left ? 2 * u - 1 : u,
      y = 2 * v - 1
    const bevel = smooth(0, 0.012, d)
    const r = (x * y) ** 6 + 0.48 * bevel + (0.57 * d) / depth
    return outline(u - x * r * (0.25 / nx), v - y * r * (0.29 / ny))
  }
  const opening: Opening = (u, v, d = 0) => {
    const p = face(...corners(u, v, d))
    p[2] += d + mouth
    return p
  }
  const strip = (edge: 0 | 1, vertical: boolean) => {
    const n = vertical ? ny : nx
    const panel: Panel = (t, f) => {
      const [q, h] = vertical ? corners(edge, along(t), 0) : corners(along(t), edge, 0)
      // Keep even partitions along the bumper and splitter for the
      // distant mesh. Bow the shared divider around the brake duct.
      const column = left + nx * (vertical ? edge : t)
      const bow = vertical && bottom === 0 && column === 12 ? 1 - (2 * t - 1) ** 4 : 0
      const p = face(
        mix((column - bow) / topSteps, q, f),
        mix((bottom + ny * (vertical ? t : edge)) / sideSteps, h, f)
      )
      p[2] += mouth * f * f * (5 * f - 4)
      return p
    }
    b.grid(n, 3, panel, paint)
    if (joinFender && vertical && edge) {
      // Start the bumper joint at a sampled row of the lamp surround.
      b.grid(
        3,
        1,
        (u, v) => {
          const p = panel((1 + (v - 0.5) * parting * sideSteps) / n, 1 - u)
          p[0] += Math.sign(p[0]) * seamLift
          p[2] -= 0.0017 * (1 - u)
          return p
        },
        dark
      )
    }
    const wall = (t: number, d: number) => (vertical ? opening(edge, along(t), d) : opening(along(t), edge, d))
    b.grid(n, 1, (u, v) => wall(u, v * 0.012), rim)
    b.grid(n, 1, (u, v) => wall(u, mix(0.012, depth, v)), carbon)
  }
  strip(0, false)
  strip(1, false)
  if (left) strip(0, true)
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
  const web = (u: number, v: number, d: number) =>
    vent(foot + rake * v + width * mix(u, 0.5, d * 0.52), 1.024 * v - 0.012, mix(depth, 0.075, d))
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
      const width = wedge ? 0.361 + 0.068 * v : classic ? 0.579 - 0.059 * v : 0.59 - 0.126 * v ** 2
      const low = wedge ? 0.031 : classic ? 0.044 : 0.064
      const high = wedge ? 0.442 - 0.071 * (1 - u ** 2) : classic ? 0.351 : 0.546 - 0.065 * u ** 4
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
      if (wedge) return [mix(0.46 + 0.102 * v, 0.921 + 0.041 * v, u), mix(0.035 + 0.013 * u, 0.44 + 0.045 * u, v)]
      if (classic) return [mix(0.67 - 0.047 * v, 0.915, u), mix(0.083 + 0.034 * u, 0.313, v)]
      return [mix(0.645 - 0.025 * v, 0.923 + 0.044 * v, u), mix(0.058 + 0.035 * u, 0.425 + 0.127 * u, v)]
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
      const p = face(u, (5 + v) / sideSteps)
      p[2] -= 0.026 * Math.sin(v * Math.PI) * (1 - u ** 12)
      return p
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
    louvre(b, central, 0.34)
    for (const y of [0.14, 0.39, 0.64]) louvre(b, corner, y)
    strut(b, corner, 0.718, 0.084, 0.067, 0.011)
    b.grid(2, 6, (u, v) => corner(0.737 + 0.035 * u + 0.084 * v, 0.212 + 0.705 * v, 0.008), diode)
  }
}

// A polished barrel, recessed cup and convex optical element. On the GT a
// larger warm ring surrounds the inner lamp; the R7 uses small cool lenses.
function projector(b: Batch, [x, y, z]: V, r: number, classic: boolean, windows?: Batch) {
  const n = classic ? 24 : 16
  const point = (u: number, radius: number, depth: number): V => [
    x + r * radius * Math.cos(TAU * u),
    y + r * radius * Math.sin(TAU * u),
    z + depth * r,
  ]
  let radius = 1,
    depth = classic ? 1.21 : 1.68
  const band = (to: number, into: number, s: Surface) => {
    b.grid(n, 1, (u, v) => point(u, mix(radius, to, v), mix(depth, into, v)), s)
    radius = to
    depth = into
  }
  band(1, 0.19, dark)
  band(1.014, 0.076, graphite)
  band(0.94, 0, steel)
  band(0.868, 0.038, dark)
  band(0.73, 0.061, classic ? [0xffedc9, 8, 1.15] : [0x6ca9ef, 8, 0.83])
  band(0.632, 0.156, graphite)
  band(0.443, 0.047, glass)
  band(0.355, 0.012, steel)
  for (let i = 0; i < n; i++)
    b.tri(
      point(i / n, radius, depth),
      point((i + 1) / n, radius, depth),
      point(0, 0, -0.049),
      classic ? [0xfff1d2, 8, 1.32] : [0xc3ebff, 8, 1.66]
    )
  if (classic && windows) {
    const dome = (u: number, v: number) => point(u, 0.94 * v, -0.18 * (1 - v * v))
    windows.grid(n, 2, (u, v) => dome(u, 1 - 0.79 * v), lens)
    for (let i = 0; i < n; i++) windows.tri(dome(i / n, 0.21), dome((i + 1) / n, 0.21), dome(0, 0), lens)
  }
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
    for (const j of [0, 1]) projector(b, grille(0.633 + 0.222 * j, 0.5, 0.035), 0.081 + j * 0.007, true, windows)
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
      [0, 6, 7, sideSteps],
      (u, v) => [u * (0.257 + 0.056 * v), mix(0.719 + 0.046 * u, 0.927 - 0.021 * u, v)],
      0.054,
      mesh
    )
    b.grid(9, 2, (u, v) => upper(u, 0.517 + v * 0.109, 0.023 - 0.01 * v), graphite)
  }
  const lamp = recess(
    b,
    face,
    [6, topSteps, wedge ? 6 : 7, sideSteps],
    (u, v) => {
      if (wedge) return [mix(0.496 - 0.134 * v, 0.889 + 0.085 * v, u), mix(0.589 + 0.129 * u, 0.829 + 0.135 * u, v)]
      return [mix(0.426 - 0.082 * v, 0.847 + 0.126 * v, u), mix(0.606 + 0.131 * u ** 2, 0.874 + 0.078 * u, v)]
    },
    0.059,
    glass,
    graphite,
    true
  )
  // The clear cover shares all four sampled edges with the aperture.
  windows.grid(
    12,
    wedge ? 6 : 5,
    (u, v) => {
      const p = lamp(along(u), along(v))
      p[2] -= 0.008 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v)
      return p
    },
    lens
  )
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
    for (const x of [0.27, 0.576]) projector(b, lamp(x, 0.395, 0.024), 0.0385, false)
    guide(b, lamp, [0.941, 0.892, 0.925, 0.758], [0.04, 0.892, 0.073, 0.758], [0.042, 0.257, 0.076, 0.28])
    for (const i of [0, 1, 2])
      b.grid(2, 2, (u, v) => lamp(0.746 + 0.057 * i + 0.033 * u, 0.342 + 0.317 * v, 0.021), steel)
  }
  b.grid(5, 1, (u, v) => lamp(0.795 + 0.187 * u, 0.123 + 0.202 * v, 0.029), graphite)
  for (let i = 0; i < 5; i++)
    b.grid(1, 1, (u, v) => lamp(0.804 + 0.034 * i + 0.031 * u, 0.168 + 0.12 * v, 0.018), amber)
}

// Continue the bumper joint from the lamps to the rolled lip of the arch.
function fenderJoint(b: Batch, s: Shell, face: Panel, cheek: Panel) {
  const base = [8 / sideSteps, 7 / sideSteps, 5 / sideSteps - parting * 0.5][s.m]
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
  const drop = [0.049, 0.027, 0.006][s.m]
  const sag = [0.082, 0.346, 0.008][s.m]
  const rise = [0, 0.015, 0.025][s.m]
  const shoulder = (t: number, v: number) => {
    const lead = s.m === 1 ? sag + 0.159 * (1 - t) ** 7 : sag
    const low = base - drop * t * (2 - t) - mix(lead, rise, t) * t * (1 - t)
    const p = cheek(low + (v - 0.5) * parting, t)
    p[0] += seamLift
    return p
  }
  b.grid(14, 1, shoulder, dark)
  const angle = [1.23, 1.325, 1.419][s.m]
  const bend = [0.042, 0.053, 0.027][s.m]
  const rim = (t: number, v: number): V => {
    const a = angle + (0.5 - v) * 0.0086 - bend * t
    const r = mix(outer, s.opening, t)
    const z = s.p.frontAxle - r * Math.sin(a)
    const y = crown + r * Math.cos(a)
    const fold = 0.008 * Math.sin(Math.PI * t) - 0.003 * t ** 4
    return s.side(z, y, fold + seamLift)
  }
  b.grid(
    16,
    1,
    (u, v) => {
      const a = shoulder(1, v),
        e = rim(0, v)
      return s.side(mix(a[2], e[2], u), mix(a[1], e[1], u), seamLift)
    },
    dark
  )
  b.grid(4, 1, rim, dark)
}

function bonnet(b: Batch, m: number, hood: Panel, cheek: Panel) {
  // U measures from the main bonnet shut line. Negative V selects the
  // leading, round-cornered section of the same seam in car.frag.
  const seam = profiles[m].shutLine
  b.grid(topSteps, 7, hood, deckPaint, [-seam, -1, 1 - seam, -2])
  b.grid(sideSteps, 7, cheek, paint)
  const base = [0.748, 0.727, 0.592][m]
  const angle = [0.081, 0.143, 0.004][m]
  const height = m === 2 ? 0.069 : 0.045
  const marker = (u: number, v: number, depth: number) => {
    const y = base + angle * u + (v - 0.5) * height * (1 - 0.48 * (2 * u - 1) ** 8)
    const p = cheek(y, 0.184 + 0.687 * u)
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
    b.grid(1, 1, (u, v) => marker(0.057 + 0.15 * i + 0.13 * u, 0.218 + 0.564 * v, 0.0048), amber)
}

function splitter(b: Batch, m: number, face: Panel, cheek: Panel) {
  const reach = m === 1 ? 0.071 : m === 2 ? 0.019 : 0.048
  const floor: V = [0, 0.13, cheek(0, 1)[2]]
  for (const side of [false, true]) {
    const lip = (t: number, outward: number, down: number): V => {
      const [x, y, z] = side ? cheek(0, t) : face(t, 0)
      const corner = side ? 1 : smooth(0.663, 1, t)
      const end = side ? smooth(1, 0, t) : 1
      const wing = 0.025 * corner + 0.031 * corner * end
      return [
        x + Math.sign(x) * wing * outward,
        y - down - end * 0.013 * (1 - corner) * outward,
        z - reach * (1 - 0.391 * corner) * end * outward,
      ]
    }
    const n = side ? 7 : topSteps
    b.grid(n, 1, (u, v) => lip(u, v, 0.005 * v), carbon)
    b.grid(n, 1, (u, v) => lip(u, 1 - v * 0.086, 0.005 + 0.006 * v), graphite)
    b.grid(n, 1, (u, v) => lip(u, 0.914 - v * 0.114, 0.011 + 0.025 * v), carbon)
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
  intakes(b, m, face)
  lighting(b, m, face, windows)
  bonnet(b, m, hood, cheek)
  fenderJoint(b, s, face, cheek)
  splitter(b, m, face, cheek)
  b.mirrorX(start)
  windows.mirrorX(lens)
  if (m !== 1) {
    const [, y, z] = face(0, m === 0 ? 0.819 : 0.723)
    const mount = z + (m === 0 ? 0.009 : 0.026)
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
  const p = fascia(m)([0.65, 0.673, 0.792][m], [0.727, 0.76, 0.738][m])
  p[2] += m === 2 ? 0.011 : -0.016
  return p
}
