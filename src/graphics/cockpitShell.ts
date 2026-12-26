import { isRoadster } from '../game/catalog'
import { clamp, mix, smooth, TAU } from '../game/math'
import { canopy, rearMirrorMount, sideWindow } from '../showroom/models/carCabin'
import { cabinMounts, floorHeight } from './carProfile'
import { mirror, roadsterTub, shell } from '../showroom/models/carShell'
import { wingMount } from '../showroom/models/carTrim'
import { dashboard, dashboardCowl, dashboardEdge, dashboardTrim, surround } from './dashboard'
import { doorRelease, windowSwitches } from './doorHardware'
import {
  accent,
  black,
  finish,
  headliner as liningColor,
  headlinerDepth,
  leftMirror,
  pillars,
  rearMirror,
  panelWrap,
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

function roof({ model, grid, glass, top, header, end, at, batch }: Cabin) {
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
      // Turn the vinyl over the edge before dropping the skirt to the roof.
      // A separate skirt keeps the corner normals out of the flat insert.
      const h = (v: number) => -0.004 + 0.017 * v * (0.21 + 0.79 * v)
      grid(10, 3, (u, v) => visor(inset(u, v, 0.022), side + k * 0.027 * (1 - v), h(v)), rubber)
      grid(6, 3, (u, v) => visor(side + k * 0.011 * (1 - v), inset(u, v, 0.054), h(v)), rubber)
    }
    const pocket = (u: number, v: number, h: number) => {
      const radius = 0.015 * (2 * v - 1) ** 4
      return visor(0.203 + (0.582 - 2 * radius) * u + radius, 0.165 + 0.638 * v, -0.004 - h)
    }
    grid(8, 5, (u, v) => pocket(u, v, 0.0006), shadow)
    grid(8, 5, (u, v) => pocket(0.012 + 0.976 * u, 0.034 + 0.932 * v, 0.0018), fabric)
    grid(4, 2, (u, v) => pocket(0.439 + 0.122 * u, 0.068 + 0.072 * v, 0.0027), rubber)
    grid(6, 1, (u, v) => pocket(0.455 + 0.09 * u, 0.081 + 0.021 * v, 0.003), [0x80828c, pillars + 1])
    for (const x of [0.077, 0.87]) {
      const clip = (u: number, v: number, h: number) =>
        visor(x + 0.053 * u, 0.176 * v - 0.069, -0.009 * Math.sin(v * Math.PI) + h)
      grid(3, 6, (u, v) => clip(u, v, 0), rubber)
      grid(2, 4, (u, v) => clip(0.13 + 0.74 * u, 0.19 + 0.55 * v, -0.0011), [0x747c89, pillars + 1])
      for (const side of [0, 1]) grid(5, 1, (u, v) => clip(side, u, 0.01 * v), shadow)
    }
  }
  // The lamp pack sits between the folded visors, aft of the adhesive
  // mirror shoe. The diffuser is unlit while driving.
  const lamp = (x: number, y: number, h: number) => {
    const t = hinge + 0.052 + y
    const q = x / 0.64
    return at(glass.pane(t, q, lining(t, q) - h))
  }
  const pack: Surface = [0x252732, pillars]
  surround(
    batch,
    lamp,
    0.139,
    0.088,
    0.018,
    -0.005,
    [
      [0.002, 0.004, shadow],
      [0.006, 0.011, pack],
      [0.009, 0.012, rubber],
    ],
    pack
  )
  for (const d of [-1, 1]) {
    const lens = (x: number, y: number, z: number) => lamp(x + 0.036 * d, y, z)
    surround(
      batch,
      lens,
      0.043,
      0.039,
      0.007,
      0.009,
      [
        [0.002, 0.014, rubber],
        [0.003, 0.015, [0x8a8991, pillars + 1]],
        [0.005, 0.014, shadow],
      ],
      [0xb2a89a, pillars + finish.glass]
    )
    for (let i = -3; i <= 3; i++)
      batch.grid(1, 1, (u, v) => lens(0.004 * i + u * 0.0013, (v - 0.5) * 0.027, 0.0147), [0x84838a, pillars])
  }
  for (const y of [-0.012, 0.012])
    batch.grid(2, 2, (u, v) => lamp((u - 0.5) * 0.019, y + (v - 0.5) * 0.02, 0.014 + 0.002 * v), rubber)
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
function tweeter({ at, batch, grid, eye, model }: Cabin, d: Side, pad: Post, t: number) {
  const outer = dashboardTrim(model).satin
  const base = pad(t, 0.528)
  const up = sub(pad(t + 0.023, 0.528), pad(t - 0.023, 0.528))
  const side = sub(pad(t, 0.73), pad(t, 0.326))
  const normal = mul(unit(cross(up, side)), -d)
  const aim = unit(sub(mirror(-d, eye), base))
  const face = unit(between(normal, aim, 0.64))
  const across = mul(unit(cross(face, up)), -d)
  const rise = mul(cross(across, face), -d)
  const center = add(base, mul(normal, 0.011))
  const radius = model === 1 || model === 2 ? 0.0195 : 0.018
  const cone = (x: number, y: number, h: number) =>
    add(add(center, mul(face, h)), add(mul(across, radius * x), mul(rise, radius * y)))
  const ring = (u: number, r: number, h: number) => cone(r * Math.cos(TAU * u), r * Math.sin(TAU * u), h)
  grid(
    24,
    1,
    (u, v) =>
      between(pad(t + Math.sin(TAU * u) * 0.025, 0.528 + Math.cos(TAU * u) * 0.222, -0.002), ring(u, 1, 0.002), v),
    rubber
  )
  grid(24, 3, (u, v) => ring(u, 1 - 0.082 * v, 0.002 + 0.001 * Math.sin(v * Math.PI)), outer)
  grid(24, 1, (u, v) => ring(u, 0.918 - 0.066 * v, 0.002 - v * 0.001), shadow)
  // The holes are punched before forming the shallow dome. Project
  // the metal in metres to keep the pitch even across the centre.
  const r = (v: number) => 0.852 - 0.851 * v
  batch.grid(
    24,
    4,
    (u, v) => at(ring(u, r(v), 0.001 + 0.0028 * v * (2 - v))),
    [model === 0 ? 0x727682 : 0x656263, finish.grille],
    (_, u, v) => [radius * r(v) * Math.cos(TAU * u), radius * r(v) * Math.sin(TAU * u)]
  )
}

// The inner moulding is a return of the glass seal. A rolled welt sits
// between two recessed channels. Run the same section right into the
// header and close every strip against the window sill at the other end.
function pillar(c: Cabin, d: Side, sections: Rail[], foot: V) {
  const { grid, at, batch, start, top, header, end, glass, model, tub, classic, composite, track } = c
  const { edge } = glass.front
  const depth = tub ? 0.022 : 0.027
  const metal: Surface = [model === 6 ? 0x9e8264 : classic ? 0x826756 : 0x4e5360, pillars + 1]
  const lining: Surface = [
    [0x232c3c, 0x211c20, 0x442f29, 0x222c2c, 0x56372b, 0x2e273b, 0x78422c, 0x1d1f24][model],
    pillars + (classic ? 15 : finish.suede),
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
    const roll = (composite ? 0.005 : 0.008) * Math.sin(s * Math.PI)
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
  bead(0.155, 0.209, 0.0003, 0.004, metal, 0.00042)
  bead(0.209, 0.244, 0.004, 0.004, shadow)
  strip(0.244, 0.814, 6, lining, bolster)
  bead(0.814, 0.864, 0.004, 0.0005, shadow)
  bead(0.864, 1, 0.0005, 0, tub && classic ? metal : rubber, 0.0038)
  if (track) {
    // Fasteners on the removable competition trims sit inside the cups.
    for (const y of [0.32, 0.72]) {
      const t = mix(start, top, y)
      const center = bolster(t, 0.54)
      const up = unit(sub(bolster(t + 0.008, 0.54), bolster(t - 0.008, 0.54)))
      const axis = mul(unit(cross(up, sub(bolster(t, 0.62), bolster(t, 0.46)))), -d)
      const across = cross(axis, up)
      const socket = (u: number, k: number, h: number) =>
        add(
          add(center, mul(axis, h)),
          mul(add(mul(up, Math.sin(TAU * u)), mul(across, Math.cos(TAU * u))), 0.007 * k)
        )
      grid(16, 1, (u, v) => socket(u, 1 - 0.22 * v, -0.002 + 0.0038 * v), rubber)
      grid(16, 2, (u, v) => socket(u, 0.78 - 0.47 * v, 0.0018 + 0.0003 * v), [0x737582, pillars + 1])
      grid(16, 1, (u, v) => socket(u, 0.31 - 0.309 * v, 0.0021), metal)
      grid(6, 1, (u, v) => socket(u, 0.35 - 0.349 * v, 0.0024), shadow)
    }
  } else {
    // Keep the grille below the far mirror sight line on the upright screens.
    tweeter(c, d, bolster, mix(start, top, model === 1 ? 0.48 : classic ? 0.264 : 0.326))
  }
  if (model !== 5 && model !== 7) {
    const thread = dashboardTrim(model).stitch
    const q = model === 3 ? 0.295 : 0.747
    const seam: Surface = [thread[0], pillars + 15, model === 1 ? 0.37 : classic ? 0.84 : 0.63]
    for (let t = start + 0.025; t < top - 0.018; t += 0.0078)
      grid(1, 1, (u, v) => bolster(t + u * 0.0053, q + v * 0.017, 0.0009), seam)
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
    batch.tri(foot, at(post(start, 1)), at(lip(0, 0.131)), rubber)
    grid(
      32,
      2,
      (u, v) => {
        // Widen the wiping seal below the foot of the A-post so the
        // painted shoulder cannot peek through its inboard corner.
        const p = lip(u, mix(0.064 * smooth(0.057, 0.128, u), 0.131, v))
        p[1] += 0.002 + Math.sin(Math.PI * v) * 0.002
        return p
      },
      rubber
    )
    // A moulded foot covers the triangular join at the mirror plate.
    // The XR's higher shoulder needs a longer, narrower boot.
    {
      const shoe = (u: number, v: number) => {
        const t = model === 6 ? 0.054 : 0.063
        const pad = lip((t + 0.039 - 0.042 * u * u) / (end - start), (model === 6 ? 0.149 : 0.088) * u)
        pad[1] -= 0.002
        const p = between(pad, post(start + t, u, 0.002 + 0.013 * Math.sin(u * Math.PI)), v)
        p[1] += (model === 6 ? 0.005 : 0.002) * Math.sin(v * Math.PI)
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
    const housing: Surface = model === 6 ? [0xaaa69b, g + 1] : [0x191c23, g + 2]
    const seal: Surface = [0x13141b, g + finish.rubber]
    const enamel: Surface = model === 6 ? [0xdcc7a9, g + finish.glass] : paint
    grid(16, 8, wing.arm, model === 2 ? paint : housing)
    grid(24, 2, (u, v) => wing.pad(u, 0.23 * v), seal)
    grid(24, 1, (u, v) => wing.pad(u, 0.23 + 0.049 * v), [silver, g + 1])
    grid(24, 4, (u, v) => wing.pad(u, 0.279 + 0.721 * v), housing)
    // The folding joint follows the swept arm instead of a vertical tube.
    const cuff = (u: number, v: number, relief: number) => {
      const t = 0.172 + 0.104 * v
      return between(wing.arm(u, t), wing.arm(u + 0.5, t), -relief)
    }
    grid(16, 1, (u, v) => cuff(u, 0, 0.091 * v), seal)
    grid(16, 2, (u, v) => cuff(u, 0.64 * v, 0.091 + 0.013 * Math.sin(v * Math.PI)), seal)
    grid(16, 1, (u, v) => cuff(u, 0.64 + 0.12 * v, 0.091 + 0.012 * v), [silver, g + 1])
    grid(16, 2, (u, v) => cuff(u, 0.76 + 0.24 * v, 0.103 * (1 - v * v)), seal)
    for (const half of [0, 0.5])
      grid(
        20,
        7,
        (u, v) => wing.bowl(half + u * 0.5, v),
        model === 6 || (half === 0 && model !== 1 && model !== 5) ? enamel : housing
      )
    // Use the rolled edge of the exterior shell. Leave a narrow dark
    // gasket and a polished return around the exact convex silvering.
    const bevel: Surface = [model === 6 ? 0xded5c0 : model === 2 ? 0x86868a : 0x444956, g + 1]
    // Taper the inside of the return towards the glass. A deep vertical
    // lip here would mask the outer edge of the passenger mirror.
    const lip = (u: number, v: number) => between(wing.surround(u, v), wing.section(u, 0.957), 0.58 * v)
    const rim = (u: number, v: number) => between(lip(u, 1), wing.glass(u, 1), v)
    grid(40, 3, (u, v) => lip(u, 0.79 * v), model === 6 ? enamel : [0x1e212a, g + finish.glass])
    grid(40, 1, (u, v) => lip(u, 0.79 + 0.21 * v), bevel)
    grid(40, 1, (u, v) => rim(u, 0.71 * v), seal)
    grid(40, 1, (u, v) => rim(u, 0.71 + v * 0.29), [black, g + finish.cavity])
    lens(g + (d < 0 ? 18 : 23), (u, r) => wing.glass(d < 0 ? 0.5 - u : u, r), wing.outline)
  }
  // A bonded shoe follows the actual curvature of the windshield.
  const { t, q, anchor, stem, mount } = rearMirrorMount(glass, model)
  const g = rearMirror
  const alloy: Surface = [classic ? 0xa59d92 : 0x6e7481, g + 1]
  const casework: Surface = [0x191b24, g + (model === 5 || model === 7 ? 2 : 0)]
  batch.tube(at(stem), at(anchor), 0.007, casework, 12, 0.009, false)
  batch.tube(at(between(stem, anchor, 0.52)), at(anchor), 0.0086, [black, g + finish.rubber], 12, 0.013)
  batch.tube(at(between(stem, anchor, 0.46)), at(between(stem, anchor, 0.52)), 0.0086, alloy, 12, 0.0086, false)
  const axis = unit(sub(anchor, stem))
  const xAxis = unit(cross(axis, [0, 0, 1]))
  const yAxis = cross(xAxis, axis)
  // Spherical detent behind the case and an elastomer boot at the stem.
  grid(
    16,
    6,
    (u, v) => {
      const h = 0.003 + 0.013 * v
      const radial = add(mul(xAxis, Math.sin(u * TAU)), mul(yAxis, Math.cos(u * TAU)))
      return add(add(stem, mul(axis, h)), mul(radial, 0.008 + 0.004 * Math.sin(v * Math.PI)))
    },
    casework
  )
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
  grid(40, 2, (u, v) => section(u, 0.0054 - 0.0027 * v, 0.0015 + 0.0006 * v * (1 - v)), [
    0x191b23,
    g + finish.rubber,
  ])
  grid(40, 1, (u, v) => section(u, 0.0027 - 0.0016 * v, 0.0015 - 0.0008 * v), [black, g + finish.cavity])
  grid(40, 1, (u, v) => section(u, 0.0011 * (1 - v), 0.0007 * (1 - v)), [0x424959, g + finish.glass])
  lens(g + 19, (u, r) => section(u, 0, 0, r), outline)
  // A chamfered dimming switch with a recessed indicator pivots with the glass.
  const button = (u: number, v: number, z: number) =>
    mount.point((0.016 - 0.003 * v ** 3) * (2 * u - 1), -0.029 - 0.007 * v, z)
  grid(10, 4, (u, v) => button(u, v, 0.011 + 0.002 * Math.sin(v * Math.PI)), casework)
  grid(10, 1, (u, v) => button(u, 1, 0.011 - 0.009 * v), [black, g])
  for (const side of [0, 1])
    grid(4, 1, (u, v) => button(side, u, mix(0.011 + 0.002 * Math.sin(u * Math.PI), 0.002, v)), alloy)
  grid(6, 1, (u, v) => button(0.292 + u * 0.416, 0.31 + 0.454 * v, 0.0133), [black, g + finish.cavity])
  grid(5, 1, (u, v) => button(0.377 + u * 0.246, 0.418 + 0.232 * v, 0.0137), [accent[model], g + 3, 0.63])
  for (const x of [0.128, 0.235, 0.765, 0.872])
    grid(1, 3, (u, v) => button(x + (u - 0.5) * 0.046, 0.236 + 0.613 * v, 0.0132), [0x464a52, g])
}

// Individual stitches ride the crown of the leather instead of the
// vehicle's XZ plane. Keep the same pitch through the curved returns.
function stitchRow(c: Cabin, count: number, path: (u: number, v: number) => V, material: Surface) {
  const { batch, at } = c
  for (let i = 0; i < count; i++) {
    const a = i / count
    const b = (i + 0.68) / count
    batch.quad(at(path(a, 0)), at(path(b, 0)), at(path(b, 1)), at(path(a, 1)), material)
  }
}

function doorPanel(c: Cabin, d: Side, rails: Rail[]) {
  const { model, sill, eye, at, batch, classic, composite } = c
  const end = rails[rails.length - 1][1]
  const g = windowFrame
  const { top, strip } = dashboardEdge(c)
  const lip = dashboardCowl(model, c.glass, top).cowl(d < 0 ? 0 : 1, 1)
  const { satin, cover: leather, inset, stitch, piping, knee } = dashboardTrim(model)
  const inlay: Surface = model === 1 || model === 2 ? [inset[0], finish.quilt] : inset
  const liner: Surface = [classic ? 0x332320 : 0x1c1e26, g + finish.rubber]
  // Resolve the sweep in vehicle space. The cap meets the padded dash,
  // then turns parallel to the actual sill of each door. Keep the recess
  // under the light pipe deep enough to catch the shadow of the inlay.
  const crown = (t: number) => {
    const [, y, z] = sill(t)
    const join = 1 - smooth(0.025, composite ? 0.21 : 0.15, Math.abs(z - lip[2]))
    // Compensate for the drop of the rolled edge where it meets the
    // cowl, covering the dark return panel below its leading edge.
    return mix(y + 0.015, lip[1] + 0.0075, join)
  }
  const line = (t: number) => {
    const [, y, z] = sill(t)
    // Rise above the front corner of the latch before flattening into
    // the door. The larger track-car pull needs extra clearance here.
    const blend = smooth(strip[2] + 0.003, strip[2] + (composite ? 0.212 : 0.17), z)
    const waist = y - 0.044 - 0.01 * smooth(strip[2] + 0.18, eye[2], z)
    return crown(t) - mix(strip[1], waist, blend)
  }
  const card = (t: number, drop: number, inset = 0): V => {
    const [x, , z] = sill(t)
    return [d * (x - 0.081 - inset), crown(t) - drop, z]
  }
  // Retain every sill sample, refining the short S-bend between the dash
  // and the release. A single grid keeps the glints continuous at seams.
  const samples = [rails[0][0]]
  for (const [a, b, k] of rails)
    for (let i = 0; i < k; i++) {
      const t = mix(a, b, (i + 1) / k)
      const last = samples[samples.length - 1]
      const z = sill(last)[2]
      if (z > strip[2] - 0.06 && z < strip[2] + 0.22 && sill(t)[2] - z > 0.018) samples.push(mix(last, t, 0.5))
      samples.push(t)
    }
  const steps = samples.length - 1
  const along = (u: number) => {
    const i = Math.min(steps - 1, Math.floor(u * steps))
    return mix(samples[i], samples[i + 1], u * steps - i)
  }
  const span = (n: number, fn: (t: number, v: number) => V, material: Surface) => {
    // Project quilt seams and brushed metal along the door in metres.
    const brushed = typeof material !== 'number' && material[1] === g + 1
    const mapped = brushed || (typeof material !== 'number' && material[1] === finish.quilt)
    batch.grid(
      steps,
      n,
      (u, v) => at(fn(along(u), v)),
      brushed ? [material[0], panelWrap + 1] : material,
      mapped ? p => [p[2], p[1]] : undefined
    )
  }
  const roll = (t: number, v: number): V => {
    const [x, y, z] = sill(t)
    const arc = v * Math.PI * 0.5
    const height = mix(y, crown(t), smooth(0, 0.433, v)) - 0.02 * (1 - Math.cos(arc))
    return [d * (x - 0.081 * Math.sin(arc)), height, z]
  }
  // A soft wiping seal, thin retaining bead and a recessed welt where
  // the padded top rail rolls under. The stamped sill remains exposed.
  const bead = (a: number, b: number, lift: number, s: Surface) =>
    span(
      3,
      (t, v) => {
        const p = roll(t, mix(a, b, v))
        p[1] += lift * Math.sin(v * Math.PI)
        return p
      },
      s
    )
  bead(0, 0.083, 0.005, rubber)
  bead(0.083, 0.129, 0.0014, [classic ? 0x534c43 : 0x333744, g + finish.glass])
  span(7, (t, v) => roll(t, 0.129 + 0.871 * v), leather)
  span(1, (t, v) => card(t, 0.02 + 0.004 * v, -0.003 * v), shadow)
  span(
    3,
    (t, v) => card(t, mix(0.024, line(t) - 0.01, v), -0.003 + 0.005 * v + 0.0018 * Math.sin(v * Math.PI)),
    inlay
  )
  const reveal = (a: number, b: number, x: number, y: number, mat: Surface) =>
    span(1, (t, v) => card(t, line(t) + mix(a, b, v), mix(x, y, v)), mat)
  reveal(-0.01, -0.006, 0.002, 0.004, satin)
  reveal(-0.006, -0.003, 0.004, 0.0025, [classic ? 0x95816e : 0x606976, g + 1])
  reveal(-0.003, -0.0015, 0.0025, 0.001, shadow)
  reveal(-0.0015, 0.0015, 0.001, 0.001, piping)
  reveal(0.0015, 0.008, 0.001, -0.004, shadow)

  const handle = c.station(eye[2] - (model === 7 ? 0.504 : model === 5 ? 0.493 : 0.48))
  const lower = (t: number) => {
    if (model === 7)
      return 0.154 + 0.048 * smooth(handle - 0.179, handle + 0.026, t) * smooth(end - 0.018, end - 0.37, t)
    return model === 5 ? 0.172 : 0.203 + 0.022 * smooth(handle, end, t)
  }
  // One continuous padded panel behind the hardware. The GT carries
  // the diamond pattern down to the armrest. The track cars have a
  // separate carbon panel or stitched microsuede around the pull.
  const panel: Surface = model === 2 ? inlay : model === 5 ? inset : model === 7 || model === 3 ? leather : knee
  const insert = (t: number, v: number, h = 0) => {
    const start = line(t) + 0.008
    return card(t, mix(start, Math.max(start + 0.023, lower(t)), v), -0.004 + 0.005 * Math.sin(v * Math.PI) + h)
  }
  span(5, insert, panel)
  if (model === 6) {
    // The SP's saddle insert rolls around the front of the latch and
    // sweeps down into the narrow armrest alongside the seat bolster.
    const pad = (u: number, v: number, depth: number) => {
      const t = mix(handle - 0.068, end - 0.132, u) + 0.024 * v
      const edge = Math.max(line(t) + 0.015, 0.072) + 0.041 * (1 - u) ** 15 + 0.098 * smooth(0.638, 1, u)
      const roll = smooth(0, 0.031, u) * smooth(1, 0.934, u)
      return card(t, mix(edge, 0.211, v), mix(-0.005, depth, roll))
    }
    c.grid(32, 1, (u, v) => pad(u, 0.016 * v, -0.003 + 0.004 * v), [0x40251c, g + 15])
    c.grid(32, 2, (u, v) => pad(u, 0.016 + 0.049 * v, 0.001 + 0.003 * Math.sin(v * Math.PI * 0.5)), leather)
    c.grid(32, 5, (u, v) => pad(u, 0.065 + 0.935 * v, 0.004 + 0.002 * Math.sin(v * Math.PI)), leather)
  }
  span(
    1,
    (t, v) => {
      const p = insert(t, 1)
      p[1] = mix(p[1], floorHeight - 0.019, v)
      return p
    },
    liner
  )

  const start = c.station(top[2]) + 0.008
  const count = Math.ceil((sill(end)[2] - sill(start)[2]) / 0.007)
  const seam = (x: number, y: number): V => {
    const p = roll(mix(start, end, x), y)
    p[0] -= d * 0.00095
    p[1] += 0.001
    return p
  }
  stitchRow(c, count, (x, v) => seam(x, 0.726 + 0.023 * v), stitch)
  if (model === 1) stitchRow(c, count, (x, v) => seam(x, 0.836 + 0.022 * v), stitch)
  if (model === 3 || model === 7) {
    const thread: Surface = model === 7 ? [0xcc3b30, g + 15] : stitch
    stitchRow(
      c,
      count,
      (u, v) => {
        const t = mix(start, end, u)
        return card(t, line(t) + (model === 7 ? -0.015 : 0.013) + 0.0013 * v, model === 7 ? 0.004 : -0.0016)
      },
      thread
    )
    if (model === 7)
      for (const inset of [0.89, 0.933])
        stitchRow(c, count, (u, v) => insert(mix(start, end, u), inset + 0.011 * v, 0.0014), thread)
  }
  return { card, handle, end, satin, leather, liner, inset, stitch }
}
type Panel = ReturnType<typeof doorPanel>

function door(c: Cabin, d: Side, rails: Rail[]) {
  const panel = doorPanel(c, d, rails)
  const { card, handle } = panel
  // Form a flat, rigid mounting plane across the curved panel, aligned
  // to the local slope of each car's shoulder.
  const recess = c.model === 6 ? 0.006 : 0.001
  const a = card(handle, 0.123, recess)
  const z = c.model === 7 || c.model === 5 ? 0.163 : 0.178
  const b = card(c.station(a[2] + z), 0.123, recess)
  doorRelease(c, (x, y, depth) => {
    const p = between(a, b, 0.5 + x / z)
    p[0] -= d * depth
    p[1] += y
    return c.at(p)
  })
  if (c.model === 5) endurancePanel(c, panel)
  else if (c.model !== 7) {
    armrest(c, d, panel)
    lowerDoor(c, panel)
  }
}

// Three padded channels above the LM sill soften the edge of the carbon
// tub. Taper the leading end away from the lighting controls on the dash.
function endurancePanel(c: Cabin, { card, end, handle, leather, satin }: Panel) {
  const { grid, at, batch } = c
  const g = windowFrame
  const start = c.station(dashboardEdge(c).strip[2])
  for (let i = 0; i < 3; i++) {
    const roll = (u: number, v: number) => {
      const bevel = 0.016 * (2 * v - 1) ** 4
      const t = mix(start + 0.018 * i + bevel, end - bevel, u)
      const rise = smooth(0, 0.215, u) * smooth(1, 0.89, u)
      return card(t, 0.172 + 0.041 * (i + v), -0.006 + rise * (0.005 + 0.014 * Math.sin(v * Math.PI)))
    }
    grid(20, 6, roll, leather)
  }
  for (const t of [handle - 0.065, handle + 0.352]) {
    const fastener = (u: number, v: number, h: number) =>
      at(card(t + 0.006 * v * Math.sin(TAU * u), 0.106 + 0.005 * v * Math.cos(TAU * u), h))
    batch.grid(12, 1, (u, v) => fastener(u, 1 - 0.22 * v, 0.001 + 0.002 * v), [black, g])
    batch.grid(12, 1, (u, v) => fastener(u, 0.78 - 0.779 * v, 0.003), satin)
    batch.grid(6, 1, (u, v) => fastener(u, 0.34 - 0.339 * v, 0.0034), shadow)
  }
}

function armrest(c: Cabin, d: Side, { handle, end, card, leather, inset, liner, stitch }: Panel) {
  const { model, grid, at } = c
  const vx = model === 1
  const sp = model === 6
  const fabric: Surface = vx ? [0x47252c, windowFrame + finish.suede] : leather
  // Taper the wrist rest into the panel at both ends. The switch panel
  // sits on the flat shelf, clear of the rolled, stitched leading edge.
  const ledge = (u: number, v: number, lift = 0) => {
    const t = mix(handle - 0.033, end, u)
    // No switch bank on the SP. Taper its palm rest to clear the bucket.
    const width = sp ? mix(0.027, 0.018, smooth(0.1, 0.37, u)) : 0.076
    const depth = width * smooth(0, 0.105, u) * smooth(1, 0.83, u)
    const p = card(t, 0.181 + 0.032 * u, -0.006 + (0.018 + depth) * v)
    p[1] += lift - 0.012 * v ** 6
    return p
  }
  const skirt = (u: number, v: number) => {
    const t = mix(handle - 0.033, end, u)
    const lower = card(t, 0.271 + 0.027 * u, -0.006)
    const p = between(ledge(u, 1), lower, v * v)
    p[1] -= 0.021 * Math.sin(v * Math.PI)
    return p
  }
  grid(28, 6, (u, v) => ledge(u, v), fabric)
  grid(28, 5, skirt, model === 0 ? inset : fabric)
  for (const u of [0, 1]) grid(6, 1, (a, v) => between(ledge(u, a), skirt(u, 1), v * 0.999), liner)
  const thread = model === 0 || model === 3 || model === 4 ? [0.824, 0.952] : [sp ? 0.789 : 0.869]
  for (const q of thread)
    stitchRow(c, 84, (u, v) => ledge(0.044 + 0.881 * u, q + (sp ? 0.031 : 0.014) * v, 0.0013), stitch)
  // The SP has open sides. Its unbroken saddle-leather rail follows
  // the hand-stitched insert right down to the pull.
  if (sp) return
  const driver = d < 0
  const u = driver ? (vx ? 0.216 : 0.232) : 0.182
  const length = ledge(0.4, 0)[2] - ledge(0.1, 0)[2]
  windowSwitches(c, driver, (x, y, h) => at(ledge(u + (0.3 * x) / length, 0.437 + y / 0.094, h)))
}

function lowerDoor(c: Cabin, { handle, end, card, leather, satin, liner }: Panel) {
  const { grid, batch, at, eye, composite } = c
  const g = windowFrame
  // The circular diaphragm has a convex protective mesh, a sealing ring
  // and a slim piece of rolled brightwork. Its UVs match the tweeter.
  const speaker = (t: number, y: number, r: number) => {
    const grille = (x: number, h: number, depth: number) => card(t + x * r, y + h * r, depth)
    const ring = (u: number, k: number, depth: number) =>
      grille(k * Math.cos(TAU * u), k * Math.sin(TAU * u), depth)
    grid(28, 2, (u, v) => ring(u, 1.078 - 0.096 * v, -0.006 + 0.02 * Math.sin(v * Math.PI * 0.5)), rubber)
    grid(28, 2, (u, v) => ring(u, 0.982 - 0.07 * v, 0.014 + 0.002 * Math.sin(v * Math.PI)), satin)
    grid(28, 1, (u, v) => ring(u, 0.912 - 0.024 * v, 0.014 - 0.002 * v), rubber)
    grid(28, 1, (u, v) => ring(u, 0.888 - 0.049 * v, 0.012 - 0.002 * v), [0x383d47, g + 1])
    batch.grid(
      28,
      4,
      (u, v) => at(ring(u, 0.839 - 0.838 * v, 0.01 + 0.005 * v * (2 - v))),
      [0x52545a, finish.grille],
      p => [p[2], p[1]]
    )
  }
  speaker(c.station(eye[2] - 0.464), 0.401, 0.076)
  // An open map pocket. Sweep the lip back into the panel beside the
  // grille and return the bottom edge well clear of the carpet.
  // Leave space for the lap belt anchor in the SP's narrow tub.
  const back = end - (c.model === 6 ? 0.14 : 0.045)
  const width = c.model === 6 ? 0.029 : composite ? 0.062 : 0.078
  const bin = (u: number, v: number, h: number) => {
    const t = mix(handle + 0.11, back, u) + 0.027 * v * (1 - 2 * u)
    const depth = width * smooth(0, 0.128, u) * smooth(1, 0.892, u)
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
