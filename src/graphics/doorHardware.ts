import { mix, smooth, TAU } from '../game/math'
import type { Cabin } from './cockpitShell'
import { dashboardTrim, surround, type Mount } from './dashboard'
import { black, finish, panelWrap, windowFrame } from './interior'
import { sub, type Batch, type Surface, type V } from './mesh'

const g = windowFrame
const shadow: Surface = [black, g + finish.cavity]
const seal: Surface = [0x191b20, g + finish.rubber]
const key: Surface = [0x33363e, g]
const bright: Surface = [0xbfc1c6, g + 1]
const alloy: Surface = [0x7a7d82, g + 1]
const engraving: Surface = [0xc5d0da, g + 3, 0.79]

// Work in the plane of the hardware. Local X runs rearwards, +Y up the
// door (or across the armrest), +Z out of the recess towards the occupant.
const offset =
  (at: Mount, x: number, y: number): Mount =>
  (u, v, h) =>
    at(x + u, y + v, h)

function screw(b: Batch, at: Mount) {
  const circle = (u: number, r: number, z: number) => at(r * Math.cos(TAU * u), r * Math.sin(TAU * u), z)
  b.grid(12, 1, (u, v) => circle(u, 0.0047 - 0.0007 * v, 0.017 + 0.0006 * v), bright)
  b.grid(12, 1, (u, v) => circle(u, 0.004 - 0.0006 * v, 0.0176 - 0.0005 * v), shadow)
  b.grid(12, 1, (u, v) => circle(u, 0.0034 - 0.00339 * v, 0.0171 + 0.0006 * v), alloy)
  b.grid(6, 1, (u, v) => circle(u, 0.0017 - 0.00169 * v, 0.0178), shadow)
}

// The LM has two clamped ends and a leather tab. The XR has a red loop
// returning through the forward slot, and two screws at the rear anchor.
function pullStrap(b: Batch, model: number, at: Mount) {
  const lm = model === 5
  const hem: Surface = [lm ? 0xff9f3f : 0xf43a33, g + 15]
  const tape: Surface = [lm ? 0xff831f : 0xff2528, finish.webbing]
  const half = lm ? 0.014 : 0.0155
  const path = (u: number, v: number, h = 0) => {
    const sag = Math.sin(u * Math.PI)
    return at(
      0.065 - 0.13 * u + 0.016 * sag * (2 * u - 1),
      mix(-0.002, 0.008, u) - (lm ? 0.01 : 0.008) * sag + v * half,
      0.011 + 0.032 * sag + 0.001 * (1 - v * v) + h
    )
  }
  // The two selvedges turn over into the reverse of the webbing. Its
  // weave follows the length of the bowed strap instead of the door.
  for (const z of [0, -0.0018])
    b.grid(
      18,
      3,
      (u, v) => path(u, 2 * v - 1, z),
      tape,
      (_, u, v) => [2 * v * half, 0.155 * u + 0.0036 * Math.sin(u * TAU)]
    )
  for (const side of [-1, 1]) b.grid(18, 1, (u, v) => path(u, side, -0.0018 * v), hem)
  if (lm) {
    const tab = offset(at, 0.077, -0.002)
    surround(b, tab, 0.026, 0.04, 0.004, 0.002, [[0.002, 0.012, seal]], [0x302432, g + 15])
    b.grid(1, 1, (u, v) => tab(0.011 * u, -0.0007 + 0.0014 * v, 0.0125), hem)
  } else {
    surround(
      b,
      offset(at, -0.068, 0.007),
      0.014,
      0.037,
      0.004,
      0.003,
      [
        [0.002, 0.012, seal],
        [0.003, 0.009, shadow],
      ],
      shadow
    )
  }
  for (const d of lm ? [-1, 1] : [1]) {
    const foot = offset(at, d * 0.066, d === 1 ? -0.002 : 0.008)
    surround(b, foot, lm ? 0.017 : 0.022, lm ? 0.036 : 0.041, 0.0035, 0.002, [
      [0.0006, 0.0148, seal],
      [0.0012, 0.016, alloy],
      [0.002, 0.017, bright],
    ])
    // A flat, milled clamping plate. Keep the brush grain parallel to
    // the long side of the pressing even when the door is curved.
    b.grid(
      1,
      1,
      (u, v) => foot((u - 0.5) * (lm ? 0.013 : 0.018), (v - 0.5) * (lm ? 0.032 : 0.037), 0.017),
      [0x8f9195, panelWrap + 1],
      p => [p[1], p[2]]
    )
    for (const y of lm ? [0] : [-0.011, 0.011]) screw(b, offset(foot, 0, y))
  }
}

// The pull has a wide stepped pivot, a narrow running edge and a rolled
// underside. Keep real clearance for fingers behind the free end.
function releaseLever(b: Batch, model: number, at: Mount) {
  const vx = model === 1
  const muscle = model === 4
  const material: Surface = [model === 6 ? 0xc4b197 : model === 2 ? 0xaaa397 : 0xa6a6aa, panelWrap + 1]
  const lever = (u: number, v: number, z: number) => {
    const hinge = 1 - smooth(0.053, 0.296, u)
    const tab = model === 0 || model === 3 ? smooth(0.743, 0.87, u) : 0
    const upper = vx ? 0.013 + 0.004 * hinge : mix(muscle ? 0.001 : -0.003, 0.02, hinge) + 0.018 * tab
    const lower = (vx ? -0.012 : -0.018) + 0.013 * hinge + 0.002 * u
    const corner = 0.0024 * (2 * v - 1) ** 4 * (1 - 2 * u)
    const x = mix(-0.063, vx ? 0.047 : 0.065, u) - (vx ? 0.001 : 0.006) * v * u + corner
    const height = mix(lower, upper, v)
    const depth = 0.013 + (vx ? 0.015 : 0.014) * smooth(0, 0.41, u) - 0.002 * u ** 8
    return at(x, height, depth + z)
  }
  const strip = (a: number, height: number, start: number, end: number, finish: Surface) =>
    b.grid(
      20,
      1,
      (u, v) => lever(u, mix(a, height, v), mix(start, end, v)),
      finish,
      p => [p[2], p[1]]
    )
  strip(0, 0, -0.009, -0.002, seal)
  strip(0, 0.108, -0.002, 0, alloy)
  strip(0.108, 0.851, 0, 0.0007, material)
  strip(0.851, 1, 0.0007, -0.0008, bright)
  strip(1, 1, -0.0008, -0.009, alloy)
  strip(1, 0, -0.009, -0.009, seal)
  for (const side of [0, 1]) {
    const section = [
      [0, -0.002],
      [0.108, 0],
      [0.851, 0.0007],
      [1, -0.0008],
    ]
    for (let i = 1; i < section.length; i++) {
      const [a, h] = section[i - 1],
        [z, k] = section[i]
      b.grid(1, 1, (u, v) => lever(side, mix(a, z, u), mix(mix(h, k, u), -0.009, v)), alloy)
    }
  }
  if (muscle) {
    // Split between the fixed casting and the movable return.
    b.grid(1, 1, (u, v) => lever(0.088 + 0.007 * u, 0.11 + 0.725 * v, 0.001), seal)
  } else if (vx) {
    const lock = offset(at, 0.065, 0)
    surround(b, lock, 0.021, 0.047, 0.003, 0.003, [[0.0016, 0.013, seal]], key)
    b.grid(1, 1, (u, v) => lock((u - 0.5) * 0.017, 0.008 + 0.0021 * v, 0.0134), [0xff402a, g + 3, 0.67])
  }
}

// Sew around the S9's tapered pull. Follow the chords of the casting,
// spacing stitches in world space so the wide end doesn't stretch them.
function pullSeam(b: Batch, frame: Mount, thread: Surface) {
  const edge = (i: number, v: number) => {
    const quadrant = Math.floor(i / 5)
    const a = (quadrant + (i % 5) / 4) * TAU * 0.25
    const x = quadrant === 0 || quadrant === 3 ? 0.071 : -0.071
    const y = quadrant < 2 ? 0.0165 : -0.0165
    const r = 0.0153 - 0.0012 * v
    return frame(x + r * Math.cos(a), y + r * Math.sin(a), 0.01285 + 0.0008 * v)
  }
  for (let i = 0; i < 20; i++) {
    const next = (i + 1) % 20
    const a = edge(i, 0),
      b0 = edge(next, 0),
      c = edge(i, 1),
      d = edge(next, 1)
    const count = Math.max(1, Math.round(Math.hypot(...sub(b0, a)) / 0.007))
    const point = (p: V, q: V, t: number): V => [mix(p[0], q[0], t), mix(p[1], q[1], t), mix(p[2], q[2], t)]
    for (let j = 0; j < count; j++) {
      const u = (j + 0.16) / count
      const v = (j + 0.84) / count
      b.quad(point(a, b0, u), point(a, b0, v), point(c, d, v), point(c, d, u), thread)
    }
  }
}

export function doorRelease({ batch: b, model, composite }: Cabin, at: Mount) {
  const strap = model === 5 || model === 7
  const { cover, knee, stitch } = dashboardTrim(model)
  const pad: Surface = model === 1 ? [0x49232c, g + finish.suede] : model === 7 ? knee : cover
  const rim: Surface = model === 3 || model === 6 ? alloy : seal
  const frame: Mount = (x, y, depth) => {
    const sweep = model === 4 ? 0.031 * smooth(0.061, 0.087, x) * (0.5 - y / 0.071) : 0
    return at(x - (strap ? 0.085 : composite ? 0.49 : 0.34) * y + sweep, y, depth)
  }
  const pocket: Surface = strap ? [0x181820, g + finish.suede] : [0x16171a, g + finish.rubber]
  surround(
    b,
    frame,
    strap ? 0.196 : 0.18,
    0.071,
    model === 4 ? 0.019 : model === 6 ? 0.017 : 0.012,
    -0.007,
    [
      [0.001, 0.005, shadow],
      [0.003, 0.012, pad],
      [0.006, 0.014, model === 3 || model === 6 ? bright : pad],
      [0.0075, 0.013, rim],
      [0.009, 0.009, seal],
      [0.011, 0.005, shadow],
    ],
    pocket
  )
  if (strap) pullStrap(b, model, at)
  else releaseLever(b, model, frame)
  if (model === 4) pullSeam(b, frame, stitch)
}

function mirrorDial(b: Batch, at: Mount) {
  const circle = (u: number, r: number, h: number) => at(Math.cos(TAU * u) * r, Math.sin(TAU * u) * r, h)
  b.grid(20, 1, (u, v) => circle(u, 0.017 - 0.002 * v, 0.004 + 0.002 * v), shadow)
  b.grid(32, 1, (u, v) => circle(u, 0.0145 + Math.cos(16 * TAU * u) * 0.00045, 0.005 + 0.005 * v), alloy)
  b.grid(20, 1, (u, v) => circle(u, 0.0148 - 0.001 * v, 0.01 + 0.001 * v), bright)
  b.grid(20, 1, (u, v) => circle(u, 0.0138 - 0.01379 * v, 0.011), key)
  for (const a of [0, 0.25, 0.5, 0.75])
    b.tri(circle(a - 0.045, 0.007, 0.0114), circle(a, 0.011, 0.0114), circle(a + 0.045, 0.007, 0.0114), engraving)
}

export function windowSwitches({ model, batch: b }: Cabin, driver: boolean, at: Mount) {
  const vx = model === 1
  const width = driver ? (vx ? 0.122 : 0.144) : 0.052
  surround(
    b,
    at,
    width,
    0.053,
    0.009,
    -0.004,
    [
      [0.0013, 0.002, seal],
      [0.0026, 0.003, vx ? bright : alloy],
      [0.0042, 0.004, key],
    ],
    seal
  )
  const count = driver ? (vx ? 3 : 2) : 1
  for (let i = 0; i < count; i++)
    for (const y of driver && !vx ? [-0.0106, 0.0106] : [0]) {
      const x = (i - (count - 1) * 0.5) * 0.035 + (driver && !vx ? 0.013 : 0)
      const rocker = offset(at, x, y)
      const w = y ? 0.0185 : 0.032
      surround(b, rocker, 0.031, w, 0.0034, 0.003, [
        [0.001, 0.005, shadow],
        [0.002, 0.007, key],
      ])
      const face = (x: number, y: number, h = 0) => rocker(x, y, 0.007 + 0.003 * (1 - (x / 0.0135) ** 2) + h)
      b.grid(4, 1, (u, v) => face(0.027 * (u - 0.5), (w - 0.004) * (v - 0.5)), key)
      for (const side of [-1, 1])
        b.grid(
          4,
          1,
          (u, v) => {
            const x = 0.027 * (u - 0.5)
            const y = side * (w - 0.004) * 0.5
            return face(x, y, -0.003 * v * (1 - (x / 0.0135) ** 2) - 0.001 * v)
          },
          seal
        )
      // Window with a sloping edge, diagonal reflection and a separate sill.
      for (const d of [-1, 1]) {
        b.grid(
          1,
          1,
          (u, v) => face(d * (0.004 + 0.0008 * u) * (1 - v * 0.22), (v - 0.5) * 0.007, 0.0006),
          engraving
        )
        b.grid(
          1,
          1,
          (u, v) => face((u - 0.5) * (d < 0 ? 0.0094 : 0.0074), d * (0.0029 + 0.0008 * v), 0.0006),
          engraving
        )
      }
      b.grid(1, 1, (u, v) => face((u - 0.5) * 0.0064, 0.0033 * u - 0.002 + 0.0008 * v, 0.0006), engraving)
      b.grid(1, 1, (u, v) => face((u - 0.5) * 0.009, -0.0053 + 0.0008 * v, 0.0006), engraving)
    }
  if (driver && !vx) {
    mirrorDial(b, offset(at, -0.043, 0))
    const lock = offset(at, 0.056, 0)
    surround(
      b,
      lock,
      0.014,
      0.033,
      0.003,
      0.003,
      [
        [0.001, 0.006, shadow],
        [0.002, 0.008, key],
      ],
      key
    )
    b.grid(1, 1, (u, v) => lock((u - 0.5) * 0.0055, 0.0042 + v * 0.0037, 0.0083), engraving)
    b.grid(
      8,
      1,
      (u, v) => {
        const angle = u * Math.PI
        const r = 0.0013 + 0.0007 * v
        return lock(Math.cos(angle) * r, 0.0078 + Math.sin(angle) * r, 0.0083)
      },
      engraving
    )
    b.grid(1, 1, (u, v) => lock((u - 0.5) * 0.0055, -0.009 + v * 0.0012, 0.0083), [0x91ecf1, g + 3, 0.64])
  }
}
