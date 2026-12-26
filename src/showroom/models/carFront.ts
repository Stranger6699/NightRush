import { mix, smooth, TAU } from '../../game/math'
import { profiles, sideSteps, topSteps } from '../../graphics/carProfile'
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
import { sub, type Batch, type Surface, type V } from '../../graphics/mesh'
import { amberStrip, bucket, guide, lens, matrixOptic, mount, projector, roundSocket } from './lampOptics'
import { groundProfile } from './clearance'
import { grilleBadge, intakeFrame, radiatorGrille } from './grille'
import { designs, fascia, frontPanels } from './carNose'
import { cap, moulding, returnSteps, stripSegments, type Opening, type Panel } from './frontFittings'
import { splitter } from './splitter'
export { frontPanels, rolledShoulder } from './carNose'

const glass: Surface = [0x0e1623, 2],
  mesh: Surface = [0x35373e, 13],
  polished: Surface = [0xf1f0eb, 5],
  surround: Surface = [0x37383b, 3],
  brushed: Surface = [0x56565a, 3],
  nickel: Surface = [0x464848, 5],
  gunmetal: Surface = [0x60626a, 5]

const along = (t: number) => mix(t, smooth(0, 1, t), 0.45)

// The aperture's coordinates also locate the flare. Keeping the split on
// an even column preserves the join with the bonnet at both detail levels.
type Headlamp = {
  column: number
  outline: (u: number, v: number) => [number, number]
}
const streetLamp: Headlamp = {
  column: 8,
  outline: (u, v) => [
    mix(0.489 - 0.017 * v, 0.857 + 0.112 * v, u),
    mix(0.62 + 0.119 * u ** 2, 0.922 + 0.045 * u, v),
  ],
}
const hyperLamp: Headlamp = {
  column: 6,
  outline: (u, v) => [
    mix(0.448 - 0.107 * v, 0.874 + 0.103 * v, u),
    mix(0.566 + 0.126 * u, 0.916 + 0.069 * u, v) - 0.075 * u * (1 - u),
  ],
}
const rallyLamp: Headlamp = {
  column: 8,
  outline: (u, v) => [
    mix(0.465 - 0.011 * v, 0.964 + 0.005 * v, u),
    mix(0.582 + 0.018 * u ** 4, 0.947 + 0.01 * u ** 5, v),
  ],
}
const touringLamp: Headlamp = {
  column: 10,
  outline: (u, v) => [
    mix(0.612 - 0.035 * v, 0.903 + 0.056 * v, u),
    mix(0.577 + 0.093 * u ** 4 + 0.021 * (1 - u) ** 5, 0.897 + 0.042 * u, v),
  ],
}
const enduranceLamp: Headlamp = {
  column: 10,
  outline: (u, v) => [
    mix(0.568 + 0.075 * v, 0.881 + 0.081 * v, u),
    mix(0.536 + 0.061 * u - 0.067 * u * (1 - u), 0.893 + 0.081 * u + 0.093 * u * (1 - u), v),
  ],
}
const spyderLamp: Headlamp = {
  column: 8,
  outline: (u, v) => [mix(0.47 + 0.118 * v, 0.825 + 0.134 * v, u), mix(0.557 + 0.097 * u, 0.887 + 0.089 * u, v)],
}

const lampCentres = [
  streetLamp.outline(0.353, 0.393),
  hyperLamp.outline(0.533, 0.499),
  [0.792, 0.738],
  rallyLamp.outline(0.442, 0.5),
  touringLamp.outline(0.532, 0.535),
  enduranceLamp.outline(0.382, 0.52),
  [0.747, 0.709],
  spyderLamp.outline(0.486, 0.575),
] as const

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
  { optical = false, flank = false, subdued = false, span = 1, radius = 0.036, woven = false } = {}
): Opening {
  const nx = right - left,
    ny = top - bottom
  const centre = left === 0 && !flank
  const columns = flank ? nx : topSteps
  const mouth = depth > 0.075 ? 0.007 : 0.003
  const frame =
    back === mesh
      ? intakeFrame(
          (u, v) => face(...outline(u, v)),
          centre,
          radius,
          rim === polished ? 'chrome' : rim === carbon ? 'carbon' : 'satin'
        )
      : undefined
  const inset = (u: number, v: number, d: number) => {
    const p = face(u, v)
    if (flank) p[0] -= d
    else p[2] += d
    return p
  }
  const corners = (u: number, v: number, d: number) => {
    if (frame) return outline(...frame.fillet(u, v, d))
    const x = centre ? u : 2 * u - 1,
      y = 2 * v - 1
    const bevel = smooth(0, 0.012, d)
    // Round first, then scale the entire contour down the duct. Applying a
    // fixed pinch to the narrower rear contour folded its corner cells.
    const r = (1 - (1 + Math.abs(x * y) ** 5) ** -0.2) * (optical ? 1.04 : 1)
    const half = centre ? 1 : 0.5
    const rim = (depth > 0.075 ? 0.64 : 0.48) * bevel + (0.57 * Math.max(d, 0)) / depth
    const dx = (half - (0.25 * rim) / nx) * (1 - r * Math.min(0.84, 1.92 / (half * nx)))
    const dy = (0.5 - (0.29 * rim) / ny) * (1 - r * Math.min(0.84, 4.48 / ny))
    return outline(1 - half + x * dx, 0.5 + y * dy)
  }
  const opening: Opening = (u, v, d = 0) =>
    optical ? inset(...corners(u, v, 0), d) : inset(...corners(u, v, d), d + mouth)
  const strip = (edge: 0 | 1, vertical: boolean) => {
    const n = vertical ? ny : nx
    const panel: Panel = (t, f) => {
      const [q, h] = vertical ? corners(edge, along(t), 0) : corners(along(t), edge, 0)
      // Keep even partitions along the bumper and splitter for the
      // distant mesh. Bow the shared divider around the brake duct.
      const column = left + nx * (vertical ? edge : t)
      const bow = !flank && vertical && bottom === 0 && column === 12 ? 1 - (2 * t - 1) ** 4 : 0
      // Keep the painted panel on the base surface. Rolling the full
      // patch inwards would leave four diagonal highlights at its corners.
      return face(mix((column - bow) / columns, q, f), mix((bottom + ny * (vertical ? t : edge)) / sideSteps, h, f))
    }
    b.grid(n, 5, panel, paint)
    if (optical) return
    // The moulding and liner meet the same rolled seat at every station.
    const lip = (t: number, fraction: number, depth: number) => {
      const x = vertical ? edge : along(t),
        y = vertical ? along(t) : edge
      const a = corners(x, y, 0),
        c = corners(x, y, 0.012)
      return inset(mix(a[0], c[0], fraction), mix(a[1], c[1], fraction), depth)
    }
    const wall = (t: number, d: number) => (vertical ? opening(edge, along(t), d) : opening(along(t), edge, d))
    if (frame) frame.edge(b, n, lip)
    else
      b.grid(
        n,
        4,
        (u, v) => lip(u, Math.sin((v * Math.PI) / 2), (mouth + 0.012) * (1 - Math.cos((v * Math.PI) / 2))),
        rim
      )
    if (rim === polished) {
      // The GT and S9 have a second dark metal return behind the chrome.
      b.grid(n, 1, (u, v) => wall(u, mix(0.012, 0.018, v)), surround)
      b.grid(n, 3, (u, v) => wall(u, mix(0.018, 0.029, v)), brushed)
      b.grid(n, 1, (u, v) => wall(u, mix(0.029, depth, v)), carbon)
    } else b.grid(n, 1, (u, v) => wall(u, mix(0.012, depth, v)), carbon)
  }
  strip(0, false)
  strip(1, false)
  if (!centre) strip(0, true)
  strip(1, true)
  if (optical) return opening
  if (back === mesh)
    radiatorGrille(b, (u, v) => opening(u, v, depth), nx, ny, { along, centre, subdued, span, woven })
  else b.grid(nx, ny, (u, v) => opening(along(u), along(v), depth), back)
  return opening
}

function louvre(b: Batch, vent: Opening, row: number) {
  // Seat the blades a millimetre or two into the faceted duct walls.
  const middle = vent(0, row)[0] === 0
  const blade = (u: number, y: number, d: number) =>
    vent(mix(middle ? 0 : -0.006, middle ? 1.003 : 1.006, u), row + y, d)
  b.grid(10, 2, (u, v) => blade(u, 0.046 * v, 0.021 - 0.002 * v - 0.002 * Math.sin(Math.PI * v)), graphite)
  b.grid(10, 1, (u, v) => blade(u, 0.046 + 0.042 * v, 0.019 + 0.039 * v), carbon)
  b.grid(10, 1, (u, v) => blade(u, 0.042 * v, 0.021 + 0.037 * v), dark)
  b.grid(10, 1, (u, v) => blade(u, 0.042 + 0.046 * v, 0.058), dark)
  for (const end of middle ? [1] : [0, 1]) {
    const rear = blade(end, 0.042, 0.058)
    const crown = blade(end, 0.023, 0.018)
    b.tri(rear, blade(end, 0, 0.021), crown, dark)
    b.tri(rear, crown, blade(end, 0.046, 0.019), dark)
    b.tri(rear, blade(end, 0.046, 0.019), blade(end, 0.088, 0.058), dark)
  }
}

// Back the narrow leading edge of each strut with a tapered web through
// the duct. Its depth is especially apparent in the wheel-arch view.
function strut(b: Batch, vent: Opening, foot: number, rake: number, width: number, depth: number) {
  const back = Math.max(0.075, depth + 0.029)
  grilleBar(
    b,
    6,
    (v, h, d) => vent(foot + rake * v + width * (0.5 + 0.5 * h), 1.024 * v - 0.012, mix(depth, back, d)),
    depth > 0.06 ? surround : brushed
  )
}

// The GT's plated strip and its painted surround terminate on these exact
// stations. The adjoining return uses the same subdivisions along the edge.
const impactTrim = (u: number, v: number) => 0.7495 + 0.062 * u ** 8 + 0.127 * (v - 0.5) * (1 - 0.74 * u ** 11)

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
        ? 0.324 + 0.092 * v
        : classic
          ? 0.568 - 0.065 * v
          : 0.459 + 0.059 * v - 0.011 * (2 * v - 1) ** 4
      const low = wedge ? 0.038 : classic ? 0.043 : 0.062
      const high = wedge ? 0.457 - 0.022 * u * u : classic ? 0.368 : 0.552 - 0.038 * u ** 2
      return [u * width, mix(low + 0.018 * u ** 4, high, v)]
    },
    wedge ? 0.121 : 0.114,
    mesh,
    wedge ? carbon : classic ? polished : graphite,
    { subdued: classic, radius: wedge ? 0.019 : classic ? 0.033 : 0.043 }
  )
  const corner = recess(
    b,
    face,
    [last, topSteps, 0, top],
    (u, v) => {
      if (wedge)
        return [mix(0.459 + 0.052 * v, 0.936 + 0.041 * v, u), mix(0.038 + 0.027 * u ** 4, 0.421 + 0.06 * u, v)]
      if (classic) return [mix(0.675 - 0.049 * v, 0.93, u), mix(0.071 + 0.026 * u, 0.329, v)]
      return [
        mix(0.637 + 0.039 * (2 * v - 1) ** 4, 0.932 + 0.041 * v, u),
        mix(0.049 + 0.039 * u ** 4, 0.478 + 0.085 * u, v),
      ]
    },
    wedge ? 0.105 : 0.089,
    mesh,
    carbon,
    { subdued: classic, radius: wedge ? 0.026 : 0.036, woven: wedge }
  )
  if (wedge) {
    // A rising airfoil crosses each duct, with a thin metallic leading
    // edge and a support behind the blade, tied into both side walls.
    grilleBar(
      b,
      16,
      (u, h, d) => corner(1.014 * u - 0.007, 0.237 + 0.419 * u ** 2.7 + 0.038 * h + 0.065 * d, 0.014 + 0.068 * d),
      graphite
    )
    strut(b, corner, 0.419, 0.31, 0.026, 0.045)
    strut(b, central, 0.163, 0.084, 0.032, 0.035)
  } else if (classic) {
    // Rounded body-colour impact bar with a polished upper rubbing strip.
    const bar = (u: number, v: number): V => {
      const p = face(u, (5 + v) / sideSteps)
      p[2] -= 0.021 * Math.sin(v * Math.PI) ** 2 * (1 - u ** 10) ** 2
      return p
    }
    b.grid(topSteps, 8, (u, v) => bar(u, impactTrim(u, 0) * v), paint)
    b.grid(
      topSteps,
      3,
      (u, v) => {
        const p = bar(u, impactTrim(u, v))
        p[2] -= 0.0018 * Math.sin(Math.PI * v) * (1 - u ** 8) ** 2
        return p
      },
      polished
    )
    b.grid(topSteps, 4, (u, v) => bar(u, mix(impactTrim(u, 1), 1, v)), paint)
    for (const y of [0.282, 0.565, 0.822])
      grilleBar(b, 12, (u, h, d) => central(1.005 * u, y + 0.018 * h + 0.035 * d, 0.053 + 0.057 * d), brushed)
    louvre(b, corner, 0.23)
    moulding(
      b,
      (u, v, d = 0) => corner(0.062 + 0.876 * u, 0.471 + v * 0.45, 0.014 + d),
      9,
      3,
      0.076,
      graphite,
      carbon
    )
    moulding(
      b,
      (u, v, d = 0) => corner(0.078 + 0.844 * u, 0.507 + 0.366 * v, 0.012 + d),
      10,
      2,
      0.005,
      [0xae692b, 5]
    )
    amberStrip(b, 9, (i, u, v, d) => corner(0.092 + 0.091 * i + 0.09 * u, 0.537 + 0.305 * v, 0.008 + d))
  } else {
    grilleBar(b, 14, (u, h, d) => central(u * 1.004, 0.421 + 0.024 * h + 0.029 * d, 0.033 + 0.063 * d), brushed)
    strut(b, central, 0.673, 0.038, 0.029, 0.04)
    for (const y of [0.183, 0.444, 0.705]) louvre(b, corner, y)
    // The vertical DRL has a backing rib, a rolled metal edge and a
    // separate raised diffuser. All three follow the outer lip of the duct.
    strut(b, corner, 0.752, 0.072, 0.095, 0.012)
    const strip: Opening = (u, v, d = 0) =>
      corner(0.806 + 0.057 * v + (u - 0.5) * (0.064 - 0.021 * (2 * v - 1) ** 6), 0.123 + 0.734 * v, 0.008 + d)
    guide(b, (u, v, d = 0) => strip(0.083 + 0.834 * u, v, d * 0.443 - 0.004), [0, 0, 1, 0], [0, 1, 1, 1])
  }
}

// Sweep a rounded nose, two tapering webs and a thin trailing edge. The
// same section works for a horizontal rail and a vertical grille vane.
// The path maps span, half-height (-1..1) and chord (0..1) to the duct.
function grilleBar(b: Batch, n: number, path: (u: number, h: number, d: number) => V, finish: Surface = graphite) {
  const roll = 0.091
  const nose = (t: number, u: number) => path(u, -Math.cos(Math.PI * t), roll * (1 - Math.sin(Math.PI * t)))
  const web = (u: number, sign: number, t: number) => path(u, sign * (1 - 0.41 * t), mix(roll, 1, t))
  const spans = stripSegments(b, n, (u, v) => web(u, -1, v), carbon)
  b.grid(n, 1, (u, v) => web(u, 1, v), carbon)
  b.grid(n, 1, (u, v) => web(u, 2 * v - 1, 1), dark)
  const start = b.indexCount
  b.grid(4, n, nose, finish)
  const steps = (b.indexCount - start) / (spans * 6)
  for (const end of [0, 1]) {
    if (!end && path(0, 0, 0)[0] === 0) continue
    const back = web(end, -1, 1)
    for (let i = 0; i < steps; i++) b.tri(back, nose(i / steps, end), nose((i + 1) / steps, end), graphite)
    b.tri(back, nose(1, end), web(end, 1, 1), graphite)
  }
}

function lighting(b: Batch, m: number, face: Panel, windows: Batch) {
  if (m === 2) {
    const grille = recess(
      b,
      face,
      [0, topSteps, 6, sideSteps],
      (u, v) => [u * (0.937 + 0.023 * v), mix(0.533 + 0.01 * u ** 6, 0.955, v)],
      0.103,
      mesh,
      polished,
      // Stop just inside the two solid headlight carriers.
      { subdued: true, span: 0.536, radius: 0.052 }
    )
    // The dark beam behind the lamps receives the ends of all three
    // recessed bars. A slim bevel returns from the beam to the grille.
    for (const y of [0.189, 0.465, 0.741]) {
      grilleBar(b, 12, (u, h, d) => grille(u * 0.506, y + 0.025 * h + 0.027 * d, 0.032 + 0.066 * d), nickel)
    }
    for (const x of [0.174, 0.36]) strut(b, grille, x, 0, 0.009, 0.072)
    const screen: Opening = (u, v, d = 0) => {
      const p = grille(u, v)
      p[2] += d
      return p
    }
    moulding(
      b,
      (u, v, d = 0) => screen(0.496 + 0.016 * u, 1.01 * v - 0.005, 0.028 + u * 0.012 + d),
      2,
      6,
      0.07,
      surround
    )
    for (const j of [0, 1]) {
      const a = j ? 0.742 : 0.51,
        c = j ? 1 : 0.742
      const radius = j ? 0.084 : 0.083
      const seat = mount(screen, j ? 0.858 : 0.629, 0.493, 0.021)
      roundSocket(b, (u, v) => screen(mix(a, c, u), v, 0.051), seat, radius)
      projector(b, seat, radius, windows)
    }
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
    moulding(b, (u, v, d = 0) => crest(u, v, 0.004 - d), 3, 5, 0.006, steel)
    moulding(b, (u, v, d = 0) => crest(u * 0.921, 0.062 + 0.856 * v, 0.006 - d), 3, 5, 0.003, dark)
    moulding(
      b,
      (u, v, d = 0) => crest(0.18 + 0.416 * v + 0.203 * u, 0.193 + 0.581 * v, 0.008 - d),
      1,
      4,
      0.003,
      steel
    )
  } else {
    const upper = recess(
      b,
      face,
      [0, streetLamp.column, 7, sideSteps],
      (u, v) => [u * (0.329 + 0.079 * v), mix(0.649 - 0.022 * u ** 2, 0.939 - 0.048 * u ** 2, v)],
      0.099,
      mesh,
      graphite,
      { radius: 0.023 }
    )
    // The nameplate screws to the middle of a recessed beam. A rolled
    // bright leading edge tapers back to the black webs on both sides.
    grilleBar(b, 12, (u, h, d) => upper(u * 1.005, 0.484 + 0.047 * h + 0.026 * d, 0.018 + 0.069 * d), nickel)
    strut(b, upper, 0.847, 0.042, 0.022, 0.057)
  }
  const lamp = coveredLamp(b, windows, face, wedge ? hyperLamp : streetLamp, wedge ? 6 : 7)
  if (wedge) {
    // The long edges meet at a mitre on the inner return. Six discrete
    // rectangular cups sit on one recessed carrier between the guides.
    guide(
      b,
      lamp,
      [0.957, 0.108, 0.89, 0.206],
      [0.028, 0.086, 0.063, 0.222],
      [0.026, 0.919, 0.066, 0.786],
      [0.97, 0.915, 0.903, 0.79]
    )
    moulding(b, (u, v, d = 0) => lamp(0.081 + 0.871 * u, 0.228 + 0.546 * v, 0.039 + d), 14, 3, 0.026, [0x20232d, 3])
    for (let i = 0; i < 6; i++) {
      const x = 0.112 + 0.14 * i
      matrixOptic(b, (u, v, d) => lamp(x + 0.106 * u, 0.338 + 0.322 * v, d))
    }
  } else {
    for (const x of [0.219, 0.51]) projector(b, mount(lamp, x, 0.408, 0.027), 0.039)
    guide(
      b,
      lamp,
      [0.955, 0.902, 0.896, 0.799],
      [0.592, 0.923, 0.56, 0.799],
      [0.034, 0.916, 0.076, 0.77],
      [0.043, 0.633, 0.071, 0.676]
    )
    for (let i = 0; i < 3; i++)
      moulding(
        b,
        (u, v, d = 0) => lamp(0.736 + 0.056 * i + 0.022 * u + 0.03 * v, 0.359 + 0.306 * v, 0.028 + d),
        2,
        2,
        0.036,
        gunmetal
      )
    moulding(b, (u, v, d = 0) => lamp(0.761 + 0.213 * u, 0.113 + 0.215 * v, 0.026 + d), 6, 2, 0.038, graphite)
    amberStrip(b, 5, (i, u, v, d) => lamp(0.789 + 0.034 * i + 0.029 * u, 0.173 + 0.097 * v, 0.022 + d))
  }
}

function coveredLamp(b: Batch, windows: Batch, face: Panel, { column, outline }: Headlamp, bottom = 6) {
  const lamp = recess(b, face, [column, topSteps, bottom, sideSteps], outline, 0.063, glass, graphite, {
    optical: true,
  })
  bucket(b, windows, lamp, topSteps - column, sideSteps - bottom, along)
  return lamp
}

function rally(b: Batch, windows: Batch, face: Panel) {
  const cooler = recess(
    b,
    face,
    [0, 12, 0, 6],
    (u, v) => [u * (0.593 - 0.022 * v), mix(0.034 + 0.018 * u ** 6, 0.492 - 0.027 * u ** 8, v)],
    0.111,
    mesh,
    graphite,
    { subdued: true, radius: 0.052 }
  )
  for (let i = 0; i < 4; i++) louvre(b, cooler, 0.149 + 0.207 * i)
  strut(b, cooler, 0.342, 0, 0.028, 0.014)
  const duct = recess(
    b,
    face,
    [12, topSteps, 0, 6],
    (u, v) => [mix(0.651 + 0.007 * v, 0.951, u), mix(0.043 + 0.019 * u, 0.474 - 0.012 * u, v)],
    0.108,
    mesh,
    carbon,
    { subdued: true }
  )
  const pod = mount(duct, 0.481, 0.491, 0.012)
  const cowl = (u: number, v: number) => {
    const p = duct(u, v)
    p[2] += 0.053
    return p
  }
  roundSocket(b, cowl, pod, 0.09)
  projector(b, pod, 0.09, windows, 'fog')
  const grille = recess(
    b,
    face,
    [0, rallyLamp.column, 6, sideSteps],
    (u, v) => [u * (0.411 + 0.016 * v), mix(0.629 + 0.009 * u ** 4, 0.946 - 0.009 * u ** 6, v)],
    0.093,
    mesh,
    carbon,
    { subdued: true, radius: 0.043 }
  )
  grilleBar(b, 10, (u, h, d) => grille(u * 1.004, 0.501 + 0.056 * h + 0.024 * d, 0.013 + 0.074 * d), nickel)
  const lamp = coveredLamp(b, windows, face, rallyLamp)
  // Interrupted rectangular running light and three square optical cells.
  guide(
    b,
    lamp,
    [0.047, 0.648, 0.104, 0.648],
    [0.047, 0.911, 0.104, 0.788],
    [0.831, 0.911, 0.772, 0.788],
    [0.831, 0.089, 0.772, 0.209],
    [0.047, 0.089, 0.104, 0.209],
    [0.047, 0.352, 0.104, 0.352]
  )
  moulding(b, (u, v, d = 0) => lamp(0.103 + 0.671 * u, 0.26 + v * 0.48, 0.043 + d), 12, 4, 0.023, [0x1a1d24, 3])
  moulding(b, (u, v, d = 0) => lamp(0.841 + 0.124 * u, 0.113 + 0.774 * v, 0.033 + d), 3, 5, 0.032, graphite)
  for (let i = 0; i < 3; i++) {
    const x = 0.159 + 0.193 * i
    matrixOptic(b, (u, v, d) => lamp(x + 0.17 * u, 0.335 + 0.33 * v, d), 8)
    amberStrip(b, 1, (_, u, v, d) => lamp(0.853 + 0.106 * u, 0.186 + 0.23 * i + 0.165 * v, 0.018 + d), 0.02)
  }
}

// A single, offset tow eye is bolted through the lower grille to the beam.
function recoveryEye(b: Batch, face: Panel) {
  const [x, y, z] = face(0.425, 0.284)
  const red: Surface = [0xff3223, 5, 1.36]
  b.tube([x, y, z + 0.088], [x, y, z - 0.02], 0.022, graphite, 8)
  b.tube([x, y, z - 0.02], [x, y, z - 0.042], 0.016, red, 8)
  b.tube([x, y, z - 0.042], [x, y, z - 0.047], 0.007, steel, 6)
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
    (u, v) => [u * (0.476 + 0.059 * v), mix(0.049 + 0.016 * u ** 6, 0.389 + 0.009 * u ** 4, v)],
    0.123,
    mesh,
    carbon
  )
  for (const y of [0.303, 0.657])
    grilleBar(b, 12, (u, h, d) => lower(u * 1.003, y + 0.023 * h + 0.034 * d, 0.032 + d * 0.071), brushed)
  const duct = recess(
    b,
    face,
    [10, topSteps, 0, 6],
    (u, v) => [mix(0.604 + 0.054 * v, 0.952 - 0.008 * v, u), mix(0.054 + 0.021 * u, 0.441 - 0.012 * u, v)],
    0.109,
    mesh,
    graphite
  )
  for (const x of [0.129, 0.362, 0.601]) strut(b, duct, x, 0.126, 0.026, 0.037)
  moulding(b, (u, v, d = 0) => duct(u, 0.764 + 0.183 * v, 0.011 + d), 10, 2, 0.042, carbon)
  amberStrip(b, 7, (i, u, v, d) => duct(0.073 + 0.124 * i + 0.121 * u, 0.814 + 0.08 * v, 0.007 + d))
  const grille = recess(
    b,
    face,
    [0, touringLamp.column, 6, sideSteps],
    (u, v) => [u * (0.488 + 0.056 * v), mix(0.528 + 0.041 * u ** 4, 0.962 - 0.047 * u ** 6, v)],
    0.136,
    mesh,
    polished,
    { subdued: true, radius: 0.055 }
  )
  // Horizontal ties hold the vertical blades clear of the screen.
  for (const y of [0.263, 0.709])
    grilleBar(b, 12, (u, h, d) => grille(u * 1.003, y + 0.017 * h, 0.106 + 0.024 * d), surround)
  // Eight vanes on each side reach from the chrome sill to the brow.
  // Give each a broad polished nose and a deep dark web, easing the
  // sweep outwards at the top while keeping the badge mount clear.
  for (let i = 0; i < 8; i++) {
    const x = 0.059 + 0.124 * i
    grilleBar(
      b,
      9,
      (v, h, d) =>
        grille(
          x * (1 + 0.016 * (v - 0.5)) + h * (0.016 + 0.002 * v),
          1.018 * v - 0.009,
          0.032 - 0.009 * v + 0.088 * d
        ),
      [0xbfc0c1, 5]
    )
  }
  const lamp = coveredLamp(b, windows, face, touringLamp)
  // Three raked light blades rise off a common sill under the S9's brow.
  guide(b, lamp, [0.049, 0.099, 0.093, 0.219], [0.599, 0.094, 0.574, 0.225], [0.932, 0.118, 0.865, 0.233])
  for (let i = 0; i < 3; i++) {
    const x = 0.118 + 0.253 * i
    const rise = 0.473 + 0.061 * i
    moulding(
      b,
      (u, v, d = 0) => lamp(x - 0.026 + 0.16 * v + u * (0.173 - 0.031 * v), 0.229 + v * (rise + 0.067), 0.034 + d),
      4,
      6,
      0.031,
      [0x262835, 3]
    )
    guide(
      b,
      lamp,
      [x, 0.237, x + 0.132, 0.237],
      [x + 0.079, 0.239 + 0.51 * rise, x + 0.194, 0.239 + 0.51 * rise],
      [x + 0.159, 0.24 + rise, x + 0.247, 0.219 + rise]
    )
  }
}

function endurance(b: Batch, windows: Batch, face: Panel) {
  const lower = recess(
    b,
    face,
    [0, 8, 0, 6],
    (u, v) => [u * (0.428 - 0.113 * v), mix(0.029 + 0.009 * u ** 4, 0.409 - 0.018 * u ** 2, v)],
    0.132,
    mesh,
    carbon,
    { radius: 0.043 }
  )
  strut(b, lower, 0.456, 0.077, 0.038, 0.028)
  const duct = recess(
    b,
    face,
    [8, topSteps, 0, 6],
    (u, v) => [mix(0.457 + 0.051 * v, 0.942 + 0.029 * v, u), mix(0.033 + 0.035 * u ** 6, 0.422 + 0.065 * u, v)],
    0.109,
    mesh,
    carbon,
    { radius: 0.029, woven: true }
  )
  // The curved corner blade bears on two thin fences and turns into
  // the sidewall. Its outer edge rises with the duct, clear of the lamp.
  strut(b, duct, 0.224, 0.167, 0.032, 0.047)
  strut(b, duct, 0.712, 0.029, 0.03, 0.047)
  grilleBar(
    b,
    18,
    (u, h, d) =>
      duct(1.014 * u - 0.007, 0.204 + 0.362 * u ** 1.9 + 0.048 * h + 0.055 * d, 0.017 - 0.006 * u + 0.079 * d),
    graphite
  )
  b.grid(enduranceLamp.column, 6, (u, v) => face((u * enduranceLamp.column) / topSteps, 0.5 + 0.5 * v), paint)
  // A pair of swept metal chevrons follow the point of the nose.
  for (const height of [0.634, 0.743]) {
    moulding(
      b,
      (u, v, d = 0) => {
        const p = face(u * (0.092 + 0.013 * v), height + 0.104 * u + (0.061 - 0.039 * u) * v)
        p[2] += d - 0.006
        return p
      },
      6,
      1,
      0.008,
      polished
    )
  }
  const lamp = coveredLamp(b, windows, face, enduranceLamp)
  // The light guide wraps around both rows in one continuous loop.
  // The upper row is offset towards the fender tip of the teardrop.
  const tip: [number, number, number, number] = [0.046, 0.066, 0.089, 0.149]
  guide(
    b,
    lamp,
    tip,
    [0.054, 0.609, 0.101, 0.58],
    [0.094, 0.811, 0.137, 0.779],
    [0.18, 0.908, 0.203, 0.835],
    [0.347, 0.938, 0.354, 0.855],
    [0.905, 0.937, 0.871, 0.859],
    [0.953, 0.861, 0.907, 0.83],
    [0.951, 0.211, 0.906, 0.239],
    [0.865, 0.081, 0.822, 0.15],
    tip
  )
  for (const row of [0, 1])
    for (const col of [0, 1]) {
      const x = 0.296 + 0.374 * col + 0.031 * row
      const y = 0.323 + 0.328 * row + 0.007 * col
      matrixOptic(b, (u, v, d) => lamp(x + 0.301 * (u - 0.5), y + 0.239 * (v - 0.5) - 0.105 * (u - 0.5), d), 4)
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
      u * (0.413 + 0.093 * v + 0.014 * v * (1 - v) - 0.016 * (2 * v - 1) ** 6),
      mix(0.057 + 0.036 * u ** 7, 0.588 - 0.042 * u ** 2, v),
    ],
    0.105,
    mesh,
    graphite,
    { subdued: true, radius: 0.061 }
  )
  for (const y of [0.217, 0.473, 0.729])
    grilleBar(b, 14, (u, h, d) => grille(1.005 * u, y + 0.021 * h + 0.032 * d, 0.024 + 0.068 * d), brushed)
  for (const x of [0.314, 0.66]) strut(b, grille, x, 0.005, 0.018, 0.064)
  const fog = recess(
    b,
    face,
    [10, topSteps, 0, 4],
    (u, v) => [
      mix(0.604 + 0.029 * v, 0.898 + 0.023 * v, 0.5 + (u - 0.5) * (1 - 0.125 * (2 * v - 1) ** 4)),
      0.068 + 0.042 * u + 0.161 * v,
    ],
    0.082,
    mesh,
    graphite,
    { subdued: true }
  )
  moulding(b, (u, v, d = 0) => fog(u, 0.307 + 0.379 * v, 0.022 + d), 8, 2, 0.062, graphite)
  amberStrip(b, 7, (i, u, v, d) => fog(0.063 + i * 0.126 + u * 0.115, 0.371 + 0.268 * v, 0.018 + d))

  // The fender sweeps back and up at the same time. Solve the rim on
  // the painted surface from a circle in front elevation, sharing each
  // station with the four surrounding patches and the rolled bezel.
  const [cx, cy] = lampCentres[6]
  const centre = face(cx, cy)
  const radius = 0.126
  const stations = new Map<number, [number, number]>()
  const socket = (a: number): [number, number] => {
    const saved = stations.get(a)
    if (saved) return saved
    const x = Math.cos(a),
      y = Math.sin(a)
    let u = cx + 0.154 * x - 0.025 * y
    let v = cy + 0.241 * y - 0.037 * x
    const delta = 0.0001
    for (let i = 0; i < 3; i++) {
      const p = face(u, v)
      const du = sub(face(u + delta, v), p)
      const dv = sub(face(u, v + delta), p)
      const ex = centre[0] + radius * x - p[0],
        ey = centre[1] + radius * y - p[1]
      const step = delta / (du[0] * dv[1] - du[1] * dv[0])
      u += step * (ex * dv[1] - ey * dv[0])
      v += step * (ey * du[0] - ex * du[1])
    }
    stations.set(a, [u, v])
    return [u, v]
  }
  // Carry the mean tilt across the lens and fade the rim's non-planar
  // part quadratically to avoid a pointed reflection over the projector.
  const slopeX = 0.5 * (face(...socket(0))[2] - face(...socket(Math.PI))[2])
  const slopeY = 0.5 * (face(...socket(TAU * 0.25))[2] - face(...socket(TAU * 0.75))[2])
  const arc = (u: number, r: number, lift: number): V => {
    const edge = face(...socket(u * TAU))
    const tilt = slopeX * Math.cos(TAU * u) + slopeY * Math.sin(TAU * u)
    return [
      mix(centre[0], edge[0], r),
      mix(centre[1], edge[1], r),
      centre[2] + r * mix(tilt, edge[2] - centre[2], r) - lift,
    ]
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
      const a = ((i + u - 0.5) * TAU) / 4
      const [edge, top] = socket(a)
      const q = mix(mix(c0, c1, u) / topSteps, edge, v)
      const h = mix(mix(h0, h1, u) / sideSteps, top, v)
      return face(q, h)
    }
    b.grid(8, 8, patch, paint)
  }
  const ring = (r0: number, r1: number, d0: number, d1: number, finish: Surface) =>
    stripSegments(b, 32, (u, v) => arc(u, mix(r0, r1, v), mix(d0, d1, v)), finish)
  // Seat the halo flush with the curved nose and recess the projector
  // into the black bowl, leaving a thin, rolled stainless bezel.
  ring(1, 0.985, 0, -0.0008, dark)
  ring(0.985, 0.969, -0.0008, 0.004, graphite)
  ring(0.969, 0.951, 0.004, 0.007, steel)
  ring(0.951, 0.923, 0.007, 0.009, polished)
  ring(0.923, 0.907, 0.009, 0.008, graphite)
  ring(0.907, 0.893, 0.008, -0.002, glass)
  ring(0.893, 0.858, -0.002, -0.005, [0x282c33, 3])
  ring(0.858, 0.839, -0.005, -0.002, [0x9cadbe, 8, 0.55])
  ring(0.839, 0.814, -0.002, 0.001, [0xdcebf3, 8, 0.78])
  ring(0.814, 0.767, 0.001, 0.002, [0xf0f6ff, 8, 0.85])
  ring(0.767, 0.721, 0.002, 0.001, [0xfff7ea, 8, 0.83])
  ring(0.721, 0.703, 0.001, -0.001, [0xb6cadb, 8, 0.69])
  ring(0.703, 0.689, -0.001, -0.004, gunmetal)
  ring(0.689, 0.669, -0.004, -0.011, [0x1a212c, 3])
  ring(0.669, 0.61, -0.011, -0.021, glass)
  ring(0.61, 0.576, -0.021, -0.024, graphite)
  ring(0.576, 0.537, -0.024, -0.022, [0x1e2028, 3])
  ring(0.537, 0.486, -0.022, -0.016, graphite)
  ring(0.486, 0.467, -0.016, -0.014, steel)
  ring(0.467, 0.461, -0.014, -0.016, polished)
  ring(0.461, 0.429, -0.016, -0.023, graphite)
  const steps = ring(0.429, 0.201, -0.023, -0.063, dark)
  cap(b, steps, u => arc(u, 0.201, -0.063), arc(0, 0, -0.065), dark)
  projector(b, { centre: arc(0, 0, -0.013), dx: slopeX / radius, dy: slopeY / radius }, 0.05, undefined, 'roadster')
  const dome = (u: number, r: number) => arc(u, 0.907 * r, 0.008 + 0.008 * (1 - r * r) ** 2)
  windows.grid(32, 6, (u, v) => dome(u, 1 - 0.974 * v), lens)
  cap(windows, steps, u => dome(u, 0.026), dome(0, 0), lens)
}

function spyder(b: Batch, windows: Batch, face: Panel) {
  const central = recess(
    b,
    face,
    [0, 6, 0, 6],
    (u, v) => [u * (0.296 - 0.103 * v), mix(0.027 + 0.021 * u, 0.39 - 0.013 * u, v)],
    0.118,
    mesh,
    carbon,
    { radius: 0.026 }
  )
  for (const x of [0.246, 0.683]) strut(b, central, x, -0.068, 0.063, 0.021)
  const duct = recess(
    b,
    face,
    [6, topSteps, 0, 6],
    (u, v) => [mix(0.344 + 0.098 * v, 0.928 + 0.041 * v, u), mix(0.031 + 0.064 * u ** 4, 0.406 + 0.076 * u, v)],
    0.122,
    mesh,
    carbon,
    { radius: 0.024, woven: true }
  )
  // Two nearly parallel airfoils divide each brake opening. Both run
  // into the duct walls and keep their own trailing edge at the corner.
  for (const row of [-1, 1])
    grilleBar(
      b,
      18,
      (u, h, d) =>
        duct(
          -0.006 + u * 1.012,
          0.503 - 0.056 * u + row * (0.187 - 0.029 * u) + 0.039 * h + 0.044 * d,
          0.014 + 0.079 * d
        ),
      graphite
    )
  strut(b, duct, 0.378, -0.232, 0.033, 0.083)
  strut(b, duct, 0.742, -0.109, 0.031, 0.083)
  b.grid(spyderLamp.column, 6, (u, v) => face((u * spyderLamp.column) / topSteps, 0.5 + 0.5 * v), paint)
  // Small two-colour crest at the point of the nose.
  for (let j = 0; j < 2; j++)
    moulding(
      b,
      (u, v, d = 0) => {
        const p = face(u * (0.045 + 0.016 * v), 0.626 + 0.103 * j + 0.091 * u + (0.074 - 0.029 * u) * v)
        p[2] += d - 0.004
        return p
      },
      6,
      2,
      0.006,
      j ? steel : [0xe22116, 5]
    )
  const lamp = coveredLamp(b, windows, face, spyderLamp)
  guide(
    b,
    lamp,
    [0.965, 0.92, 0.887, 0.813],
    [0.359, 0.927, 0.384, 0.786],
    [0.129, 0.842, 0.191, 0.728],
    [0.051, 0.123, 0.127, 0.231],
    [0.691, 0.094, 0.63, 0.175],
    [0.794, 0.119, 0.723, 0.185]
  )
  // Four slim blades rake back towards the wing. Offset each blade on
  // its own tapered carrier so the tips follow the upper light guide.
  for (let i = 0; i < 4; i++) {
    const x = 0.163 + i * 0.149,
      y = 0.276 + i * 0.031
    const path: Opening = (u, v, d = 0) =>
      lamp(x + (0.091 - 0.012 * i) * v + (0.136 - 0.043 * v) * u, y + (0.401 - 0.026 * i) * v + 0.017 * u, d)
    moulding(b, (u, v, d = 0) => path(u, v, 0.027 + d), 2, 4, 0.039, graphite)
    guide(b, path, [0.077, 0.037, 0.696, 0.051], [0.296, 0.911, 0.854, 0.974])
  }
  amberStrip(
    b,
    3,
    (i, u, v, d) => lamp(0.852 + 0.075 * u + 0.012 * i, 0.199 + 0.171 * i + 0.119 * v, 0.019 + d),
    0.045
  )
}

// Locate the tooling line on the actual lamp surround, bumper return
// and wheel lip. The cut is made on the finished mesh by stampJoints.
function fenderJoint(s: Shell, face: Panel, cheek: Panel) {
  const [straight, roll] = designs[s.m].joint
  const angle = designs[s.m].arch
  const { section } = groundProfile(s)
  const height = ([, y, z]: V) => section(z, y).height
  const path: V[] = []
  const lamps = [streetLamp, hyperLamp, null, rallyLamp, touringLamp, enduranceLamp, null, spyderLamp]
  const lamp = lamps[s.m]
  const [x, h] = lamp
    ? lamp.outline(0.984, along(1 / (s.m === 0 ? 5 : 6)))
    : s.m === 2
      ? [1, (5 - 0.041) / sideSteps]
      : [0.899, 0.638]
  const start = face(x, h),
    wheel = s.side(s.p.frontAxle - outer * Math.sin(angle), crown + outer * Math.cos(angle))
  const top = height(start),
    bottom = height(wheel)
  const origin = start[0] + start[2]
  const length = wheel[0] + wheel[2] - origin
  // All three panels share one height function across the plan diagonal.
  // Rolling into the arch in world space avoids a reverse bend where
  // the curved lamp cheek meets the side pressing.
  const onLine = (at: (v: number) => V) => {
    let lo = 0,
      hi = 1
    for (let i = 0; i < 21; i++) {
      const v = (lo + hi) / 2,
        p = at(v)
      const t = Math.max(0, (p[0] + p[2] - origin) / length)
      const y = mix(top, bottom, mix(1 - Math.max(0, 1 - t) ** roll, t, straight))
      if (height(p) < y) lo = v
      else hi = v
    }
    return at((lo + hi) / 2)
  }
  if (s.m === 2) {
    // The chrome beam continues across the whole width of the GT.
    for (let i = 0; i < topSteps * 2; i++) path.push(face(i / (topSteps * 2), h))
  } else {
    for (let i = 0; i < 12; i++) path.push(onLine(v => face(mix(x, 1, i / 12), v)))
  }
  for (let i = 0; i < returnSteps * 2; i++) path.push(onLine(v => cheek(v, i / (returnSteps * 2))))
  for (let i = 0; i < 16; i++) {
    const z = mix(s.start, wheel[2], i / 16)
    path.push(onLine(v => s.side(z, v)))
  }
  path.push(wheel)
  // End on the inner lip of the wheel opening. The RS has a bolted
  // extension which already covers the outer end of the joint.
  if (s.m !== 3)
    path.push(
      onLine(v => {
        const a = Math.PI * (1 - v)
        return s.side(s.p.frontAxle - s.opening * Math.sin(a), crown + s.opening * Math.cos(a))
      })
    )
  return path
}

// An air curtain discharges ahead of the wheel. Replace the lower half
// of the cheek with a real opening. Keep all the fore/aft stations and
// the six vertical intervals on the split so both detail levels fit.
function airCurtain(b: Batch, m: number, cheek: Panel) {
  const street = m === 0
  const outlet = recess(
    b,
    (u, v) => cheek(v, u),
    [0, returnSteps, 0, 6],
    (u, v) => {
      const left = street ? 0.378 + 0.104 * v : 0.302 + 0.247 * v
      const right = street ? 0.646 + 0.071 * v : 0.704 + 0.175 * v
      const top = street ? 0.462 - 0.019 * u : 0.439 + 0.02 * u
      return [mix(left, right, u), mix(0.193 + 0.047 * u, top, v)]
    },
    street ? 0.034 : 0.023,
    [0x272f37, 20],
    carbon,
    { flank: true }
  )
  if (street) {
    for (const row of [0.21, 0.469, 0.728]) {
      moulding(
        b,
        (u, v, d = 0) => outlet(u, row + 0.061 * v + d, 0.004 - 0.003 * Math.sin(Math.PI * v) + d),
        5,
        2,
        0.03,
        gunmetal,
        carbon
      )
    }
  } else {
    // A narrow vane tips into the airstream clear of the arched surround.
    moulding(
      b,
      (u, v, d = 0) => outlet(0.443 + u * 0.085 + (0.113 * d) / 0.018, v, 0.005 + d),
      1,
      6,
      0.018,
      graphite,
      carbon
    )
  }
}

function bonnet(b: Batch, m: number, hood: Panel, cheek: Panel) {
  // Cut across the crown between the lamp corners. Measure along the
  // actual surface so the gap keeps its gauge even on a steep nose.
  const seam = profiles[m].shutLine
  const corner = [0.448, 0.326, 0.608, 0.524, 0.562, 0.431, 0.558, 0.441][m]
  const lip = [0.138, 0.125, 0.215, 0.167, 0.144, 0.176, 0.078, 0.164][m]
  const radius = m === 6 ? 0.055 : m === 0 || m === 5 ? 0.036 : 0.018
  b.grid(topSteps, returnSteps, hood, deckPaint, (p, u, v) => {
    const cut = lip + radius * Math.min(1, u / corner) ** 2
    const edge = hood(u, cut)
    const t = (1 - v) / (1 - cut)
    const side = mix(seam, corner, t * (0.76 + 0.24 * t))
    const across = Math.sign(cut - v) * Math.hypot(edge[1] - p[1], edge[2] - p[2])
    return [u - side, across - 1]
  })
  if (m === 0 || m === 1) {
    b.grid(sideSteps / 2, returnSteps, (u, v) => cheek(0.5 + 0.5 * u, v), paint)
    airCurtain(b, m, cheek)
  } else if (m === 2) {
    b.grid(5, returnSteps, (u, t) => cheek((5 * u) / sideSteps, t), paint)
    const low = impactTrim(1, 0),
      high = impactTrim(1, 1)
    for (const [rows, lo, hi] of [
      [8, 0, low],
      [3, low, high],
      [4, high, 1],
    ])
      b.grid(
        rows,
        returnSteps,
        (u, t) => {
          const v = mix(lo, hi, u)
          const p = cheek((5 + v) / sideSteps, t)
          if (t > 0.8) {
            // Extra bumper samples lie on the shell's final half-row chords.
            const a = v < 0.5 ? 5 : 5.5
            const x = mix(cheek(a / sideSteps, 1)[0], cheek((a + 0.5) / sideSteps, 1)[0], 2 * (5 + v - a))
            p[0] += (x - cheek((5 + v) / sideSteps, 1)[0]) * smooth(0.8, 1, t)
          }
          return p
        },
        paint
      )
    b.grid(6, returnSteps, (u, t) => cheek(0.5 + 0.5 * u, t), paint)
  } else b.grid(sideSteps, returnSteps, cheek, paint)
  const [base, angle] = designs[m].marker
  const height = m === 2 ? 0.059 : 0.036
  // The amber side repeater has a rubber base and a bowed, ribbed lens.
  // The ribs and the edge seal both use the same cheek surface.
  const marker = (u: number, v: number, depth: number) => {
    const y = base + angle * u + (v - 0.5) * height * (1 - 0.48 * (2 * u - 1) ** 8)
    const p = cheek(y, 0.242 + 0.606 * u)
    const curve = (1 - (2 * u - 1) ** 6) * (1 - (2 * v - 1) ** 2)
    p[0] += Math.sign(p[0]) * (depth + 0.0012 * curve)
    return p
  }
  moulding(b, (u, v, d = 0) => marker(u, v, 0.0016 - d), 10, 3, 0.005, graphite, dark)
  moulding(
    b,
    (u, v, d = 0) => marker(0.029 + 0.942 * u, 0.077 + 0.846 * v, 0.0023 - d),
    10,
    3,
    0.0016,
    [0xb94d0c, 6, 0.78],
    [0x6b3c1b, 5]
  )
  for (let i = 0; i < 6; i++)
    moulding(
      b,
      (u, v, d = 0) => {
        const rib = 0.0012 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI)
        const x = 0.125 + 0.15 * i + 0.137 * (u - 0.5) * (1 - 0.216 * (2 * v - 1) ** 4)
        return marker(x, 0.172 + 0.656 * v, 0.0028 + rib - d)
      },
      3,
      3,
      0.002,
      [0xff8e18, 6, 1.09],
      [0xa8480d, 6, 0.79]
    )
}

export function front(b: Batch, windows: Batch, s: Shell) {
  const { m } = s
  const start = b.count,
    lens = windows.count
  const { face, hood, cheek } = frontPanels(s)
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
  splitter(b, m, face, cheek)
  b.mirrorX(start)
  windows.mirrorX(lens)
  if (m === 3) recoveryEye(b, face)
  const { badge } = designs[m]
  if (badge) {
    const [, y, z] = face(0, badge[0])
    grilleBadge(b, y, z + badge[1])
  }
  return fenderJoint(s, face, cheek)
}

// Lamp flares sit just ahead of the clear cover, including the GT's
// recessed circular lenses. EffectsSystem retains each model's anchor.
export function headlight(m: number): V {
  const [u, v] = lampCentres[m]
  const p = fascia(m)(u, v)
  p[2] += m === 2 ? 0.011 : m === 6 ? -0.05 : -0.016
  return p
}
