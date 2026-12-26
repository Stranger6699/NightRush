import { mix, smooth, TAU } from '../../game/math'
import { cabinMounts, wheelMount } from '../../graphics/carProfile'
import { surround, type Mount } from '../../graphics/dashboard'
import { add, mul, sub, unit, type Batch, type Surface, type V } from '../../graphics/mesh'
import { alloy, passengerCell, carbon, darkMetal, gap, rubber, type Shell } from './carShell'
import { openSeat } from './roadsterCabin'
import { seatProfile, type canopy } from './carCabin'

type Canopy = ReturnType<typeof canopy>
type SurfacePoint = (u: number, v: number, depth: number) => V
const dark: Surface = [0x191b21, 26]
const leather: Surface = [0x282b33, 26]
const lining: Surface = [0x32343b, 26]
const cloth: Surface = [0x22252c, 26]
const mesh: Surface = [0x30343a, 21]
const perforated: Surface = [0x252931, 12]
const lens: Surface = [0x0b1018, 2]
const between = (p: V, q: V, t: number): V => [mix(p[0], q[0], t), mix(p[1], q[1], t), mix(p[2], q[2], t)]

// Project six joined patches onto a rounded block. Each corner has the
// same tangent plane from all three directions, including the underside.
function cushion(b: Batch, sizes: V, point: SurfacePoint, skin: Surface, back = skin, power = 6) {
  const rounded = (x: number, y: number, z: number) => {
    const t = (Math.abs(x) ** power + Math.abs(y) ** power + Math.abs(z) ** power) ** (-1 / power)
    return point(x * t, y * t, z * t)
  }
  const [nx, ny, nz] = sizes
  for (const d of [-1, 1]) {
    b.grid(nx, ny, (u, v) => rounded(2 * u - 1, 2 * v - 1, d), d === 1 ? back : skin)
    b.grid(nx, nz, (u, v) => rounded(2 * u - 1, d, 2 * v - 1), skin)
    b.grid(nz, ny, (u, v) => rounded(d, 2 * v - 1, 2 * u - 1), skin)
  }
  return rounded
}

// The raised rim and its side returns share the same samples. A narrow
// undercut lets the foot of the trim sink into the supporting surface.
function mould(
  b: Batch,
  nx: number,
  ny: number,
  point: SurfacePoint,
  material: Surface,
  height: number,
  foot = -0.001,
  wall = material
) {
  b.grid(nx, ny, (u, v) => point(u, v, height), material)
  for (const e of [0, 1]) {
    b.grid(nx, 1, (u, v) => point(u, e, mix(foot, height, v)), wall)
    b.grid(1, ny, (u, v) => point(e, v, mix(foot, height, u)), wall)
  }
}

// The rubber foot, spun trim and recessed acoustic screen all follow
// the supporting panel. The inner wall closes the gap below the bezel.
function speakerGrille(b: Batch, point: SurfacePoint) {
  const ring = (from: number, to: number, lo: number, hi: number, material: Surface) =>
    b.grid(16, 1, (u, v) => point(u, mix(from, to, v), mix(lo, hi, v)), material)
  ring(1, 0.959, -0.003, 0.007, dark)
  ring(0.959, 0.935, 0.007, 0.008, darkMetal)
  ring(0.935, 0.895, 0.008, 0.008, rubber)
  ring(0.895, 0.875, 0.008, 0.004, rubber)
  b.grid(16, 4, (u, v) => point(u, 0.875 - 0.851 * v, 0.004), perforated)
  for (let i = 0; i < 32; i++)
    b.tri(point(i / 32, 0.024, 0.004), point((i + 1) / 32, 0.024, 0.004), point(0, 0, 0.004), perforated)
}

export function closedInterior(b: Batch, s: Shell, shape: Canopy) {
  const cell = passengerCell(s)
  const {
    m,
    p: {
      roof: [wind, frontRoof, backRoof, trunk],
    },
  } = s
  const midEngine = m === 1 || m === 5
  const rear = midEngine ? 0.612 : cell.back - 0.054
  const start = b.count
  const pad = (u: number, v: number, lift = 0): V => {
    const [x, y, z] = cell.rim(mix(cell.front, cell.back, u))
    return [mix(0.579, x, v) - 0.024 * Math.sin(Math.PI * v) - lift, mix(0.16, y, v), z]
  }
  b.grid(32, 12, pad, lining)
  for (const e of [0, 1]) b.grid(2, 12, (u, v) => pad(e, v, -u * 0.074), dark)
  const grip = (t: number, v: number, h = 0) => pad(0.165 + 0.476 * t, 0.533 + 0.042 * t + 0.087 * v, h)
  // The pull has a back face and a free finger gap between its feet.
  const pull = (u: number, v: number, t: number) => grip(u, v, 0.067 * Math.sin(Math.PI * u) - 0.006 - 0.015 * t)
  for (const e of [0, 1]) {
    b.grid(12, 4, (u, v) => pull(u, v, e), e ? rubber : dark)
    b.grid(12, 2, (u, v) => pull(u, e, v), rubber)
    b.grid(4, 2, (u, v) => pull(e, u, v), rubber)
  }
  b.beam(pad(0.301, 0.722), pad(0.353, 0.741, 0.029), 0.014, 0.013, darkMetal)
  b.beam(pad(0.353, 0.741, 0.029), pad(0.418, 0.728, 0.015), 0.014, 0.013, alloy)
  b.beam(pad(0.418, 0.728, 0.015), pad(0.425, 0.728, -0.004), 0.014, 0.013, darkMetal)
  mould(b, 28, 3, (u, v, h) => pad(u, 0.836 + 0.017 * v, h + 0.003 * Math.sin(v * Math.PI)), darkMetal, 0.003)
  // Follow both lips of the aperture. No horizontal strip spans the glass.
  b.grid(
    32,
    5,
    (u, v) => {
      const z = mix(cell.front, cell.back, u),
        a = cell.rim(z),
        edge = shape.base(shape.station(z), 1)
      return [mix(a[0], edge[0], v), mix(a[1], edge[1], v) + 0.009 * Math.sin(Math.PI * v), z]
    },
    dark
  )
  b.grid(
    28,
    4,
    (u, v) => shape.base(mix(wind + 0.117, trunk - 0.17, u), 0.995 - 0.123 * v, 0.016 * Math.sin(Math.PI * v)),
    rubber
  )
  b.grid(16, 12, (u, v) => shape.pane(mix(frontRoof, backRoof, u), 0.987 * v, -0.026), rubber)
  mould(
    b,
    12,
    4,
    (u, v, h) =>
      shape.pane(frontRoof + 0.01 + 0.12 * v, 0.172 + 0.705 * u, -0.026 - h - 0.005 * Math.sin(Math.PI * v)),
    cloth,
    0.011
  )
  b.mirrorX(start)
  for (const d of [-1, 1]) openSeat(b, m, seatProfile(s, shape, d))
  rearShelf(b, s, shape, rear, midEngine)
  dashboard(b, s, shape, rear)
}

// The forward station of the shelf is straight in plan. The tail follows
// the glass, whose base bows forward quite strongly at the C-pillars.
function rearShelf(b: Batch, s: Shell, shape: Canopy, rear: number, midEngine: boolean) {
  const {
    m,
    p: {
      roof: [, , , trunk],
    },
  } = s
  const shelf = (q: number, v: number, lift = 0): V => {
    // Turn down inside the belt trim. On the low mid-engine shells the
    // C-pillars slope inward by several millimetres over this thickness.
    const x = q * (midEngine ? 0.936 : 0.956)
    let t = rear
    for (let i = 0; i < 3; i++) t += rear - shape.base(t, x)[2]
    const y = 0.0024 + 0.0156 * (1 - v) + 0.006 * Math.sin(Math.PI * v) + lift
    return shape.base(mix(t, trunk - 0.045, v), x, y)
  }
  b.grid(32, 16, (u, v) => shelf(2 * u - 1, v), midEngine ? carbon : cloth)
  for (const e of [0, 1]) {
    b.grid(32, 1, (u, v) => shelf(2 * u - 1, e, -0.037 * v), dark)
    b.grid(1, 16, (u, v) => shelf(2 * e - 1, v, -0.038 * u), dark)
  }
  // Padded bulkhead closes the seat well all the way to the floor.
  b.grid(
    32,
    4,
    (u, v) => {
      const q = 2 * u - 1
      return between(shelf(q, 0), [q * 0.596, 0.155, rear - 0.065], v)
    },
    dark
  )
  const start = b.count
  if (midEngine) {
    // Twin louvred grilles sit under the fastback glass. Return the
    // blades at both ends into the edge of each recessed frame.
    const vent = (u: number, v: number, h = 0) => shelf(0.096 + 0.546 * u, 0.291 + 0.376 * v, h)
    mould(b, 11, 9, vent, rubber, 0.005)
    mould(b, 10, 8, (u, v, h) => vent(0.026 + 0.948 * u, 0.038 + 0.924 * v, h), mesh, 0.0057, 0.003)
    for (let i = 0; i < 6; i++) {
      const blade: SurfacePoint = (u, v, h) => vent(0.014 + 0.972 * u, (i + 0.35 + 0.42 * v) / 6, h + 0.003 * v)
      mould(b, 10, 1, blade, rubber, 0.009, 0.003, carbon)
    }
    // Upper trim of the engine partition is keyed into the shelf return.
    mould(
      b,
      16,
      3,
      (u, v, h) => shelf(0.838 * u, 0.061 + 0.034 * v, h + 0.003 * Math.sin(v * Math.PI)),
      dark,
      0.004
    )
  } else {
    speakerGrille(b, (u, r, h) =>
      shelf(0.476 + 0.119 * r * Math.cos(u * TAU), 0.47 + 0.13 * r * Math.sin(u * TAU), h)
    )
    rearSeat(b, m, rear, shelf(0.466, 0)[1], shape)
  }
  b.mirrorX(start)
}

function rearSeat(b: Batch, m: number, rear: number, shelfY: number, shape: Canopy) {
  const h = shelfY + (m === 3 ? 0.038 : 0.014)
  const base = 0.286
  const topZ = rear - 0.046
  const width = 0.296
  const x0 = 0.302
  const pad = cushion(
    b,
    [10, 9, 4],
    (x, y, z) => {
      const bolster = 0.025 * smooth(0.44, 0.87, Math.abs(x))
      return [
        x0 + width * x * (1 - 0.035 * y),
        mix(base, h, 0.5 + 0.5 * y) - 0.013 * x ** 4,
        topZ + 0.071 * (y - 1) + 0.065 * z - bolster - 0.009 * Math.cos(Math.PI * y * 0.5),
      ]
    },
    leather,
    dark
  )
  // The two edge seams run around the roll at the top of the backrest.
  for (const side of [-1, 1]) {
    mould(
      b,
      2,
      11,
      (u, v, height) => {
        const p = pad(side * (0.7 + 0.031 * u), -0.864 + 1.803 * v, -1)
        p[2] -= height
        return p
      },
      dark,
      0.0019,
      -0.002
    )
  }
  const deep = m === 3 ? 0.322 : 0.299
  const nose = Math.max(0.383, rear - 0.519)
  const tail = rear - 0.109
  cushion(
    b,
    [8, 4, 8],
    (x, y, z) => [
      x0 + 0.298 * x,
      mix(0.157, deep, (1 + y) * 0.5) + 0.028 * x ** 4 + 0.009 * z * z,
      mix(nose, tail, 0.5 + 0.5 * z),
    ],
    leather
  )
  // The posts socket into the backrest. Leave a gap for the restraint
  // to move and account for the slope of the glass above it.
  const x = 0.338
  const headZ = topZ - 0.012
  const ceiling = shape.pane(headZ + 0.119, 0.709)[1] - 0.055
  const rise = Math.min(m === 3 ? 0.146 : 0.127, ceiling - h)
  const gapY = 0.018
  for (const offset of [-0.053, 0.053]) {
    const pin = (y: number): V => [x + offset, h + y, headZ]
    b.tube(pin(-0.036), pin(0.005), 0.014, rubber, 12)
    b.tube(pin(0.005), pin(0.031), 0.0067, darkMetal, 12)
  }
  const head = cushion(
    b,
    [8, 6, 5],
    (u, v, w) => [
      x + 0.105 * u * (1 - 0.069 * v),
      h + gapY + (rise - gapY) * (0.5 + 0.5 * v),
      headZ + 0.052 * w + 0.012 * v - 0.008 * u * u,
    ],
    leather,
    dark,
    4
  )
  mould(
    b,
    10,
    2,
    (u, v, lift) => {
      const p = head(1.86 * u - 0.93, -0.493 + 0.061 * v, 1)
      p[2] += lift
      return p
    },
    cloth,
    0.0019,
    -0.002
  )
}

// The screen base, door aperture and steering shaft supply the three
// datums for each dashboard. Only the instrument binnacle needs a brow.
export function dashboardProfile(s: Shell, shape: Canopy) {
  const {
    m,
    p: {
      roof: [wind],
    },
  } = s
  const cell = passengerCell(s)
  const { eye } = cabinMounts[m]
  const wheel = wheelMount(m)
  const xWheel = eye[0],
    yWheel = eye[1] + wheel.y,
    zWheel = eye[2] + wheel.z
  const racing = m === 1 || m === 5
  const retro = m === 2 || m === 4
  const radius = retro ? 0.024 : 0.017
  const faceZ = Math.max(cell.front + 0.039, zWheel - 0.147)
  const half = cell.rim(faceZ)[0] - 0.005
  const edge = (q: number): V => {
    const x = half * q
    const z = faceZ + 0.012 * Math.cos(2.7 * q)
    const hump = Math.exp(-(((x - xWheel) / 0.182) ** 4))
    const cowl = s.top(z - radius, q * cell.edge())[1] + 0.012
    const y = Math.max(cowl, yWheel + (racing ? 0.037 : 0.057)) + 0.003 + 0.039 * hump
    return [x, y, z]
  }
  const dash = (u: number, v: number, lift = 0): V => {
    const q = 2 * u - 1
    const width = 0.98 * (racing ? 0.757 : 0.781)
    // The low, swept corners of the VX and LM leave little clearance
    // under the outer seal. Start on its rear edge, just above the paint.
    const foot = s.top(shape.base(wind, 0.98 * q)[2] + 0.043, width * q)
    const e = edge(q)
    const z = mix(foot[2], e[2] - radius, v)
    const top = s.top(z, mix(width, cell.edge(), v) * q)
    const y = mix(foot[1] + 0.0024, e[1], smooth(0, 1, v)) + 0.004 * Math.sin(Math.PI * v)
    // The scuttle is metal up to the cut-out. Cover its high points
    // while keeping a soft transition into the rolled edge.
    const base = top[1] + 0.002 + 0.003 * smooth(0, 0.33, v)
    const crown = (base + y + Math.hypot(base - y, 0.002 * (1 - v))) * 0.5
    return [mix(foot[0], e[0], v), crown + lift, z]
  }
  const face = (u: number, v: number, h = 0): V => {
    const [x, y, z] = edge(u * 2 - 1)
    return [x, y - radius - 0.291 * v, z - 0.042 * v ** 3 + h]
  }
  const roll = (u: number, v: number): V => {
    const a = Math.PI * 0.5 * v
    const [x, y, z] = edge(u * 2 - 1)
    return [x, y + radius * (Math.cos(a) - 1), z + radius * (Math.sin(a) - 1)]
  }
  return { cell, xWheel, yWheel, zWheel, racing, retro, radius, half, edge, dash, face, roll }
}

function dashboard(b: Batch, s: Shell, shape: Canopy, rear: number) {
  const { m } = s
  const { cell, xWheel, yWheel, zWheel, racing, retro, radius, half, edge, dash, face, roll } = dashboardProfile(
    s,
    shape
  )
  const pad: Surface = [retro ? 0x2d2b2c : racing ? 0x22252a : 0x282b32, 26]
  b.grid(40, 14, (u, v) => dash(u, v), pad)
  b.grid(40, 5, roll, pad)
  b.grid(40, 7, (u, v) => face(u, v), racing ? carbon : leather)
  b.grid(40, 1, (u, v) => dash(u, 0, -0.024 * v), rubber)
  b.grid(
    40,
    2,
    (u, v) => {
      const [x, y, z] = face(u, 1)
      return [x, y - 0.044 * v, mix(z, cell.front - 0.034, v)]
    },
    dark
  )
  // Seal both ends into the door pads, including the lowered side of
  // the dashboard. The two separate grids meet at the rolled corner.
  for (const e of [0, 1]) {
    const anchor = face(e, 0.52, -0.096)
    const close = (edge: (u: number) => V, n: number) => {
      for (let i = 0; i < n; i++) b.tri(edge(i / n), edge((i + 1) / n), anchor, dark)
    }
    close(t => dash(e, t), 28)
    close(t => roll(e, t), 10)
    close(t => face(e, t), 14)
    b.tri(face(e, 1), dash(e, 0), anchor, dark)
  }

  for (const d of [-1, 1]) {
    // Metal demister vanes and the twin, canted outer air outlets.
    const vent = (u: number, v: number, h = 0) => dash(0.5 + d * (0.026 + 0.238 * u), 0.28 + 0.086 * v, h)
    mould(b, 14, 3, vent, gap, 0.0027)
    for (let i = 1; i < 14; i++)
      mould(b, 1, 2, (u, v, h) => vent((i + 0.142 * u) / 14, v, h), darkMetal, 0.004, 0.002)
    // Use physical dimensions on the short GT cowl and the long LM dash.
    const station = 0.5 + d * 0.363
    const span = dash(station, 1)[2] - dash(station, 0)[2]
    const r = Math.min(0.043, 0.211 * span)
    speakerGrille(b, (u, t, h) =>
      dash(station + d * ((0.64 * r) / half) * t * Math.cos(u * TAU), 0.515 + (r / span) * t * Math.sin(u * TAU), h)
    )
    const x = 0.831 * d
    const [cx, cy, cz] = edge(x)
    const at: Mount = (x, y, depth) => [cx + x, cy - radius - 0.058 + y, cz + 0.012 + depth]
    surround(
      b,
      at,
      0.111,
      0.047,
      0.015,
      -0.028,
      [
        [0.004, 0, retro ? alloy : darkMetal],
        [0.009, -0.003, rubber],
      ],
      gap
    )
    for (let i = -1; i <= 1; i++) b.beam(at(-0.046, i * 0.008, 0), at(0.046, i * 0.008, 0), 0.003, 0.007, darkMetal)
    b.box(...at(0, 0, 0.003), 0.019, 0.005, 0.005, alloy)
  }

  // A recessed instrument bank straddles the column. The laterally
  // bowed trim meets the steering boss and the glovebox on the same rail.
  mould(b, 34, 3, (u, v, h) => face(0.024 + 0.952 * u, 0.433 + 0.022 * v, h), retro ? alloy : darkMetal, 0.004)
  const [, hy, hz] = edge(xWheel / half)
  const center = Math.min(yWheel + (racing ? 0.081 : 0.026), hy - radius - 0.053)
  const tilt = 0.106
  const cluster: Mount = (x, y, d) => [
    xWheel + x,
    center + Math.cos(tilt) * y + Math.sin(tilt) * d,
    hz + 0.021 + Math.cos(tilt) * d - Math.sin(tilt) * y,
  ]
  if (racing) {
    // The digital module sits above the top of the column shroud.
    surround(
      b,
      cluster,
      0.271,
      0.082,
      0.016,
      -0.048,
      [
        [0.005, 0.001, dark],
        [0.009, 0.004, darkMetal],
        [0.013, 0.002, rubber],
      ],
      lens
    )
    for (let i = -8; i <= 8; i++) {
      const h = 0.007 + 0.003 * Math.cos(0.22 * i)
      b.box(...cluster(i * 0.012, 0.012, 0.0035), 0.007, h, 0.002, i < 6 ? darkMetal : [0x91243c, 26])
    }
    b.box(...cluster(0, -0.013, 0.003), 0.066, 0.003, 0.0015, alloy)
  } else {
    for (const d of [-1, 1]) {
      // Two separate deep binnacles leave room for the steering shaft.
      // Their rims, dial faces and graduations share the same tilted axis.
      const x = d * 0.097
      b.tube(cluster(x, 0, -0.052), cluster(x, 0, -0.003), 0.049, rubber, 28, 0.046)
      b.tube(cluster(x, 0, -0.003), cluster(x, 0, 0.001), 0.046, retro ? alloy : darkMetal, 28, 0.044)
      b.tube(cluster(x, 0, 0.001), cluster(x, 0, 0.005), 0.044, darkMetal, 28, 0.041)
      b.tube(cluster(x, 0, 0.005), cluster(x, 0, 0.006), 0.037, lens, 24)
      for (let i = 0; i < 11; i++) {
        const a = (0.63 + 0.174 * i) * Math.PI
        const tick = (r: number) => cluster(x + r * Math.cos(a), r * Math.sin(a), 0.007)
        b.beam(tick(0.03), tick(0.035), 0.0018, 0.0016, alloy)
      }
      b.beam(cluster(x, 0, 0.007), cluster(x - 0.018, -0.018, 0.007), 0.002, 0.0018, [0xb94d42, 26])
      b.tube(cluster(x, 0, 0.006), cluster(x, 0, 0.009), 0.004, alloy, 10)
    }
  }
  // The column ends in a flared gaiter on the fascia. Match the same
  // rake and centre as the wheel in carCabin.controls.
  const shaft = (t: number): V => [xWheel, yWheel - 0.071 * t, zWheel - 0.025 - 0.214 * t]
  const atFace = (zWheel - 0.025 - hz) / 0.214
  b.tube(shaft(atFace - 0.073), shaft(atFace + 0.193), 0.052, darkMetal, 24, 0.062)
  b.tube(shaft(atFace - 0.088), shaft(atFace - 0.073), 0.05, rubber, 24, 0.052)
  const [, cy, cz] = edge(0)
  const screen = (x: number, y: number, d: number): V => [
    x,
    cy - radius - 0.071 + y,
    cz + 0.016 + d - 0.083 * y + 0.033 * x,
  ]
  surround(
    b,
    screen,
    0.282,
    0.126,
    retro ? 0.021 : 0.011,
    -0.054,
    [
      [0.003, -0.003, dark],
      [0.006, 0, darkMetal],
      [0.011, 0.001, rubber],
      [0.015, -0.002, retro ? alloy : darkMetal],
    ],
    lens
  )
  b.grid(
    1,
    1,
    (u, v) => screen(0.143 * (u - 0.5), 0.023 * (v - 0.5), -0.001),
    [0xffffff, 10],
    [0.089, 0.197, 0.911, 0.77]
  )
  const base = screen(0, -0.063, -0.013)
  consoleAndTrim(b, m, base, rear)
}

// Sweep the switch panel down from the lower display bezel into the tunnel.
// Normal offsets keep its moving cross section and buttons seated at
// every steering-column height.
function consoleAndTrim(b: Batch, m: number, top: V, rear: number) {
  const height = m === 1 || m === 5 ? 0.386 : 0.419
  const elbow = -0.266
  const end = rear - 0.052
  const span = end - elbow
  const stack = (u: number, v: number, h = 0): V => {
    const x = 2 * u - 1
    const y = mix(top[1], height, v * (2 - v))
    const z = mix(top[2], elbow, 0.071 * v + 0.929 * v ** 3)
    const ny = (elbow - top[2]) * (0.071 + 2.787 * v * v)
    const nz = (top[1] - height) * 2 * (1 - v)
    const normal = unit([0, ny, nz])
    return add([x * mix(0.139, 0.099, smooth(0, 0.71, v)), y, z], mul(normal, h - 0.014 * x ** 6))
  }
  const center = (u: number, v: number, h = 0): V => {
    const x = 2 * u - 1
    return [x * 0.099, height + 0.056 * smooth(0.12, 0.44, v) - 0.014 * x ** 6 + h, mix(elbow, end, v)]
  }
  const skin: Surface = m === 2 || m === 4 ? leather : carbon
  for (const point of [stack, center]) {
    b.grid(10, 18, (u, v) => point(u, v), skin)
    for (const d of [0, 1]) {
      b.grid(
        1,
        18,
        (u, v) => {
          const [x, y, z] = point(d, v)
          return [mix(x, (2 * d - 1) * 0.097, u), mix(y, 0.158, u), z]
        },
        dark
      )
      mould(
        b,
        2,
        18,
        (u, v, h) => point(d + (1 - 2 * d) * (0.041 + 0.042 * u), v, h + 0.001 * Math.sin(Math.PI * u)),
        darkMetal,
        0.002
      )
    }
  }
  for (const [point, edge] of [
    [stack, 0],
    [center, 1],
  ] as const)
    b.grid(
      10,
      1,
      (u, v) => {
        const [x, y, z] = point(u, edge)
        return [mix(x, (2 * u - 1) * 0.097, v), mix(y, 0.158, v), z]
      },
      dark
    )
  const switches: SurfacePoint = (u, v, h) => stack(0.096 + 0.808 * u, 0.079 + 0.171 * v, h)
  mould(b, 9, 4, switches, rubber, 0.004)
  for (let i = 0; i < 6; i++) {
    const key: SurfacePoint = (u, v, h) => switches((i + 0.073 + 0.854 * u) / 6, 0.164 + 0.672 * v, h)
    mould(b, 2, 3, key, darkMetal, 0.009, 0.003)
    mould(
      b,
      1,
      1,
      (u, v, h) => key(0.31 + 0.38 * u, 0.362 + 0.092 * v, h),
      i === 2 ? [0xac3928, 26] : alloy,
      0.01,
      0.008
    )
  }
  for (const x of [0.278, 0.722]) {
    const p = stack(x, 0.389),
      normal = unit(sub(stack(x, 0.389, 0.01), p))
    const dial = (d: number) => add(p, mul(normal, d))
    b.tube(dial(-0.013), dial(0.008), 0.026, darkMetal, 18, 0.024)
    b.tube(dial(0.008), dial(0.022), 0.021, rubber, 18, 0.02)
    b.tube(dial(0.022), dial(0.024), 0.018, darkMetal, 18)
  }
  const control = (z: number, r: number) => {
    const t = (z - elbow) / span
    const pivot = (d: number) => center(0.5, t, d)
    b.tube(pivot(-0.012), pivot(0.008), r, darkMetal, 24, 0.96 * r)
    b.tube(pivot(0.008), pivot(0.027), 0.83 * r, rubber, 24, 0.79 * r)
    b.tube(pivot(0.027), pivot(0.029), 0.7 * r, leather, 24)
    const [x, y] = pivot(0.029)
    b.box(x, y, z - r * 0.38, 0.004, 0.002, 0.342 * r, alloy)
  }
  control(-0.19, 0.042)
  control(-0.071, 0.026)
  for (const side of [-1, 1])
    for (let j = 0; j < 5; j++) {
      const key: SurfacePoint = (u, v, h) =>
        center(0.5 + 0.327 * side + 0.108 * (u - 0.5), (0.034 + j * 0.042 + 0.028 * v) / span, h)
      mould(b, 1, 2, key, darkMetal, 0.009)
      mould(
        b,
        1,
        1,
        (u, v, h) => key(0.329 + 0.342 * u, 0.418 + 0.077 * v, h),
        j === 1 ? [0xb03822, 26] : alloy,
        0.01,
        0.008
      )
    }
  // Fully rolled end and side bolsters hide the rear fastening points.
  const start = 0.022
  const length = Math.min(0.374, end - start - 0.076)
  cushion(
    b,
    [7, 4, 10],
    (x, y, z) => {
      const cur = start + length * (z + 1) * 0.5
      const [, base] = center(0.5, (cur - elbow) / span)
      return [x * 0.087, base + 0.017 + 0.034 * y, cur]
    },
    leather
  )
}
