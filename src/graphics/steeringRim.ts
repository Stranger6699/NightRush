import { mix, smooth, TAU } from '../game/math'
import type { wheelProfile } from './carProfile'
import { accent, finish, panelWrap } from './interior'
import type { Batch, Surface } from './mesh'

type Profile = ReturnType<typeof wheelProfile>
type Sweep = Profile['point']
type Wrap = {
  crown: [number, number]
  grip: [number, number]
  thread: number
  angle: number
  thickness: number
}

// In mould space. The grip inserts meet the crown at a recessed welt.
// GT and S9 carry one continuous hide finish, the RS is all suede.
const wraps: Wrap[] = [
  { crown: [0x282a32, 15], grip: [0x2a2d36, 24], thread: 0x42dbfb, angle: 0.636, thickness: 0 },
  { crown: [0x292226, finish.suede], grip: [0x37292c, 24], thread: 0xff492d, angle: 0.658, thickness: 0 },
  { crown: [0x422925, 15], grip: [0x422925, 15], thread: 0xe0a555, angle: 0.597, thickness: 0 },
  {
    crown: [0x21272a, finish.suede],
    grip: [0x21272a, finish.suede],
    thread: 0x51dcab,
    angle: 0.673,
    thickness: 0.001,
  },
  { crown: [0x532e23, 15], grip: [0x5c3429, 15], thread: 0xf8a058, angle: 0.524, thickness: 0.0021 },
  { crown: [0x241f34, 15], grip: [0x443356, 24], thread: 0xd5afff, angle: 0.809, thickness: 0 },
  { crown: [0x994328, 15], grip: [0x74311c, 24], thread: 0xffdfab, angle: 0.476, thickness: -0.0005 },
  { crown: [0x282931, 2], grip: [0x292931, 24], thread: 0xe7fb28, angle: 0.721, thickness: 0 },
]

const top = TAU / 4
const joint: Surface = [0x0e0c13, finish.rubber]

// A single shell, including the thumb rests. Concentrate samples near the
// inside seam so the thread rises out of a shallow groove in the leather.
export function steeringRim(b: Batch, model: number, { point: sweep, scale }: Profile) {
  const { crown, grip, thread, angle, thickness } = wraps[model]
  const cross = model !== 2 && model !== 4 && model !== 6
  const lift = model === 5 ? 0.005 : model === 7 ? 0.006 : 0
  const point: Sweep = (a, t, h = 0) => {
    const p = sweep(a, t, thickness + h)
    // A raised carbon light rail keeps the dash in sight under the flat rim.
    if (lift) p[1] += lift * smooth(0.56, 0.91, Math.sin(a))
    return p
  }
  // Unroll the leather from the first welt. Measuring along the seam keeps
  // both the pitch of the stitches and the grain stable around flat corners.
  const samples = 288
  const angleAt = (t: number) => (t * TAU) / samples - angle
  const distances = [0]
  let previous = point(angleAt(0), 2.163)
  for (let i = 1; i <= samples; i++) {
    const p = point(angleAt(i), 2.163)
    distances.push(distances[i - 1] + Math.hypot(p[0] - previous[0], p[1] - previous[1], p[2] - previous[2]))
    previous = p
  }
  const bend = (v: number) => {
    const k = 2 * v - 1
    return Math.PI * k * (0.46 + 0.54 * k * k)
  }
  const panel = (start: number, end: number, [color, kind]: Wrap['grip']) => {
    const n = Math.ceil((end - start) * 24)
    b.grid(
      n,
      24,
      (u, v) => {
        const t = bend(v)
        const groove = 0.00072 * Math.exp((-t * t) / 0.009)
        return point(mix(start, end, u), 2.163 + t, -groove)
      },
      [color, panelWrap + kind],
      (_, u, v) => {
        const a = mix(start, end, u)
        const t = ((a + angle) * samples) / TAU
        const i = Math.min(Math.floor(t), samples - 1)
        const length = mix(distances[i], distances[i + 1], t - i)
        return [length * scale, bend(v) * point(a, top)[2] * scale]
      }
    )
  }
  const band = (center: number, width: number, skin: Surface, height: number) => {
    b.grid(
      6,
      20,
      (u, v) => {
        const raised = smooth(0, 0.19, Math.min(u, 1 - u))
        return point(center + (u - 0.5) * width, v * TAU, mix(-0.0004, height, raised))
      },
      skin
    )
  }
  for (const a of [0, Math.PI]) {
    panel(a - angle, a + angle, grip)
    panel(a + angle, a + Math.PI - angle, crown)
    for (const d of [-1, 1]) {
      const edge = a + d * angle
      if (model !== 2) band(edge, 0.025, joint, 0.00082)
      if (model === 1) band(edge + d * 0.022, 0.014, [0xc33824, 15, 1.25], 0.00093)
      if (model === 5) band(edge + d * 0.019, 0.012, [0xa2a1b5, 1], 0.00093)
    }
  }
  const count = Math.round(distances[samples] / (cross ? 0.0082 : 0.0088))
  const gap = [0.072, 0.248, 0.054, 0.12, 0.068, 0.39, 0.064, 0.44][model]
  let i = 1
  for (let j = 0; j < count; j++) {
    const length = (distances[samples] * (j + 0.5)) / count
    while (distances[i] < length) i++
    const step = distances[i] - distances[i - 1]
    const a = angleAt(i - 1 + (length - distances[i - 1]) / step)
    if (cross && model !== 7 && Math.abs(a - 3 * top) < 0.145) continue
    if (Math.abs(a - top) < gap || (model !== 2 && Math.abs(Math.abs(Math.cos(a)) - Math.cos(angle)) < 0.017))
      continue
    const span = ((cross ? 0.0046 : 0.0057) * TAU) / (samples * step)
    const stitch = (side: number) =>
      b.grid(
        2,
        1,
        (u, v) => {
          const t = 2.163 + (cross ? 0.243 : 0.056) * (u - 0.5) * side + (v - 0.5) * 0.083
          return point(a + (u - 0.5) * span, t, 0.00035 + (side > 0 ? 0.0006 : 0.00026) * Math.sin(Math.PI * u))
        },
        [thread, 15, cross ? 1.26 : 1.46]
      )
    stitch(1)
    if (cross) stitch(-1)
  }
  if (model === 1 || model === 5 || model === 7) {
    const limit = model === 1 ? 0.215 : model === 5 ? 0.336 : 0.406
    for (const d of [-1, 1])
      band(top + d * limit, model === 7 ? 0.032 : 0.054, [model === 7 ? 0xe33522 : accent[model], 15, 1.34], 0.0014)
    shiftLights(b, point, model)
    if (model === 7) band(top, 0.105, [0xe7fc18, 15, 1.56], 0.00135)
  } else {
    const width = model === 2 ? 0.049 : model === 6 ? 0.082 : model === 3 ? 0.092 : 0.085
    const color = model === 6 ? 0xf5e6c4 : model === 3 ? 0xf4ff24 : model === 4 ? 0xff7623 : 0xffda19
    band(top, width, [color, 15, model === 6 ? 1.18 : 1.38], 0.0013)
    for (const d of [-1, 1]) {
      band(top + d * (width * 0.5 + 0.006), 0.014, joint, 0.0009)
      if (model === 3) band(top + d * 0.081, 0.034, [accent[model], 15, 1.47], 0.00125)
    }
  }
}

// The VX fills left to right, the LM and XR converge on the centre.
// Recess the amber/red segments under a common curved smoked lens.
function shiftLights(b: Batch, point: Sweep, model: number) {
  const lamps = (x: number, span: number, height: number, depth: number, skin: Surface, rpm = 0) =>
    b.grid(
      Math.ceil(span * 28),
      4,
      (u, v) => point(top + x + span * (u - 0.5), 1.56 + height * (v - 0.5), depth),
      skin,
      [rpm, 0, rpm, 1]
    )
  const segment = (x: number, width: number, color: number, t: number) => {
    lamps(x, width, 0.61, 0.00175, [0x070912, finish.cavity])
    lamps(x, width - 0.006, 0.49, 0.00212, [color, 13, 1.32], t)
  }
  const housing = (x: number, width: number) => {
    lamps(x, width, 1.19, 0.00084, [0x41424a, 1])
    lamps(x, width - 0.01, 1.04, 0.00126, [0x101017, finish.glass])
  }
  if (model === 1) {
    housing(0, 0.374)
    for (let j = 0; j < 7; j++) segment(0.047 * (3 - j), 0.044, j < 5 ? 0xffba2e : 0xff3921, (j + 0.5) / 7)
    return
  }
  if (model === 5) housing(0, 0.612)
  for (const d of [-1, 1]) {
    if (model === 7) {
      housing(0.222 * d, 0.325)
      for (let j = 0; j < 5; j++)
        segment(d * (0.343 - 0.06 * j), 0.055, j < 2 ? 0xffcb26 : 0xff3927, 0.63 + 0.074 * j)
    } else {
      const colors = [0x1cdefa, 0x3ff7b6, 0xbfef40, 0xffde24, 0xff9725, 0xff3822]
      for (let j = 0; j < 6; j++) segment(d * (0.266 - 0.048 * j), 0.044, colors[j], (j + 0.5) / 6)
    }
  }
}
