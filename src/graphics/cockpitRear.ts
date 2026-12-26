import { isRoadster } from '../game/catalog'
import { mix, smooth, TAU } from '../game/math'
import { canopy, sideWindow } from '../showroom/models/carCabin'
import { cabinMounts } from './carProfile'
import { roadsterTub, shell } from '../showroom/models/carShell'
import { accent, black, carbon, finish, headliner, headlinerDepth, pillars, steel, windowFrame } from './interior'
import { sub, type Batch, type Surface, type V } from './mesh'

const rubber: Surface = [0x181a22, pillars + finish.rubber]
const between = (a: V, b: V, t: number): V => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

// Work in the exterior shell's longitudinal and transverse parameters. The
// dashboard and this rear assembly share the same origin and roof lining.
function rear(batch: Batch, model: number) {
  const body = shell(model)
  const glass = canopy(body)
  const { eye } = cabinMounts[model]
  const back = body.p.roof[2]
  const start = eye[2] + 0.14,
    front = eye[2] + 0.45
  const { start: header, edge } = glass.rear
  const end = glass.rear.end - 0.032
  const lining: Surface = [headliner[model], pillars + finish.suede]
  const panel: Surface = [
    [0x303340, 0x302e39, 0x513438, 0x253336, 0x573629, 0x343049][model],
    windowFrame + (model === 1 || model === 5 ? 2 : model === 2 || model === 4 ? 15 : finish.suede),
  ]
  const at = (p: V) => sub(p, eye)
  const grid = (nx: number, ny: number, point: (u: number, v: number) => V, mat: Surface) =>
    batch.grid(nx, ny, (u, v) => at(point(u, v)), mat)
  // Feather the trim to fit the short gap where the hatch meets the deck.
  const fade = (t: number) => smooth(end, end - 0.183, t)
  const deck = (t: number, q: number, lift = 0) => glass.base(t, q, 0.007 + 0.014 * fade(t) + lift)
  return { batch, model, body, glass, start, front, back, header, end, edge, lining, panel, at, grid, fade, deck }
}
type Rear = ReturnType<typeof rear>

function surround(c: Rear) {
  const { model, glass, start, back, header, edge, grid, lining, end, fade, deck } = c
  const q = (u: number) => edge * (2 * u - 1)
  // Tuck the GT headlining up under the leading louvre. Its shallow rake
  // otherwise puts the padded edge directly in front of the glass.
  const depth = (t: number, x: number) =>
    model === 2 ? 0.027 - 0.015 * smooth(back - 0.154, back, t) : headlinerDepth(model, t, x)
  const roof = (t: number, x: number) => glass.pane(t, x, -depth(t, x))
  const { columns } = glass.rear
  grid(columns, 8, (u, v) => roof(mix(start, back, v), q(u)), lining)
  grid(columns, 3, (u, v) => glass.pane(mix(back, header, v), q(u), mix(-depth(back, q(u)), -0.005, v)), rubber)
  grid(columns, 2, (u, v) => between(glass.pane(end, q(u), -0.005), deck(end, q(u)), v), rubber)
  for (const d of [-1, 1]) {
    const { split, post, closing, end: corner, low, high, frame } = sideWindow(c.body, glass, d)
    const inset = (t: number, v: number) => {
      const p = glass.pane(t, d * mix(edge, 1, v))
      const turn = smooth(back, header, t)
      const curve = Math.sin(Math.PI * v) * fade(t) * turn
      // Wrap the trim inside the quarter-panel flange as the hatch narrows.
      const flange = 0.017 * v ** 4 * smooth(corner - 0.09, corner + 0.1, t)
      p[0] -= d * (curve * (model === 1 || model === 5 ? 0.026 : 0.012) + flange)
      p[1] -= mix(depth(back, mix(edge, 1, v)), 0.005 + 0.022 * fade(t) * v, turn) + 0.011 * curve
      return p
    }
    grid(8, 8, (u, v) => roof(mix(start, back, u), d * mix(edge, 1, v)), lining)
    const band = (a: number, b: number, n: number, s: Surface) => {
      for (const [t0, t1, k] of [
        [back, header, 2],
        [header, end, 20],
      ])
        grid(k, n, (u, v) => inset(mix(t0, t1, u), mix(a, b, v)), s)
    }
    band(0, 0.086, 1, rubber)
    band(0.086, 0.154, 1, [model === 2 || model === 4 ? 0xb6aa9f : 0x596073, pillars + 1])
    band(0.154, 0.186, 1, [black, pillars + finish.cavity])
    band(0.186, 1, 7, c.panel)
    const rail = (t: number) => deck(t, d * 0.93)
    const arch = (t: number) => (t < back ? roof(t, d) : inset(t, 1))
    const seal = (t: number, v: number) => frame(t, v, -0.008)
    for (const [lo, hi, n] of [
      [start, split, 8],
      [split, post, 3],
      [post, closing, 10],
    ]) {
      const time = (u: number) => mix(lo, hi, u)
      grid(n, 2, (u, v) => between(arch(time(u)), seal(time(u), 1), v), lining)
      grid(n, 1, (u, v) => seal(time(u), mix(high, 1, v)), rubber)
      grid(n, 1, (u, v) => seal(time(u), low * v), rubber)
      grid(n, 3, (u, v) => between(seal(time(u), 0), rail(time(u)), v), c.panel)
    }
    grid(6, 7, (u, v) => frame(mix(split, post, u), v, -0.008 - 0.023 * Math.sin(Math.PI * u)), lining)
    // Close the cut edge of the rear quarter window against the C-pillar.
    const side = (t: number, v: number) => between(rail(t), arch(t), v)
    grid(6, 3, (u, v) => between(seal(closing, u), side(closing, u), v), lining)
    grid(16, 6, (u, v) => side(mix(closing, end, u), v), c.panel)
    grid(8, 2, (u, v) => between(inset(end, u), deck(end, d * mix(edge, 0.93, u)), v), rubber)
    grid(
      14,
      3,
      (u, v) => {
        const p = rail(mix(start, c.front + 0.06, u))
        p[1] -= 0.338 * v
        p[0] -= d * 0.038 * v
        return p
      },
      c.panel
    )
  }
}

function upholstery(c: Rear) {
  const { deck, front, end, grid, model, panel } = c
  const classic = model === 2
  // A rounded front bolster folds over the shelf below the seat backs.
  const roll = (u: number, v: number, lift = 0) => {
    const q = 0.744 * (2 * u - 1)
    const taper = smooth(0.75, 0.6, Math.abs(q))
    return deck(front + 0.172 * v + 0.036 * q * q, q, lift + 0.018 * Math.sin(Math.PI * v) * taper)
  }
  grid(32, 8, (u, v) => roll(u, v), panel)
  grid(32, 1, (u, v) => roll(u, 0.809 + 0.044 * v, 0.001), rubber)
  for (let j = 0; j < 143; j++)
    grid(1, 1, (u, v) => roll(0.032 + 0.00655 * j + 0.0038 * u, 0.764 + 0.009 * v, 0.0015), [
      accent[model],
      windowFrame + 15,
    ])
  if (classic) {
    // Pleated leather inserts echo the fluting on the GT's door cards.
    for (let i = -5; i <= 5; i++)
      grid(
        4,
        8,
        (u, v) =>
          deck(
            front + 0.19 + 0.314 * v,
            0.037 * (i - 0.46 + 0.92 * u),
            0.001 + 0.005 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v)
          ),
        [0x442c30, windowFrame + 15]
      )
  } else {
    // The R7's lift-out shelf has a flush finger pull behind the speakers.
    const release = (u: number, v: number, lift: number) => {
      const bevel = 0.013 * Math.max(0, 1 - 5 * Math.min(v, 1 - v)) ** 2
      return deck(front + 0.423 + 0.056 * v, (0.091 - bevel) * (2 * u - 1), lift)
    }
    grid(6, 8, (u, v) => release(u, v, 0.002), rubber)
    grid(
      6,
      4,
      (u, v) => release(0.055 + 0.89 * u, 0.096 + 0.337 * v, 0.003 + 0.006 * Math.sin(Math.PI * v)),
      [0x585e71, 1]
    )
    grid(4, 2, (u, v) => release(0.16 + 0.68 * u, 0.526 + 0.319 * v, 0.003), [0x141820, windowFrame])
  }
  // Air returns immediately below the heated glass.
  for (const d of [-1, 1]) {
    const vent = (u: number, v: number, lift: number) =>
      deck(end - 0.195 + 0.049 * v, d * (0.126 + 0.332 * u), lift)
    grid(10, 3, (u, v) => vent(u, v, 0.002), rubber)
    for (let i = 0; i < 4; i++)
      grid(
        10,
        1,
        (u, v) => vent(0.018 + 0.964 * u, 0.117 + 0.224 * i + v * 0.085, 0.0036),
        classic ? [0x66605b, 1] : [0x474d60, windowFrame]
      )
  }
}

function shelf(c: Rear) {
  const { deck, front, end, grid, model, panel } = c
  const mat: Surface = [
    [0x292c3a, 0x232632, 0x37262a, 0x1a2529, 0x422922, 0x242235][model],
    windowFrame + (model === 1 || model === 5 ? 2 : 15),
  ]
  grid(32, 20, (u, v) => deck(mix(front, end, v), 0.93 * (2 * u - 1)), mat)
  // Wrap the stamped ledge between the seats, with a narrow padded spine
  // in the gap between their inner bolsters.
  grid(32, 5, (u, v) => deck(mix(front - 0.092, front, v), 0.93 * (2 * u - 1), -0.011), [
    0x181a25,
    windowFrame + 15,
  ])
  const spine = (u: number, v: number, lift = 0) => {
    const inset = 0.111 + 0.026 * smooth(0.56, 1, v)
    return deck(mix(c.start, front, v), (2 * u - 1) * inset, -0.011 + lift + 0.007 * Math.sin(Math.PI * u))
  }
  grid(12, 8, (u, v) => spine(u, v), panel)
  for (const d of [0.065, 0.913]) {
    grid(1, 8, (u, v) => spine(d + 0.022 * u, v, 0.001), rubber)
    grid(1, 8, (u, v) => spine(d + 0.007 + 0.008 * u, v, 0.0014), [accent[model], windowFrame + 15])
  }
  grid(
    32,
    4,
    (u, v) => {
      const p = deck(front, 0.93 * (2 * u - 1))
      p[1] -= 0.237 * v
      p[2] -= 0.022 * Math.sin(Math.PI * v)
      return p
    },
    panel
  )
  for (const d of [-1, 1]) {
    grid(
      16,
      5,
      (u, v) =>
        deck(
          mix(front, end, u),
          d * (0.736 + 0.19 * v),
          0.014 * Math.sin(v * Math.PI) * c.fade(mix(front, end, u))
        ),
      panel
    )
    grid(12, 1, (u, v) => deck(mix(front, end - 0.187, u), d * (0.747 + 0.005 * v), 0.005), [
      accent[model],
      windowFrame + 15,
    ])
  }
}

// Shallow grilles sit on a tangent to the upholstered parcel shelf. The GT
// has oval 6 x 9 speakers with transverse ribs. The R7 uses round two-way units.
function speakers(c: Rear) {
  const { model, deck, grid } = c
  const classic = model === 2 || model === 4
  const t = model === 4 ? 1.144 : classic ? 1.012 : 0.995
  for (const d of [-1, 1]) {
    const q = d * (classic ? 0.416 : 0.437)
    const [x, y, z] = deck(t, q)
    const slope = (a: V, b: V, axis: number) => (b[1] - a[1]) / (b[axis] - a[axis])
    const pitch = slope(deck(t - 0.07, q), deck(t + 0.07, q), 2)
    const roll = slope(deck(t, q - 0.08), deck(t, q + 0.08), 0)
    const w = model === 4 ? 0.155 : classic ? 0.127 : 0.099,
      h = model === 4 ? 0.071 : classic ? 0.087 : 0.099
    const point = (u: number, v: number, lift: number): V => [
      x + w * u,
      y + pitch * h * v + roll * w * u + lift,
      z + h * v,
    ]
    const disc = (u: number, r: number, lift: number) => point(Math.cos(TAU * u) * r, Math.sin(TAU * u) * r, lift)
    const ring = (outer: number, inner: number, lo: number, hi: number, s: Surface) =>
      grid(36, 1, (u, v) => disc(u, mix(outer, inner, v), mix(lo, hi, v)), s)
    ring(1.05, 1, -0.003, 0.008, rubber)
    ring(1, 0.977, 0.008, 0.012, steel)
    ring(0.977, 0.896, 0.012, 0.012, classic ? [0x96928a, 1] : [0x424b61, 1])
    ring(0.896, 0.843, 0.012, 0.008, rubber)
    ring(0.843, 0.001, 0.008, 0.012, [0x171925, windowFrame + 24])
    const n = classic ? 7 : 13
    for (let j = -n; j <= n; j++) {
      const center = (0.777 * j) / n
      grid(
        6,
        2,
        (u, v) => {
          const a = center + ((v - 0.5) * 0.415) / n
          const b = (2 * u - 1) * Math.sqrt(0.835 ** 2 - a * a)
          return point(b, a, 0.009 + 0.004 * (1 - a * a - b * b) + 0.001 * Math.sin(Math.PI * v))
        },
        classic ? [0x777678, 1] : [0x43495d, windowFrame]
      )
    }
    if (classic) {
      for (const pos of [-0.31, 0.31])
        grid(
          3,
          4,
          (u, v) => point(pos + 0.028 * (u - 0.5), (v - 0.5) * 1.62, 0.014 + 0.002 * Math.sin(Math.PI * u)),
          steel
        )
    } else {
      ring(0.245, 0.211, 0.014, 0.017, steel)
      ring(0.211, 0.001, 0.017, 0.019, [0x252938, 2])
      for (const a of [0.125, 0.375, 0.625, 0.875]) {
        const p = disc(a, 0.936, 0.012)
        c.batch.tube(c.at(p), c.at([p[0], p[1] + 0.001, p[2]]), 0.0022, rubber, 6)
      }
    }
  }
}

// Both mid-engine cars have a fire barrier in place of the soft luggage
// shelf. A folded upper flange and sealed service cover sit below the
// window, clear of the intake plenums under the exterior glass.
function engineBarrier(c: Rear) {
  const { deck, front, grid } = c
  const flange = (u: number, v: number, lift = 0) => {
    const q = 0.905 * (2 * u - 1)
    return deck(front + 0.089 * v, q, lift + (0.029 + 0.016 * q * q) * Math.sin(Math.PI * v) ** 0.72)
  }
  grid(32, 10, (u, v) => flange(u, v), carbon)
  grid(32, 2, (u, v) => flange(u, 0.127 + 0.055 * v, 0.001), steel)
  grid(32, 2, (u, v) => flange(u, 0.202 + 0.021 * v, 0.001), [accent[c.model], windowFrame + 15])
  grid(32, 3, (u, v) => flange(u, 0.415 + 0.227 * v, 0.001), rubber)
  const hatch = (u: number, v: number, lift: number) =>
    deck(front + 0.134 + 0.399 * v, (u * 2 - 1) * (0.601 - 0.092 * v), lift)
  grid(20, 12, (u, v) => hatch(u, v, 0.002), rubber)
  grid(20, 12, (u, v) => hatch(0.009 + 0.982 * u, 0.019 + 0.961 * v, 0.005), [0x3c424d, 2])
  for (const d of [-1, 1]) {
    const grille = (u: number, v: number, lift: number) =>
      hatch(0.5 + d * (0.064 + 0.365 * u), 0.115 + 0.771 * v, lift)
    grid(6, 6, (u, v) => grille(u, v, 0.007), rubber)
    const fins = c.model === 5 ? 6 : 9
    for (let i = 0; i < fins; i++) {
      const slat = (u: number, v: number, lift: number) =>
        grille(
          0.034 + 0.932 * u,
          c.model === 5 ? 0.026 + 0.14 * i + 0.134 * u + 0.106 * v : 0.032 + 0.105 * i + 0.065 * v,
          0.013 - 0.005 * v + lift
        )
      grid(6, 2, (u, v) => slat(u, v, 0), [0x444d5e, 1])
      grid(6, 1, (u, v) => slat(u, 0, -0.006 * v), rubber)
      grid(6, 1, (u, v) => slat(u, 0.075 * v, 0.0003), steel)
    }
    for (const v of [0.083, 0.501, 0.917]) {
      const p = hatch(0.5 + d * 0.462, v, 0.005)
      const bolt = (h: number) => c.at([p[0], p[1] + h, p[2]])
      c.batch.tube(bolt(-0.0005), bolt(0.002), 0.006, steel, 8)
      c.batch.tube(bolt(0.002), bolt(0.0025), 0.003, rubber, 6)
    }
  }
}

// Triangulate the RS rear suspension towers at sill height. All three
// hardpoints follow the shelf, below the driver's view through the hatch.
function strutBrace(c: Rear) {
  const { batch, deck, at } = c
  const shoe = (t: number, q: number, h: number) => {
    const point = (lift: number) => at(deck(t, q, lift))
    batch.tube(point(-0.015), point(0.016), 0.074, carbon, 16, 0.066)
    batch.tube(point(0.016), point(h + 0.017), 0.052, [0x385b57, 1], 12, 0.036)
    batch.tube(point(h + 0.017), point(h + 0.024), 0.014, steel, 6)
    return point(h)
  }
  const centre = shoe(1.405, 0, 0.041)
  const left = shoe(0.789, -0.674, 0.082)
  const right = shoe(0.789, 0.674, 0.082)
  for (const [a, b] of [
    [left, right],
    [left, centre],
    [right, centre],
  ]) {
    batch.tube(a, b, 0.018, [0x37b79c, 1], 12)
    for (const t of [0.096, 0.869]) {
      batch.tube(between(a, b, t), between(a, b, t + 0.035), 0.021, carbon, 12)
      batch.tube(between(a, b, t + 0.008), between(a, b, t + 0.014), 0.022, steel, 12)
    }
  }
}

// A shoulder check already renders the exterior hoops or fairings and the
// painted deck. Finish the near side of that exact cut behind the seats.
function openBulkhead(b: Batch, model: number) {
  const body = shell(model)
  const { back, edge } = roadsterTub(body)
  const { eye } = cabinMounts[model]
  const leather = model === 6
  const panel: Surface = leather ? [0x773522, 15] : carbon
  const welt: Surface = leather ? [0xf0c189, 15] : [0xe0ff08, 15]
  const point = (u: number, drop: number, depth: number) => {
    const p = body.top(back, edge(back) * (2 * u - 1))
    return sub([p[0], p[1] - drop, p[2] - depth], eye)
  }
  b.grid(32, 6, (u, v) => point(u, v * 0.36, 0.016 + 0.013 * Math.sin(Math.PI * v)), panel)
  b.grid(32, 8, (u, v) => point(u, 0.009 - 0.014 * Math.sin(Math.PI * v), 0.022 * v - 0.002), panel)
  b.grid(32, 1, (u, v) => point(u, 0.021 + 0.004 * v, 0.021), welt)
  b.grid(32, 1, (u, v) => point(u, 0.032 + 0.007 * v, 0.023), steel)
  const [x, y, z] = point(0.5, 0.107, 0.032)
  if (leather) {
    b.tube([x, y, z + 0.011], [x, y, z], 0.057, [0x171925, windowFrame + 24], 28)
    b.ring([x, y, z - 0.002], 0.058, 0.054, steel, 32)
    for (let j = -5; j <= 5; j++) {
      const h = 0.008 * j
      b.box(x, y + h, z - 0.002, 2 * Math.sqrt(0.05 ** 2 - h ** 2), 0.003, 0.003, steel)
    }
  } else {
    b.box(x, y, z, 0.179, 0.091, 0.013, [black, windowFrame + finish.cavity])
    for (let j = -5; j <= 5; j++) {
      const u = x + j * 0.014
      b.beam([u - 0.01, y - 0.037, z - 0.009], [u + 0.01, y + 0.037, z - 0.009], 0.008, 0.005, [0x4f5262, 1])
    }
  }
}

export function cockpitRear(b: Batch, model: number) {
  if (isRoadster(model)) return openBulkhead(b, model)
  const c = rear(b, model)
  surround(c)
  shelf(c)
  if (model === 1 || model === 5) engineBarrier(c)
  else if (model === 3) strutBrace(c)
  else {
    upholstery(c)
    speakers(c)
  }
}
