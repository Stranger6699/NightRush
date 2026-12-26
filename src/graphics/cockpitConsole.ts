import { mix, TAU } from '../game/math'
import { cabinMounts, floorHeight, instrumentScale } from './carProfile'
import { type Mount, surround } from './dashboard'
import { accent, black, consoleFrame, finish } from './interior'
import type { Batch, Surface, V } from './mesh'

const g = consoleFrame
const recess: Surface = [0x090b10, g + finish.cavity]
const rubber: Surface = [0x171920, g + finish.rubber]
const glass: Surface = [0x0d1014, g + finish.glass]
const bright: Surface = [0xc7c8cc, g + 1]
const pewter: Surface = [0x706e6b, g + 1]
const print: Surface = [0xf0ece2, g + 3, 0.72]

// Coordinates on the selector plate, from the driver's side to the
// passenger's. Every inscription, bevel and switch follows the plate tilt.
function rectangle(b: Batch, at: Mount, x: number, y: number, z: number, w: number, h: number, mat: Surface) {
  b.grid(1, 1, (u, v) => at(x + (u - 0.5) * w, y + (v - 0.5) * h, z), mat)
}

function icon(b: Batch, at: Mount, id: number, ink: Surface) {
  const mark = (x: number, y: number, w: number, h: number) => rectangle(b, at, x, y, 0.0003, w, h, ink)
  const arc = (x: number, y: number, r: number, angle: number, span: number) =>
    b.grid(
      12,
      1,
      (u, v) => {
        const a = angle + span * u
        return at(x + Math.cos(a) * (r + 0.0016 * v), y + Math.sin(a) * (r + 0.0016 * v), 0.0003)
      },
      ink
    )
  if (id === 0 || id === 1) {
    // Door locks. The open shackle is displaced laterally.
    mark(0, -0.0016, 0.011, 0.0068)
    arc(id ? -0.004 : 0, 0.0013, 0.0035, 0, Math.PI)
  } else if (id === 2) {
    arc(0, 0, 0.003, 0, TAU)
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8
      mark(0.007 * Math.cos(a), 0.007 * Math.sin(a), 0.0022, 0.0022)
    }
  } else if (id === 3) {
    arc(0, 0, 0.006, -2.3, 3.9)
    mark(0.0033, 0.0051, 0.0056, 0.002)
    mark(0.005, 0.0035, 0.002, 0.004)
  } else {
    mark(0, 0.005, 0.015, 0.0016)
    mark(0, -0.005, 0.015, 0.0016)
    for (const side of [-1, 1]) mark(side * 0.0067, 0, 0.0016, 0.009)
    if (id === 4) mark(0, 0, 0.012, 0.0014)
  }
}

function rocker(b: Batch, at: Mount, x: number, y: number, w: number, h: number, model: number, id: number) {
  const rally = model === 3
  const spyder = model === 7
  const lift = rally ? 0.012 : 0.007
  const key: Mount = (dx, dy, d) => at(x + dx, y + dy, d + 0.12 * dy)
  // A shallow chamfer around a real raised switch, with an independent
  // boot. The XR uses long black rockers with narrow aluminium handles.
  surround(
    b,
    key,
    w,
    h,
    0.003,
    0,
    [
      [0.0006, lift - 0.0013, rubber],
      [0.002, lift, [0x4b4c50, g + 1]],
    ],
    [0x25252a, g + finish.rubber]
  )
  if (spyder) {
    rectangle(b, key, 0, 0.007, lift + 0.0003, 0.031, 0.009, recess)
    b.grid(
      1,
      4,
      (u, v) => key(0.024 * (u - 0.5), 0.004 + v * 0.006, lift + 0.001 + 0.002 * Math.sin(v * Math.PI)),
      bright
    )
    return
  }
  if (rally) rectangle(b, key, 0, h * 0.31, lift + 0.0002, 0.013, 0.0038, [accent[3], g + 3, 0.84])
  const ink: Surface = model === 4 && id % 3 === 1 ? [0xff9029, g + 3] : print
  icon(b, (u, v, d) => key(u, v - (rally ? 0.0035 : 0), d + lift), id, ink)
}

function switches(b: Batch, at: Mount, model: number, metal: Surface) {
  if (model === 3) {
    // Rally gloves need generous clearance. Two transverse banks leave
    // room on both sides to reach the selector without touching a lever.
    for (const d of [-1, 1]) {
      const n = d > 0 ? 4 : 3
      const y = 0.061 * d
      for (let j = 0; j < n; j++) {
        const x = 0.04 * (j - (n - 1) * 0.5)
        rectangle(b, at, x, y, 0.0005, 0.034, 0.039, recess)
        rocker(b, at, x, y, 0.028, 0.034, model, (j + (d > 0 ? 3 : 0)) % 6)
      }
    }
    return
  }
  const sp = model === 6
  const spyder = model === 7
  for (const d of [-1, 1]) {
    const x = d * 0.091
    const count = sp || spyder ? 2 : 3
    const step = sp || spyder ? 0.051 : 0.038
    const bezel: Mount = (u, v, z) => at(x + u, v, z)
    surround(
      b,
      bezel,
      0.064,
      count * step + 0.006,
      0.008,
      -0.002,
      [
        [0.0015, 0.0022, sp ? bright : metal],
        [0.0036, 0.001, pewter],
      ],
      recess
    )
    for (let j = 0; j < count; j++)
      rocker(b, at, x, (j - (count - 1) * 0.5) * step, 0.052, step - 0.003, model, (d > 0 ? 0 : 3) + j)
  }
  if (sp) {
    rectangle(b, at, 0, -0.054, 0.0004, 0.046, 0.039, bright)
    rocker(b, at, 0, -0.054, 0.041, 0.035, model, 4)
  }
}

// A knurled cylinder inside a fixed black collar. Vary the cut across
// the sleeve to alternate diagonal knurling and the VX's straight flutes.
function selector(b: Batch, mount: Mount, model: number, metal: Surface) {
  const at: Mount = (x, y, d) => mount(x, y + (model === 6 ? 0.012 : 0), d)
  const color = accent[model]
  const halo: Surface = [color, g + 3, 0.89]
  const pin = (u: number, r: number, d: number) => at(Math.sin(u * TAU) * r, Math.cos(u * TAU) * r, d)
  let r = 0.041,
    z = 0.0002
  const band = (radius: number, depth: number, mat: Surface) => {
    b.grid(36, 1, (u, v) => pin(u, mix(r, radius, v), mix(z, depth, v)), mat)
    r = radius
    z = depth
  }
  band(0.039, 0.003, recess)
  band(0.036, 0.005, rubber)
  band(0.034, 0.0055, model === 4 || model === 7 ? halo : pewter)
  band(0.032, 0.008, glass)
  const straight = model === 1 || model === 4
  const end = model === 7 ? 0.021 : 0.026
  b.grid(
    straight ? 72 : 96,
    straight ? 3 : 8,
    (u, v) => {
      const ridge = straight
        ? Math.sin(TAU * u * 36 + 0.73)
        : Math.sin(TAU * u * 24 + 0.74) * Math.sin(TAU * v * 2 + 0.74)
      return pin(u, 0.032 + ridge * 0.00125 * Math.sin(Math.PI * v), mix(z, end, v))
    },
    straight ? metal : bright
  )
  z = end
  band(0.0305, z + 0.0017, bright)
  band(0.027, z + 0.0006, pewter)
  band(0.025, z - 0.0008, model === 7 ? rubber : [color, g + 3, 0.54])
  band(0.0001, z + 0.0005, glass)
  if (model === 7) return
  // A permanent P on the park button. The instrument cluster carries
  // the separate live shift indication, including R when reversing.
  const ink = model === 6 || model === 1 ? print : halo
  const h = z + 0.0006
  rectangle(b, at, -0.006, 0, h, 0.0027, 0.023, ink)
  for (const dy of [0, 0.0102]) rectangle(b, at, -0.0015, dy, h, 0.009, 0.0026, ink)
  b.grid(
    12,
    1,
    (u, v) => {
      const a = (u - 0.5) * Math.PI
      const radius = 0.0038 + 0.0026 * v
      return at(0.003 + Math.cos(a) * radius, 0.0051 + Math.sin(a) * radius, h)
    },
    ink
  )
}

type Stitch = (u: number, across: number) => V

// Tiny flat stitches follow the tangent of the leather. Use a separate
// cut for each thread so the gaps remain dark under grazing light.
function topstitch(b: Batch, at: Stitch, count: number, thread: Surface) {
  for (let i = 0; i < count; i++) {
    const a = (i + 0.11) / count,
      c = (i + 0.79) / count
    b.quad(at(a, -0.0006), at(a, 0.0005), at(c, 0.0006), at(c, -0.0005), thread)
  }
}

function armrest(b: Batch, model: number, cx: number, deck: number, leather: Surface, thread: Surface) {
  const height = [0.09, 0.115, 0.075, 0.096, 0.102, 0.083, 0.078, 0.061][model]
  const rear = (u: number, v: number, lift = 0): V => {
    const nose = Math.sin(0.5 * Math.PI * Math.min(1, v * 5))
    return [
      cx - Math.cos(u * Math.PI) * (0.102 + 0.012 * nose),
      deck + height * Math.sin(Math.PI * u) ** 0.38 * Math.sqrt(nose) + lift,
      -0.375 + 0.505 * v,
    ]
  }
  b.grid(18, 15, rear, leather)
  for (let i = 0; i < 18; i++) b.tri([cx, deck, 0.13], rear(i / 18, 1), rear((i + 1) / 18, 1), leather)
  const seam = 1 / 9 + 0.029
  topstitch(
    b,
    (t, w) => rear(mix(seam, 1 - seam, t), 0.132 - 0.035 * Math.sqrt(Math.sin(Math.PI * t)) + w / 0.505, 0.001),
    38,
    thread
  )
  for (const side of [0, 1]) {
    const dir = side ? -1 : 1
    const index = side + dir / 9
    b.grid(15, 2, (u, v) => rear(index + dir * v * 0.012, u, 0.001 + 0.0014 * Math.sin(v * Math.PI)), leather)
    topstitch(b, (t, w) => rear(side + dir * (seam + 4.5 * w), 0.132 + 0.848 * t, 0.001), 71, thread)
  }
}

// Roll each change of slope through a short quadratic fillet. Leave
// the centre of each span straight to support the drawer and metal plate.
function rolledRail(path: number[][]) {
  const rail = [path[0]]
  for (let i = 1; i < path.length - 1; i++) {
    const p = path[i]
    const tangent = (q: number[]) => {
      const t = Math.min(0.3, 0.017 / Math.hypot(p[0] - q[0], p[1] - q[1]))
      return p.map((a, j) => mix(a, q[j], t))
    }
    const a = tangent(path[i - 1]),
      c = tangent(path[i + 1])
    rail.push(
      a,
      p.map((v, j) => 0.5 * v + 0.25 * (a[j] + c[j])),
      c
    )
  }
  rail.push(path[path.length - 1])
  return rail
}

// The front of the console is steep, then rolls through a tilted alloy
// selector plate into a level armrest. Continuous shoulders hide the gap
// between the instrument moulding and the narrower transmission tunnel.
export function centreStack(b: Batch, model: number, trim: Surface, cx: number) {
  const deck = [-0.798, -0.778, -0.818, -0.81, -0.823, -0.765, -0.802, -0.747][model]
  const floor = (floorHeight - cabinMounts[model].eye[1]) / instrumentScale(model)
  const hide: Surface = [
    [0x222a37, 0x43242a, 0x3b241f, 0x1e2a2e, 0x5c3427, 0x30273f, 0xa45235, 0x25262c][model],
    g + (model === 3 || model === 7 ? finish.suede : 15),
  ]
  const thread: Surface = [
    [0x8bd2e3, 0xff4932, 0xe5aa61, 0x65e8c8, 0xe8b888, 0xddb6f6, 0xffdcaf, 0xedfc22][model],
    g + 15,
  ]
  const metal: Surface = [model === 2 || model === 4 || model === 6 ? 0xb5a797 : 0x9fabb7, g + 1]
  const shoulder: Surface = model === 2 ? [0xb58142, g + 1] : model === 5 ? hide : metal
  const panel: Surface = [
    [0x89939f, 0x797678, 0x9a8b7c, 0x686d70, 0xa39282, 0x898896, 0x74675f, 0x72777e][model],
    g + 1,
  ]
  // The selector sits on a shallower plane than the storage drawer.
  // Join the two at the height dictated by the seats in each car.
  const fall = model === 3 || model === 7 ? 0.081 : model === 5 ? 0.066 : 0.054
  const run = 0.169
  const frontY = deck + 0.024 + fall
  const frontZ = -0.697 - 0.421 * (frontY + 0.603)
  const length = Math.hypot(fall, run)
  const sin = fall / length,
    cos = run / length
  const plate: Mount = (x, y, d) => [
    cx + x,
    frontY - fall * 0.5 + y * sin + d * cos,
    frontZ + run * 0.5 - y * cos + d * sin,
  ]
  const front = plate(0, length / 2, -0.008)
  const rear = plate(0, -length / 2, -0.008)
  // Height, fore/aft station and half-width. The two long middle rails
  // are parallel to the dial plate regardless of the height of the seat.
  const rail = rolledRail([
    [-0.405, -0.794, 0.201],
    [-0.53, -0.773, 0.198],
    [-0.563, -0.739, 0.193],
    [-0.58, -0.72, 0.19],
    [-0.621, -0.698, 0.185],
    [front[1], front[2], 0.181],
    [rear[1], rear[2], 0.166],
    [deck, -0.449, 0.157],
    [deck, -0.404, 0.146],
    [deck, -0.302, 0.132],
    [deck, 0.146, 0.128],
  ])
  const last = rail.length - 1
  const stations = rail.map(([y, z, half], i) => {
    const a = rail[Math.max(i - 1, 0)],
      c = rail[Math.min(i + 1, last)]
    const dy = c[0] - a[0],
      dz = c[1] - a[1]
    const span = Math.hypot(dy, dz)
    return { y, z, half, ny: dz / span, nz: -dy / span }
  })
  const edge = (u: number, side: number, inset: number, lift: number): V => {
    const j = Math.min(last - 1, Math.floor(u * last))
    const a = stations[j],
      c = stations[j + 1],
      t = u * last - j
    return [
      cx + side * (mix(a.half, c.half, t) - inset),
      mix(a.y, c.y, t) + lift * mix(a.ny, c.ny, t),
      mix(a.z, c.z, t) + lift * mix(a.nz, c.nz, t),
    ]
  }
  b.grid(last, 3, (u, v) => edge(u, v * 2 - 1, 0, 0), hide)
  b.grid(1, 1, (u, v) => [cx + (u - 0.5) * 0.264, mix(deck, floor, v), 0.146], hide)
  for (const side of [-1, 1]) {
    const mould = (u: number, v: number) => edge(u, side, v * 0.013, 0.001 + 0.0026 * Math.sin(v * Math.PI))
    b.grid(last, 4, mould, shoulder)
    b.grid(last, 1, (u, v) => edge(u, side, 0.013 + v * 0.002, 0.001), recess)
    b.grid(last, 2, (u, v) => edge(u, side, -0.004 * v, 0.001 - 0.008 * v * v), hide)
    b.grid(
      last,
      1,
      (u, v) => {
        const p = edge(u, side, -0.004, -0.007)
        return [p[0], mix(p[1], floor, v), p[2]]
      },
      hide
    )
    if (model === 1 || model === 3 || model === 7)
      b.grid(last, 1, (u, v) => edge(u, side, 0.003 + 0.0025 * v, 0.004), [accent[model], g + 15])
    // Step along each real segment instead of squeezing the end stitches
    // as the shoulders change inclination.
    for (let j = 1; j < last; j++) {
      const a = rail[j],
        c = rail[j + 1]
      if (a[0] > -0.555) continue
      const count = Math.round(Math.hypot(c[0] - a[0], c[1] - a[1]) / 0.0064)
      topstitch(b, (t, w) => edge((j + t) / last, side, 0.018 + w, 0.0008), count, thread)
      if ((model === 1 || model === 4 || model === 6 || model === 7) && a[0] < -0.63 && c[1] < 0)
        topstitch(
          b,
          (t, w) => {
            const [x, y, z] = edge((j + t) / last, side, -0.0047, -0.007)
            return [x, y - 0.008 + w, z]
          },
          count,
          thread
        )
    }
  }
  // A recessed tray below the controls, with a rolled metal pull.
  const trayH = -0.571 - (frontY + 0.008)
  const tray: Mount = (x, y, d) => {
    const height = -0.571 + y - trayH * 0.5
    return [cx + x, height, -0.695 - 0.421 * (height + 0.603) + d]
  }
  surround(
    b,
    tray,
    0.327,
    trayH,
    0.012,
    -0.037,
    [
      [0.004, -0.003, trim],
      [0.007, 0, rubber],
      [0.009, -0.0025, recess],
    ],
    trim
  )
  rectangle(b, tray, 0, 0.009, 0.0001, 0.15, 0.018, recess)
  b.grid(4, 4, (u, v) => tray(0.143 * (u - 0.5), 0.017 - 0.008 * v, 0.001 + 0.003 * Math.sin(Math.PI * v)), metal)

  surround(
    b,
    plate,
    0.285,
    length,
    0.013,
    -0.021,
    [
      [0.003, -0.007, hide],
      [0.005, 0.001, rubber],
      [0.007, 0.002, metal],
      [0.009, 0, pewter],
    ],
    panel
  )
  if (model === 2 || model === 3 || model === 7)
    for (const side of [-1, 1])
      for (const end of [-1, 1]) {
        const x = 0.121 * side,
          y = (length * 0.5 - 0.018) * end
        b.grid(
          8,
          1,
          (u, v) =>
            plate(
              x + Math.cos(u * TAU) * (0.004 - v * 0.0039),
              y + Math.sin(u * TAU) * (0.004 - v * 0.0039),
              0.0007
            ),
          bright
        )
        rectangle(b, plate, x, y, 0.0009, 0.005, 0.0014, recess)
      }
  selector(b, plate, model, metal)
  switches(b, plate, model, metal)
  // A non-slip pad between the plate and the padded lid. The road cars
  // have a sliding leather cover with a narrow finger pull.
  const pad: Mount = (x, y, d) => [cx + x, deck + d, -0.406 - y]
  const race = model === 3 || model === 7
  surround(
    b,
    pad,
    0.232,
    0.065,
    0.012,
    -0.002,
    [
      [0.002, 0.003, rubber],
      [0.004, 0.001, recess],
    ],
    race ? [black, g + 24] : hide
  )
  if (race) {
    for (let i = -2; i <= 2; i++)
      b.grid(
        1,
        3,
        (u, v) => pad(0.197 * (u - 0.5), i * 0.011 + 0.006 * (v - 0.5), 0.001 + 0.002 * Math.sin(v * Math.PI)),
        rubber
      )
  } else {
    rectangle(b, pad, 0, 0.012, 0.0018, 0.108, 0.008, recess)
    rectangle(b, pad, 0, 0.009, 0.002, 0.107, 0.002, metal)
  }
  armrest(b, model, cx, deck, hide, thread)
}
