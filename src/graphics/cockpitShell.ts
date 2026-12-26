import { isRoadster } from '../game/catalog'
import { clamp, mix, smooth, TAU } from '../game/math'
import { canopy, rearMirrorMount, sideWindow } from '../showroom/models/carCabin'
import { cabinMounts, floorHeight } from './carProfile'
import { mirror, roadsterTub, shell } from '../showroom/models/carShell'
import { wingMount } from '../showroom/models/carTrim'
import { dashboard, dashboardEdge } from './dashboard'
import {
  accent,
  black,
  finish,
  headliner as liningColor,
  headlinerDepth,
  leftMirror,
  pillars,
  rearMirror,
  windowFrame,
} from './interior'
import { add, cross, mul, sub, unit, type Batch, type Surface, type V } from './mesh'

type Side = -1 | 1
type Rail = [start: number, end: number, segments: number]
const paint: Surface = [0xffffff, windowFrame + 25]
const rubber: Surface = [0x181a22, pillars + finish.rubber]
const shadow: Surface = [black, pillars + finish.cavity]
const headliner = (model: number): Surface => [liningColor[model], pillars + finish.suede]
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
  const { station } = glass
  // The bowed side glass ends further aft in parameter space than it does
  // on the door. Carry the sill behind the eye even in an oblique view.
  const doorEnd = station(eye[2] + 0.19)
  const classic = model === 2 || model === 4 || model === 6
  const composite = model === 1 || model === 5 || model === 7
  const track = model === 3 || model === 5 || model === 7
  return {
    batch,
    model,
    body,
    glass,
    at,
    grid,
    eye,
    start,
    top,
    header,
    end,
    doorEnd,
    sill,
    station,
    tub,
    classic,
    composite,
    track,
  }
}
export type Cabin = ReturnType<typeof cabin>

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
  const binding = (u: number, v: number) =>
    glass.pane(mix(top + 0.011, header, v), edge(u), mix(-0.011, lining(header, edge(u)), v))
  grid(32, 1, (u, v) => binding(u, 0.24 * v), [0x646877, pillars + 1])
  grid(32, 1, (u, v) => binding(u, 0.24 + 0.17 * v), shadow)
  grid(32, 2, (u, v) => binding(u, 0.41 + 0.59 * v), headliner(model))
  grid(
    32,
    10,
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
    const fabric: Surface = [
      [0x343745, 0x302932, 0x503a3c, 0x293e39, 0x4a3531, 0x2e2b41][model],
      pillars + finish.suede,
    ]
    grid(10, 6, (u, v) => visor(0.011 + 0.978 * u, 0.027 + 0.946 * v, -0.004), fabric)
    for (const side of [0, 1]) {
      const k = 1 - 2 * side
      const inset = (a: number, v: number, b: number) => mix(a, 0.5, b * (1 - v))
      grid(10, 2, (u, v) => visor(inset(u, v, 0.022), side + k * 0.027 * (1 - v), -0.004 + 0.017 * v * v), rubber)
      grid(6, 2, (u, v) => visor(side + k * 0.011 * (1 - v), inset(u, v, 0.054), -0.004 + 0.017 * v * v), rubber)
    }
    const pocket = (u: number, v: number, h: number) => {
      const radius = 0.015 * (2 * v - 1) ** 4
      return visor(0.203 + (0.582 - 2 * radius) * u + radius, 0.165 + 0.638 * v, -0.004 - h)
    }
    grid(8, 5, (u, v) => pocket(u, v, 0.0006), shadow)
    grid(8, 5, (u, v) => pocket(0.012 + 0.976 * u, 0.034 + 0.932 * v, 0.0018), fabric)
    grid(4, 2, (u, v) => pocket(0.439 + 0.122 * u, 0.068 + 0.072 * v, 0.0027), rubber)
    for (const x of [0.077, 0.87]) {
      const clip = (u: number, v: number, h: number) =>
        visor(x + 0.053 * u, 0.176 * v - 0.069, -0.009 * Math.sin(v * Math.PI) + h)
      grid(2, 6, (u, v) => clip(u, v, 0), rubber)
      grid(2, 4, (u, v) => clip(0.13 + 0.74 * u, 0.19 + 0.55 * v, -0.0011), [0x747c89, pillars + 1])
    }
  }
}

type Post = (t: number, v: number, lift?: number) => V

// On the roadsters the exposed corners curve forward into the post. Use
// this path for both sides of the stamping and the matching inner trim.
function postEdge({ glass, tub, top, header }: Cabin, t: number, q: number, lift = 0) {
  if (!tub) return glass.pane(t, q, lift)
  const r = clamp((Math.abs(q) - glass.front.edge) / (1 - glass.front.edge))
  const turn = smooth(top - 0.04, header, t) * r ** 3
  const p = glass.pane(t - 0.021 * turn, q, lift - 0.003 * turn)
  p[0] -= Math.sign(q) * 0.008 * turn
  return p
}

// The grille follows the upholstery. Cant the lower edge towards the
// occupants so the tweeter sits proud of the raked post, inside its bezel.
function tweeter({ classic, grid, eye, model }: Cabin, d: Side, pad: Post, t: number) {
  const outer: Surface = [classic ? 0xbfafa1 : 0x939dab, pillars + 1]
  const base = pad(t, 0.528)
  const up = sub(pad(t + 0.023, 0.528), pad(t - 0.023, 0.528))
  const side = sub(pad(t, 0.73), pad(t, 0.326))
  const normal = mul(unit(cross(up, side)), -d)
  const aim = unit(sub(mirror(-d, eye), base))
  const face = unit(between(normal, aim, 0.64))
  const across = mul(unit(cross(face, up)), -d)
  const rise = mul(cross(across, face), -d)
  const center = add(base, mul(normal, 0.015))
  const cone = (x: number, y: number, h: number) =>
    add(add(center, mul(face, h)), add(mul(across, 0.018 * x), mul(rise, 0.018 * y)))
  const ring = (u: number, r: number, h: number) => cone(r * Math.cos(TAU * u), r * Math.sin(TAU * u), h)
  grid(
    24,
    1,
    (u, v) =>
      between(pad(t + Math.sin(TAU * u) * 0.025, 0.528 + Math.cos(TAU * u) * 0.222, -0.002), ring(u, 1, 0.002), v),
    rubber
  )
  grid(24, 2, (u, v) => ring(u, 1 - 0.128 * v, 0.002 + 0.0021 * Math.sin(v * Math.PI)), outer)
  grid(24, 1, (u, v) => ring(u, 0.872 - 0.048 * v, 0.002 - v * 0.001), shadow)
  if (model === 0) {
    // A domed stainless grille inside the dark radial gasket. The narrow
    // satin inlay around it reads as a highlight, not a second lamp.
    grid(24, 1, (u, v) => ring(u, 0.824 - 0.086 * v, 0.001 + 0.001 * v), [0x64778b, pillars + 1])
    grid(24, 4, (u, v) => ring(u, 0.738 - 0.737 * v, 0.002 + 0.0038 * v * (2 - v)), [0x424858, pillars + 24])
    return
  }
  grid(24, 1, (u, v) => ring(u, 0.824 - 0.823 * v, 0.001), [0x181b24, pillars + 24])
  for (let i = -4; i <= 4; i++) {
    const y = i * 0.165
    const span = Math.sqrt(0.59 - y * y)
    grid(1, 1, (u, v) => cone(span * (2 * u - 1), y + 0.048 * v, 0.0016), [0x545867, pillars + 1])
  }
}

// The inner moulding is a return of the glass seal. A rolled welt sits
// between two recessed channels. Run the same section right into the
// header and close every strip against the window sill at the other end.
function pillar(c: Cabin, d: Side, sections: Rail[], foot: V) {
  const { grid, at, batch, start, top, header, end, glass, model, tub, classic, composite, track } = c
  const { edge } = glass.front
  const depth = tub ? 0.022 : 0.027
  const metal: Surface = [classic ? 0xb6aa9f : 0x697180, pillars + 1]
  const lining: Surface = [
    [0x373c4f, 0x302c36, 0x553538, 0x2c4141, 0x523832, 0x312942, 0x703625, 0x292c37][model],
    pillars + (composite ? 2 : classic ? 15 : finish.suede),
  ]
  const post: Post = (t, v, lift = 0) => {
    const seat = tub
      ? 0.005 + 0.017 * smooth(top, header, t)
      : 0.004 + 0.007 * clamp((t - top) / 0.011) + 0.016 * clamp((t - top - 0.011) / 0.015)
    const round = Math.sin(v * Math.PI)
    const fade = (tub ? 0.82 : 1) * (1 - smooth(top, header, t))
    const p = postEdge(c, t, d * mix(edge, 1, v))
    p[0] -= d * fade * (0.005 * round + 0.62 * lift)
    p[1] -= mix(seat, depth, v) + fade * (0.004 * round + 0.78 * lift)
    p[2] += fade * (0.004 * round + 0.47 * lift)
    return p
  }
  const bolster: Post = (t, v, lift = 0) => {
    const s = (v - 0.244) / 0.57
    const roll = composite ? 0.004 * (1 - Math.abs(2 * s - 1)) : 0.008 * Math.sin(s * Math.PI)
    return post(t, v, 0.004 + roll + lift)
  }
  const strip = (a: number, b: number, n: number, material: Surface, point: Post) => {
    for (const [t0, t1, k] of sections) grid(k, n, (u, v) => point(mix(t0, t1, u), mix(a, b, v)), material)
    if (!tub)
      grid(
        10,
        n,
        (u, v) => glass.pane(mix(header, end, u), d * mix(edge, 1, mix(a, b, v)), -depth),
        headliner(model)
      )
    for (let j = 0; j < n; j++)
      batch.tri(foot, at(point(start, mix(a, b, j / n))), at(point(start, mix(a, b, (j + 1) / n))), rubber)
  }
  const bead = (a: number, b: number, h0: number, h1: number, s: Surface, roll = 0) =>
    strip(a, b, roll ? 2 : 1, s, (t, q) => {
      const f = (q - a) / (b - a)
      return post(t, q, mix(h0, h1, f) + roll * Math.sin(f * Math.PI))
    })
  // The glazing shader already supplies the antialiased ceramic dots.
  bead(0, 0.112, 0, 0.0015, rubber, 0.0025)
  bead(0.112, 0.155, 0.0015, 0.0003, shadow)
  bead(0.155, 0.209, 0.0003, 0.004, metal, 0.001)
  bead(0.209, 0.244, 0.004, 0.004, shadow)
  strip(0.244, 0.814, 6, lining, bolster)
  bead(0.814, 0.864, 0.004, 0.0005, shadow)
  bead(0.864, 1, 0.0005, 0, tub || classic ? metal : rubber, 0.0038)
  if (track) {
    // Fasteners on the removable competition trims sit inside the cups.
    for (const y of [0.32, 0.72]) {
      const t = mix(start, top, y)
      const socket = (u: number, k: number, h: number) =>
        bolster(t + 0.009 * k * Math.sin(TAU * u), 0.54 + 0.119 * k * Math.cos(TAU * u), h)
      grid(16, 1, (u, v) => socket(u, 1 - 0.17 * v, 0.002 * v), rubber)
      grid(16, 2, (u, v) => socket(u, 0.83 - 0.82 * v, 0.002 + 0.0006 * Math.sin(v * Math.PI)), metal)
      grid(6, 1, (u, v) => socket(u, 0.38 - 0.37 * v, 0.003), shadow)
    }
  } else {
    // Keep the grille below the far mirror sight line on the upright screens.
    tweeter(c, d, bolster, mix(start, top, model === 1 ? 0.48 : classic ? 0.264 : 0.326))
    for (let t = start + 0.025; t < top - 0.018; t += 0.009)
      grid(1, 1, (u, v) => bolster(t + u * 0.005, 0.754 + v * 0.017, 0.0009), [
        classic ? 0xddb18d : model === 0 ? 0x5aa2b4 : 0x8990a4,
        pillars + 15,
      ])
  }
  return post
}

// The scuttle and roof are connected by the same compound curve as the
// outside A-pillar. Roll its inner face towards the side window and close
// the triangular sail where the rising belt line meets the post.
function cabinSide(c: Cabin, d: Side) {
  const { grid, glass, start, header, end, sill, body, composite } = c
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
    grid(n, 1, (u, v) => glass.pane(mix(a, b, u), d * gasket, -0.004 * v), rubber)
  }
  const sections: Rail[] = [
    [start, corner, 6],
    [corner, opening, 1],
    [opening, c.top, 19],
    [c.top, c.top + 0.011, 2],
    [c.top + 0.011, header, 2],
  ]
  const foot = c.at(mirror(d, sill(start)))
  const edge = pillar(c, d, sections, foot)
  const line = (t: number, v: number) => frame(t, v, -0.005)
  const lining = (t: number, v: number) => {
    const inner = t < header ? edge(t, 1) : glass.pane(t, d, -0.027)
    return between(inner, line(t, 1), v)
  }
  const rails: Rail[] = [...sections, [header, end, 10], [end, Math.min(c.doorEnd, split), 4]]
  for (const [t0, t1, n] of rails) {
    grid(n, 1, (u, v) => lining(mix(t0, t1, u), v), [0x222330, pillars + finish.suede])
    grid(n, 1, (u, v) => line(mix(t0, t1, u), mix(high, 1, v)), rubber)
    grid(n, 1, (u, v) => line(mix(t0, t1, u), low * v), rubber)
    grid(
      n,
      1,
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
    composite ? 0x292330 : 0x191d29,
    pillars + (composite ? 2 : 0),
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
  const { body, glass, top, start, header, doorEnd: end, batch, at, grid, sill, model } = c
  const { edge, columns, border } = glass.front
  const metal: Surface = model === 6 ? [0xc0b4a4, pillars + 1] : [0x30313a, pillars + 2]
  const trim: Surface = model === 6 ? [0x502e27, pillars + 15] : [0x1c1e27, pillars + 2]
  const q = (u: number) => edge * (2 * u - 1)
  const brow = (u: number, v: number) => glass.pane(mix(top, header, v), q(u), -0.005 - 0.017 * smooth(0, 1, v))
  grid(columns, 1, (u, v) => glass.pane(top, q(u), -0.005 * v), rubber)
  grid(columns, 1, (u, v) => brow(u, v * 0.25), rubber)
  grid(columns, 3, (u, v) => brow(u, 0.25 + 0.75 * v), trim)
  // Roll the cap round the top of the glass. Even the small-radius return
  // meets the turned sides of the post at the very same corner samples.
  const cap = (x: number, v: number, h = 0) => {
    const p = postEdge(c, header, x, -0.022 + 0.026 * v)
    p[2] += (0.005 * Math.sin(Math.PI * v) + h) * smooth(1, edge, Math.abs(x))
    return p
  }
  const headerTrim = (n: number, x: (u: number) => number) => {
    grid(n, 1, (u, v) => cap(x(u), v * 0.132), rubber)
    grid(n, 1, (u, v) => cap(x(u), 0.132 + v * 0.077), [0x7e8186, pillars + 1])
    grid(n, 3, (u, v) => cap(x(u), 0.209 + v * 0.624), trim)
    grid(n, 1, (u, v) => cap(x(u), 0.833 + v * 0.167), metal)
  }
  headerTrim(columns, q)
  grid(columns, 2, (u, v) => glass.pane(mix(header, top, v), q(u), 0.004 * (1 - v)), metal)
  for (const d of [-1, 1] as const) {
    const foot = at(mirror(d, sill(start)))
    const sections: Rail[] = [
      [start, top, 16],
      [top, header, 4],
    ]
    const post = pillar(c, d, sections, foot)
    for (const [a, b, n] of sections) grid(n, 2, (u, v) => postEdge(c, mix(a, b, u), d, -0.022 + 0.026 * v), metal)
    grid(16, 1, (u, v) => glass.pane(mix(start, top, u), d * edge, -0.005 * v), rubber)
    grid(16, 1, (u, v) => postEdge(c, mix(start, top, u), d * (edge + border * v), 0.004 * v), rubber)
    grid(16, 4, (u, v) => postEdge(c, mix(start, top, u), d * mix(edge + border, 1, v), 0.004), metal)
    grid(4, 1, (u, v) => postEdge(c, mix(top, header, u), d * (edge + border * v), 0.004 * mix(v, 1, u)), metal)
    grid(4, 4, (u, v) => postEdge(c, mix(top, header, u), d * mix(edge + border, 1, v), 0.004), metal)
    headerTrim(10, u => d * mix(edge, 1, u))
    // Recessed catches for the removable top.
    const latch = (u: number, v: number, h: number) =>
      cap(d * (0.602 + 0.081 * u + 0.004 * (2 * v - 1) ** 4 * (1 - 2 * u)), 0.262 + 0.502 * v, h)
    grid(6, 4, (u, v) => latch(u, v, 0.001), shadow)
    grid(6, 3, (u, v) => latch(0.061 + 0.761 * u, 0.195 + 0.601 * v, 0.001 + 0.003 * Math.sin(Math.PI * u)), [
      0x999a9c,
      pillars + 1,
    ])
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
    // Close the SP's heel over the step beside the mirror plate. The
    // XR's higher shoulder already conceals the entire post foot.
    if (model === 6) {
      const shoe = (u: number, v: number) => {
        const t = 0.054
        const pad = lip((t + 0.039 - 0.042 * u * u) / (end - start), 0.149 * u)
        pad[1] -= 0.003
        const p = between(pad, post(start + t, u, 0.002 + 0.013 * Math.sin(u * Math.PI)), v)
        p[1] += 0.005 * Math.sin(v * Math.PI)
        return p
      }
      grid(10, 3, (u, v) => shoe(u, v * 0.82), rubber)
      grid(10, 1, (u, v) => shoe(u, 0.82 + 0.18 * v), metal)
      for (const side of [0, 1]) grid(4, 1, (u, v) => between(shoe(side, u), post(start, side), 0.999 * v), rubber)
    }
    door(c, d, [[start, end, 32]])
  }
}

// Texture coordinates stay centred on the physical mirror regardless of
// how much of it is visible. Both sides present left-to-right X.
function mirrors(c: Cabin) {
  const { batch, body, at, grid, model, glass, classic } = c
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
  const silver = classic ? 0xb6b0a8 : 0x828999
  for (const d of [-1, 1] as const) {
    const g = leftMirror
    const wing = wingMount(body, d)
    const housing: Surface = model === 6 ? [0xb6b4b8, g + 1] : [0x242733, g + 2]
    grid(14, 6, wing.arm, housing)
    grid(20, 1, (u, v) => wing.pad(u, 0.226 * v), [black, g + finish.rubber])
    grid(20, 1, (u, v) => wing.pad(u, 0.226 + 0.063 * v), [silver, g + 1])
    grid(20, 2, (u, v) => wing.pad(u, 0.289 + 0.749 * v), housing)
    // The folding joint follows the swept arm instead of a vertical tube.
    const cuff = (u: number, v: number, relief: number) => {
      const t = 0.172 + 0.104 * v
      return between(wing.arm(u, t), wing.arm(u + 0.5, t), -relief)
    }
    grid(14, 1, (u, v) => cuff(u, 0, 0.094 * v), rubber)
    grid(14, 2, (u, v) => cuff(u, 0.74 * v, 0.094 + 0.024 * Math.sin(v * Math.PI)), rubber)
    grid(14, 1, (u, v) => cuff(u, 0.74 + 0.26 * v, 0.094 * (1 - v)), [silver, g + 1])
    for (const half of [0, 0.5])
      grid(
        20,
        7,
        (u, v) => wing.bowl(half + u * 0.5, v),
        half === 0 && model !== 1 && model !== 5 && model !== 6 ? paint : housing
      )
    const bead = (u: number) => wing.section(u, 0.959, 0.018)
    grid(40, 1, (u, v) => between(wing.bowl(u, 1), bead(u), v), [silver, g + 1])
    grid(40, 1, (u, v) => between(bead(u), wing.rim(u, 0.708), v), [0x22232d, g + finish.rubber])
    grid(40, 1, (u, v) => wing.rim(u, 0.708 + v * 0.292), [black, g + finish.cavity])
    lens(g + (d < 0 ? 18 : 23), (u, r) => wing.glass(d < 0 ? 0.5 - u : u, r), wing.outline)
  }
  // A bonded shoe follows the actual curvature of the windshield.
  const { t, q, anchor, stem, mount } = rearMirrorMount(glass, model)
  const g = rearMirror
  const alloy: Surface = [silver, g + 1]
  const casework: Surface = [0x212330, g + (model === 5 || model === 7 ? 2 : 0)]
  batch.tube(at(stem), at(anchor), 0.007, casework, 12, 0.009, false)
  batch.tube(at(between(stem, anchor, 0.52)), at(anchor), 0.0086, [black, g + finish.rubber], 12, 0.013)
  batch.tube(at(between(stem, anchor, 0.46)), at(between(stem, anchor, 0.52)), 0.0086, alloy, 12, 0.0086, false)
  const shoe = (u: number, r: number, inset: number) =>
    glass.pane(t + 0.018 * r * Math.cos(u * TAU), q + 0.033 * r * Math.sin(u * TAU), -inset)
  grid(20, 1, (u, v) => shoe(u, 1 - 0.126 * v, 0.001 + 0.002 * v), [black, g + finish.rubber])
  grid(20, 1, (u, v) => shoe(u, 0.874 - 0.064 * v, 0.003 + 0.002 * v), alloy)
  grid(20, 3, (u, v) => shoe(u, 0.81 - 0.809 * v, 0.014 - 0.009 * (1 - v) ** 4), casework)
  const exponent = [0.27, 0.27, 0.44, 0.18, 0.35, 0.21, 0.68, 0.14][model]
  const round = (n: number) => (Math.abs(n) < 1e-8 ? 0 : Math.sign(n) * Math.abs(n) ** exponent)
  const outline = (u: number) => [round(Math.cos(u * TAU)), round(Math.sin(u * TAU))]
  // Keep the exact optical surface. Offset the moulding in millimetres,
  // not by scaling the mirror, so the two ends aren't four times as thick.
  const section = (u: number, lip: number, dz: number, r = 1): V => {
    const [dx, dy] = outline(u)
    const x = (0.108 * 0.881 + lip) * r * dx
    const y = (0.028 * 0.881 + 0.81 * lip) * r * dy
    return mount.point(x, y, mount.surface(x, y) + dz)
  }
  grid(40, 1, (u, v) => section(u, 0.003, -0.029, 1 - 0.999 * v), [black, g])
  grid(40, 4, (u, v) => section(u, 0.003 + 0.004 * Math.sin(v * Math.PI * 0.56), -0.029 + 0.028 * v), casework)
  grid(
    40,
    1,
    (u, v) => section(u, mix(0.003 + 0.004 * Math.sin(Math.PI * 0.56), 0.0054, v), -0.001 + 0.0025 * v),
    alloy
  )
  grid(40, 1, (u, v) => section(u, 0.0054 - 0.0036 * v, 0.0015 - 0.0004 * v), [0x242630, g + finish.rubber])
  grid(40, 1, (u, v) => section(u, 0.0018 * (1 - v), 0.0011 * (1 - v)), [0x3a4156, g + finish.glass])
  lens(g + 19, (u, r) => section(u, 0, 0, r), outline)
  // A chamfered dimming switch with a recessed indicator pivots with the glass.
  const button = (u: number, v: number, z: number) =>
    mount.point((0.016 - 0.003 * v ** 3) * (2 * u - 1), -0.029 - 0.007 * v, z)
  grid(10, 4, (u, v) => button(u, v, 0.011 + 0.002 * Math.sin(v * Math.PI)), casework)
  grid(10, 1, (u, v) => button(u, 1, 0.011 - 0.009 * v), [black, g])
  for (const side of [0, 1])
    grid(4, 1, (u, v) => button(side, u, mix(0.011 + 0.002 * Math.sin(u * Math.PI), 0.002, v)), alloy)
  grid(6, 1, (u, v) => button(0.292 + u * 0.416, 0.31 + 0.454 * v, 0.0133), [black, g + finish.cavity])
  grid(5, 1, (u, v) => button(0.377 + u * 0.246, 0.418 + 0.232 * v, 0.0137), [accent[model], g + 3, 0.87])
}

function doorPanel(c: Cabin, d: Side, rails: Rail[]) {
  const { model, sill, eye, grid, classic, composite } = c
  const end = rails[rails.length - 1][1]
  const g = windowFrame
  const trim = accent[model]
  const { top, strip } = dashboardEdge(c)
  const satin: Surface = [classic ? 0xb3a79a : 0x8e99ad, g + 1]
  const leather: Surface = [
    [0x303542, 0x312a33, 0x483437, 0x243437, 0x463029, 0x262638, 0x683126, 0x252833][model],
    g + (classic ? 15 : finish.suede),
  ]
  const inlay: Surface = [
    [0x323646, 0x312935, 0x613934, 0x284243, 0x70412e, 0x343149, 0x97452f, 0x282c37][model],
    g + (classic ? 15 : model === 3 ? 24 : 2),
  ]
  const liner: Surface = [classic ? 0x34252a : 0x202431, g + finish.rubber]
  // Resolve the sweep in vehicle space. The cap meets the padded dash,
  // then turns parallel to the actual sill of each door. Keep the recess
  // under the light pipe deep enough to catch the shadow of the inlay.
  const crown = (t: number) => {
    const [, y, z] = sill(t)
    const join = 1 - smooth(0.006, composite ? 0.21 : 0.15, Math.abs(z - top[2]))
    return mix(y + 0.015, top[1] + (composite ? 0.016 : 0.01), join)
  }
  const line = (t: number) => {
    const [, y, z] = sill(t)
    const blend = clamp((z - strip[2]) / (composite ? 0.327 : 0.222))
    const waist = y - 0.044 - 0.01 * smooth(strip[2] + 0.18, eye[2], z)
    return crown(t) - mix(waist, strip[1], (1 - blend) ** 2)
  }
  const card = (t: number, drop: number, inset = 0): V => {
    const [x, , z] = sill(t)
    return [d * (x - 0.081 - inset), crown(t) - drop, z]
  }
  const span = (n: number, fn: (t: number, v: number) => V, material: Surface) => {
    for (const [a, b, k] of rails) grid(k, n, (u, v) => fn(mix(a, b, u), v), material)
  }
  const roll = (t: number, v: number): V => {
    const [x, y, z] = sill(t)
    const arc = v * Math.PI * 0.5
    const height = mix(y, crown(t), smooth(0, 0.59, v)) - 0.02 * (1 - Math.cos(arc))
    return [d * (x - 0.081 * Math.sin(arc)), height, z]
  }
  // The wipe seal and the radius on the stitched arm of the door follow
  // the glass's own samples. No flat shelf ends at the base of the pillar.
  span(
    2,
    (t, v) => {
      const p = roll(t, 0.116 * v)
      p[1] += 0.005 * Math.sin(v * Math.PI)
      return p
    },
    rubber
  )
  span(7, (t, v) => roll(t, 0.116 + 0.884 * v), leather)
  span(1, (t, v) => card(t, 0.02 + 0.005 * v, -0.003 * v), shadow)
  span(
    3,
    (t, v) => card(t, mix(0.025, line(t) - 0.01, v), -0.003 + 0.005 * v + 0.002 * Math.sin(v * Math.PI)),
    inlay
  )
  const reveal = (a: number, b: number, x: number, y: number, mat: Surface) =>
    span(1, (t, v) => card(t, line(t) + mix(a, b, v), mix(x, y, v)), mat)
  reveal(-0.01, -0.006, 0.002, 0.004, satin)
  reveal(-0.006, -0.0015, 0.004, 0.001, [0x66717e, g + 1])
  reveal(-0.0015, 0.0015, 0.001, 0.001, [trim, g + 3, classic ? 0.62 : 0.78])
  reveal(0.0015, 0.008, 0.001, -0.004, shadow)
  span(
    1,
    (t, v) => {
      const p = card(t, line(t) + 0.008, -0.004)
      p[1] = mix(p[1], floorHeight - 0.019, v)
      return p
    },
    liner
  )
  for (let t = c.station(top[2]) + 0.01; t < end - 0.008; t += 0.009)
    grid(
      1,
      1,
      (u, v) => {
        const p = roll(t + 0.0055 * u, 0.721 + 0.021 * v)
        p[0] -= d * 0.00086
        p[1] += 0.001
        return p
      },
      [classic ? 0xe3b08b : trim, g + 15, classic ? 0.93 : 0.63]
    )
  const handle = c.station(eye[2] - 0.471)
  return { card, handle, end, satin, leather, liner, inlay }
}
type Panel = ReturnType<typeof doorPanel>

// Form a pocket around the opening paddle or the fabric release.
function doorRelease(
  { grid, model, classic, composite, track }: Cabin,
  { card, handle, satin, inlay, liner }: Panel
) {
  const g = windowFrame
  const pull = (u: number, v: number, inset: number) => {
    const taper = (classic ? 0.077 : 0.038) * (2 * v - 1) ** 4
    return card(
      handle + 0.206 * mix(taper, 1 - taper, u) + (composite ? 0.038 : 0.017) * v,
      0.086 + 0.066 * v,
      inset
    )
  }
  grid(10, 6, (u, v) => pull(u, v, -0.001), shadow)
  for (const side of [0, 1]) {
    const sign = 1 - 2 * side
    const edge = (v: number) => -0.005 + 0.015 * Math.sin(v * Math.PI) + 0.005 * v
    grid(8, 4, (u, v) => pull(mix(0.022 * v, 1 - 0.022 * v, u), side + sign * 0.077 * v, edge(v)), inlay)
    grid(6, 4, (u, v) => pull(side + sign * 0.022 * v, mix(0.077 * v, 1 - 0.077 * v, u), edge(v)), inlay)
  }
  if (track) {
    const strap = (u: number, v: number, lift = 0) => {
      const arch = Math.sin(u * Math.PI)
      return pull(0.089 + 0.654 * u, 0.233 + 0.414 * v + 0.114 * arch, 0.004 + 0.044 * arch + lift)
    }
    grid(16, 3, (u, v) => strap(u, v), [model === 3 ? 0x31ba94 : model === 7 ? 0xd42928 : 0xf18a28, g + 15])
    for (const side of [0, 1]) {
      const sign = 1 - 2 * side
      grid(16, 1, (u, v) => strap(u, side + sign * 0.089 * v, 0.001), liner)
      grid(3, 1, (u, v) => strap(side + sign * 0.097 * u, 1.24 * v - 0.12, 0.002), satin)
      grid(
        8,
        1,
        (u, v) => {
          const r = 0.001 + 0.999 * v
          return strap(
            side + sign * 0.05 + 0.013 * r * Math.sin(u * TAU),
            0.5 + r * 0.139 * Math.cos(u * TAU),
            0.003
          )
        },
        shadow
      )
    }
  } else {
    // Thicken the pivot end and roll the free edge back towards the
    // recess. Keep the bright chrome confined to the upper bevel.
    const alloy: Surface = [classic ? 0x8c8176 : 0x666f80, g + 1]
    const lever = (u: number, v: number, back = 0) => {
      const lift = Math.sin(u * Math.PI)
      const turn = (2 * v - 1) ** 4
      const arch = 0.004 * Math.sin(v * Math.PI)
      const offset = mix(-0.003, 0.025, smooth(0, 0.41, u)) - 0.008 * u ** 8
      return pull(
        0.046 + (0.688 - u * 0.027 * turn) * u,
        0.182 + (0.448 - 0.112 * u) * v - 0.043 * lift,
        offset + mix(arch, -0.009, back)
      )
    }
    grid(12, 1, (u, v) => lever(u, 0.2 * v), satin)
    grid(12, 4, (u, v) => lever(u, 0.2 + 0.8 * v), alloy)
    grid(12, 1, (u, v) => lever(u, 1, v), liner)
    grid(12, 2, (u, v) => lever(u, v, 1), liner)
    grid(5, 1, (u, v) => lever(1, u, v), alloy)
    grid(12, 1, (u, v) => lever(u, 0, v), satin)
  }
  grid(4, 4, (u, v) => pull(0.801 + 0.139 * u, 0.175 + 0.641 * v, 0.003 + 0.004 * Math.sin(v * Math.PI)), [
    0x454956,
    g + 1,
  ])
  grid(1, 1, (u, v) => pull(0.83 + 0.082 * u, 0.292 + 0.062 * v, 0.008), [0xff4635, g + 3, 0.71])
}

function door(c: Cabin, d: Side, rails: Rail[]) {
  const panel = doorPanel(c, d, rails)
  doorRelease(c, panel)
  if (c.model === 5 || c.model === 7) stiffeners(c, panel)
  else {
    armrest(c, d, panel)
    lowerDoor(c, panel)
  }
}

// The LM and XR carry stiffened carbon panels in place of the padded
// armrest, speakers and window switches.
function stiffeners(c: Cabin, { card, end, handle }: Panel) {
  const { grid, model, start } = c
  const g = windowFrame
  const rail = (a: number, b: number, depth: number, bulge: number, material: Surface) =>
    grid(
      21,
      bulge ? 4 : 1,
      (u, v) => card(mix(start, end, u), mix(a, b, v), depth + bulge * Math.sin(v * Math.PI)),
      material
    )
  if (model === 7) {
    rail(0.166, 0.53, 0.002, 0, [0x24262d, g + 2])
    for (let j = 0; j < 6; j++) {
      const t = handle - 0.174 + j * 0.056
      const rib = (u: number, v: number, h: number) =>
        card(t + 0.042 * u + 0.141 * v, 0.175 + 0.156 * v, h + 0.006 * Math.sin(Math.PI * u))
      grid(4, 5, (u, v) => rib(u, v, 0.006), [0x363841, g + 2])
      grid(1, 5, (u, v) => rib(0.019 + u * 0.081, v, 0.008), [j === 0 ? accent[model] : 0x565869, g + 1])
    }
  } else {
    rail(0.166, 0.53, 0.002, 0, [0x252636, g + 2])
    for (const drop of [0.175, 0.222, 0.269]) rail(drop, drop + 0.037, 0.004, 0.011, [0x32344a, g + 2])
    for (const height of [0.107, 0.33])
      for (let i = 0; i < 4; i++) {
        const t = handle - 0.057 + 0.119 * i + (i ? 0.166 : 0)
        c.batch.tube(c.at(card(t, height, 0.003)), c.at(card(t, height, 0.008)), 0.005, [0x9a9bae, g + 1], 6)
      }
  }
}

function armrest(
  { model, grid, start, classic }: Cabin,
  d: Side,
  { handle, end, card, leather, satin, inlay, liner }: Panel
) {
  const g = windowFrame
  if (model === 6 || model === 2) {
    // Seat the vertical flutes between the waist and the armrest. The
    // lower bolster sweeps up over the woofer instead of cutting it in two.
    const bolster = (t: number, v: number, h: number) => {
      const drop = 0.312 + 0.048 * smooth(handle + 0.087, end, t)
      return card(t, mix(0.175, drop, v), h + 0.007 * Math.sin(Math.PI * v))
    }
    grid(18, 4, (u, v) => bolster(mix(start, end, u), v, 0.001), leather)
    grid(18, 1, (u, v) => bolster(mix(start, end, u), 1, 0.001 - 0.006 * v), rubber)
    grid(
      52,
      5,
      (u, v) => {
        const bevel = 0.017 * (2 * v - 1) ** 4
        const t = handle + 0.248 + bevel + u * (0.338 - 2 * bevel)
        const seam = Math.abs(Math.sin(13 * Math.PI * u))
        const arch = (1 - (2 * v - 1) ** 8) * (1 - (2 * u - 1) ** 24)
        return card(t, 0.082 + v * 0.12, -0.005 + arch * (0.01 + 0.006 * seam))
      },
      inlay
    )
  } else {
    // Padded elbow insert on the wider doors.
    grid(
      16,
      6,
      (u, v) => {
        const t = mix(handle + 0.238, end - 0.046, u) + 0.044 * v
        const pad = (1 - (2 * v - 1) ** 6) * (1 - (2 * u - 1) ** 10)
        return card(t, 0.081 + 0.121 * v, -0.006 + 0.019 * pad)
      },
      [model === 3 ? 0x283f3b : 0x34313c, g + 24]
    )
  }
  // Taper the wrist rest into the panel at both ends, supporting the
  // switch bank on a level shelf before rolling down into the pocket.
  const ledge = (u: number, v: number, lift = 0) => {
    const t = mix(handle + 0.008, end, u)
    const depth = 0.073 * smooth(0, 0.109, u) * smooth(1, 0.83, u)
    const p = card(t, 0.181 + 0.031 * u, -0.006 + (0.018 + depth) * v)
    p[1] += lift - 0.011 * v ** 5
    return p
  }
  const skirt = (u: number, v: number) => {
    const lower = card(mix(handle + 0.008, end, u), 0.286 + 0.019 * u, -0.006)
    return between(ledge(u, 1), lower, v * v)
  }
  grid(24, 5, (u, v) => ledge(u, v), leather)
  grid(24, 4, skirt, inlay)
  for (const u of [0, 1]) grid(5, 1, (a, v) => between(ledge(u, a), skirt(u, 1), v * 0.999), liner)
  const keys = d > 0 ? 1 : classic ? 2 : 4
  grid(
    keys * 3,
    3,
    (u, v) => {
      const bevel = 0.006 * (2 * v - 1) ** 4
      return ledge(0.108 + bevel + (0.059 * keys + 0.015 - 2 * bevel) * u, 0.119 + v * 0.667, 0.001)
    },
    rubber
  )
  grid(24, 1, (u, v) => ledge(0.041 + 0.918 * u, 0.81 + v * 0.032, 0.001), satin)
  for (let i = 0; i < keys; i++) {
    const a = 0.119 + 0.059 * i
    grid(2, 2, (u, v) => ledge(a + u * 0.052, 0.16 + 0.58 * v, 0.003), [black, g])
    grid(5, 2, (u, v) => ledge(a + 0.004 + u * 0.044, 0.21 + v * 0.47, 0.005 + 0.003 * Math.sin(u * Math.PI)), [
      0x464957,
      g,
    ])
    grid(1, 1, (u, v) => ledge(a + 0.012 + u * 0.004, 0.29 + v * 0.313, 0.009), [0xb9d2df, g + 3])
  }
}

function lowerDoor(c: Cabin, { handle, end, card, leather, satin, liner }: Panel) {
  const { grid, eye, composite } = c
  const g = windowFrame
  // Rolled lip and perforated grille of the 152 mm door speaker.
  const speaker = (t: number, y: number, r: number) => {
    const grille = (x: number, h: number, depth: number) => card(t + x * r, y + h * r, depth)
    const ring = (u: number, k: number, depth: number) =>
      grille(k * Math.cos(TAU * u), k * Math.sin(TAU * u), depth)
    grid(28, 2, (u, v) => ring(u, 1.078 - 0.096 * v, -0.006 + 0.02 * Math.sin(v * Math.PI * 0.5)), rubber)
    grid(28, 2, (u, v) => ring(u, 0.982 - 0.07 * v, 0.014 + 0.002 * Math.sin(v * Math.PI)), satin)
    grid(28, 1, (u, v) => ring(u, 0.912 - 0.024 * v, 0.014 - 0.002 * v), rubber)
    grid(28, 2, (u, v) => ring(u, 0.888 - 0.887 * v, 0.012), [0x131722, g + 24])
    const n = 7
    for (let i = -n; i <= n; i++) {
      const h = (0.77 * i) / n
      const width = Math.sqrt(0.76 - h * h)
      grid(3, 1, (u, v) => grille(width * (2 * u - 1), h + (0.21 * v) / n, 0.013), [0x454b5a, g])
    }
  }
  speaker(c.station(eye[2] - 0.464), 0.401, 0.076)
  // An open map pocket. Sweep the lip back into the panel beside the
  // grille and return the bottom edge well clear of the carpet.
  const bin = (u: number, v: number, h: number) => {
    const t = mix(handle + 0.11, end - 0.045, u) + 0.027 * v * (1 - 2 * u)
    const depth = (composite ? 0.062 : 0.078) * smooth(0, 0.128, u) * smooth(1, 0.892, u)
    const drop = mix(0.402 + 0.033 * (2 * u - 1) ** 4, 0.554, v)
    return card(t, drop, -0.007 + depth * (1 - v ** 4) + h)
  }
  grid(16, 3, (u, v) => bin(u, v, -0.007), shadow)
  grid(16, 2, (u, v) => bin(u, -0.014 * Math.sin(v * Math.PI), -0.007 + 0.007 * v), rubber)
  grid(16, 4, (u, v) => bin(u, v, 0), leather)
  grid(16, 1, (u, v) => bin(u, 0.072 + 0.026 * v, 0.001), liner)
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
