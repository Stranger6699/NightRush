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
// Finish the rise before the vent flange. Otherwise a low roof (VX) makes
// the brow and the light guide shear through opposite corners of the duct.
const corner = (half: number, x: number) => smooth(0.442, Math.max(0.54, half - 0.157), Math.abs(x))

// The same rolls of hide, edging and piping run around the door returns.
// Match the metal to the interior: warm brass on the GT, a cooler satin
// finish on the R7 and a champagne finish against the SP's saddle leather.
export function dashboardTrim(model: number) {
  const g = windowFrame
  const classic = isTouring(model)
  const cover: Surface = [
    [0x242f44, 0x2a242b, 0x483330, 0x213433, 0x603f30, 0x2c293d, 0x794331, 0x262832][model],
    g + (classic || model < 2 ? 15 : finish.suede),
  ]
  const inset: Surface = [
    [0x222c3d, 0x36242b, 0x49302a, 0x253032, 0x64402f, 0x2c293a, 0x83422c, 0x22252b][model],
    g + (classic || model === 1 ? 15 : model === 3 ? 24 : 2),
  ]
  const satin: Surface = [
    [0xabb7c6, 0xafa6a3, 0xc99e64, 0x909e9f, 0xc3b3a2, 0xaea9c1, 0xd7c2a4, 0xa6a9b0][model],
    g + 1,
  ]
  const stitch: Surface = [
    [0x89d5ed, 0xf55445, 0xe4ac70, 0x82ecc6, 0xf4bb8a, 0xceb1ff, 0xffdda7, 0xe5fb44][model],
    g + 15,
  ]
  const piping: Surface = [accent[model], g + 3, [0.52, 0.76, 0.56, 0.63, 0.42, 0.69, 0.45, 0.82][model]]
  const knee: Surface = [
    [0x1a2435, 0x2e1e28, 0x432b28, 0x1c272a, 0x46281e, 0x262436, 0x673321, 0x21232a][model],
    g + 15,
  ]
  return { cover, inset, satin, stitch, piping, knee }
}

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
    const hood = smooth(-0.273, -0.185, k)
    const brow = hood * smooth(0.743, 0.62, k)
    const arch = classic
      ? 0.025 * Math.cos(Math.min(1, Math.abs(k) / 0.217) * Math.PI)
      : wedge
        ? 0.007 * (1 - Math.abs(k) * 6)
        : 0.011 * (1 - smooth(0.1, 0.22, Math.abs(k)))
    // Run straight from the edge of the display down to the passenger
    // outlet. A second dip here would cut through the long centre grille.
    const blend = x > 0 ? smooth(0.62, 0.784, k) : corner(top[0], x)
    const y = mix(-0.278 - (classic ? 0.02 : 0), mix(-0.213 + arch, -0.199, console), hood)
    const z = mix(-0.778, -0.77 + 0.132 * (Math.min(k, 0.63) - 0.426), console) - 0.018 * (1 - brow)
    return [
      x,
      mix(eye[1] + (y - 0.007 * shortHood(model, k)) * scale, top[1], blend),
      mix(eye[2] + (z + 0.022 * shortHood(model, k)) * scale, top[2], smooth(0.442, top[0] - 0.018, Math.abs(x))),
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
  const silver: Surface = [isTouring(model) ? 0xb8aa99 : 0xabb6c3, g + 1]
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
      [0.002, 0.004, knob],
      [0.0036, 0.005, [0x66676a, g + 1]],
      [0.0048, 0.0046, [0x30313a, g + finish.glass]],
      [0.009, 0, recess],
    ],
    recess
  )
  const x = -0.033
  const radial = (a: number, r: number, depth: number) => at(x + r * Math.sin(a), r * Math.cos(a), depth)
  const rim = (r: number, z: number, end: number, depth: number, mat: Surface) =>
    b.grid(24, 1, (u, v) => radial(TAU * u, mix(r, end, v), mix(z, depth, v)), mat)
  rim(0.019, 0, 0.018, 0.004, [0x676c73, g + 1])
  rim(0.018, 0.004, 0.017, 0.014, knob)
  rim(0.017, 0.014, 0.0155, 0.015, silver)
  rim(0.0155, 0.015, 0.0143, 0.0155, [0x515565, g + 1])
  rim(0.0143, 0.0155, 0.0001, 0.015, knob)
  for (let i = 0; i < 20; i++) {
    const a = (i * TAU) / 20
    b.grid(1, 1, (u, v) => radial(a + u * 0.087, 0.0182 - v * 0.0009, 0.005 + 0.0085 * v), [0x464a55, g + 1])
  }
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.8
    b.grid(1, 1, (u, v) => radial(a + 0.09 * (u - 0.5), 0.0205 + v * 0.003, 0.002), i ? silver : ink)
  }
  line(x, 0.01, 0.002, 0.005, 0.016, [accent[model], g + 3, 0.68])
  b.grid(
    9,
    1,
    (u, v) => {
      const a = (u - 0.5) * Math.PI
      return at(x + (0.005 + v * 0.0014) * Math.cos(a), -0.002 + (0.005 + v * 0.0014) * Math.sin(a), 0.016)
    },
    ink
  )
  for (const j of [-1, 0, 1]) line(x - 0.005, j * 0.003 - 0.002, 0.006, 0.0011, 0.016, ink)
  for (const d of [-1, 1]) {
    const k = 0.027 + d * 0.014
    const key: Mount = (dx, y, z) => at(k + dx, y, z + 0.096 * y)
    surround(
      b,
      key,
      0.026,
      0.039,
      0.004,
      0.001,
      [
        [0.0008, 0.005, knob],
        [0.002, 0.006, [0x464950, g + 15]],
      ],
      [0x252730, g + 15]
    )
    line(k, 0, 0.011, 0.0017, 0.0068, ink)
    if (d > 0) line(k, 0, 0.0017, 0.011, 0.0069, ink)
  }
}

// The side and centre vents share one mould on each car. Keep the hard
// switchgear in the local frame of the outlet, even on a curved fascia.
export function outlet(b: Batch, model: number, w: number, h: number, at: Mount) {
  const g = consoleFrame
  const turbine = model === 2
  const octagon = model === 5
  const circular = turbine || model === 6
  const angular = model === 1 || model === 7
  const oval = model === 4
  const well: Surface = [0x070b10, g + finish.cavity]
  const seal: Surface = [0x191c23, g + finish.rubber]
  const graphite: Surface = [0x3a4049, g + 1]
  const satin: Surface = [turbine ? 0x976636 : isTouring(model) ? 0x978779 : 0x687180, g + 1]
  const bright: Surface = [
    turbine ? 0xf1c57e : isTouring(model) ? 0xd8c9b9 : octagon ? 0xc5bad7 : 0xc1c8ce,
    g + 1,
    1.16,
  ]
  const throat = (x: number, y: number, z: number) => at(angular ? x * (0.919 + (0.162 * y) / h) : x, y, z)
  // A rubber joint, a rolled metal bezel and a return into the duct.
  // The narrow inner reflection belongs to the metal, not the vanes.
  if (circular || octagon) {
    const radius = w * 0.5
    const point = (u: number, r: number, z: number) => {
      const a = (u + (octagon ? 1 / 16 : 0)) * TAU
      const k = octagon ? r / Math.cos(Math.PI / 8) : r
      return at(k * Math.cos(a), k * Math.sin(a), z)
    }
    const ring = (r: number, z: number, end: number, depth: number, s: Surface) => {
      if (octagon) {
        // The eight machined flats reflect independently; smooth normals
        // would give the Lumen the highlights of a circular metal duct.
        for (let i = 0; i < 8; i++) {
          const u = i / 8
          const t = (i + 1) / 8
          b.quad(point(u, r, z), point(t, r, z), point(t, end, depth), point(u, end, depth), s)
        }
      } else {
        b.grid(r < 0.01 ? 16 : 32, 1, (u, v) => point(u, mix(r, end, v), mix(z, depth, v)), s)
      }
    }
    ring(radius + 0.0035, -0.003, radius + 0.0025, 0.008, seal)
    ring(radius + 0.0025, 0.008, radius + 0.001, 0.013, satin)
    ring(radius + 0.001, 0.013, radius - 0.0005, 0.0143, bright)
    ring(radius - 0.0005, 0.0143, radius - 0.0026, 0.014, satin)
    ring(radius - 0.0026, 0.014, radius - 0.0034, 0.012, seal)
    ring(radius - 0.0034, 0.012, radius - 0.0044, 0.011, model === 6 ? [0x9aecd8, g + 3, 0.69] : bright)
    ring(radius - 0.0044, 0.011, radius - 0.005, 0.002, seal)
    ring(radius - 0.005, 0.002, 0.0001, 0.002, well)
    if (turbine) {
      // The brass vent carries ten swept vanes. A silver leading edge
      // catches the light, while the blades twist away into the duct.
      for (let i = 0; i < 10; i++) {
        const blade = (u: number, v: number) => {
          const r = mix(0.0063, radius - 0.0046, u)
          const a = (TAU * i) / 10 + u * 0.094 + (0.0011 - v * 0.0055) / r
          return at(r * Math.cos(a), r * Math.sin(a), 0.0105 - 0.007 * Math.max(0, v))
        }
        b.grid(2, 1, blade, seal)
        b.grid(2, 1, (u, v) => blade(u, -0.2 * v), [0xaeaba4, g + 1])
      }
      ring(0.0088, 0.004, 0.008, 0.014, graphite)
      ring(0.008, 0.014, 0.0067, 0.015, [0xd1ccc2, g + 1])
      ring(0.0067, 0.015, 0.0059, 0.014, graphite)
      ring(0.0059, 0.014, 0.0001, 0.015, seal)
      return
    }
  } else {
    surround(
      b,
      throat,
      w + 0.012,
      h + 0.012,
      oval ? 0.46 * h + 0.004 : angular ? 0.012 : model === 3 ? 0.014 : 0.016,
      -0.003,
      [
        [0.0014, 0.006, seal],
        [0.0033, 0.011, satin],
        [0.0054, 0.0125, bright],
        [0.0064, 0.0124, satin],
        [0.0078, 0.011, graphite],
        [0.009, 0.008, seal],
        [0.01, 0.002, well],
      ],
      well
    )
  }

  const vertical = angular || octagon
  const rows = octagon ? 2 : angular ? 4 : circular || h >= 0.05 ? 2 : 1
  const half = (vertical ? w : h) * 0.5 - 0.005
  const width = (vertical ? h : w) * 0.5 - 0.004
  if (!vertical && !circular)
    for (let i = -3; i <= 3; i++) {
      const x = i * w * 0.106
      b.grid(1, 1, (u, v) => at(x + 0.0017 * u, (v * 2 - 1) * half, 0.003 + 0.002 * u), seal)
    }
  for (let i = -rows; i <= rows; i++) {
    const t = i / (rows + 0.76)
    const p = half * t
    const curve = 1 - Math.sqrt(1 - t * t)
    const reach = octagon
      ? width - Math.max(0, Math.abs(p) - 0.4142 * width)
      : width - curve * (circular ? width : oval ? half : 0.007)
    const blade = (u: number, offset: number, z: number): V => {
      const q = reach * (2 * u - 1)
      return vertical ? throat(p + offset, q, z) : at(q, p + offset, z)
    }
    b.grid(1, 1, (u, v) => blade(u, 0.0006 + 0.002 * v, 0.01 - 0.004 * v), seal)
    b.grid(1, 1, (u, v) => blade(u, 0.0006 - 0.0012 * v, 0.01 + 0.0005 * v), vertical ? graphite : satin)
    b.grid(1, 1, (u, v) => blade(u, -0.0006 - 0.0012 * v, 0.0105 - 0.004 * v), seal)
  }

  // The slider wraps around the central blade. The VX's red latch is
  // taller than the XR's fine line of chartreuse beneath its metal cap.
  const length = w * (angular ? 0.52 : octagon ? 0.51 : circular ? 0.34 : 0.286)
  surround(
    b,
    at,
    length,
    0.011,
    0.004,
    0.009,
    [
      [0.0006, 0.015, seal],
      [0.0019, 0.018, bright],
      [0.0031, 0.0186, satin],
    ],
    graphite
  )
  const height = model === 1 ? 0.0045 : 0.0016
  const color: Surface = angular || model === 0 ? [accent[model], g + 3, model === 1 ? 0.93 : 0.72] : bright
  b.grid(1, 1, (u, v) => at(length * 0.58 * (u - 0.5), height * (v - 0.5) - (angular ? 0.0025 : 0), 0.019), color)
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
  const g = windowFrame
  const { cover, satin, inset, stitch, piping, knee: leather } = dashboardTrim(model)
  const shade: Surface = [0x10131d, g + finish.cavity]
  const edge = dashboardEdge(c)
  const half = edge.top[0]
  const end = c.station(edge.top[2])
  const { span, shoulder, cowl, arc } = dashboardCowl(model, glass, edge.top)
  const line = (x: number) => {
    const dip = 0.024 * smooth(0.35, 0.11, Math.abs(x))
    const blend = x > 0 ? smooth(0.045, 0.337, x) : corner(half, x)
    return mix(eye[1] - (0.422 + dip) * scale, edge.strip[1], blend)
  }
  // Set the wall back behind the lip. This also locates the bottoms of the
  // ducts, so turning a vent around a corner never leaves it floating.
  const round = model === 2 || model === 6 || model === 5
  const width = round ? 0.068 : wedge ? 0.13 : 0.136
  const height = round ? width : model === 3 ? 0.061 : 0.056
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
  // Snap the threads to the actual facets of the pad. On the sharp rises
  // either side of a display, sampling the analytical curve independently
  // can bury half a stitch in the mesh as the driver's eye moves.
  const onRow = (row: V[], x: number) => {
    const t = (x / half + 1) * (steps / 2)
    const k = Math.min(steps - 1, Math.floor(t))
    return between(row[k], row[k + 1], t - k)
  }
  const brow = Array.from({ length: steps + 1 }, (_, i) => shoulder(span(i / steps)))
  const reveal = (x: number, drop: number, bias: number): V => {
    const [, y, z] = onRow(brow, x)
    return [x, y - drop * scale, z + bias * scale]
  }
  grid(steps, 2, (u, v) => reveal(span(u), v * 0.012, 0.001 * Math.sin(Math.PI * v)), cover)
  const edging: Surface = model === 1 ? [0x6b2423, g + 15] : model === 0 || classic ? satin : inset
  grid(steps, 2, (u, v) => reveal(span(u), 0.012 + v * 0.003, 0.0017 * Math.sin(Math.PI * v) - 0.003 * v), edging)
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
  const rows = model === 1 || model === 4 || model === 6 ? [0.0015, 0.008] : [0.005]
  for (const y of rows)
    for (let i = -stitches; i <= stitches; i++)
      grid(1, 1, (u, v) => reveal(0.007 * i + 0.0046 * u, y + 0.0016 * v + 0.00045 * u, 0.0016), stitch)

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
    mix(shoulder(x)[1] - 0.02 * scale, line(x) + 0.017 * scale, v),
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

  // The passenger-side insert tapers into the outboard duct. Rally and
  // endurance cars get a recessed air slot; the touring cars have a
  // welted leather strap, with a brass spine on the GT.
  const insert = (u: number, v: number, relief: number): V => {
    const start = eye[0] + (0.648 + (wedge ? 0.018 : 0.008) * v) * scale
    const x = mix(start, ventX - scale * (0.5 * width + 0.021 + 0.007 * v), u)
    const y = mix(0.079 - 0.009 * u, 0.03, v)
    return [x, line(x) + y * scale, wall(x) + relief * scale]
  }
  const band = (y0: number, y1: number, z0: number, z1: number, mat: Surface) =>
    grid(24, 1, (u, v) => insert(u, mix(y0, y1, v), mix(z0, z1, v)), mat)
  grid(24, 2, (u, v) => insert(u, v, 0.003), shade)
  band(0, 0.072, 0.003, 0.011, satin)
  band(0.072, 0.15, 0.011, 0.006, rubber)
  band(0.91, 1, 0.009, 0.003, inset)
  if (model === 3 || model === 5 || model === 7) {
    for (let i = 0; i < 16; i++) {
      const x = 0.022 + i * 0.0625
      grid(1, 2, (u, v) => insert(x + 0.008 * u, 0.116 + 0.806 * v, 0.011), [0x646c75, g + 1])
      grid(1, 2, (u, v) => insert(x + 0.008 + 0.019 * u, 0.116 + 0.806 * v, 0.011 - 0.007 * u), inset)
    }
  } else if (classic) {
    const strap: Surface = [model === 6 ? 0xbf936d : model === 4 ? 0x76513c : 0x392927, g + 15]
    grid(24, 4, (u, v) => insert(u, 0.184 + v * 0.704, 0.006 + 0.005 * Math.sin(Math.PI * v)), strap)
    if (model === 2) band(0.43, 0.49, 0.012, 0.013, satin)
    for (const y of [0.302, 0.753])
      for (let i = 0; i < 42; i++) grid(1, 1, (u, v) => insert((i + 0.67 * u) / 42, y + 0.032 * v, 0.0108), stitch)
  } else if (model === 0) {
    band(0.216, 0.284, 0.006, 0.011, [0x6e7e90, g + 1])
    band(0.284, 0.833, 0.011, 0.008, [0x353e50, g + 2])
  } else {
    for (const y of [0.21, 0.54]) {
      band(y, y + 0.21, 0.004, 0.011, [0x3a3035, g + 1])
      band(y + 0.21, y + 0.254, 0.011, 0.01, [0x8b8584, g + 1])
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
  grid(steps, 1, (u, v) => between(mid(span(u), 1), panel(span(u), -0.01, -0.003), v), inset)
  rail(-0.01, -0.003, -0.008, 0.001, [0x69717d, g + 1])
  rail(-0.008, 0.001, -0.006, 0.0025, satin)
  rail(-0.006, 0.0025, -0.003, 0.0025, [classic ? 0x95816e : 0x606976, g + 1])
  rail(-0.003, 0.0025, -0.0015, 0, shade)
  rail(-0.0015, 0, 0.0015, 0, piping)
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
  // Keep the GT quilting in physical units so the seams line up between
  // the knee bolster and the glove box, including along the rolled edge.
  const upholstery = (nx: number, ny: number, shape: (u: number, v: number) => V) =>
    c.batch.grid(
      nx,
      ny,
      (u, v) => c.at(shape(u, v)),
      model === 2 ? [leather[0], finish.quilt] : leather,
      p => [p[0], p[1]]
    )
  upholstery(steps, 10, (u, v) => knee(span(u), v))
  // Both edges of the gasket share the lid's parameterisation. A flat
  // shadow plate clips through the far corners in an ultrawide view.
  const gap = 0.0045
  const door = (u: number, v: number, lift: number, inset = gap) => {
    const corner = (0.014 - inset) * (2 * v - 1) ** 10
    const x = 0.234 + (half - 0.295) * u + (1 - 2 * u) * (inset + corner)
    return knee(x, 0.08 + v * 0.686 + ((1 - 2 * v) * inset) / 0.15, lift)
  }
  const roll = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t)
  for (const edge of [0, 1]) {
    grid(26, 1, (u, v) => door(roll(u), edge, 0.0018, gap * v), shade)
    grid(12, 1, (u, v) => door(edge, roll(u), 0.0018, gap * v), shade)
  }
  upholstery(26, 12, (u, v) => {
    const x = roll(u)
    const y = roll(v)
    const margin = Math.min(x, 1 - x, y * 0.28, (1 - y) * 0.28)
    return door(x, y, 0.0018 + 0.0054 * smooth(0, 0.021, margin))
  })
  // The release is a rigid lever inside a rubber-lined finger pocket,
  // tangent to the curved panel at the upper third of the lid.
  const a = door(0.347, 0.24, 0)
  const z = door(0.653, 0.24, 0)
  const length = z[0] - a[0]
  const pull: Mount = (x, y, d) => {
    const p = between(a, z, 0.5 + x / length)
    p[1] += y
    p[2] += d - 0.36 * y
    return c.at(p)
  }
  surround(
    c.batch,
    pull,
    length,
    0.023,
    0.005,
    0.004,
    [
      [0.001, 0.009, [0x292b31, g + finish.rubber]],
      [0.0025, 0.0085, shade],
    ],
    shade
  )
  surround(
    c.batch,
    (x, y, d) => pull(x, y + 0.002, d),
    length - 0.012,
    0.01,
    0.003,
    0.008,
    [
      [0.0008, 0.012, [0x575d65, g + 1]],
      [0.0018, 0.013, satin],
    ],
    satin
  )
  for (let j = 0; j < 56; j++)
    grid(1, 1, (u, v) => door(0.025 + 0.017 * j + 0.011 * u, 0.881 + 0.013 * v, 0.009), stitch)
  lighting(c.batch, model, (dx, dy, d) => {
    const x = cx + dx * scale,
      y = cy + dy * scale
    return c.at([x, y, tangent(x, y) + (0.0025 + d) * scale])
  })
  // Follow the seventh row over the driver's knees. Keep the thread on
  // top as the bolster rolls away from the level lighting panel.
  const hem = Array.from({ length: steps + 1 }, (_, i) => knee(span(i / steps), 0.7))
  for (let i = 0; i < 39; i++)
    grid(
      1,
      1,
      (u, v) => {
        const x = -half + 0.038 + 0.0071 * i + u * 0.0045
        const [, y, z] = onRow(hem, x)
        return [x, y - 0.0015 * v, z + 0.0014]
      },
      stitch
    )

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
        const inner = cowl(d < 0 ? 0 : 1, u)
        const outer = mirror(d, c.sill(mix(start, end, u)))
        const p = between(inner, outer, v)
        // At the SP's narrow A-post the sill briefly tucks inside the
        // windscreen. Ease the crease out before the two edges cross.
        p[1] -= 0.015 * Math.sin(Math.PI * v) * smooth(0, 0.05, d * (outer[0] - inner[0]))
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
