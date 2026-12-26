import { mix, smooth, TAU } from '../game/math'
import { cabinMounts, floorHeight, instrumentScale } from './carProfile'
import { mirror } from './carShell'
import type { Cabin } from './cockpitShell'
import { accent, black, consoleFrame, finish, pillars, windowFrame } from './interior'
import type { Batch, Surface, V } from './mesh'

const rubber: Surface = [black, pillars]
const between = (a: V, b: V, t: number): V => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

// Door trim picks up the end of the padded rail and the lit reveal below it.
// Supply the passenger-side joint in vehicle space, before the eye offset.
export function dashboardEdge({ model, glass, tub }: Pick<Cabin, 'model' | 'glass' | 'tub'>) {
  const scale = instrumentScale(model)
  const { eye } = cabinMounts[model]
  const z = eye[2] - 0.717 * scale
  const [width, belt] = tub ? tub.rim(z) : glass.base(glass.station(z), 1)
  const y = mix(eye[1] - 0.278 * scale, belt + 0.014, 0.58)
  const top: V = [width - 0.054, y, z]
  const strip: V = [top[0], y - 0.116 * scale, z + 0.002]
  return { top, strip }
}

export type Mount = (x: number, y: number, depth: number) => V

export function navigationMount(model: number): Mount {
  // The outboard edge is nearer the driver, and the screen leans back.
  // Keep its projected width/height in XY tied to the atlas aspect ratio.
  const yaw = [0.13, 0.17, 0.089, 0.105, 0.11, 0.167, 0.096, 0.162][model]
  return (x, y, d) => [0.435 + x, -0.305 + y, -0.793 + yaw * x - 0.104 * y + d]
}

const isTouring = (model: number) => model === 2 || model === 4 || model === 6
const isWedge = (model: number) => model === 1 || model === 5 || model === 7
const corner = (half: number, x: number) => smooth(0.442, half - 0.018, Math.abs(x))

// The GT's short, steeply bowed glass leaves less room behind the
// centre dial. Pull the shade and the pocket back together at the apex.
const shortHood = (model: number, k: number) => (model === 2 ? smooth(0.23, 0.064, Math.abs(k)) : 0)

// Both the open exterior cabin and the cockpit use this contour in vehicle space.
export function dashboardShoulder(model: number, eye: V, top: V) {
  const scale = instrumentScale(model)
  const wedge = isWedge(model)
  const classic = isTouring(model)
  return (x: number): V => {
    // The touring cars have individual arched hoods over their dials.
    // A lower, continuous shade spans both displays on the race cars.
    const k = (x - eye[0]) / scale
    const console = smooth(0.144, 0.283, k)
    const brow = smooth(-0.273, -0.185, k) * smooth(0.743, 0.62, k)
    const arch = classic
      ? 0.025 * Math.cos(Math.min(1, Math.abs(k) / 0.217) * Math.PI)
      : wedge
        ? 0.007 * (1 - Math.abs(k) * 6)
        : 0.011 * (1 - smooth(0.1, 0.22, Math.abs(k)))
    const y = mix(-0.278 - (classic ? 0.02 : 0), mix(-0.213 + arch, -0.199, console), brow)
    const z = mix(-0.778, -0.77 + 0.132 * (Math.min(k, 0.63) - 0.426), console) - 0.018 * (1 - brow)
    return [
      x,
      mix(eye[1] + (y - 0.007 * shortHood(model, k)) * scale, top[1], corner(top[0], x)),
      mix(eye[2] + (z + 0.022 * shortHood(model, k)) * scale, top[2], corner(top[0], x)),
    ]
  }
}

// Sweep a stepped lip around a rounded rectangle. The corners have true
// circular radii, so a thin metal bevel stays the same width on each side.
export function surround(
  b: Batch,
  at: Mount,
  w: number,
  h: number,
  radius: number,
  start: number,
  rings: [number, number, Surface][],
  panel?: Surface
) {
  const segments = radius > 0.05 ? 8 : 4
  const count = 4 * (segments + 1)
  const edge = (t: number, inset: number, z: number) => {
    const q = Math.min(3, Math.floor(t * 4))
    const arc = (4 * t - q) * (segments + 1)
    const angle = (q + Math.min(1, arc / segments)) * TAU * 0.25
    const r = Math.max(0.001, radius - inset)
    const x = (w * 0.5 - inset - r) * (q === 0 || q === 3 ? 1 : -1)
    const y = (h * 0.5 - inset - r) * (q < 2 ? 1 : -1)
    const side = 1 - Math.max(0, arc - segments) * 2
    return at((q % 2 ? x : x * side) + r * Math.cos(angle), (q % 2 ? y * side : y) + r * Math.sin(angle), z)
  }
  let i = 0,
    d = start
  for (const [next, depth, material] of rings) {
    b.grid(count, 1, (u, v) => edge(u, mix(i, next, v), mix(d, depth, v)), material)
    i = next
    d = depth
  }
  if (panel)
    for (let j = 0; j < count; j++) b.tri(at(0, 0, d), edge(j / count, i, d), edge((j + 1) / count, i, d), panel)
}

// A recessed lighting dial and a pair of small rockers below the outer
// outlet. All the pictograms are geometry, including the low-beam mark.
function lighting(b: Batch, model: number, at: Mount) {
  const g = consoleFrame
  const silver: Surface = [0x909ca8, g + 1]
  const recess: Surface = [black, g + finish.cavity]
  const knob: Surface = [0x262a35, g + finish.rubber]
  const ink: Surface = [0xcdd9e4, g + 3, 0.61]
  const line = (x: number, y: number, w: number, h: number, d: number, mat: Surface) =>
    b.grid(1, 1, (u, v) => at(x + (u - 0.5) * w, y + (v - 0.5) * h, d), mat)
  surround(
    b,
    at,
    0.139,
    0.064,
    0.012,
    -0.009,
    [
      [0.003, 0.004, knob],
      [0.005, 0.005, [0x555861, g + 1]],
      [0.009, 0, recess],
    ],
    recess
  )
  const x = -0.033
  const radial = (a: number, r: number, depth: number) => at(x + r * Math.sin(a), r * Math.cos(a), depth)
  const rim = (r: number, z: number, end: number, depth: number, mat: Surface) =>
    b.grid(24, 1, (u, v) => radial(TAU * u, mix(r, end, v), mix(z, depth, v)), mat)
  rim(0.018, 0, 0.017, 0.012, knob)
  rim(0.017, 0.012, 0.015, 0.014, silver)
  rim(0.015, 0.014, 0.0001, 0.013, knob)
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.8
    b.grid(1, 1, (u, v) => radial(a + 0.09 * (u - 0.5), 0.019 + v * 0.003, 0.002), i ? silver : ink)
  }
  line(x, 0.01, 0.002, 0.005, 0.0145, [accent[model], g + 3, 0.68])
  b.grid(
    9,
    1,
    (u, v) => {
      const a = (u - 0.5) * Math.PI
      return at(x + (0.005 + v * 0.0014) * Math.cos(a), -0.002 + (0.005 + v * 0.0014) * Math.sin(a), 0.0145)
    },
    ink
  )
  for (const j of [-1, 0, 1]) line(x - 0.005, j * 0.003 - 0.002, 0.006, 0.0011, 0.0145, ink)
  for (const d of [-1, 1]) {
    const k = 0.027 + d * 0.014
    b.grid(1, 4, (u, v) => at(k + (u - 0.5) * 0.024, (v - 0.5) * 0.037, 0.004 + 0.004 * v * v), knob)
    line(k, 0.017, 0.024, 0.002, 0.0085, silver)
    line(k, 0, 0.011, 0.0017, 0.007, ink)
    if (d > 0) line(k, 0, 0.0017, 0.011, 0.0072, ink)
  }
}

// On the R7, narrow guide fins sit behind the horizontal shutters. The
// thumb slider wraps around the middle blade and projects past the trim.
function r7Outlet(b: Batch, w: number, h: number, at: Mount) {
  const g = consoleFrame
  const bright: Surface = [0xb9c7d5, g + 1]
  const satin: Surface = [0x6c7988, g + 1]
  const shadow: Surface = [0x101723, g + finish.cavity]
  const seal: Surface = [0x161c24, g + finish.rubber]
  const vane: Surface = [0x41495a, g + 1]
  surround(
    b,
    at,
    w + 0.013,
    h + 0.013,
    0.016,
    -0.003,
    [
      [0.0015, 0.006, seal],
      [0.004, 0.011, satin],
      [0.0057, 0.012, bright],
      [0.007, 0.012, satin],
      [0.008, 0.011, vane],
      [0.01, 0.005, seal],
      [0.011, 0.001, shadow],
    ],
    shadow
  )
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.117 * w
    b.grid(1, 1, (u, v) => at(x + 0.002 * u, (h - 0.01) * (v - 0.5), 0.003 + 0.002 * u), vane)
  }
  for (let i = -2; i <= 2; i++) {
    const reach = w - 0.007 - 0.0014 * i * i
    const y = ((h - 0.007) * i) / 5.3
    const blade = (dy: number, z: number, dy1: number, z1: number, mat: Surface) =>
      b.grid(2, 1, (u, v) => at(reach * (u - 0.5), y + mix(dy, dy1, v), mix(z, z1, v)), mat)
    blade(0.0011, 0.008, 0.0005, 0.0105, [0x293141, g + finish.rubber])
    blade(0.0005, 0.0105, -0.0005, 0.0113, i === 0 ? bright : satin)
    blade(-0.0005, 0.0113, -0.0015, 0.008, seal)
  }
  surround(
    b,
    at,
    0.037,
    0.011,
    0.004,
    0.009,
    [
      [0.0006, 0.0165, seal],
      [0.0017, 0.018, bright],
      [0.0028, 0.018, satin],
    ],
    seal
  )
  b.grid(1, 1, (u, v) => at(0.016 * (u - 0.5), 0.0016 * (v - 0.5), 0.0183), [accent[0], g + 3, 0.95])
}

// The dash and the centre console use the same outlet mould. Work in its
// local frame so the reveal, shutters and thumb tab all follow the panel.
export function outlet(b: Batch, model: number, w: number, h: number, at: Mount) {
  if (model === 0) return r7Outlet(b, w, h, at)
  const classic = isTouring(model)
  const round = model === 2 || model === 6
  const racing = model === 5
  const angular = model === 1 || model === 7
  const g = consoleFrame
  const well: Surface = [0x0a0e17, g + finish.cavity]
  const shadow: Surface = [0x171c24, g + finish.rubber]
  const metal: Surface = [classic ? 0xc5b8a4 : model === 5 ? 0xa5a1bb : 0x8e9bad, g + 1]
  const vane: Surface = [classic ? 0x514e4d : 0x303748, g + 1]
  const lamp: Surface = [accent[model], g + 3, 0.72]
  const radius = round || racing ? 1 : model === 4 ? 0.64 : angular ? 0.36 : 0.29
  const n = racing ? 8 : angular ? 12 : 32
  const curve = (x: number) => (Math.abs(x) < 1e-9 ? 0 : Math.sign(x) * Math.abs(x) ** radius)
  const rim = (u: number, inset: number, z: number): V => {
    const a = (u + (racing ? 1 / 16 : 0)) * TAU
    const y = curve(Math.sin(a))
    const x = curve(Math.cos(a)) * (angular ? 0.93 + 0.07 * y : 1)
    return at(x * (w * 0.5 - inset), y * (h * 0.5 - inset), z)
  }
  // A rolled, machined rim returning into a dark socket. Offset the bottom
  // from the panel, leaving eleven millimetres between the throat and lip.
  const band = (i: number, z: number, j: number, d: number, s: Surface) =>
    b.grid(n, 1, (u, v) => rim(u, mix(i, j, v), mix(z, d, v)), s)
  band(-0.007, -0.003, -0.004, 0.011, shadow)
  band(-0.004, 0.011, -0.001, 0.014, metal)
  band(-0.001, 0.014, 0.001, 0.014, [classic ? 0x938878 : 0x525969, g + 1])
  band(0.001, 0.014, 0.003, 0.012, round || racing ? lamp : metal)
  band(0.003, 0.012, 0.006, 0.003, shadow)
  b.grid(n, 1, (u, v) => between(rim(u, 0.006, 0.003), at(0, 0, 0.003), 0.999 * v), well)

  if (model === 2) {
    // Spiral guide vanes with a satin leading edge and a hollow central boss.
    const r = 0.5 * w
    for (let i = 0; i < 10; i++) {
      const blade = (u: number, v: number) => {
        const a = (i * TAU) / 10 + 0.68 * u + 0.46 * v
        const k = mix(0.008, r - 0.004, u)
        return at(k * Math.cos(a), k * Math.sin(a), 0.012 - 0.006 * v)
      }
      b.grid(4, 1, blade, vane)
      b.grid(4, 1, (u, v) => blade(u, 0.09 * v - 0.09), metal)
    }
    band(r - 0.011, 0.006, r - 0.009, 0.017, vane)
    band(r - 0.009, 0.017, r - 0.007, 0.018, metal)
    band(r - 0.007, 0.018, r - 0.0001, 0.017, shadow)
    return
  }

  // Vanes show the shallow rake of their top planes at the driver's eye.
  // Cut each chord short at the inside radius to keep the chrome rim clear.
  const vertical = angular || racing
  const depth = vertical ? 0.005 : h < 0.05 ? 0.0022 : 0.003
  const gauge = h < 0.05 ? 0.00085 : 0.0012
  const rows = vertical ? (racing ? 2 : 4) : round ? 3 : 2
  const width = (vertical ? h : w) * 0.5 - 0.005
  for (let i = -rows; i <= rows; i++) {
    const t = i / (rows + (vertical ? 1.5 : 1))
    const length = width * (racing || round ? Math.sqrt(1 - t * t) : 1 - t * t * (angular ? 0.21 : 0.108))
    const blade = (u: number, v: number, z: number): V => {
      const p = length * (2 * u - 1)
      const q = t * ((vertical ? w : h) * 0.5 - 0.006)
      return vertical ? at(q + v + (angular ? 0.16 * p : 0), p, z) : at(p, q + v, z)
    }
    b.grid(4, 1, (u, v) => blade(u, gauge * v, 0.011 - v * depth), vane)
    b.grid(4, 1, (u, v) => blade(u, -gauge * v, 0.011), metal)
  }
  const tab = (u: number, v: number, lift: number) => at(w * (u - 0.5), h * (v - 0.5), lift)
  const lever = vertical ? 0.53 : 0.3
  b.grid(4, 1, (u, v) => tab(0.5 + (u - 0.5) * lever, 0.59 - 0.026 * v, 0.01 + 0.008 * v), metal)
  b.grid(4, 1, (u, v) => tab(0.5 + (u - 0.5) * lever, 0.564 - 0.122 * v, 0.018), shadow)
  b.grid(3, 1, (u, v) => tab(0.5 + (u - 0.5) * lever * 0.58, 0.485 + 0.035 * v, 0.0185), lamp)
}

// The seam at the scuttle and the roll above the instruments have one
// profile in both views, including through the glass of a closed car.
export function dashboardCowl(model: number, glass: Cabin['glass'], top: V) {
  const { eye } = cabinMounts[model]
  const { start, edge } = glass.front
  const lip = (isWedge(model) ? 0.008 : 0.013) * instrumentScale(model)
  const span = (u: number) => top[0] * (2 * u - 1)
  const shoulder = dashboardShoulder(model, eye, top)
  const cowl = (u: number, v: number, lift = 0): V => {
    const front = glass.pane(start, edge * (2 * u - 1), -0.004)
    const x = span(u)
    const back = shoulder(x)
    back[1] += lip
    back[2] -= lip
    const point = between(front, back, v)
    // Keep the defroster below the GT's short, low windscreen.
    const arch = model === 2 ? 0 : model === 6 ? 0.009 : 0.009 + 0.011 * smooth(0.276, 0.039, Math.abs(x - eye[0]))
    point[1] += arch * Math.sin(v * Math.PI) + lift
    return point
  }
  const arc = (u: number, v: number): V => {
    const p = shoulder(span(u))
    p[1] += lip * Math.cos(v * Math.PI * 0.5)
    p[2] -= lip * (1 - Math.sin(v * Math.PI * 0.5))
    return p
  }
  return { span, shoulder, cowl, arc }
}

// Cowl, instrument shade and door return in one continuous section. The
// base of the glass stays on the real scuttle, even on the short GT.
export function dashboard(c: Cabin) {
  const { eye, model, glass, start, grid } = c
  const { columns, edge: gasket } = glass.front
  const scale = instrumentScale(model)
  const wedge = isWedge(model)
  const classic = isTouring(model)
  const trim = accent[model]
  const g = windowFrame
  const cover: Surface = [
    [0x303542, 0x312a33, 0x483437, 0x243437, 0x463029, 0x262638, 0x542a25, 0x252833][model],
    g + (classic ? 15 : finish.suede),
  ]
  const satin: Surface = [classic ? 0xb5a593 : model === 3 ? 0x839898 : 0x9199ae, g + 1]
  const shade: Surface = [0x10131d, g + finish.cavity]
  const inset: Surface = [
    [0x2e3440, 0x302731, 0x643e35, 0x273f40, 0x73442e, 0x343149, 0x96442d, 0x272a34][model],
    g + (classic ? 15 : model === 3 ? 24 : 2),
  ]
  const edge = dashboardEdge(c)
  const half = edge.top[0]
  const end = c.station(edge.top[2])
  const { span, shoulder, cowl, arc } = dashboardCowl(model, glass, edge.top)
  const line = (x: number) => {
    const fold = smooth(0.113, 0.364, x)
    const dip = 0.024 * smooth(0.35, 0.11, Math.abs(x))
    const sweep = -0.422 - dip + (wedge ? 0.057 : 0.033) * fold
    return mix(eye[1] + sweep * scale, edge.strip[1], corner(half, x))
  }
  // Set the wall back behind the lip. This also locates the bottoms of the
  // ducts, so turning a vent around a corner never leaves it floating.
  const round = model === 2 || model === 6 || model === 5
  const width = round ? 0.073 : wedge ? 0.13 : 0.136
  const height = round ? width : model === 3 ? 0.066 : 0.056
  const ventX = Math.min(Math.abs(eye[0]) + 0.319 * scale, half - (round ? 0.108 : 0.116) * scale)
  // Begin the return just past the vent flange. On narrow roadsters the
  // duct is closer to the gauges, but the shutters must remain straight.
  const pocketStart = Math.max(-0.255, (-ventX - eye[0]) / scale + 0.5 * width + 0.009)
  const wall = (x: number) => {
    const k = (x - eye[0]) / scale
    const pocket = smooth(pocketStart, -0.187, k) * smooth(0.771, 0.614, k)
    const end = eye[2] - 0.759 * scale + 0.148 * (Math.abs(x) - ventX)
    return mix(end, eye[2] - (0.852 - 0.022 * shortHood(model, k)) * scale, pocket)
  }
  // The bottom seal bridges the painted scuttle, the actual pane and
  // the recessed dashboard. The VX has a wider rolled lip under its rake.
  const steps = 80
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
  grid(steps, 9, (u, v) => cowl(u, v), cover)
  grid(steps, 2, (u, v) => cowl(u, v * (wedge ? 0.101 : 0.066), 0.0015 * (1 + Math.sin(Math.PI * v))), rubber)
  // A shadow line beneath the padded rail, then a return right into the
  // display pockets. The small-radius front roll catches the daylight.
  grid(steps, 4, arc, cover)
  const reveal = (x: number, drop: number, bias: number): V => {
    const [, y, z] = shoulder(x)
    return [x, y - drop * scale, z + bias * scale]
  }
  grid(steps, 1, (u, v) => reveal(span(u), v * 0.012, 0), cover)
  grid(steps, 1, (u, v) => reveal(span(u), 0.012 + v * 0.003, -0.003 * v), classic ? satin : inset)
  if (model === 0) {
    // Rolled piping just under the stitched pad. The thin return catches
    // light from the side window without putting glare on the cowl top.
    grid(steps, 2, (u, v) => reveal(span(u), 0.011 + 0.003 * v, 0.0019 * Math.sin(Math.PI * v) - 0.0018 * v), [
      0x738694,
      g + 1,
    ])
    grid(steps, 1, (u, v) => reveal(span(u), 0.014 + 0.002 * v, -0.0018 - 0.001 * v), shade)
  }
  grid(
    steps,
    1,
    (u, v) => {
      const x = span(u)
      const p = reveal(x, 0.015 + 0.005 * v, -0.003)
      p[2] = mix(p[2], wall(x), v)
      return p
    },
    shade
  )
  const stitches = Math.floor((half - 0.01) / 0.007)
  for (let i = -stitches; i <= stitches; i++)
    grid(1, 1, (u, v) => reveal(0.007 * i + 0.0044 * u, 0.005 + 0.0015 * v, 0.0014), [
      model === 6 ? 0xf0c189 : classic ? 0xcd9670 : trim,
      g + 15,
      0.8,
    ])

  // Twin demister grilles with a recessed centre channel. Use the cowl's
  // own coordinates here, including the taper beneath the two A-pillars.
  for (const d of [-1, 1]) {
    const slot = (u: number, v: number, lift = 0) => cowl(0.5 + d * (0.027 + u * 0.212), 0.15 + v * 0.064, lift)
    grid(14, 2, (u, v) => slot(u, v, 0.002), shade)
    grid(14, 1, (u, v) => slot(u, 0.42 + 0.17 * v, 0.003), [0x353b48, g + 1])
    for (let i = 0; i < 8; i++) grid(1, 2, (u, v) => slot(0.057 + 0.125 * i + 0.013 * u, v, 0.0035), rubber)
    const cornerVent = (u: number, v: number, lift = 0) =>
      cowl(0.5 + d * (0.362 + 0.078 * u - 0.011 * v), 0.227 + 0.126 * v, lift)
    grid(6, 3, (u, v) => cornerVent(u, v, 0.002), shade)
    for (let i = 0; i < 10; i++)
      grid(1, 3, (u, v) => cornerVent(0.05 + i * 0.097 + u * 0.025, v, 0.0035 - 0.0012 * u), [0x3d4450, g])
  }
  const mid = (x: number, v: number): V => [
    x,
    mix(shoulder(x)[1] - 0.02 * scale, line(x) + 0.014 * scale, v),
    wall(x),
  ]
  grid(steps, 1, (u, v) => mid(span(u), v), inset)

  // Set each outlet in the rolled end of the fascia. Its throat follows
  // the wall in plan and sits halfway between the brow and the light rail.
  for (const d of [-1, 1]) {
    const cx = d * ventX
    const cy = mid(cx, 0.5)[1]
    outlet(c.batch, model, width, height, (dx, dy, relief) => {
      const x = cx + dx * scale
      return c.at([x, cy + dy * scale, wall(x) + relief * scale])
    })
  }

  // A tapered insert frames the passenger airbag cover. The upper edge
  // rolls out into a blade, with the slots set back in its shadow.
  const insert = (u: number, v: number, relief: number): V => {
    const start = eye[0] + (0.668 + (wedge ? 0.022 : 0.009) * v) * scale
    const x = mix(start, ventX - scale * (0.5 * width + 0.036 + 0.012 * v), u)
    const y = mix(0.061, 0.048, u) + (0.5 - v) * mix(0.053, 0.034, u)
    return [x, line(x) + y * scale, wall(x) + relief * scale]
  }
  grid(24, 2, (u, v) => insert(u, v, 0.003), shade)
  grid(24, 1, (u, v) => insert(u, v * 0.079, 0.004 + 0.005 * v), satin)
  grid(24, 1, (u, v) => insert(u, 0.079 + 0.13 * v, 0.009 - 0.005 * v), rubber)
  if (model === 3 || model === 5 || model === 7) {
    for (let i = 0; i < 15; i++)
      grid(1, 3, (u, v) => insert(0.022 + i * 0.065 + 0.024 * u, 0.16 + v * 0.78, 0.008 - 0.003 * u), inset)
  } else {
    for (let i = 0; i < 3; i++) {
      const t = 0.3 + i * 0.22
      grid(24, 1, (u, v) => insert(u, t + 0.125 * v, 0.004 + 0.004 * v), [classic ? 0x685246 : 0x424754, g + 1])
      grid(24, 1, (u, v) => insert(u, t + 0.125 + 0.049 * v, 0.008), classic ? satin : inset)
    }
  }
  // Build an undercut beneath the fascia and wrap the anodised trim over
  // its lip. The light guide terminates at the matching door moulding.
  const panel = (x: number, drop: number, lift = 0): V => [
    x,
    line(x) - drop,
    mix(eye[2] - 0.825 * scale, edge.strip[2], smooth(0.19, half - 0.035, Math.abs(x))) + lift,
  ]
  const rail = (y: number, z: number, endY: number, endZ: number, mat: Surface) =>
    grid(steps, 1, (u, v) => panel(span(u), mix(y, endY, v), mix(z, endZ, v)), mat)
  grid(steps, 1, (u, v) => between(mid(span(u), 1), panel(span(u), -0.01, -0.003), v), shade)
  rail(-0.01, -0.003, -0.006, 0.002, satin)
  rail(-0.006, 0.002, -0.002, 0.002, [0x66717e, g + 1])
  rail(-0.002, 0.002, -0.0015, 0, shade)
  rail(-0.0015, 0, 0.0015, 0, [trim, g + 3, classic ? 0.62 : 0.78])
  rail(0.0015, 0, 0.008, -0.004, shade)
  rail(0.008, -0.004, 0.014, 0, inset)
  // Lower fascia, flush glove compartment and its inset release.
  const padding = (x: number, v: number) => {
    const height = 0.167 - 0.026 * smooth(0.375, half, Math.abs(x))
    const roll = 0.024 * Math.sin(Math.PI * v) - 0.055 * smooth(0.81, 1.06, v)
    return panel(x, 0.014 + v * height, roll)
  }
  // Flatten the pad locally so the rigid lighting panel sits flush, then
  // blend back into the curve before the seam under the door moulding.
  const [cx, cy, cz] = padding(-ventX, 0.341)
  const slope = (padding(cx + 0.04, 0.341)[2] - padding(cx - 0.04, 0.341)[2]) / 0.08
  const tangent = (x: number, y: number) => cz + slope * (x - cx) - 0.21 * (y - cy)
  const knee = (x: number, v: number, lift = 0) => {
    const p = padding(x, v)
    const blend = smooth(0.116, 0.076, Math.abs(x - cx) / scale) * smooth(0.065, 0.039, Math.abs(p[1] - cy) / scale)
    p[2] = mix(p[2], tangent(x, p[1]), blend * smooth(0, 0.125, v)) + lift
    return p
  }
  grid(steps, 9, (u, v) => knee(span(u), v), [classic ? 0x422329 : 0x232734, g + 15])
  const door = (u: number, v: number, lift: number) => {
    const radius = 0.014 * (2 * v - 1) ** 10
    return knee(0.234 + (half - 0.295) * u + (1 - 2 * u) * radius, 0.08 + v * 0.686, lift)
  }
  grid(24, 8, (u, v) => door(u, v, 0.003), shade)
  grid(24, 8, (u, v) => door(0.009 + 0.982 * u, 0.028 + 0.942 * v, 0.006), [classic ? 0x462e33 : 0x2e3141, g + 15])
  grid(8, 2, (u, v) => door(0.354 + 0.292 * u, 0.137 + 0.216 * v, 0.008), shade)
  grid(8, 4, (u, v) => door(0.367 + 0.266 * u, 0.156 + 0.109 * v, 0.009 + 0.004 * Math.sin(v * Math.PI)), [
    0x7b8395,
    g + 1,
  ])
  for (let j = 0; j < 56; j++)
    grid(1, 1, (u, v) => door(0.025 + 0.017 * j + 0.01 * u, 0.875 + 0.011 * v, 0.009), [trim, g + 15])
  lighting(c.batch, model, (dx, dy, d) => {
    const x = cx + dx * scale,
      y = cy + dy * scale
    return c.at([x, y, tangent(x, y) + (0.0025 + d) * scale])
  })
  // Stitch the lower return over the driver's knees.
  for (let i = 0; i < 39; i++)
    grid(1, 1, (u, v) => knee(-half + 0.038 + 0.0071 * i + u * 0.0041, 0.707 + 0.009 * v, 0.0015), [
      classic ? 0xc19274 : trim,
      g + 15,
      0.66,
    ])

  // Seal the footwell all the way to the carpet behind the pedal arms.
  // Its side returns overlap the front of each door under the scuttle.
  const firewall = eye[2] - 0.969
  const carpet: Surface = [0x14151f, g]
  grid(
    steps,
    4,
    (u, v) => {
      const x = span(u)
      const p = between(knee(x, 1), [x, floorHeight + 0.163, firewall], v)
      p[2] -= 0.045 * Math.sin(v * Math.PI)
      return p
    },
    carpet
  )
  grid(1, 1, (u, v) => [(half + 0.015) * (2 * u - 1), floorHeight + 0.163 * v, firewall], carpet)
  grid(1, 1, (u, v) => [(half + 0.015) * (2 * u - 1), floorHeight, mix(firewall, eye[2] + 0.25, v)], carpet)
  for (const d of [-1, 1]) {
    const x = d * (half - 0.004)
    const upper = Math.min(shoulder(x)[1], c.sill(start)[1] - 0.014)
    grid(2, 2, (u, v) => [x, mix(floorHeight - 0.002, upper, v), mix(firewall, shoulder(x)[2], u)], carpet)
    grid(
      9,
      2,
      (u, v) => {
        const p = between(cowl(d < 0 ? 0 : 1, u), mirror(d, c.sill(mix(start, end, u))), v)
        p[1] -= 0.015 * Math.sin(Math.PI * v)
        return p
      },
      cover
    )
    grid(
      2,
      2,
      (u, v) => {
        const p = between(cowl(d < 0 ? 0 : 1, 1), mirror(d, c.sill(end)), u)
        p[1] -= 0.015 * Math.sin(Math.PI * u) + 0.072 * v
        return p
      },
      rubber
    )
    grid(
      9,
      2,
      (u, v) => {
        const p = cowl(d < 0 ? 0 : 1, u)
        p[1] -= 0.115 * v
        return p
      },
      [0x222632, g]
    )
  }
}
