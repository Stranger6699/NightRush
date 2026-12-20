import { isRoadster } from '../game/catalog'
import { clamp, mix, smooth, TAU } from '../game/math'
import { canopy, rearMirrorMount, sideWindow } from './carCabin'
import { cabinMounts, floorHeight, instrumentScale } from './carProfile'
import { mirror, roadsterTub, shell } from './carShell'
import { wingMount } from './carTrim'
import {
  accent,
  black,
  headliner as liningColor,
  headlinerDepth,
  leftMirror,
  pillars,
  rearMirror,
  windowFrame,
} from './interior'
import { sub, type Batch, type Surface, type V } from './mesh'

type Side = -1 | 1
const paint: Surface = [0xffffff, windowFrame + 25]
const rubber: Surface = [black, pillars]
const headliner = (model: number): Surface => [liningColor[model], pillars]
const between = (a: V, b: V, t: number): V => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

// All points below are in vehicle space (metres). Translate only at the
// batch boundary. The nominal eye stays fixed when the driver's head moves.
function cabin(batch: Batch, model: number) {
  const body = shell(model)
  const glass = canopy(body)
  const [, header, back] = body.p.roof
  const { eye } = cabinMounts[model]
  const at = (point: V) => sub(point, eye)
  const grid = (nx: number, ny: number, point: (u: number, v: number) => V, material: Surface) =>
    batch.grid(nx, ny, (u, v) => at(point(u, v)), material)
  const { start, end: top } = glass.front
  const end = Math.min(back, eye[2] + 0.14)
  const tub = isRoadster(model) ? roadsterTub(body) : null
  // Common stamped edge beneath the side glass and along the door. Cache
  // only while building the batch, including the shared normal samples.
  const feet = new Map<number, V>()
  const sill = (t: number) => {
    let point = feet.get(t)
    if (!point) {
      point = glass.base(t, 1)
      if (tub) point = tub.rim(point[2])
      feet.set(t, point)
    }
    return point
  }
  const station = (z: number) => {
    let t = z
    for (let i = 0; i < 4; i++) t += z - sill(t)[2]
    return Math.max(start, t)
  }
  return { batch, model, body, glass, at, grid, eye, start, top, header, end, sill, station, tub }
}
type Cabin = ReturnType<typeof cabin>

function roof({ model, grid, glass, top, header, end }: Cabin) {
  // The exact front edge of the exterior glazing curls down into the lining.
  const edge = (u: number) => glass.front.edge * (2 * u - 1)
  // The low roofs have a shallow recess around the mirror ball joint.
  const lining = (t: number, q: number) => {
    const pocket =
      model === 1 || model === 5
        ? 0.01 * (1 - smooth(0.14, 0.39, Math.abs(q))) * (1 - smooth(header, header + 0.11, t))
        : 0
    return -headlinerDepth(model, t, q) + pocket
  }
  grid(32, 2, (u, v) => glass.pane(mix(top, top + 0.011, v), edge(u), -0.004 - 0.007 * v), rubber)
  grid(32, 2, (u, v) => glass.pane(mix(top + 0.011, header, v), edge(u), mix(-0.011, lining(header, edge(u)), v)), [
    model === 2 ? 0x81808a : 0x383a49,
    pillars + 1,
  ])
  grid(
    32,
    14,
    (u, v) => {
      const t = mix(header, end, v),
        q = edge(u)
      return glass.pane(t, q, lining(t, q))
    },
    headliner(model)
  )
  // A pair of padded sun visors folded against the actual roof, with two
  // retaining clips each. Their inner edge clears the rear-view mirror.
  // A more upright windscreen leaves little room between the
  // header and the driver's helmet. Hinge a shorter visor at the seam.
  const short = model === 2 || model === 4
  const hinge = header + (short ? 0.015 : 0.062)
  const reach = short ? 0.118 : 0.147
  for (const d of [-1, 1]) {
    const visor = (u: number, v: number, lift = 0) => {
      const bevel = 0.027 * Math.max(0, 1 - 6 * Math.min(v, 1 - v)) ** 2
      return glass.pane(hinge + reach * v, d * mix(0.128 + bevel, 0.87 - bevel, u), lift - 0.039)
    }
    grid(12, 8, (u, v) => visor(u, v), rubber)
    grid(12, 8, (u, v) => visor(0.011 + 0.978 * u, 0.024 + 0.949 * v, -0.004), [
      [0x343745, 0x302932, 0x503a3c, 0x293e39, 0x4a3531, 0x2e2b41][model],
      pillars,
    ])
    for (const side of [0, 1]) {
      grid(12, 1, (u, v) => visor(u, side, 0.013 * v), rubber)
      grid(8, 1, (u, v) => visor(side, u, 0.013 * v), rubber)
    }
    for (const x of [0.08, 0.874])
      grid(3, 4, (u, v) => visor(x + 0.044 * u, 0.147 * v - 0.046, -0.007 * Math.sin(v * Math.PI)), [
        0x5c606e,
        pillars + 1,
      ])
  }
}

// The scuttle and roof are connected by the same compound curve as the
// outside A-pillar. Roll its inner face towards the side window and close
// the triangular sail where the rising belt line meets the post.
function cabinSide(c: Cabin, d: Side) {
  const { model, grid, glass, start, header, end, sill, body } = c
  const wedge = model === 1 || model === 5,
    classic = model === 2 || model === 4
  const { start: corner, opening, split, frame, low, high } = sideWindow(body, glass, d)
  const { edge: gasket, border } = glass.front
  // Return the outer gasket into the inner A-pillar trim. Use the same
  // longitudinal samples as the exterior glass, including its short ends.
  for (const [a, b, n] of [
    [body.p.roof[0], start, 2],
    [start, c.top, 16],
    [c.top, header, 2],
  ]) {
    grid(n, 1, (u, v) => glass.pane(mix(a, b, u), d * (gasket + border * v)), rubber)
    grid(n, 1, (u, v) => glass.pane(mix(a, b, u), d * gasket, -0.005 * v), rubber)
  }
  const sections = [
    [start, corner, 6],
    [corner, opening, 1],
    [opening, c.top, 19],
    [c.top, c.top + 0.011, 2],
    [c.top + 0.011, header, 2],
  ]
  const foot = c.at(mirror(d, sill(start)))
  const edge = (t: number, u: number): V => {
    const seat = 0.007 * clamp((t - c.top) / 0.011) + 0.016 * clamp((t - c.top - 0.011) / 0.015)
    const roll = (wedge ? 1 - Math.abs(2 * u - 1) : Math.sin(u * Math.PI)) * (1 - seat / 0.023)
    const p = glass.pane(t, d * mix(gasket, 1, u))
    const thickness = mix(0.004 + seat, 0.027, u) + 0.011 * roll
    p[0] -= d * roll * 0.014
    p[1] -= thickness
    p[2] += roll * 0.011
    return p
  }
  const band = (a: number, b: number, color: number, kind = 0, n = 1) => {
    for (const [t0, t1, k] of sections)
      grid(k, n, (u, v) => edge(mix(t0, t1, u), mix(a, b, v)), [color, pillars + kind])
    // Continue each band into the roof with matching seams on both sides.
    grid(
      14,
      n,
      (u, v) => glass.pane(mix(header, end, u), d * mix(gasket, 1, mix(a, b, v)), -0.027),
      headliner(model)
    )
    for (let i = 0; i < n; i++) {
      const lo = mix(a, b, i / n),
        hi = mix(a, b, (i + 1) / n)
      c.batch.tri(c.at(edge(start, lo)), c.at(edge(start, hi)), foot, rubber)
    }
  }
  band(0, 0.106, black)
  band(0.106, 0.172, classic ? 0xacadb3 : 0x515567, 1)
  band(0.172, 0.86, [0x313444, 0x352c36, 0x473033, 0x2b3c3e, 0x4f3931, 0x2e2841][model], wedge ? 2 : 0, 6)
  band(0.86, 1, classic ? 0x979291 : 0x464958, classic ? 1 : 0, 2)
  // Fired ceramic dots on the inside of the glass, beside the rubber seal.
  for (let t = start + 0.038; t < c.top - 0.012; t += 0.009)
    grid(1, 1, (u, v) => glass.pane(t + u * 0.004, d * (gasket - 0.009 + v * 0.005), -0.003), rubber)
  const line = (t: number, v: number) => frame(t, v, -0.005)
  const lining = (t: number, v: number) => {
    const inner = t < header ? edge(t, 1) : glass.pane(t, d, -0.027)
    return between(inner, line(t, 1), v)
  }
  const rails = [...sections, [header, end, 14]]
  for (const [t0, t1, n] of rails) {
    grid(n, 2, (u, v) => lining(mix(t0, t1, u), v), [0x222330, pillars])
    grid(n, 1, (u, v) => line(mix(t0, t1, u), mix(high, 1, v)), rubber)
    grid(n, 1, (u, v) => line(mix(t0, t1, u), low * v), rubber)
    grid(
      n,
      2,
      (u, v) => {
        const t = mix(t0, t1, u)
        return between(line(t, 0), mirror(d, sill(t)), v)
      },
      rubber
    )
    grid(n, 6, (u, v) => mirror(d, glass.shoulder(mix(t0, t1, u), v)), paint)
  }
  // Match the glass's five vertical rows and its 24 sections up to the
  // B-pillar, including the five-millimetre return into the felt seals.
  const bay = (v: number) => mix(low, high, v)
  grid(6, 5, (u, v) => line(mix(start, corner, u), bay(v)), [
    wedge ? 0x292330 : 0x191d29,
    pillars + (wedge ? 2 : 0),
  ])
  grid(1, 5, (u, v) => line(mix(corner, opening, u), bay(v)), rubber)
  grid(1, 5, (u, v) => frame(opening, bay(v), -0.005 * u), rubber)
  // Overlap the felt slightly where it meets the separately sampled rail.
  for (const [edge, lip] of [
    [low, low - 0.003],
    [high, high + 0.003],
  ])
    grid(
      24,
      1,
      (u, v) => {
        const height = mix(edge, lip, v * Math.min(1, 24 * u))
        return frame(mix(opening, split, u), height, -0.005 * v)
      },
      rubber
    )
  c.batch.tri(foot, c.at(edge(start, 1)), c.at(line(start, 1)), rubber)
  const rim = [0, bay(0), bay(0.2), bay(0.4), bay(0.6), bay(0.8), bay(1), 1]
  for (let i = 1; i < rim.length; i++)
    c.batch.tri(foot, c.at(line(start, rim[i - 1])), c.at(line(start, rim[i])), rubber)
  door(c, d, rails)
}

// The roadsters have a self-supporting windscreen frame. Fold the exposed
// metal back against its seal, leaving both sides and the entire roof open.
function openFrame(c: Cabin, tub: ReturnType<typeof roadsterTub>) {
  const { body, glass, top, start, header, end, batch, at, grid, sill, model } = c
  const { edge, columns, border } = glass.front
  const metal: Surface = model === 6 ? [0xc0b4a4, pillars + 1] : [0x30313a, pillars + 2]
  const trim: Surface = model === 6 ? [0x502e27, pillars + 15] : [0x1c1e27, pillars + 2]
  const q = (u: number) => edge * (2 * u - 1)
  const brow = (u: number, v: number) => glass.pane(mix(top, header, v), q(u), -0.005 - 0.017 * v)
  grid(columns, 1, (u, v) => glass.pane(top, q(u), -0.005 * v), rubber)
  grid(columns, 1, (u, v) => brow(u, v * 0.21), rubber)
  grid(columns, 3, (u, v) => brow(u, 0.21 + 0.79 * v), trim)
  grid(columns, 2, (u, v) => glass.pane(header, q(u), -0.022 + 0.026 * v), metal)
  grid(columns, 2, (u, v) => glass.pane(mix(header, top, v), q(u), 0.004 * (1 - v)), metal)
  for (const d of [-1, 1] as const) {
    const foot = at(mirror(d, sill(start)))
    const post = (t: number, v: number): V => {
      const p = glass.pane(t, d * mix(edge, 1, v))
      const round = Math.sin(v * Math.PI) * smooth(header, top, t)
      const depth = 0.005 + 0.017 * mix(clamp((t - top) / (header - top)), 1, v)
      return [p[0] - d * 0.006 * round, p[1] - depth - 0.008 * round, p[2] + 0.007 * round]
    }
    const sections = [
      [start, top, 16],
      [top, header, 2],
    ]
    const band = (lo: number, hi: number, steps: number, finish: Surface) => {
      for (const [a, b, n] of sections) grid(n, steps, (u, v) => post(mix(a, b, u), mix(lo, hi, v)), finish)
      for (let j = 0; j < steps; j++) {
        const a = mix(lo, hi, j / steps),
          b = mix(lo, hi, (j + 1) / steps)
        batch.tri(foot, at(post(start, a)), at(post(start, b)), rubber)
      }
    }
    band(0, 0.12, 1, rubber)
    band(0.12, 0.19, 1, metal)
    band(0.19, 0.86, 6, trim)
    band(0.86, 1, 2, metal)
    for (const [a, b, n] of sections) grid(n, 2, (u, v) => glass.pane(mix(a, b, u), d, -0.022 + 0.026 * v), metal)
    grid(16, 1, (u, v) => glass.pane(mix(start, top, u), d * edge, -0.005 * v), rubber)
    grid(16, 1, (u, v) => glass.pane(mix(start, top, u), d * (edge + border * v)), rubber)
    grid(16, 4, (u, v) => glass.pane(mix(start, top, u), d * mix(edge + border, 1, v), 0.004), metal)
    grid(2, 5, (u, v) => glass.pane(mix(top, header, u), d * mix(edge, 1, v), 0.004 * u), metal)
    grid(5, 2, (u, v) => glass.pane(header, d * mix(edge, 1, u), -0.022 + 0.026 * v), metal)
    // At the foot the outer pillar lands on the painted door shoulder.
    // The inner edge is the same physical rim as the exterior tub cut.
    const lip = (u: number, v: number) => {
      const z = sill(mix(start, end, u))[2]
      return mirror(d, body.top(z, mix(tub.edge(z), 1, v)))
    }
    grid(32, 6, lip, paint)
    // Bridge the bow of the lower seal to the front fender. Start just
    // beneath the bonnet so its cut never exposes a sliver of road.
    grid(
      8,
      6,
      (u, v) => {
        const z = mix(body.p.roof[0] - 0.041, sill(start)[2], u)
        return mirror(d, body.top(z, mix(tub.edge(z) - 0.14 * (1 - u), 1, v), -0.004 * (1 - u)))
      },
      paint
    )
    batch.tri(foot, at(post(start, 1)), at(lip(0, 0.29)), rubber)
    grid(
      32,
      2,
      (u, v) => {
        const p = lip(u, 0.064 + v * 0.067)
        p[1] += 0.002 + Math.sin(Math.PI * v) * 0.002
        return p
      },
      rubber
    )
    grid(6, 1, (u, v) => between(post(start + 0.073 * u, 1), lip(0.065 * u, 0.29 - 0.22 * u), v), metal)
    door(c, d, [[start, end, 32]])
  }
}

// Texture coordinates stay centred on the physical mirror regardless of
// how much of it is visible. Both sides present left-to-right X.
function mirrors(c: Cabin) {
  const { batch, body, at, grid, model, glass } = c
  const lens = (surface: number, section: (u: number, r: number) => V, outline: (u: number) => number[]) => {
    batch.grid(
      40,
      4,
      (u, v) => at(section(u, 0.0001 + 0.9999 * v)),
      [0xffffff, surface],
      (_, u, v) => {
        const [dx, dy] = outline(u)
        return [0.5 + 0.5 * dx * v, 0.5 + 0.5 * dy * v]
      }
    )
  }
  const silver = model === 2 || model === 4 || model === 6 ? 0x9698ab : 0x535668
  for (const d of [-1, 1] as const) {
    const g = leftMirror
    const wing = wingMount(body, d)
    const housing: Surface = model === 6 ? [0xb6b4b8, g + 1] : [0x242733, g + 2]
    grid(14, 6, wing.arm, model === 6 ? housing : [0x252733, g + 2])
    grid(18, 3, wing.pad, [black, g])
    for (const half of [0, 0.5])
      grid(
        20,
        7,
        (u, v) => wing.bowl(half + u * 0.5, v),
        half === 0 && model !== 1 && model !== 5 && model !== 6 ? paint : housing
      )
    grid(40, 1, (u, v) => wing.rim(u, v * 0.36), [silver, g + 1])
    grid(40, 2, (u, v) => wing.rim(u, 0.36 + v * 0.64), [black, g])
    lens(g + (d < 0 ? 18 : 23), (u, r) => wing.glass(d < 0 ? 0.5 - u : u, r), wing.outline)
  }
  // A bonded shoe follows the actual curvature of the windshield.
  const { t, q, anchor, stem, mount } = rearMirrorMount(glass, model)
  const g = rearMirror
  batch.tube(at(stem), at(anchor), 0.008, [black, g], 12, 0.009)
  grid(
    20,
    4,
    (u, v) => {
      const r = 1 - 0.999 * v
      return glass.pane(
        t + 0.018 * r * Math.cos(u * TAU),
        q + 0.033 * r * Math.sin(u * TAU),
        -0.014 + 0.013 * r ** 4
      )
    },
    [0x222434, g]
  )
  const exponent = [0.27, 0.27, 0.44, 0.18, 0.35, 0.21, 0.68, 0.14][model]
  const round = (n: number) => Math.sign(n) * Math.abs(n) ** exponent
  const outline = (u: number) => [round(Math.cos(u * TAU)), round(Math.sin(u * TAU))]
  const section = (u: number, r: number, depth?: number): V => {
    const [dx, dy] = outline(u)
    const x = 0.108 * r * dx,
      y = 0.028 * r * dy
    return mount.point(x, y, depth ?? mount.surface(x, y))
  }
  grid(40, 4, (u, v) => section(u, 1 - 0.055 * Math.cos(v * Math.PI * 0.5), 0.024 * v - 0.013), [0x1d1e2a, g])
  grid(40, 1, (u, v) => section(u, 0.945 - 0.944 * v, -0.013), [black, g])
  grid(40, 1, (u, v) => section(u, 1 - 0.047 * v, 0.011 + 0.001 * v), [silver, g + 1])
  grid(40, 2, (u, v) => between(section(u, 0.953, 0.012), section(u, 0.881), v), [black, g])
  lens(g + 19, (u, r) => section(u, 0.881 * r), outline)
  const tab = at(mount.point(0, -0.03, 0.007))
  batch.box(...tab, 0.026, 0.008, 0.017, [black, g])
  batch.box(tab[0], tab[1], tab[2] + 0.009, 0.009, 0.0016, 0.001, [accent[model], g + 3])
}

function door(c: Cabin, d: Side, rails: number[][]) {
  const { model, start, end, sill, eye, grid } = c
  const wedge = model === 1 || model === 5 || model === 7,
    classic = model === 2 || model === 4 || model === 6
  const g = windowFrame
  const trim = accent[model]
  // The interior door skin runs from the actual window base into the sill.
  // The rolled bolster projects inboard, as do the handle and switch bank.
  const card = (t: number, drop: number, inset = 0): V => {
    const [x, y, z] = sill(t)
    const crease = wedge ? 0.013 * smooth(0.25, 0.06, drop) : 0.007 * Math.sin(drop * 11)
    const lip = classic
      ? mix(0.004, 0.013, smooth(start, start + 0.1, t))
      : mix(-0.012, 0.013, smooth(start, start + 0.21, t))
    return [d * (x - 0.073 - crease - inset), y + lip - drop, z]
  }
  const rail = (top: number, bottom: number, depth: number, roll: number, material: Surface) => {
    grid(
      36,
      roll ? 5 : 1,
      (u, v) => card(mix(start, end, u), mix(top, bottom, v), depth + roll * Math.sin(Math.PI * v)),
      material
    )
  }
  // Share the window's longitudinal samples down to the inner door skin.
  for (const [t0, t1, n] of rails) {
    grid(
      n,
      5,
      (u, v) => {
        const t = mix(t0, t1, u)
        const p = between(mirror(d, sill(t)), card(t, 0), v)
        p[1] += 0.008 * Math.sin(v * Math.PI) * smooth(start, start + 0.21, t)
        return p
      },
      [[0x323642, 0x332f39, 0x543638, 0x2d3d3e, 0x493427, 0x2f2b44, 0x823a29, 0x20232d][model], g + (wedge ? 2 : 0)]
    )
    grid(
      n,
      3,
      (u, v) => {
        const t = mix(t0, t1, u)
        const p = card(t, 0)
        p[1] = mix(p[1], floorHeight - 0.019, v)
        return p
      },
      [classic ? 0x35242a : 0x202331, g]
    )
  }
  rail(0, 0.064, 0.001, 0.007, [
    [0x343744, 0x3d2e39, 0x513438, 0x364447, 0x593b2b, 0x39364f, 0x9c4c36, 0x2c303b][model],
    g + (wedge ? 2 : 0),
  ])
  rail(0.042, 0.049, 0.012, 0, [classic ? 0xa8a9ab : 0x73798c, g + 1])
  rail(0.051, 0.0535, 0.011, 0, [trim, g + 3, 0.81])
  const handle = c.station(eye[2] - 0.537)
  const pull = (u: number, v: number, inset: number) =>
    card(handle + 0.188 * u + (wedge ? 0.038 : 0.017) * v, 0.068 + 0.063 * v, inset)
  grid(8, 2, (u, v) => pull(u, v, 0.012), [0x080911, g])
  if (model === 3 || model === 5 || model === 7) {
    // Woven door release held at both ends by brushed clamping plates.
    const strap = (u: number, v: number, lift = 0) => {
      const arch = Math.sin(u * Math.PI)
      return pull(0.089 + 0.654 * u, 0.233 + 0.414 * v + 0.114 * arch, 0.016 + 0.039 * arch + lift)
    }
    grid(16, 3, (u, v) => strap(u, v), [model === 3 ? 0x31ba94 : model === 7 ? 0xd42928 : 0xf18a28, g + 15])
    for (const side of [0, 1]) {
      grid(16, 1, (u, v) => strap(u, side + (1 - 2 * side) * 0.089 * v, 0.001), [0x131522, g])
      grid(2, 1, (u, v) => strap(side + (1 - 2 * side) * 0.095 * u, 1.24 * v - 0.12, 0.002), [0x8592a0, g + 1])
    }
  } else {
    grid(8, 5, (u, v) => pull(0.056 + 0.731 * u, 0.126 + 0.461 * v, 0.022 + 0.009 * Math.sin(v * Math.PI)), [
      classic ? 0xb4b3af : 0x8991a2,
      g + 1,
    ])
    grid(7, 1, (u, v) => pull(0.097 + 0.636 * u, 0.482 + 0.069 * v, 0.033), [0x292c3a, g])
  }
  grid(2, 2, (u, v) => pull(0.816 + 0.139 * u, 0.182 + 0.431 * v, 0.018), [0x4f535e, g + 1])
  grid(1, 1, (u, v) => pull(0.84 + 0.083 * u, 0.245 + 0.077 * v, 0.021), [0xff4635, g + 3, 0.79])
  if (model === 7) {
    rail(0.063, 0.53, 0.004, 0, [0x24262d, g + 2])
    for (let j = 0; j < 6; j++) {
      const start = handle - 0.174 + j * 0.056
      const rib = (u: number, v: number, h: number) =>
        card(start + 0.042 * u + 0.141 * v, 0.158 + 0.156 * v, h + 0.006 * Math.sin(Math.PI * u))
      grid(4, 5, (u, v) => rib(u, v, 0.006), [0x363841, g + 2])
      grid(1, 5, (u, v) => rib(0.019 + u * 0.081, v, 0.008), [j === 0 ? trim : 0x565869, g + 1])
    }
    return
  }
  if (model === 5) {
    // The LM carries a stiffened carbon panel in place of the padded
    // armrest, speakers and window switches.
    rail(0.064, 0.53, 0.004, 0, [0x252636, g + 2])
    for (const drop of [0.164, 0.211, 0.258]) rail(drop, drop + 0.037, 0.005, 0.011, [0x32344a, g + 2])
    for (const height of [0.092, 0.33])
      for (let i = 0; i < 4; i++) {
        const t = handle - 0.057 + 0.119 * i + (i ? 0.166 : 0)
        c.batch.tube(c.at(card(t, height, 0.003)), c.at(card(t, height, 0.008)), 0.005, [0x9a9bae, g + 1], 6)
      }
    return
  }
  if (model === 6) {
    // Pleated saddle leather with a double row of cream stitching.
    rail(0.063, 0.433, 0.003, 0.005, [0x733423, g + 15])
    for (let i = 0; i < 42; i++) {
      const t = handle - 0.184 + 0.014 * i
      for (const edge of [0.023, 0.029])
        grid(1, 1, (u, v) => card(t + 0.009 * u, edge + 0.0014 * v, 0.009), [0xf0c189, g + 15])
    }
  } else if (model === 2)
    for (let i = 0; i < 13; i++) {
      const t = handle + 0.216 + i * 0.026
      grid(3, 2, (u, v) => card(t + u * 0.024, 0.07 + v * 0.105, 0.012 + 0.005 * Math.sin(u * Math.PI)), [
        0x492b2c,
        g + 15,
      ])
    }
  for (let i = 0; i < 81; i++) {
    const t = handle + 0.007 * i
    grid(1, 1, (u, v) => card(t + 0.004 * u, 0.156 + 0.05 * (t - handle) + 0.0014 * v, 0.022), [trim, g + 15])
  }
  // Window keys sit on top of the armrest (a 68 mm deep ledge).
  const ledge = (u: number, v: number, lift = 0) => {
    const t = handle + 0.046 + 0.608 * u
    const p = card(t, 0.184 + 0.035 * u, 0.004 + 0.068 * v)
    p[1] += lift - 0.009 * v ** 3
    return p
  }
  grid(18, 5, (u, v) => ledge(u, v), [classic ? 0x422b31 : 0x333744, g])
  grid(18, 4, (u, v) => between(ledge(u, 1), card(handle + 0.046 + 0.608 * u, 0.27 + 0.035 * u, 0.009), v), [
    classic ? 0x38282b : 0x292b35,
    g,
  ])
  const foot = c.at(card(handle + 0.046, 0.27, 0.009))
  for (let j = 0; j < 5; j++) c.batch.tri(c.at(ledge(0, j / 5)), c.at(ledge(0, (j + 1) / 5)), foot, [black, g])
  for (let i = 0; i < (d > 0 ? 1 : classic ? 2 : 4); i++) {
    const a = 0.02 + 0.059 * i
    grid(2, 2, (u, v) => ledge(a + u * 0.052, 0.16 + 0.58 * v, 0.003), [black, g])
    grid(5, 2, (u, v) => ledge(a + 0.004 + u * 0.044, 0.21 + v * 0.47, 0.005 + 0.003 * Math.sin(u * Math.PI)), [
      0x464957,
      g,
    ])
    grid(1, 1, (u, v) => ledge(a + 0.012 + u * 0.004, 0.29 + v * 0.313, 0.009), [0xb9d2df, g + 3])
  }
  // The 44 mm tweeter and 152 mm woofer are recessed into the door itself.
  const speaker = (t: number, y: number, r: number) => {
    const grille = (x: number, h: number, depth: number) => card(t + x * r, y + h * r, depth)
    const ring = (u: number, k: number, depth: number) =>
      grille(k * Math.cos(TAU * u), k * Math.sin(TAU * u), depth)
    grid(32, 1, (u, v) => ring(u, 1 - 0.093 * v, 0.014), [classic ? 0xa6a098 : 0x606878, g + 1])
    grid(32, 3, (u, v) => ring(u, 0.926 - 0.925 * v, 0.011), [black, g])
    const n = r > 0.04 ? 7 : 3
    for (let i = -n; i <= n; i++) {
      const h = (0.77 * i) / n
      const width = Math.sqrt(0.76 - h * h)
      grid(3, 1, (u, v) => grille(width * (2 * u - 1), h + (0.21 * v) / n, 0.013), [0x454b5a, g])
    }
  }
  speaker(c.station(eye[2] - 0.59), 0.091, 0.022)
  speaker(c.station(eye[2] - 0.464), 0.401, 0.076)
}

// Close the space between the curved bottom of the real windshield and
// the instrument faces. The GT's outer vents sit 50 mm lower under its
// shorter screen. Width always follows the actual doors, even on the VX.
function dashboard(c: Cabin) {
  const { eye, model, glass, start, grid } = c
  const { columns, edge: gasket } = glass.front
  const scale = instrumentScale(model)
  const wedge = model === 1 || model === 5 || model === 7,
    classic = model === 2 || model === 4 || model === 6
  const trim = accent[model]
  const g = windowFrame
  const shoulder = (x: number): V => {
    const outer = smooth(0.456, 0.582, Math.abs(x))
    const binnacle = 1 - smooth(0.158, 0.218, Math.abs(x - eye[0]))
    const depth = 0.805 + 0.032 * binnacle - 0.031 * smooth(0.516, 0.59, Math.abs(x))
    const drop = classic ? 0.011 + 0.05 * outer : 0
    const roll = wedge ? 0.021 * Math.abs(x + 0.23) : classic ? -0.018 * binnacle : 0.013 * Math.sin(x * 8)
    return [x, eye[1] - 0.284 * scale - drop - roll, eye[2] - depth * scale]
  }
  const end = c.station(shoulder(0.75)[2])
  const half = c.sill(end)[0] - (wedge ? 0.078 : 0.065)
  const span = (u: number) => half * (2 * u - 1)
  const cowl = (u: number, v: number, lift = 0): V => {
    const front = glass.pane(start, gasket * (2 * u - 1), -0.004)
    const back = shoulder(span(u))
    back[1] += 0.009
    back[2] -= 0.011
    const point = between(front, back, v)
    point[1] += (classic ? 0.006 : 0.012) * Math.sin(v * Math.PI) + lift
    return point
  }
  // The bottom seal bridges the painted scuttle, the actual pane and
  // the recessed dashboard. The VX has a wider rolled lip under its rake.
  const steps = 64
  grid(2, columns, (u, v) => glass.pane(mix(c.body.p.roof[0], start, u), gasket * (2 * v - 1)), rubber)
  // Join the two actual rows of vertices. Sampling the curve again at a
  // different resolution would open small cracks on the steeply bowed VX.
  const outer = (i: number) => c.at(glass.pane(start, gasket * ((2 * i) / columns - 1)))
  const inner = (j: number) => c.at(cowl(j / steps, 0))
  let i = 0,
    j = 0
  while (i < columns || j < steps) {
    const a = outer(i),
      b = inner(j)
    if ((i + 1) / columns < (j + 1) / steps) c.batch.tri(a, outer(++i), b, rubber)
    else c.batch.tri(a, inner(++j), b, rubber)
  }
  const cover: Surface = [
    [0x3b4052, 0x38343f, 0x473536, 0x24333a, 0x453632, 0x292939, 0x512924, 0x272934][model],
    g + (model === 7 ? 2 : 0),
  ]
  grid(steps, 8, (u, v) => cowl(u, v), cover)
  grid(steps, 4, (u, v) => cowl(u, v * (wedge ? 0.12 : 0.069), 0.0015 + 0.003 * Math.sin(Math.PI * v)), rubber)
  // The padded brow rolls into the fascia, with a sewn seam just below.
  grid(
    64,
    4,
    (u, v) => {
      const point = shoulder(span(u)),
        angle = v * Math.PI * 0.5
      point[1] += 0.009 * Math.cos(angle)
      point[2] -= 0.011 * (1 - Math.sin(angle))
      return point
    },
    cover
  )
  const stitches = Math.floor((half - 0.014) / 0.007)
  for (let i = -stitches; i <= stitches; i++)
    grid(
      1,
      1,
      (u, v) => {
        const point = shoulder(0.007 * i + 0.004 * u)
        point[1] -= 0.011 + 0.0013 * v
        point[2] += 0.0015
        return point
      },
      [model === 6 ? 0xf0c189 : trim, g + 15]
    )
  // Two long demister vents and slotted end vents beneath each A-pillar.
  for (const d of [-1, 1]) {
    for (let j = 0; j < 13; j++) {
      const slot = 0.5 + d * (0.309 + 0.008 * j)
      grid(1, 2, (u, v) => cowl(slot + 0.004 * u, 0.21 + 0.192 * v, 0.0016), [black, g])
    }
    grid(12, 1, (u, v) => cowl(0.5 + d * (0.029 + 0.209 * u), 0.145 + 0.06 * v, 0.0018), [black, g])
  }
  const line = (x: number) => {
    const t = x - eye[0]
    const dip = wedge ? 0.019 * Math.abs(t - 0.317) : classic ? 0.01 * Math.sin(t * 6) : 0.016 * t
    return eye[1] - 0.421 * scale - dip - (classic ? 0.05 * smooth(0.444, 0.585, Math.abs(x)) : 0)
  }
  const panel = (x: number, drop: number, lift = 0): V => {
    const [, , z] = shoulder(x)
    return [x, line(x) - drop, z + lift]
  }
  grid(
    64,
    4,
    (u, v) => {
      const x = span(u)
      return between(shoulder(x), panel(x, 0), v)
    },
    [
      [0x2a2d3b, 0x39262e, 0x532f2c, 0x263336, 0x603927, 0x322d49, 0x9c4c36, 0x242633][model],
      g + (classic ? 15 : 2),
    ]
  )
  const strip = (top: number, width: number, depth: number, material: Surface) =>
    grid(64, 1, (u, v) => panel(span(u), top + width * v, depth), material)
  strip(0, 0.014, 0, [black, g])
  strip(-0.003, 0.017, 0.0015, [classic ? 0xa3a19c : 0x727a8f, g + 1])
  strip(0.001, 0.0035, 0.0024, [trim, g + 3, classic ? 0.68 : 0.91])
  strip(0.01, 0.004, 0.0024, [black, g])
  // Match the passenger fascia to the air outlet slats and door trim.
  if (model === 4) {
    for (let i = 0; i < 3; i++) {
      const width = 0.212 - 0.022 * i
      grid(16, 2, (u, v) => panel(0.343 + width * (u - 0.5), -0.076 + 0.017 * i + 0.005 * v, 0.004 - 0.002 * v), [
        0xa99c8d,
        g + 1,
      ])
    }
  } else if (model === 5) {
    for (let i = 0; i < 9; i++) {
      const slot = (u: number, v: number, depth: number) =>
        panel(0.259 + 0.019 * i + 0.011 * u + 0.021 * v, -0.087 + 0.058 * v, depth)
      grid(1, 2, (u, v) => slot(u, v, 0.002), [black, g])
      grid(1, 2, (u, v) => slot(0.17 * u, v, 0.004), [0x55566b, g + 1])
    }
  }
  // Lower fascia, flush glove compartment and its inset release.
  const knee = (x: number, v: number, lift = 0) => panel(x, 0.014 + v * 0.152, lift + 0.016 * Math.sin(v * Math.PI))
  grid(64, 9, (u, v) => knee(span(u), v), [classic ? 0x352429 : 0x212433, g])
  const door = (u: number, v: number, lift: number) => knee(0.234 + 0.423 * u, 0.08 + v * 0.819, lift)
  grid(24, 8, (u, v) => door(u, v, 0.004), [black, g])
  grid(24, 8, (u, v) => door(0.009 + 0.982 * u, 0.028 + 0.942 * v, 0.008), [classic ? 0x462e33 : 0x2e3141, g])
  grid(8, 2, (u, v) => door(0.344 + 0.312 * u, 0.137 + 0.216 * v, 0.011), [black, g])
  grid(8, 4, (u, v) => door(0.367 + 0.266 * u, 0.156 + 0.109 * v, 0.014 + 0.006 * Math.sin(v * Math.PI)), [
    0x7b8395,
    g + 1,
  ])
  for (let j = 0; j < 56; j++)
    grid(1, 1, (u, v) => door(0.025 + 0.017 * j + 0.01 * u, 0.875 + 0.011 * v, 0.009), [trim, g + 15])
  for (let i = 0; i < 12; i++)
    grid(1, 3, (u, v) => knee(-0.668 + 0.009 * i + 0.004 * u + 0.011 * v, 0.173 + 0.189 * v, 0.002), [black, g])

  // Seal the footwell all the way to the carpet behind the pedal arms.
  // Its side returns overlap the front of each door under the scuttle.
  const firewall = eye[2] - 0.969
  const carpet: Surface = [0x14151f, g]
  grid(
    64,
    2,
    (u, v) => {
      const x = span(u)
      return between(knee(x, 1), [x, floorHeight + 0.163, firewall], v)
    },
    carpet
  )
  grid(1, 1, (u, v) => [1.516 * (u - 0.5), floorHeight + 0.163 * v, firewall], carpet)
  grid(1, 1, (u, v) => [1.516 * (u - 0.5), floorHeight, mix(firewall, eye[2] + 0.25, v)], carpet)
  for (const d of [-1, 1]) {
    const x = d * (half - 0.004)
    const upper = Math.min(shoulder(x)[1], c.sill(start)[1] - 0.014)
    grid(2, 2, (u, v) => [x, mix(floorHeight - 0.002, upper, v), mix(firewall, shoulder(x)[2], u)], carpet)
    grid(8, 2, (u, v) => between(cowl(d < 0 ? 0 : 1, u), mirror(d, c.sill(mix(start, end, u))), v), rubber)
    grid(
      3,
      2,
      (u, v) => {
        const p = between(cowl(d < 0 ? 0 : 1, 1), mirror(d, c.sill(end)), u)
        p[1] -= 0.072 * v
        return p
      },
      rubber
    )
    grid(
      8,
      2,
      (u, v) => {
        const p = cowl(d < 0 ? 0 : 1, u)
        p[1] -= 0.095 * v
        return p
      },
      [0x222632, g]
    )
  }
}

export function cockpitShell(b: Batch, model: number) {
  const c = cabin(b, model)
  if (c.tub) openFrame(c, c.tub)
  else {
    roof(c)
    for (const d of [-1, 1] as const) cabinSide(c, d)
  }
  mirrors(c)
  dashboard(c)
}
