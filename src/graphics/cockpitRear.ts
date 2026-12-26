import { isRoadster } from '../game/catalog'
import { mix, smooth, TAU } from '../game/math'
import { canopy, sideWindow } from '../showroom/models/carCabin'
import { cabinMounts, floorHeight } from './carProfile'
import { roadsterTub, shell } from '../showroom/models/carShell'
import { accent, black, carbon, finish, headliner, headlinerDepth, pillars, steel, windowFrame } from './interior'
import { cross, sub, unit, type Batch, type Surface, type V } from './mesh'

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
    [0x242d40, 0x31232d, 0x49302a, 0x223134, 0x56382c, 0x302a41][model],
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
    // The upholstered return and the quarter window meet at different
    // stations. Fold the piping across both cut edges, including the
    // narrowing corner where the glass runs into the parcel shelf.
    grid(
      24,
      4,
      (u, v) => {
        const t = mix(post, end, u)
        const p = arch(t)
        const arc = Math.PI * v * 0.5
        const radius = 0.008 * (0.6 + 0.4 * fade(t))
        p[0] -= d * radius * (1 - Math.sin(arc))
        p[1] -= radius * (1 - Math.cos(arc))
        return p
      },
      [model === 2 || model === 4 ? 0x3c2822 : 0x191d26, pillars + 15]
    )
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
  grid(32, 12, (u, v) => roll(u, v), panel)
  grid(32, 4, (u, v) => roll(u, 0.787 + 0.116 * v, 0.0012 + 0.0016 * Math.sin(Math.PI * v)), rubber)
  grid(32, 3, (u, v) => roll(u, 0.82 + 0.052 * v, 0.0034 + 0.0015 * Math.sin(Math.PI * v)), [
    model === 0 ? 0x253752 : classic ? 0x815538 : 0x925232,
    windowFrame + 15,
  ])
  for (let j = 0; j < 143; j++)
    grid(1, 1, (u, v) => roll(0.032 + 0.00655 * j + 0.0038 * u, 0.742 + 0.011 * v, 0.0015), [
      accent[model],
      windowFrame + 15,
    ])
  if (classic) {
    // The leather between the vintage speakers carries the same pattern
    // as the door cards. Its hem follows the crown of the padded insert.
    const inset = (u: number, v: number, lift: number) => {
      const t = 2 * u - 1
      const cut = 1 - 0.128 * (2 * v - 1) ** 8
      return deck(front + 0.194 + 0.323 * v, 0.199 * t * cut, lift + 0.011 * (1 - t ** 6) * Math.sin(Math.PI * v))
    }
    grid(16, 8, (u, v) => inset(u, v, 0.002), rubber)
    const origin = c.at([0, 0, 0])
    c.batch.grid(
      16,
      8,
      (u, v) => c.at(inset(0.026 + 0.948 * u, 0.028 + 0.944 * v, 0.0035)),
      [0x56372d, finish.quilt],
      p => [p[0] - origin[0], p[2] - origin[2]]
    )
    for (const e of [0, 1]) {
      grid(12, 2, (u, v) => inset(0.013 + u * 0.974, 0.016 + 0.961 * e + 0.009 * v, 0.0039), [0x916742, 15])
      grid(10, 2, (u, v) => inset(0.013 + e * 0.961 + 0.009 * v, 0.016 + 0.968 * u, 0.0039), [0x916742, 15])
    }
  } else if (model === 4) {
    // Horizontal, closely spaced flutes match the saddle seat inserts.
    for (let j = 0; j < 6; j++)
      grid(
        12,
        4,
        (u, v) => {
          const crest = Math.sin(Math.PI * v)
          return deck(
            front + 0.214 + 0.045 * (j + v),
            0.192 * (2 * u - 1),
            0.002 + 0.009 * crest * (1 - (2 * u - 1) ** 6)
          )
        },
        [0x573326, windowFrame + 15]
      )
  } else {
    // The R7's lift-out shelf has a flush finger pull behind the speakers.
    const release = (u: number, v: number, lift: number) => {
      const bevel = 0.013 * Math.max(0, 1 - 5 * Math.min(v, 1 - v)) ** 2
      return deck(front + 0.423 + 0.056 * v, (0.091 - bevel) * (2 * u - 1), lift)
    }
    grid(8, 8, (u, v) => release(u, v, 0.002), [black, finish.cavity])
    for (const e of [0, 1])
      grid(4, 4, (u, v) => release(e * 0.948 + 0.052 * u, v, 0.002 + 0.003 * Math.sin(Math.PI * u)), [0x444957, 1])
    grid(
      6,
      4,
      (u, v) => release(0.055 + 0.89 * u, 0.096 + 0.337 * v, 0.003 + 0.009 * Math.sin(Math.PI * v)),
      [0x585e71, 1]
    )
    grid(4, 2, (u, v) => release(0.16 + 0.68 * u, 0.526 + 0.319 * v, 0.003), [0x141820, windowFrame])
  }
  // Air returns immediately below the heated glass.
  for (const d of [-1, 1]) {
    const vent = (u: number, v: number, lift: number) =>
      deck(end - 0.195 + 0.049 * v, d * (0.126 + 0.332 * u), lift)
    grid(10, 3, (u, v) => vent(u, v, 0.002), [black, finish.cavity])
    for (const e of [0, 1])
      grid(10, 2, (u, v) => vent(u, e * 0.93 + 0.07 * v, 0.002 + 0.0019 * Math.sin(Math.PI * v)), [0x444756, 1])
    for (let i = 0; i < 4; i++)
      grid(
        10,
        1,
        (u, v) => vent(0.018 + 0.964 * u, 0.117 + 0.224 * i + v * 0.085, 0.0036),
        classic ? [0x66605b, 1] : [0x474d60, windowFrame]
      )
  }
}

// Roll the front edge of the parcel shelf down into the transmission
// tunnel. It remains visible between the two seats in the parked view.
function bulkheadPanel(b: Batch, model: number, edge: (u: number) => V, cover: Surface) {
  const bottom = floorHeight - cabinMounts[model].eye[1] + 0.047
  const face = (u: number, drop: number, lift = 0) => {
    const p = edge(u)
    const x = 2 * u - 1
    const radius = (Math.min(drop / 0.019, 1) * Math.PI) / 2
    p[0] += x * 0.019 * smooth(0.13, 0.39, drop)
    p[1] -= drop
    p[2] += 0.014 * x ** 4 * smooth(0, 0.041, drop) - 0.009 * Math.sin(radius) - lift
    return p
  }
  const panel = (u: number, v: number) => face(u, (edge(u)[1] - bottom) * v * v)
  b.grid(12, 10, panel, cover)
  for (const e of [0, 1]) {
    b.grid(
      3,
      7,
      (u, v) => {
        const p = panel(e, v)
        p[0] += (2 * e - 1) * 0.061 * u
        p[2] += 0.095 * u * u
        return p
      },
      rubber
    )
    b.grid(1, 9, (u, v) => face(0.061 + 0.862 * e + 0.017 * u, 0.026 + 0.375 * v, 0.0016), rubber)
  }
  if (!isRoadster(model)) {
    // Recessed release in the lid, with a brushed thumb edge.
    const lip = (u: number, v: number, h: number) =>
      face(0.5 + 0.402 * (u - 0.5) * (1 - 0.1 * (2 * v - 1) ** 6), 0.052 + 0.023 * v, h)
    b.grid(6, 4, (u, v) => lip(u, v, 0.002), [black, finish.cavity])
    b.grid(6, 3, (u, v) => lip(0.038 + 0.924 * u, 0.077 + 0.43 * v, 0.003 + 0.002 * Math.sin(Math.PI * v)), [
      model === 2 ? 0x917454 : 0x545563,
      1,
    ])
    b.grid(12, 1, (u, v) => face(0.078 + 0.844 * u, 0.114 + 0.002 * v, 0.0016), rubber)
  }
  return face
}

function shelf(c: Rear) {
  const { deck, front, end, grid, model, panel } = c
  const mat: Surface = [
    [0x202739, 0x241f27, 0x362522, 0x192326, 0x3e2921, 0x262230][model],
    windowFrame + (model === 1 || model === 5 ? 2 : model === 0 || model === 3 ? finish.suede : 15),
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
  bulkheadPanel(c.batch, model, u => c.at(spine(u, 0)), panel)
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

// Span both sides of each aperture with a rigid gasket. A centre tangent
// cuts through the outboard edge on the S9's rising wheel arches.
function speakers(c: Rear) {
  const { model, deck, grid } = c
  const classic = model === 2 || model === 4
  const t = model === 4 ? 1.144 : classic ? 1.012 : 0.995
  for (const d of [-1, 1]) {
    const q = d * (model === 4 ? 0.394 : classic ? 0.416 : 0.437)
    const [x, y, z] = deck(t, q)
    const slope = (a: V, b: V, axis: number) => (b[1] - a[1]) / (b[axis] - a[axis])
    const pitch = slope(deck(t - 0.07, q), deck(t + 0.07, q), 2)
    const w = model === 4 ? 0.134 : classic ? 0.127 : 0.099,
      h = model === 4 ? 0.077 : classic ? 0.087 : 0.099
    const span = (1.05 * w * q) / x
    const a = deck(t, q - span),
      e = deck(t, q + span)
    const roll = (e[1] - a[1] - pitch * (e[2] - a[2])) / (e[0] - a[0])
    const rise = Math.max(0, a[1] - y + (x - a[0]) * roll + (z - a[2]) * pitch)
    const point = (u: number, v: number, lift: number): V => [
      x + w * u,
      y + rise + pitch * h * v + roll * w * u + lift,
      z + h * v,
    ]
    const disc = (u: number, r: number, lift: number) => point(Math.cos(TAU * u) * r, Math.sin(TAU * u) * r, lift)
    const ring = (outer: number, inner: number, lo: number, hi: number, s: Surface) =>
      grid(36, 1, (u, v) => disc(u, mix(outer, inner, v), mix(lo, hi, v)), s)
    const rim: Surface = [model === 2 ? 0xb18a5a : model === 4 ? 0x8e8a84 : 0x495369, 1]
    ring(1.072, 1.044, -rise - 0.005, 0.004, rubber)
    ring(1.044, 1, 0.004, 0.007, [0x2e333d, 1])
    ring(1, 0.978, 0.007, 0.011, steel)
    ring(0.978, 0.916, 0.011, 0.013, rim)
    ring(0.916, 0.896, 0.013, 0.011, steel)
    ring(0.896, 0.843, 0.011, 0.006, rubber)
    ring(0.843, 0.001, 0.006, 0.012, [0x171925, windowFrame + 24])
    const n = model === 4 ? 6 : classic ? 8 : 11
    for (let j = -n; j <= n; j++) {
      const center = (0.777 * j) / n
      grid(
        6,
        2,
        (u, v) => {
          const a = center + ((v - 0.5) * 0.415) / n
          const b = (2 * u - 1) * Math.sqrt(0.835 ** 2 - a * a)
          return point(b, a, 0.0078 + 0.005 * (1 - a * a - b * b) + 0.0017 * Math.sin(Math.PI * v))
        },
        classic ? [model === 2 ? 0x705d48 : 0x464851, 1] : [0x363c4c, windowFrame]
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
      ring(0.259, 0.233, 0.012, 0.017, rubber)
      ring(0.233, 0.209, 0.017, 0.019, steel)
      ring(0.209, 0.001, 0.019, 0.022, [0x252938, 2])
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
  const lm = c.model === 5
  const hatch = (u: number, v: number, lift: number) => {
    const bevel = 0.026 * (2 * v - 1) ** 12
    return deck(front + 0.134 + 0.399 * v, (u * 2 - 1) * (0.601 - 0.092 * v - bevel), lift)
  }
  grid(20, 12, (u, v) => hatch(u, v, 0.002), rubber)
  grid(20, 12, (u, v) => hatch(0.009 + 0.982 * u, 0.019 + 0.961 * v, 0.006), [lm ? 0x282632 : 0x292629, 2])
  // Folded edge of the removable panel and a pressed rib between the banks.
  for (const e of [0, 1]) {
    grid(
      18,
      3,
      (u, v) => hatch(0.018 + 0.964 * u, 0.024 + 0.932 * e + 0.02 * v, 0.0065 + 0.002 * Math.sin(Math.PI * v)),
      [0x60616a, 1]
    )
    grid(
      12,
      3,
      (u, v) => hatch(0.011 + 0.969 * e + 0.009 * v, 0.044 + 0.91 * u, 0.0065 + 0.002 * Math.sin(Math.PI * v)),
      [0x60616a, 1]
    )
  }
  const rib = (u: number, v: number, lift: number) =>
    hatch(
      0.5 + (u - 0.5) * (lm ? 0.038 + 0.036 * v : 0.026 + 0.046 * (1 - v)),
      0.057 + 0.889 * v,
      0.0072 + lift + 0.012 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v)
    )
  grid(8, 8, (u, v) => rib(0.091 + u * 0.818, v, 0), carbon)
  for (const e of [0, 1]) grid(2, 8, (u, v) => rib(e * 0.909 + u * 0.091, v, 0), [0x575861, 1])
  grid(2, 8, (u, v) => rib(0.446 + 0.108 * u, v, 0.0007), [accent[c.model], 15])

  for (const d of [-1, 1]) {
    const grille = (u: number, v: number, lift: number) =>
      hatch(0.5 + d * (0.064 + 0.365 * u), 0.115 + 0.771 * v, lift)
    grid(8, 6, (u, v) => grille(u, v, 0.007), [black, finish.cavity])
    for (const e of [0, 1]) {
      grid(8, 3, (u, v) => grille(0.972 * e + 0.028 * v, u, 0.007 + 0.007 * Math.sin(Math.PI * v)), [0x3f4149, 1])
      grid(8, 2, (u, v) => grille(u, 0.979 * e + 0.021 * v, 0.007 + 0.004 * Math.sin(Math.PI * v)), [
        0x242631,
        finish.rubber,
      ])
    }
    const fins = lm ? 6 : 9
    for (let i = 0; i < fins; i++) {
      const slat = (u: number, v: number, lift: number) =>
        grille(
          0.034 + 0.932 * u,
          lm ? 0.026 + 0.14 * i + 0.134 * u + 0.106 * v : 0.042 + 0.105 * i + 0.074 * v,
          0.019 - 0.011 * v + 0.002 * Math.sin(Math.PI * v) + lift
        )
      grid(7, 3, (u, v) => slat(u, v, 0), [lm ? 0x44455c : 0x514547, 1])
      grid(7, 1, (u, v) => slat(u, 0, -0.012 * v), rubber)
      grid(7, 2, (u, v) => slat(u, 0.095 * v, 0.0005 + 0.001 * Math.sin(Math.PI * v)), steel)
      for (const e of [0, 1]) grid(3, 1, (u, v) => slat(e, u, (-0.012 + 0.011 * u) * v), rubber)
    }
    for (const v of [0.083, 0.501, 0.917]) {
      const p = hatch(0.5 + d * 0.462, v, 0.006)
      const bolt = (h: number) => c.at([p[0], p[1] + h, p[2]])
      c.batch.tube(bolt(-0.0005), bolt(0.002), 0.009, rubber, 10, 0.008)
      c.batch.tube(bolt(0.002), bolt(0.004), 0.0067, steel, 8, 0.0059)
      c.batch.tube(bolt(0.004), bolt(0.0045), 0.003, rubber, 6)
    }
  }
}

// Triangulate the RS rear suspension towers at sill height. All three
// hardpoints follow the shelf, below the driver's view through the hatch.
function strutBrace(c: Rear) {
  const { batch, deck, at } = c
  // A continuous radius on the fasteners and sleeves keeps a moving
  // highlight on the long round tube instead of flat polygon bands.
  const turned = (a: V, b: V, r: number, end: number, surface: Surface) => {
    const axis = unit(sub(b, a))
    const right = unit(cross(axis, Math.abs(axis[1]) < 0.98 ? [0, 1, 0] : [0, 0, 1]))
    const up = cross(axis, right)
    batch.grid(
      18,
      1,
      (u, v) => {
        const p = between(a, b, v),
          radius = mix(r, end, v),
          x = radius * Math.cos(TAU * u),
          y = radius * Math.sin(TAU * u)
        for (let i = 0; i < 3; i++) p[i] += x * right[i] + y * up[i]
        return p
      },
      surface
    )
  }
  const shoe = (t: number, q: number, h: number) => {
    const point = (lift: number) => at(deck(t, q, lift))
    const cap = point(h + 0.015)
    turned(point(-0.018), point(0.008), 0.079, 0.073, rubber)
    turned(point(0.008), point(0.016), 0.073, 0.067, [0x363d40, 1])
    turned(point(0.016), point(0.017), 0.067, 0.05, carbon)
    turned(point(0.017), cap, 0.05, 0.036, [0x385b57, 1])
    turned(cap, point(h + 0.018), 0.036, 0.013, [0x566560, 1])
    batch.tube(point(h + 0.017), point(h + 0.023), 0.015, steel, 6)
    batch.tube(point(h + 0.023), point(h + 0.024), 0.007, rubber, 6)
    for (let i = 0; i < 4; i++) {
      const bolt = (lift: number) => {
        const p = point(lift),
          a = (TAU * (i + 0.5)) / 4
        p[0] += 0.0585 * Math.cos(a)
        p[2] += 0.0585 * Math.sin(a)
        return p
      }
      batch.tube(bolt(0.016), bolt(0.022), 0.0058, steel, 6, 0.0048)
    }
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
    const bar = (start: number, end: number, r: number, s: Surface, rEnd = r) =>
      turned(between(a, b, start), between(a, b, end), r, rEnd, s)
    bar(0, 1, 0.017, [0x2da184, 1])
    for (const t of [0.096, 0.846]) {
      bar(t, t + 0.01, 0.017, steel, 0.021)
      bar(t + 0.01, t + 0.048, 0.021, carbon)
      bar(t + 0.048, t + 0.058, 0.021, steel, 0.017)
      bar(t + 0.016, t + 0.021, 0.0215, [0x6f827b, 1])
      bar(t + 0.036, t + 0.041, 0.0215, [0x6f827b, 1])
    }
  }
  // Binding across the leading edge of the rear mat, below the brace.
  const bound = (u: number, v: number, h: number) =>
    deck(c.front + 0.05 + 0.105 * v, (u * 2 - 1) * 0.732, h + 0.01 * Math.sin(Math.PI * v))
  c.grid(28, 6, (u, v) => bound(u, v, 0.001), [0x242b31, finish.suede])
  c.grid(28, 2, (u, v) => bound(u, 0.71 + 0.051 * v, 0.002), [0x394744, 15])
  c.grid(28, 2, (u, v) => bound(u, 0.72 + 0.011 * v, 0.0026), [0x529b87, 15])
}

// The SP's exterior already supplies the silver arches and their feet.
// Give each tube a dark compression boot, and bind the folded hood cover
// just in front of its existing chrome snaps.
function roadsterBoot(b: Batch, body: ReturnType<typeof shell>, eye: V) {
  const z = 0.686
  for (const x of [-0.53, -0.17, 0.17, 0.53]) {
    const foot = body.top(z, x / (1.125 * body.width(z)), 0.035)[1]
    const collar = (bottom: number, top: number, r: number, end: number, bump: number, mat: Surface) =>
      b.grid(
        20,
        3,
        (u, v) => {
          const radius = mix(r, end, v) + bump * Math.sin(Math.PI * v)
          return sub(
            [x + radius * Math.cos(TAU * u), foot + mix(bottom, top, v), z + radius * Math.sin(TAU * u)],
            eye
          )
        },
        mat
      )
    collar(0.015, 0.023, 0.036, 0.03, 0.001, [0x565663, 1])
    collar(0.023, 0.035, 0.03, 0.025, 0.0024, rubber)
    collar(0.035, 0.038, 0.025, 0.0233, 0.0014, steel)
  }
  const cover = (u: number, v: number, lift: number) => {
    const x = 2 * u - 1
    const t = mix(0.751, 0.948 - 0.092 * x ** 4, v)
    const fold = 0.006 * Math.sin(v * Math.PI) + 0.003 * Math.sin(Math.PI * x) ** 2
    return sub(body.top(t, 0.59 * x, 0.039 + fold + lift), eye)
  }
  b.grid(40, 8, (u, v) => cover(u, v, 0), [0x282329, 15])
  for (const e of [0, 1]) {
    b.grid(40, 2, (u, v) => cover(u, e, -0.012 * v), rubber)
    b.grid(10, 2, (u, v) => cover(e, u, -0.012 * v), rubber)
    b.grid(40, 3, (u, v) => cover(u, 0.974 * e + 0.026 * v, 0.001 + 0.0015 * Math.sin(v * Math.PI)), [0x513024, 15])
  }
  for (let j = 0; j < 136; j++) {
    const t = (j + 0.2) / 136
    b.quad(
      cover(t, 0.921, 0.0007),
      cover(t + 0.0047, 0.921, 0.0007),
      cover(t + 0.0047, 0.929, 0.0007),
      cover(t, 0.929, 0.0007),
      [0xd7af80, finish.suede]
    )
  }
}

// The exposed spine fits inside the 244 mm gap between the XR fairings.
// Both ends return into the carbon deck, ahead of the exterior inlet.
function spyderSpine(b: Batch, body: ReturnType<typeof shell>, eye: V) {
  const pad = (u: number, v: number, lift: number) => {
    const taper = 0.096 - 0.016 * v - 0.017 * (2 * v - 1) ** 8
    const t = 0.466 + 0.438 * v
    return sub(body.top(t, (u * 2 - 1) * taper, 0.019 + 0.013 * Math.sin(Math.PI * v) + lift), eye)
  }
  b.grid(10, 16, (u, v) => pad(u, v, 0), [0x1b1d24, finish.rubber])
  for (const e of [0, 1]) {
    b.grid(16, 2, (u, v) => pad(e, u, -0.018 * v), rubber)
    b.grid(10, 2, (u, v) => pad(u, e, -0.007 * v), rubber)
    b.grid(16, 3, (u, v) => pad(0.902 * e + 0.098 * v, u, 0.004 * Math.sin(Math.PI * v)), [0x545764, 1])
    b.grid(16, 1, (u, v) => pad(0.108 + 0.767 * e + 0.017 * v, u, 0.0008), [0xabc42c, 15])
    for (const v of [0.074, 0.926]) {
      const p = (h: number) => pad(0.188 + 0.624 * e, v, h)
      b.tube(p(-0.001), p(0.002), 0.0065, steel, 8, 0.0054)
      b.tube(p(0.002), p(0.0025), 0.0029, rubber, 6)
    }
  }
  b.grid(8, 12, (u, v) => pad(0.179 + 0.642 * u, 0.139 + v * 0.722, 0.002), [black, finish.cavity])
  for (let j = 0; j < 8; j++) {
    const blade = (u: number, v: number, lift: number) =>
      pad(
        0.189 + u * 0.622,
        0.161 + j * 0.085 + 0.056 * v,
        0.008 - 0.005 * v + lift + 0.0018 * Math.sin(Math.PI * v)
      )
    b.grid(6, 3, (u, v) => blade(u, v, 0), carbon)
    b.grid(6, 1, (u, v) => blade(u, 0, -0.006 * v), [0x3e4350, 1])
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
  const top = (u: number): V => {
    const p = point(0.5, 0.031, 0)
    p[0] += 0.109 * (2 * u - 1)
    p[1] -= 0.016 * (2 * u - 1) ** 6
    p[2] = 0.176 + 0.011 * (2 * u - 1) ** 4
    return p
  }
  const lid = (u: number, v: number, h = 0) => {
    const p = between(top(u), point(0.385 + 0.23 * u, 0.025, 0.013), v)
    p[1] += h + 0.008 * Math.sin(Math.PI * v)
    return p
  }
  b.grid(12, 6, (u, v) => lid(u, v), panel)
  for (const e of [0, 1]) {
    b.grid(6, 3, (u, v) => lid(e, u, -0.118 * v), rubber)
    b.grid(6, 1, (u, v) => lid(0.081 + 0.824 * e + 0.014 * v, u, 0.002), welt)
  }
  const face = bulkheadPanel(b, model, top, panel)
  const [x, y, z] = face(0.5, 0.104, 0.006)
  if (leather) {
    roadsterBoot(b, body, eye)
    b.tube([x, y, z + 0.011], [x, y, z], 0.057, [0x171925, windowFrame + 24], 28)
    b.ring([x, y, z - 0.002], 0.058, 0.054, steel, 32)
    for (let j = -5; j <= 5; j++) {
      const h = 0.008 * j
      b.box(x, y + h, z - 0.002, 2 * Math.sqrt(0.05 ** 2 - h ** 2), 0.003, 0.003, steel)
    }
  } else {
    spyderSpine(b, body, eye)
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
