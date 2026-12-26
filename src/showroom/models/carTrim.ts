import { isRoadster } from '../../game/catalog'
import { mix, smooth, TAU } from '../../game/math'
import { mirrorMount, sillHeight } from '../../graphics/carProfile'
import {
  alloy,
  carbon,
  crown,
  darkMetal,
  ductColumns,
  ductRows,
  gap,
  mirror,
  outer,
  paint,
  rubber,
  type Shell,
} from './carShell'
import { add, cross, mul, sub, unit, type Batch, type Surface, type V } from '../../graphics/mesh'

import { radiatorGrille } from './grille'
const inletCarbon: Surface = [0x30333b, 4]
const brushed: Surface = [0x707782, 5]
const lens: Surface = [0x677687, 29]

const between = (a: V, b: V, t: number): V => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

// Sweep a cross-section with independent finishes on each side. End caps
// share all of the profile's vertices, even at the short machined bevels.
function sweep(b: Batch, steps: number, at: (u: number, i: number) => V, finishes: Surface[], cap: Surface) {
  const n = finishes.length
  for (let i = 0; i < n; i++) b.grid(steps, 1, (u, v) => between(at(u, i), at(u, (i + 1) % n), v), finishes[i])
  for (const u of [0, 1]) {
    const edge = finishes.map((_, i) => at(u, i))
    const center: V = [0, 0, 0]
    for (const p of edge) for (let i = 0; i < 3; i++) center[i] += p[i] / n
    for (let i = 0; i < n; i++) b.tri(edge[i], edge[(i + 1) % n], center, cap)
  }
}

// Top of the vertical face, rear rise, extra span below the doors and
// slope of the return to the pressing. The three mid-engine cars use the
// track as their datum so the skirt bridges the narrower door waist.
const sills = [
  [0.168, 0.019, 0.049, 0.29],
  [0.179, 0.056, 0, 0.267],
  [0.168, 0.01, 0.037, 0.44],
  [0.179, 0.014, 0.041, 0.43],
  [0.182, 0.024, 0.054, 0.386],
  [0.195, 0.046, 0, 0.257],
  [0.165, 0.025, 0.035, 0.47],
  [0.195, 0.053, 0, 0.254],
]

export function rockers(b: Batch, s: Shell) {
  const { p, m, start, finish, side, wheelFoot } = s
  const { rearAxle: r, frontAxle: f } = p
  const bottom = p.trackHalf - p.tireHalfWidth - 0.069
  const wedge = !!s.intake
  const classic = m === 2 || m === 6
  const [base, rake, width, slope] = sills[m]
  const z0 = f + wheelFoot,
    z1 = r - wheelFoot
  const step = wedge ? 0.122 : 0.134
  const skirt = (u: number, z: number) => {
    const rise = smooth(wedge ? 0.561 : 0.646, wedge ? 0.943 : 0.975, u)
    const accent = base + rake * rise
    // Hold the inclination of the shoulder while the side panel flares
    // at the wheels. The root of the skirt keys into the actual shell.
    const reach = wedge
      ? p.trackHalf +
        p.tireHalfWidth +
        0.006 +
        0.014 * rise -
        0.008 * Math.sin(Math.PI * u) -
        side(z, accent + 0.027)[0]
      : (m === 6 ? 0.041 : 0.033) + width * Math.sin(Math.PI * u) ** 2 - 0.007 * (2 * u - 1) ** 20
    const high = accent + 0.008 + slope * (reach - 0.007)
    const root = side(z, high)[0]
    const toe = step + 0.011 + (m === 6 ? 0.028 * smooth(0.705, 0.955, u) : 0)
    return { u, root, foot: side(z, sillHeight)[0] - 0.012, face: root + reach, toe, accent, high }
  }

  // Keep the two short returns on the original bumper section.
  const shoe = (a: number, end: number) =>
    sweep(
      b,
      8,
      (u, i) => {
        const z = mix(a, end, u)
        const edge = side(z, sillHeight)[0]
        const face = edge + 0.025
        if (i === 0) return [edge, sillHeight, z]
        if (i === 1) return [face, 0.14, z]
        if (i === 2) return [face - 0.00215, 0.134, z]
        if (i === 3) return [face - 0.005, 0.109, z]
        if (i === 4) return [bottom, 0.126, z]
        return [bottom, 0.152, z]
      },
      [carbon, darkMetal, carbon, carbon, carbon, rubber],
      rubber
    )
  shoe(start, f - wheelFoot)
  shoe(r + wheelFoot, finish)

  // One closed section from the inboard floor all the way up to the
  // door pressing. Split each end cap at the narrow ledge above the shoe
  // so no triangles cross the return or cover the same patch twice.
  const skin = classic ? paint : carbon
  const ledge = step + 0.007
  type Sill = ReturnType<typeof skirt>
  const cap = (u: number, a: V, end: V, floor: boolean) => {
    const z = mix(z0, z1, u)
    const { root, accent } = skirt(u, z)
    const pivot: V = floor ? [mix(bottom, root, 0.55), 0.123, z] : [root - 0.003, mix(ledge, accent, 0.54), z]
    if (u === 0) b.tri(end, a, pivot, carbon)
    else b.tri(a, end, pivot, carbon)
  }
  const strip = (
    rows: number,
    surface: Surface,
    section: (p: Sill, v: number) => [number, number],
    floor = false
  ) => {
    const station = (u: number, v: number): V => {
      const z = mix(z0, z1, u)
      const [x, y] = section(skirt(u, z), v)
      return [x, y, z]
    }
    b.grid(32, rows, (u, v) => station(1 - u, v), surface)
    for (const u of [0, 1])
      for (let i = 0; i < rows; i++) cap(u, station(u, i / rows), station(u, (i + 1) / rows), floor)
  }
  const fold = (point: (p: Sill, i: number) => [number, number], faces: Surface[], floor = false) =>
    faces.forEach((surface, i) =>
      strip(
        1,
        surface,
        (p, v) => {
          const a = point(p, i),
            end = point(p, i + 1)
          return [mix(a[0], end[0], v), mix(a[1], end[1], v)]
        },
        floor
      )
    )
  const edge = m === 0 || m === 3 ? alloy : wedge ? brushed : darkMetal
  fold(
    ({ foot, face }, i) => {
      const outer = face + (wedge ? 0.012 : 0.005)
      if (i === 0) return [foot, ledge]
      if (i === 1) return [bottom, 0.152]
      if (i === 2) return [bottom, 0.121]
      if (i === 3) return [outer - 0.005, 0.104]
      if (i === 4) return [outer - 0.00215, step]
      if (i === 5) return [outer, step + 0.006]
      return [face - 0.003, ledge]
    },
    [rubber, carbon, carbon, carbon, edge, carbon],
    true
  )
  for (const u of [0, 1]) {
    const z = mix(z0, z1, u)
    const { foot, face } = skirt(u, z)
    const inside: V = [foot, ledge, z],
      outside: V = [face - 0.003, ledge, z]
    cap(u, inside, outside, false)
    cap(u, outside, inside, true)
  }
  strip(1, m === 6 ? carbon : darkMetal, ({ face, toe }, v) => [face - 0.003 * (1 - v), mix(ledge, toe, v)])

  if (wedge || m === 3 || m === 4) {
    // Form a rising blade out of the rocker itself. The return broadens
    // under the intake, then dies into the section at the wheel house.
    const fin = ({ u, face, toe, accent }: Sill, i: number): [number, number] => {
      const lead = smooth(0, m === 7 ? 0.118 : 0.091, u)
      const trail = smooth(wedge ? 0.858 : 0.91, 1, u)
      const taper = lead * (1 - trail)
      const turn = smooth(m === 5 ? 0.424 : m === 7 ? 0.517 : 0.59, m === 7 ? 0.883 : 0.933, u)
      const out = taper * (wedge ? 0.017 + 0.021 * turn : m === 4 ? 0.016 : 0.009)
      const h = accent - 0.004 - toe
      const height = m === 7 ? 0.69 : m === 5 ? 0.51 : 0.435
      const heel = wedge ? 0.09 + 0.57 * turn : 0.105
      const crest = wedge ? mix(height, m === 5 ? 0.834 : 0.924, turn) : m === 4 ? 0.595 + 0.142 * turn : 0.51
      const heightAtEnd = (crest - heel) * h
      const y = toe + heel * h + (wedge ? trail * 0.63 * heightAtEnd : 0)
      const span = heightAtEnd * (0.37 + 0.63 * taper)
      if (i === 0) return [face, toe]
      if (i === 1) return [face - 0.003 * taper, y]
      if (i === 2) return [face + 0.81 * out, y + 0.15 * span]
      if (i === 3) return [face + out, y + 0.266 * span]
      if (i === 4) return [face + 0.94 * out, y + 0.737 * span]
      if (i === 5) return [face + 0.76 * out, y + 0.87 * span]
      if (i === 6) return [face - 0.002 * taper, y + span]
      return [face, accent - 0.004]
    }
    const bright: Surface = [0xd9d8d6, 5]
    const edge = m === 5 ? darkMetal : m === 3 ? alloy : bright
    const face = m === 7 ? alloy : m === 5 || m === 1 ? inletCarbon : darkMetal
    const faces = [
      inletCarbon,
      rubber,
      m === 7 ? brushed : darkMetal,
      face,
      edge,
      m === 7 ? bright : brushed,
      carbon,
    ]
    fold(fin, faces)
  } else {
    strip(3, skin, ({ face, toe, accent }, v) => [
      face - (accent - toe) * 0.185 * v * (1 - v),
      mix(toe, accent - 0.004, v),
    ])
  }

  const rolled = m === 0 ? alloy : m === 3 || m === 5 || m === 1 ? darkMetal : skin
  strip(3, rolled, ({ face, accent }, v) => {
    const a = v * Math.PI * 0.5
    return [face - 0.007 * (1 - Math.cos(a)), accent - 0.004 + 0.012 * Math.sin(a)]
  })
  // A narrow inboard lip runs against the lower edge of the intake.
  // Keep the raised outer shelf in carbon below the VX and LM doors.
  const shelf = (a: number, end: number, material: Surface) =>
    strip(1, material, ({ face, root, accent, high }, v) => [
      mix(face - 0.007, root + 0.004, mix(a, end, v)),
      mix(accent + 0.008, high - slope * 0.004, mix(a, end, v)),
    ])
  if (m === 1 || m === 5) {
    shelf(0, 0.795, inletCarbon)
    shelf(0.795, 1, m === 5 ? paint : alloy)
  } else shelf(0, 1, m === 0 ? paint : skin)
  strip(1, rubber, ({ root, high }, v) => [root + 0.004 - 0.008 * v, mix(high - slope * 0.004, high + 0.001, v)])
  strip(1, rubber, ({ root, high }, v) => [root - 0.004 - 0.014 * v, high + 0.001 - 0.004 * v])
  strip(1, rubber, ({ root, foot, high }, v) => [mix(root - 0.018, foot, v), mix(high - 0.003, ledge, v)])
}

// Join an end of a lathed fitting to its centre without coincident
// vertices or zero-area triangles. Match the doubled display subdivision.
function closeRing(b: Batch, n: number, ring: (u: number) => V, center: V, material: Surface) {
  for (let i = 0; i < n * 2; i++) b.tri(ring(i / (2 * n)), ring((i + 1) / (2 * n)), center, material)
}

export function handleCenter(s: Shell) {
  const z = s.latch - (s.intake ? 0.193 : 0.174)
  const y = Math.min([0.754, 0.68, 0.801, 0.831, 0.807, 0.698, 0.685, 0.641][s.m], s.sideHeight(z) - 0.043)
  return { z, y }
}
function door(b: Batch, s: Shell) {
  const { m, side } = s
  const wedge = !!s.intake
  const classic = m === 2 || m === 6
  const { z, y } = handleCenter(s)
  const w = [0.107, 0.091, 0.101, 0.113, 0.097, 0.086, 0.101, 0.084][m]
  const h = wedge ? 0.02 : classic ? 0.03 : m === 3 ? 0.028 : 0.024
  // A flanged carrier fitted against the compound curvature of the door.
  // The actuator and the gasket are separate solids, with a reveal between.
  const pocket = (u: number, r: number, x: number) => {
    const c = Math.cos(TAU * u),
      a = Math.sin(TAU * u)
    return side(
      z + w * r * c * (1 + 0.404 * a * a),
      y + 0.007 * r * c + h * r * a * (1 + 0.42 * c * c) * (wedge ? 1 + 0.15 * c : 1),
      x
    )
  }
  const band = (r: number, r1: number, x: number, x1: number, material: Surface) => {
    b.grid(20, 1, (u, v) => pocket(u, mix(r, r1, v), mix(x, x1, v)), material)
  }
  band(1, 1, -0.005, 0.001, rubber)
  band(1, 0.938, 0.001, 0.0048, classic ? darkMetal : paint)
  band(0.938, 0.865, 0.0048, 0.0024, wedge ? rubber : darkMetal)
  const center = (r: number, x: number, material: Surface) => {
    b.grid(20, 4, (u, v) => pocket(u, mix(r, 0.067, v), x), material)
    closeRing(b, 20, u => pocket(u, 0.067, x), side(z, y, x), material)
  }
  center(1, -0.005, rubber)
  center(0.865, 0.0024, wedge ? gap : m === 2 || m === 4 ? darkMetal : paint)
  if (wedge) {
    // Flush paddles have a radiused perimeter and a bowed outer face.
    // The tail of the paddle is the push end of the lever.
    const finish: Surface = m === 5 ? [0x181a20, 2] : carbon
    center(0.766, 0.0006, rubber)
    band(0.766, 0.798, 0.0006, 0.005, rubber)
    b.grid(
      20,
      3,
      (u, v) => {
        const a = v * Math.PI * 0.5
        return pocket(u, 0.798 - 0.058 * (1 - Math.cos(a)), 0.005 + 0.0025 * Math.sin(a))
      },
      m === 1 ? brushed : darkMetal
    )
    const face = (u: number, r: number) => pocket(u, r, 0.0075 + 0.003 * (1 - (r / 0.74) ** 2))
    b.grid(20, 4, (u, v) => face(u, mix(0.74, 0.065, v)), finish)
    closeRing(b, 20, u => face(u, 0.065), face(0, 0), finish)
    const button = side(z + w * 0.551, y + 0.004, 0.008)
    b.tube(button, add(button, [0.0024, 0, 0]), 0.0073, rubber, 12, 0.0064)
    b.tube(add(button, [0.002, 0, 0]), add(button, [0.0034, 0, 0]), 0.0049, darkMetal, 12)
    return
  }

  // The ends of a raised pull turn into the carrier. Vary its cross
  // section from rolled chrome to a flatter, painted grip with a dark
  // underside. Keep the open centre clear of the door and its gasket.
  const span = classic ? 0.078 : m === 3 ? 0.076 : 0.068
  const grip = (u: number, v: number) => {
    const t = Math.PI * (v - 0.5)
    const arc = Math.sin(t),
      a = Math.cos(t)
    const c = Math.cos(TAU * u),
      sn = Math.sin(TAU * u)
    const normal = classic ? 0.009 * sn : 0.01 * sn * (1 + 0.26 * c * c)
    const dz = (span + normal) * arc
    const lift = -0.006 + ((classic ? 0.047 : 0.045) * (1 + 0.37 * arc ** 2) + normal) * a
    const dy = classic ? 0.011 * c : 0.012 * c * (1 + 0.24 * sn * sn) * (1 + 0.19 * arc * arc)
    return side(z + dz, y + 0.006 * arc + dy, lift)
  }
  const face = classic || m === 4 ? alloy : paint
  b.grid(6, 16, (u, v) => grip(0.5 * u, v), face)
  b.grid(6, 16, (u, v) => grip(0.5 + 0.5 * u, v), classic ? alloy : darkMetal)
  for (const v of [0, 1]) closeRing(b, 12, u => grip(u, v), between(grip(0, v), grip(0.5, v), 0.5), darkMetal)
  if (classic) {
    const seat = side(z + 0.128, y + 0.003, -0.006),
      p = side(z + 0.128, y + 0.003, 0.008)
    b.tube(seat, p, 0.013, alloy, 16, 0.011, false)
    closeRing(
      b,
      8,
      u => [seat[0], seat[1] + 0.013 * Math.cos(TAU * u), seat[2] + 0.013 * Math.sin(TAU * u)],
      seat,
      darkMetal
    )
    b.ring(p, 0.011, 0.0085, darkMetal, 16, 'x')
    const lock: V = [p[0] + 0.001, p[1], p[2]]
    b.tube(p, lock, 0.0085, alloy, 16, 0.008, false)
    closeRing(
      b,
      8,
      u => [lock[0], lock[1] + 0.008 * Math.cos(TAU * u), lock[2] + 0.008 * Math.sin(TAU * u)],
      lock,
      alloy
    )
    b.box(lock[0] + 0.0003, lock[1], lock[2], 0.001, 0.012, 0.0025, gap)
  } else if (m === 0 || m === 3) {
    const seat = side(z + span + 0.02, y + 0.006, 0.001)
    b.tube(seat, add(seat, [0.007, 0, 0]), 0.009, darkMetal, 16, 0.007)
    b.tube(add(seat, [0.006, 0, 0]), add(seat, [0.009, 0, 0]), 0.0055, alloy, 16)
  }
}

// Replaceable arch extensions follow the same centre and radius as the
// pressed flange. Keep the flexible guards behind the tyres at full lock.
function rallyArches(b: Batch, s: Shell) {
  for (const axle of [s.p.frontAxle, s.p.rearAxle]) {
    const arch = (t: number, radius: number, lift: number) => {
      const a = 1.514 * (2 * t - 1)
      return s.side(axle + radius * Math.sin(a), crown + radius * Math.cos(a), lift)
    }
    const lip = s.opening - 0.0007
    // A folded rubber edge transitions into the painted arch extension.
    // Continue the same section down to the sill on either end.
    const bands: [number, number, Surface][] = [
      [lip, -0.007, rubber],
      [lip, 0.017, rubber],
      [outer, 0.027, rubber],
      [outer + 0.004, 0.029, paint],
      [outer + 0.028, 0.023, paint],
      [outer + 0.044, 0.008, paint],
      [outer + 0.047, -0.007, rubber],
      [lip, -0.007, rubber],
    ]
    for (let i = 1; i < bands.length; i++) {
      const [r0, h0] = bands[i - 1],
        [r1, h1, material] = bands[i]
      const section = (t: number, v: number) => arch(t, mix(r0, r1, v), mix(h0, h1, v))
      b.grid(40, 2, section, material)
      for (const d of [-1, 1]) {
        const leg = (u: number, v: number) => {
          const p = section(0.5 + 0.5 * d, u)
          return s.side(p[2] + d * 0.033 * v ** 1.57, mix(p[1], sillHeight, v), mix(h0, h1, u) * (1 - 0.37 * v * v))
        }
        b.grid(2, 8, leg, material)
        const end = s.side(axle + d * ((outer + 0.009) * Math.sin(1.514) + 0.033), sillHeight, 0.002)
        b.tri(leg(0, 1), leg(0.5, 1), end, rubber)
        b.tri(leg(0.5, 1), leg(1, 1), end, rubber)
      }
    }
    for (let i = 0; i < 7; i++) {
      const a = arch((i + 1) / 8, outer + 0.016, 0.016)
      b.tube(a, [a[0] + 0.013, a[1], a[2]], 0.007, rubber, 12, 0.006)
      b.tube([a[0] + 0.012, a[1], a[2]], [a[0] + 0.015, a[1], a[2]], 0.0038, darkMetal, 6)
    }
    // Moulded flap with a rounded lower corner, folded return and
    // actual thickness so its silhouette survives the side projection.
    const flap = (u: number, v: number, depth = 0): V => [
      s.p.trackHalf + (u - 0.431) * 0.313 + 0.009 * v,
      0.267 - v * (0.235 - 0.014 * (2 * u - 1) ** 8),
      axle + s.wheelFoot - 0.013 + 0.031 * v + 0.038 * v * v + 0.013 * u * u + depth,
    ]
    for (const depth of [0, 0.017]) b.grid(12, 8, (u, v) => flap(u, v, depth), rubber)
    for (const edge of [0, 1]) {
      b.grid(12, 1, (u, v) => flap(u, edge, 0.017 * v), rubber)
      b.grid(8, 1, (u, v) => flap(edge, u, 0.017 * v), rubber)
    }
    for (const row of [0.34, 0.88]) {
      const rib = [
        [0, 0.015],
        [0, 0.0175],
        [0.014, 0.02],
        [0.045, 0.02],
        [0.059, 0.0175],
        [0.059, 0.015],
      ]
      sweep(
        b,
        12,
        (u, i) => flap(0.025 + 0.95 * u, row + rib[i][0], rib[i][1]),
        rib.map(() => darkMetal),
        darkMetal
      )
    }
    for (const u of [0.1, 0.5, 0.9]) b.tube(flap(u, 0.37, 0.018), flap(u, 0.37, 0.024), 0.006, alloy, 6)
  }
}

// Each splitter is an extrusion with a rounded leading edge, a thin
// trail buried in the core and closed ends captured by the duct walls.
function vane(
  b: Batch,
  along: number,
  point: (t: number, width: number, depth: number) => V,
  face: Surface,
  flank: Surface = carbon
) {
  const section = [
    [-0.62, 0],
    [-1, 0.84],
    [-0.97, 0.94],
    [-0.78, 0.989],
    [-0.55, 1],
    [0.55, 1],
    [0.78, 0.989],
    [0.97, 0.94],
    [1, 0.84],
    [0.62, 0],
  ]
  const at = (u: number, i: number) => point(u, section[i][0], section[i][1])
  sweep(b, along, at, [flank, flank, flank, face, face, face, flank, flank, flank, flank], flank)
}

// A removable airfoil. The rounded nose, two tapering skins and blunt
// trailing edge share a section. The end faces seat in the duct walls,
// leaving the screen clear of the trailing edge.
function airfoil(
  b: Batch,
  steps: number,
  point: (t: number, width: number, depth: number) => V,
  leading: Surface,
  skin: Surface = inletCarbon
) {
  const nose = (t: number, u: number) => {
    const a = Math.PI * (u - 0.5)
    return point(t, Math.sin(a), 0.82 + 0.18 * Math.cos(a))
  }
  const flank = (t: number, sign: number, u: number) => point(t, sign * (1 - 0.78 * u * u), 0.82 * (1 - u))
  b.grid(steps, 5, nose, leading)
  for (const sign of [-1, 1]) b.grid(steps, 3, (t, u) => flank(t, sign, u), skin)
  b.grid(steps, 1, (t, u) => point(t, 0.22 * (2 * u - 1), 0), darkMetal)
  for (const end of [0, 1]) {
    const center = point(end, 0, 0.56)
    for (let i = 0; i < 10; i++) b.tri(nose(end, i / 10), nose(end, (i + 1) / 10), center, skin)
    for (const sign of [-1, 1])
      for (let i = 0; i < 3; i++) b.tri(flank(end, sign, i / 3), flank(end, sign, (i + 1) / 3), center, skin)
    b.tri(flank(end, -1, 1), flank(end, 1, 1), center, skin)
  }
}

// The lip starts exactly on the cut in the body. Use physical distances
// for the rolled pressing and bezel, then taper the four walls into the
// grille seat. The LM has a broad ramp at the front of its intake.
function duct(b: Batch, s: Shell, opening: NonNullable<Shell['intake']>, depth: number, front: boolean) {
  const gt = s.m === 2
  const width = opening(1, 0.5)[0] - opening(0, 0.5)[0]
  const height = opening(0.5, 1)[1] - opening(0.5, 0)[1]
  const [midZ, midY] = opening(0.5, 0.5)
  const lip = gt ? 0.004 : front ? 0.01 : 0.014
  const land = gt ? 0.003 : front ? 0.006 : 0.012
  const ramp = front ? 0 : s.m === 5 ? 0.119 : s.m === 7 ? 0.044 : 0.032
  const station = (u: number, v: number, x: number, offset = 0, behind = 0): V => {
    // Offset the rounded perimeter itself. Resampling a smaller rectangle
    // through the rounding function pinches the lip at its tight corners.
    const [z, y] = opening(u, v)
    const dz = (midZ - z) / width,
      dy = (midY - y) / height
    const shift = width * ramp * behind * (0.5 + dz) * (0.94 + 0.4 * dy)
    return s.side(z + 2 * dz * offset + shift, y + 2 * dy * offset, x)
  }
  for (const edge of [0, 1]) {
    for (const vertical of [true, false]) {
      const n = vertical ? ductRows(s.m) : ductColumns
      const wall = (t: number, scale: number, x: number, behind = 0) =>
        station(vertical ? edge : t, vertical ? t : edge, x, lip * scale + land * behind, behind)
      b.grid(
        n,
        3,
        (u, v) => {
          const a = v * Math.PI * 0.5
          return wall(u, 0.29 * Math.sin(a), -0.003 * (1 - Math.cos(a)))
        },
        paint
      )
      if (gt) b.grid(n, 2, (u, v) => wall(u, mix(0.29, 1, v), mix(-0.003, -0.008, v)), alloy)
      else {
        // A narrow gasket separates the body paint from the turned edge.
        b.grid(n, 1, (u, v) => wall(u, 0.29 + 0.14 * v, mix(-0.003, 0.001, v)), rubber)
        b.grid(
          n,
          4,
          (u, v) => {
            const a = Math.PI * v
            return wall(u, 0.715 - 0.285 * Math.cos(a), 0.001 + 0.0035 * Math.sin(a))
          },
          s.m === 1 ? brushed : darkMetal
        )
        b.grid(n, 1, (u, v) => wall(u, 1, mix(0.001, -0.008, v)), inletCarbon)
      }
      b.grid(n, 4, (u, v) => wall(u, 1, mix(-0.008, -depth + 0.007, v), 0.86 * v * (1.32 - 0.32 * v)), inletCarbon)
      b.grid(n, 2, (u, v) => wall(u, 1, mix(-depth + 0.007, -depth, v), 0.86 + 0.14 * v), rubber)
    }
  }
  const receiver = (u: number, v: number) => {
    const camber = front ? 0 : 0.01 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v)
    return station(u, v, -depth - camber, lip + land, 1)
  }
  if (gt) b.grid(ductColumns, ductRows(s.m), receiver, gap)
  else
    radiatorGrille(b, receiver, ductColumns, ductRows(s.m), {
      along: t => t,
      centre: false,
      side: true,
      subdued: !front,
    })
  return station
}

function sideIntake(b: Batch, s: Shell, opening: NonNullable<Shell['intake']>) {
  const lm = s.m === 5
  const deep = lm ? 0.1 : s.m === 7 ? 0.092 : 0.096
  const inlet = duct(b, s, opening, deep, false)
  if (s.m === 7) {
    // Two horizontal wings. Rake the blade itself through the opening so
    // the underside is visible from a low rear angle.
    for (const upper of [false, true]) {
      airfoil(
        b,
        18,
        (u, w, d) => {
          const arc = Math.sin(Math.PI * u)
          const row = (upper ? 0.778 : 0.371) - (upper ? 0.167 : 0.105) * u + 0.079 * (1 - d)
          const height = row + (upper ? 0.047 : 0.021) * (1.33 - 0.33 * arc) * w
          const nose = -0.011 + (upper ? 0.049 : 0.022) * arc - 0.003 * w
          return inlet(u, height, mix(-0.066, nose, d))
        },
        upper ? brushed : inletCarbon
      )
    }
  } else {
    // The VX uses one inclined rib. On LM the leading wall is open,
    // with a single, much broader carbon deflector close to the rear.
    airfoil(
      b,
      16,
      (v, w, d) => {
        const arc = Math.sin(Math.PI * v)
        const mid = lm ? 0.795 + 0.096 * v - 0.043 * arc : 0.507 + 0.206 * v - 0.012 * arc
        const width = lm ? 0.091 + 0.005 * v : 0.034 - 0.011 * arc + 0.006 * v
        const nose = -0.014 + (lm ? 0.06 : 0.045) * arc
        const rake = (lm ? 0.031 : 0.063) * (1 - d)
        return inlet(mid + width * w + rake, v, mix(lm ? -0.078 : -0.058, nose, d))
      },
      lm ? [0x383c45, 4] : brushed
    )
  }
}

function fenderExtractor(b: Batch, s: Shell, opening: NonNullable<Shell['extractor']>) {
  const gt = s.m === 2,
    s9 = s.m === 4
  const depth = gt ? 0.044 : s9 ? 0.061 : 0.049
  const vent = duct(b, s, opening, depth, true)
  if (gt) {
    // Two pressed bridges divide the deep, slanted opening into three
    // individual ports with body-coloured crowns and machined edges.
    for (const mid of [0.315, 0.685]) {
      vane(b, 12, (v, w, d) => vent(mid + 0.069 * w, v, mix(-depth - 0.002, -0.0006, d)), paint, darkMetal)
    }
  } else {
    for (let i = 0; i < 3; i++) {
      airfoil(
        b,
        14,
        (u, w, d) => {
          const row = s9 ? 0.214 + i * 0.286 : 0.264 + i * 0.227
          const arc = Math.sin(Math.PI * u)
          const y = row + (s9 ? 0.031 : 0.027) * (1.34 - 0.34 * arc) * w - (1 - d) * (s9 ? 0.087 : 0.074)
          const nose = -0.008 + (s9 ? 0.016 : 0.008) * arc
          return vent(u, y, mix(-depth + 0.012, nose, d))
        },
        s9 ? alloy : darkMetal
      )
    }
  }
}

function fenderVents(b: Batch, s: Shell) {
  if (s.m === 3) return rallyArches(b, s)
  if (s.intake) return sideIntake(b, s, s.intake)
  if (s.extractor) return fenderExtractor(b, s, s.extractor)
  // The SP carries an enamel roundel instead of an extractor.
  const disc = (u: number, r: number, x: number) =>
    s.side(-0.727 + 0.053 * r * Math.cos(u * TAU), 0.617 + 0.053 * r * Math.sin(u * TAU), x)
  b.grid(20, 1, (u, v) => disc(u, 1, -0.006 + 0.011 * v), rubber)
  closeRing(b, 20, u => disc(u, 1, -0.006), disc(0, 0, -0.006), rubber)
  b.grid(20, 3, (u, v) => disc(u, 1 - 0.134 * v, 0.005 + 0.004 * Math.sin(0.5 * Math.PI * v)), alloy)
  b.grid(20, 3, (u, v) => disc(u, 0.866 - 0.81 * v, 0.009 + 0.003 * v * (2 - v)), [0x253d52, 2])
  for (let i = 0; i < 40; i++)
    b.tri(disc(i / 40, 0.056, 0.012), disc((i + 1) / 40, 0.056, 0.012), disc(0, 0, 0.012), [0x253d52, 2])
  for (const d of [-1, 1]) {
    vane(
      b,
      6,
      (u, w, t) => s.side(-0.727 + d * 0.014 + 0.005 * w - 0.019 * (u - 0.5), 0.597 + 0.04 * u, 0.009 + 0.006 * t),
      alloy,
      darkMetal
    )
  }
}

function filler(b: Batch, s: Shell) {
  const { m, p, side } = s
  const sign = m === 2 ? -1 : 1
  const z = p.rearAxle + (m === 2 ? 0.34 : m === 3 ? 0.403 : 0.377)
  const y = Math.min([0.746, 0.739, 0.76, 0.771, 0.771, 0.743, 0.707, 0.729][m], s.sideHeight(z) - 0.096)
  const radius = m === 2 ? 0.081 : 0.069
  const center = side(z, y)
  const cover = (u: number, r: number, h: number) =>
    mirror(sign, side(z + r * Math.cos(TAU * u), y + r * Math.sin(TAU * u), h))
  if (m !== 2) {
    // A flush painted lid seats in a thin rubber gasket. The smaller
    // roadster lid also clears the rolled edge of the rear wheel arch.
    b.grid(24, 1, (u, v) => cover(u, radius, -0.005 + 0.006 * v), rubber)
    closeRing(b, 24, u => cover(u, radius, -0.005), cover(0, 0, -0.005), rubber)
    b.grid(24, 1, (u, v) => cover(u, radius - 0.0038 * v, 0.001 + 0.0008 * v), gap)
    b.grid(
      24,
      2,
      (u, v) => cover(u, radius - 0.0038 - 0.003 * v, 0.0018 + 0.0014 * Math.sin((v * Math.PI) / 2)),
      paint
    )
    b.grid(24, 4, (u, v) => cover(u, mix(radius - 0.0068, 0.004, v), 0.0032), paint)
    closeRing(b, 24, u => cover(u, 0.004, 0.0032), cover(0, 0, 0.0032), paint)
    return
  }

  // The GT filler is a rigid machined circle, mounted on a tapered seat.
  // Fit the seat to the panel but keep every metal ring in the same plane.
  const along = unit(sub(side(z + 0.012, y), side(z - 0.012, y)))
  const normal = unit(cross(sub(side(z, y + 0.012), side(z, y - 0.012)), along))
  const up = cross(along, normal)
  const disc = (u: number, r: number, h: number) => {
    const radial = add(mul(along, r * Math.cos(u * TAU)), mul(up, r * Math.sin(u * TAU)))
    return mirror(sign, add(center, add(radial, mul(normal, h))))
  }
  const base = (u: number) => {
    const [, py, pz] = disc(u, radius, 0)
    return mirror(sign, side(pz, py, -0.005))
  }
  let lift = 0.004
  for (let i = 0; i < 48; i++) {
    const [x, py, pz] = disc(i / 48, radius, 0)
    lift = Math.max(lift, side(pz, py)[0] - Math.abs(x) + 0.002)
  }
  b.grid(24, 1, (u, v) => between(base(u), disc(u, radius, lift), v), rubber)
  closeRing(b, 24, base, cover(0, 0, -0.005), rubber)
  const profile: [number, number, Surface][] = [
    [radius, 0, gap],
    [0.077, 0.0015, gap],
    [0.073, 0.006, alloy],
    [0.063, 0.006, alloy],
    [0.059, 0.003, darkMetal],
    [0.055, 0.002, rubber],
    [0.051, 0.005, darkMetal],
    [0.047, 0.007, alloy],
    [0.039, 0.007, alloy],
    [0.035, 0.006, darkMetal],
  ]
  for (let i = 1; i < profile.length; i++) {
    const [r0, h0] = profile[i - 1],
      [r1, h1, material] = profile[i]
    b.grid(24, 1, (u, v) => disc(u, mix(r0, r1, v), lift + mix(h0, h1, v)), material)
  }
  closeRing(b, 24, u => disc(u, 0.035, lift + 0.006), disc(0, 0, lift + 0.006), alloy)
  for (let i = 0; i < 6; i++) {
    const p = disc(i / 6, 0.068, lift + 0.005)
    b.tube(p, disc(i / 6, 0.068, lift + 0.007), 0.0031, darkMetal, 6, 0.0027)
  }
}

// The pad follows the door shoulder rather than a horizontal cutting
// plane. Its upper ring, the stem and the pivot share a single loft.
export function wingMount(s: Shell, side: -1 | 1) {
  const { m } = s
  const mount = mirrorMount(m, side)
  const w = m === 6 ? 0.101 : m === 2 ? 0.106 : 0.119,
    h = [0.06, 0.05, 0.059, 0.067, 0.061, 0.05, 0.067, 0.048][m]
  // Mount to a single moving panel. The GT and S9 keep the pivot on the
  // fender, the others carry it on the door behind the hinge line.
  const nominal = s.p.wingMirror[2] - 0.054
  const z = m === 2 || m === 4 ? Math.min(nominal, s.hinge - 0.082) : Math.max(nominal, s.hinge + 0.082)
  const station = isRoadster(m) ? 0.843 : 0.826
  const stem = mirror(side, s.top(z, station))
  // Keep the underside clear even on the taller shoulders of the S9.
  const lift =
    Math.max(0, stem[1] + 0.042 + h - s.p.wingMirror[1]) + [0.014, 0.006, 0.019, 0.012, 0.012, 0.011, 0, 0.009][m]
  const local = (x: number, y: number, t: number) => {
    const p = mount.point(x, y, t)
    p[1] += lift
    return p
  }
  const seat = (u: number, rx: number, rz: number, height: number) => {
    const a = TAU * u
    return mirror(side, s.top(z + rz * Math.cos(a), station + rx * Math.sin(a), height))
  }
  const pad = (u: number, v: number) => {
    const blend = 1 - Math.cos(v * Math.PI * 0.5)
    return seat(u, mix(0.042, 0.021, blend), mix(0.067, 0.038, blend), -0.006 + 0.029 * Math.sin(v * Math.PI * 0.5))
  }
  const arm = (u: number, v: number): V => {
    const a = TAU * u,
      sn = Math.sin(a),
      cs = Math.cos(a)
    const foot = pad(u, 1)
    const elbow: V = [stem[0] + side * (0.008 + 0.017 * sn), stem[1] + 0.052 - 0.005 * sn, z + 0.03 * cs - 0.009]
    const tip = local(side * (-0.046 + 0.006 * sn), -0.021 - 0.013 * sn, -0.043 + 0.017 * cs)
    const pivot: V = [tip[0] - side * 0.044, tip[1] - 0.007, tip[2] + 0.004 * cs - 0.009]
    const mid = between(elbow, pivot, v)
    const p = between(between(between(foot, elbow, v), mid, v), between(mid, between(pivot, tip, v), v), v)
    // Sweep the raised shoulder mounts forward between their two fixed
    // ends so a driver can see the inner corner of the passenger glass.
    if (m === 3 || m === 7) p[2] -= 0.064 * v * (1 - v)
    return p
  }
  const outline = (u: number) => {
    const a = u * TAU,
      dx = Math.cos(a),
      dy = Math.sin(a)
    return m === 6 ? [dx, dy] : [dx * (1 + 0.24 * dy * dy), dy * (1 + 0.25 * dx * dx)]
  }
  const section = (u: number, r: number, t?: number): V => {
    const [dx, dy] = outline(u)
    const px = side * w * r * dx,
      py = h * r * dy + 0.012 * r * Math.cos(u * TAU)
    return local(px, py, t ?? mount.surface(px, py))
  }
  // Make room for the folding hinge at the leading end. The glass and
  // the rim keep the same mounting plane as the hinge swings inwards.
  const depth = [0.115, 0.119, 0.113, 0.122, 0.121, 0.116, 0.096, 0.115][m]
  const capDepth = (a: number) => {
    const t = Math.cos(a)
    return -0.089 * t - (depth - 0.089) * Math.max(0, t) ** 2
  }
  const bowl = (u: number, v: number) => {
    const t = 0.012 + v * 1.798
    return section(u, Math.sin(t), capDepth(t))
  }
  const glass = (u: number, r: number) => section(u, 0.873 * r)
  const surround = (u: number, v: number) =>
    section(
      u,
      Math.sin(1.81) - 0.046 * (1 - Math.cos(v * Math.PI * 0.5)),
      -0.089 * Math.cos(1.81) + 0.008 * Math.sin(v * Math.PI * 0.5)
    )
  const rim = (u: number, v: number): V => between(surround(u, 1), glass(u, 1), v)
  return { arm, pad, seat, local, section, outline, bowl, rim, surround, glass, capDepth }
}

function wingMirror(b: Batch, s: Shell, side: -1 | 1) {
  const { m } = s
  const { arm, pad, seat, local, section, bowl, rim, surround, glass, capDepth } = wingMount(s, side)
  b.grid(16, 2, (u, v) => pad(u, 0.243 * v), rubber)
  b.grid(16, 4, (u, v) => pad(u, 0.243 + 0.757 * v), m === 6 ? alloy : darkMetal)
  b.grid(16, 8, (u, v) => arm(u, 0.811 * v), m === 6 ? alloy : carbon)
  b.grid(16, 2, (u, v) => arm(u, 0.811 + 0.189 * v), darkMetal)
  for (let i = 0; i < 32; i++) {
    const a = i / 32,
      c = (i + 1) / 32
    b.tri(pad(a, 0), pad(c, 0), seat(0, 0, 0, -0.006), rubber)
    b.tri(arm(a, 1), arm(c, 1), local(-side * 0.046, -0.021, -0.043), darkMetal)
  }

  // Roll the rim past the glass. The silvered face is recessed in its
  // own gasket and the two halves of the housing meet around the back.
  const cap: Surface = m === 6 ? alloy : m === 0 ? [0x565659, 5] : m === 1 || m === 5 ? [0x13151a, 2] : paint
  for (const k of [0, 0.5]) {
    b.grid(12, 8, (u, v) => bowl(k + 0.5 * u, v), m === 6 ? alloy : k === 0 ? cap : carbon)
    b.grid(12, 4, (u, v) => glass(k + 0.5 * u, 0.091 + 0.909 * v), lens)
  }
  for (let j = 0; j < 48; j++) {
    const a = j / 48,
      z = (j + 1) / 48
    b.tri(bowl(a, 0), bowl(z, 0), section(0, 0, capDepth(0)), carbon)
    b.tri(glass(a, 0.091), glass(z, 0.091), glass(0, 0), lens)
  }
  b.grid(24, 3, surround, m === 6 || m === 2 ? alloy : darkMetal)
  b.grid(24, 2, rim, rubber)
  if (m !== 2 && m !== 6)
    vane(
      b,
      12,
      (u, w, d) => {
        const a = 0.701 + 0.825 * u
        return section(0.023 + 0.012 * w, Math.sin(a) - 0.028 + 0.051 * d, capDepth(a))
      },
      [0xff9f43, 6, 0.76],
      rubber
    )
}

export function sideTrim(b: Batch, s: Shell) {
  const start = b.count
  rockers(b, s)
  door(b, s)
  fenderVents(b, s)
  b.mirrorX(start)
  wingMirror(b, s, -1)
  wingMirror(b, s, 1)
  filler(b, s)
}
