import { isRoadster } from '../game/catalog'
import { mix, smooth } from '../game/math'
import { canopy, seatProfile, sideWindow } from '../showroom/models/carCabin'
import { cabinMounts, floorHeight } from './carProfile'
import { roadsterTub, shell } from '../showroom/models/carShell'
import { black, steel } from './interior'
import { sub, unit, type Batch, type Surface, type V } from './mesh'

const upholstery = [
  { side: 0x283248, pad: 0x1f2634, welt: 0x346987, thread: 0x76c6df, back: 0x191e28 },
  { side: 0x312832, pad: 0x211d26, welt: 0x9e3027, thread: 0xfe653d, back: 0x292832 },
  { side: 0x57352f, pad: 0x462a27, welt: 0x956548, thread: 0xe0b887, back: 0x352127 },
  { side: 0x263b3c, pad: 0x162328, welt: 0x157861, thread: 0x6ffac9, back: 0x141e22 },
  { side: 0x663d2f, pad: 0x422920, welt: 0xb15b27, thread: 0xffb477, back: 0x342021 },
  { side: 0x302943, pad: 0x211f30, welt: 0x7154b2, thread: 0xc4a8ff, back: 0x1a1925 },
  { side: 0x9c4c36, pad: 0x8e3f2c, welt: 0xf0c189, thread: 0xf6d6b1, back: 0x682d28 },
  { side: 0x252936, pad: 0x1b1d23, welt: 0xe0ff08, thread: 0xe93c25, back: 0x13151d },
]

type Point = (u: number, v: number, lift?: number) => V

// A curved inset follows the shoulder wings into the head restraint. The
// raised welt, stitching and perforated pad are measured on that surface.
function trim(b: Batch, model: number, point: Point) {
  const hide = upholstery[model]
  const edge = (v: number) => {
    const neck = smooth(0.52, 0.76, v)
    const taper = smooth(0.895, 0.995, v)
    if (model === 1 || model === 5 || model === 7) return 0.128 + 0.042 * neck - 0.036 * taper
    if (model === 3) return 0.15 + 0.007 * neck - 0.023 * taper
    return 0.137 + 0.018 * neck - 0.025 * taper
  }
  const width = [0.008, 0.014, 0.005, 0.011, 0.006, 0.012, 0.006, 0.009][model]
  // Match the panel samples exactly at each joint and concentrate more
  // of the rings around the rounded upper corners nearest the camera.
  const along = (v: number) => v * (1.41 - 0.41 * v)
  const roll = (v: number, lift: number) => mix(lift, -0.0005, smooth(0.966, 1, v))
  const pad = (u: number, v: number, lift = 0) =>
    point(0.75 + (edge(v) - width) * u, v, roll(v, 0.002 + lift + 0.001 * (1 - u * u)))
  b.grid(20, 40, (u, v) => pad(2 * u - 1, along(v)), [
    hide.pad,
    model === 2 || model === 4 || model === 6 ? 15 : 24,
  ])
  for (const d of [-1, 1]) {
    const seam = (u: number, v: number, lift: number) => point(0.75 + d * (edge(v) + u), v, lift)
    // The side bolster rolls into a thin hard shell along the back edge.
    b.grid(
      8,
      40,
      (u, v) => {
        const t = along(v)
        const lift = 0.002 + 0.0035 * Math.sin(u * Math.PI)
        return seam(mix(width, 0.263 - edge(t), u), t, roll(t, lift))
      },
      [hide.side, 15]
    )
    b.grid(
      5,
      40,
      (u, v) => {
        const t = along(v)
        return seam((2 * u - 1) * width, t, roll(t, 0.002 + 0.0035 * Math.sin(u * Math.PI)))
      },
      [hide.welt, 15]
    )
    // Two rows of individual short stitches on either side of the cord.
    for (const side of [-1, 1]) {
      const k = side * (width + 0.0075)
      const stitch = (u: number, v: number) => seam(k + u * 0.0015, v, side > 0 ? 0.0045 : 0.0034)
      for (let i = 0; i < 70; i++) {
        const a = 0.061 + i * 0.013,
          f = a + 0.0086
        b.quad(stitch(0, a), stitch(1, a), stitch(1.5, f), stitch(0.5, f), [hide.thread, 15])
      }
    }
    // Horizontal seams close the insert at the shoulders and the crown.
    for (const start of [0.624, 0.967])
      b.grid(12, 2, (u, v) => pad(d * u, start + v * 0.009, 0.0016 * Math.sin(v * Math.PI) + 0.0006), [
        hide.welt,
        15,
      ])
  }
  if (model === 2) {
    // Crossed saddle seams follow the leather, including the curve at the
    // upper corners. Clip each run to the inset before laying the thread.
    for (const sign of [-1, 1])
      for (let i = -4; i <= 4; i++) {
        const start = Math.max(-1, -1.35 - 0.58 * i)
        const end = Math.min(1, 1.35 - 0.58 * i)
        b.grid(
          8,
          1,
          (u, v) => {
            const k = mix(start, end, u)
            return pad(k * sign, 0.799 + 0.126 * (k + 0.58 * i) + v * 0.0025, 0.001)
          },
          [0x855541, 15]
        )
      }
  } else if (model === 6) {
    for (let j = 0; j < 5; j++)
      b.grid(
        20,
        3,
        (u, v) => pad(1.78 * u - 0.89, 0.142 + 0.107 * j + 0.017 * v, 0.002 + 0.001 * Math.sin(Math.PI * v)),
        [hide.back, 15]
      )
  } else if (model === 7) {
    // Twin reinforced belt slots echo the exterior racing bucket.
    for (const d of [-1, 1]) {
      const slot = (u: number, v: number, lift: number) =>
        pad(d * (0.13 + 0.72 * u), 0.504 + 0.069 * v + 0.041 * u, lift)
      b.grid(8, 2, (u, v) => slot(u, v, 0.002), [hide.back, 2])
      b.grid(8, 1, (u, v) => slot(u, 0.86 + v * 0.16, 0.003), [hide.welt, 15])
      b.grid(8, 2, (u, v) => slot(0.068 + u * 0.864, 0.19 + v * 0.47, 0.003), black)
    }
  } else if (model === 4) {
    // The S9's padded ribs run across the seat back, in line with its dash.
    for (let i = 0; i < 8; i++) {
      const seam = 0.658 + 0.038 * i
      b.grid(20, 3, (u, v) => pad(1.88 * u - 0.94, seam + 0.032 * v, 0.0016 * Math.sin(v * Math.PI) + 0.0007), [
        hide.side,
        15,
      ])
    }
  } else if (model === 3 || model === 5) {
    // Narrow woven rally stripes or a pair of outward swept shoulder seams.
    for (const d of [-1, 1]) {
      b.grid(
        2,
        24,
        (u, v) => {
          const x = model === 3 ? 0.058 + 0.109 * u : 0.16 + 0.037 * u + 0.59 * v ** 2
          return pad(d * x, 0.638 + 0.312 * v, 0.0014)
        },
        [hide.welt, 15]
      )
    }
  }
}

// A three-point belt runs through the guide on the actual B-pillar. The
// driver's belt crosses the shoulder and lap, the passenger's is retracted.
function seatBelt(b: Batch, model: number, d: number, anchor: V, eye: V) {
  const x = d * 0.35 - eye[0]
  const floor = floorHeight - eye[1]
  const webbing: Surface = [
    [0x1d2330, 0x80251c, 0x302423, 0x147461, 0x47251a, 0x70439a, 0x45251e, 0xb7261a][model],
    15,
  ]
  const strap = (from: V, to: V, start: V, end: V) => {
    const point = (u: number, v: number): V => {
      const w = unit([mix(start[0], end[0], v), mix(start[1], end[1], v), mix(start[2], end[2], v)])
      const s = 0.047 * (u - 0.5)
      return [
        mix(from[0], to[0], v) + s * w[0],
        mix(from[1], to[1], v) + s * w[1],
        mix(from[2], to[2], v) + s * w[2],
      ]
    }
    b.grid(1, 6, (u, v) => point(0.046 + u * 0.908, v), webbing)
    for (const offset of [0, 0.954]) b.grid(1, 6, (u, v) => point(offset + u * 0.046, v), black)
  }
  const top: V = [anchor[0] - d * 0.018, anchor[1] - 0.016, anchor[2]]
  b.box(...anchor, 0.018, 0.054, 0.039, black)
  b.tube(anchor, [top[0], anchor[1], anchor[2]], 0.009, steel, 12)
  b.box(...top, 0.009, 0.008, 0.057, steel)
  const foot: V = [x + d * 0.253, floor + 0.078, 0.033]
  const latch: V = [x - d * 0.213, floor + (model === 1 || model === 5 || model === 7 ? 0.22 : 0.27), -0.075]
  b.box(...foot, 0.018, 0.037, 0.061, black)
  b.beam([x - d * 0.184, floor + 0.098, 0.02], latch, 0.017, 0.031, black)
  b.box(...latch, 0.024, 0.054, 0.049, 0x303039)
  b.box(latch[0], latch[1] + 0.027, latch[2] - 0.012, 0.019, 0.006, 0.016, 0xd4261f)
  const guide: V = [0, 0, 1]
  if (d > 0) {
    strap(top, foot, guide, guide)
    const tongue: V = [mix(top[0], foot[0], 0.37), mix(top[1], foot[1], 0.37), mix(top[2], foot[2], 0.37)]
    b.box(...tongue, 0.009, 0.019, 0.056, black)
    b.box(tongue[0] - 0.015, tongue[1] - 0.009, tongue[2], 0.029, 0.004, 0.023, steel)
  } else {
    const shoulder: V = [x - 0.152, -0.14, -0.008]
    const chest: V = [x - 0.057, -0.239, -0.128]
    const lap: V = [x, latch[1] - 0.012, -0.177]
    const flat: V = [-0.91, -0.18, 0.34]
    const diagonal: V = [-0.767, -0.642, 0]
    const low: V = [0, -1, 0]
    strap(top, shoulder, guide, flat)
    strap(shoulder, chest, flat, diagonal)
    strap(chest, latch, diagonal, low)
    strap(latch, lap, low, low)
    strap(lap, foot, low, guide)
  }
}

function bucket(b: Batch, model: number, seat: ReturnType<typeof seatProfile>, eye: V) {
  const point: Point = (u, v, lift = 0) => sub(seat.point(u, v, lift), eye)
  const hide = upholstery[model]
  const low = model === 1 || model === 5 || model === 7
  const shell: Surface = [hide.back, low ? 2 : 15]
  const crown = sub(seat.crown, eye)
  const cap = (u: number, v: number): V => {
    const p = point(u, 1)
    const r = 1 - v * 0.88
    return [mix(crown[0], p[0], r), mix(crown[1], p[1], r * r), mix(crown[2], p[2], r)]
  }
  b.grid(48, 32, point, shell)
  b.grid(48, 4, cap, [hide.side, 15])
  for (let i = 0; i < 48; i++) b.tri(cap(i / 48, 1), cap((i + 1) / 48, 1), crown, [hide.side, 15])
  trim(b, model, point)
  // Lower back, side bolsters, seat pan and runners continue into the
  // footwell below the glass line, where the exterior mesh stops.
  const floor = floorHeight - eye[1],
    base = floor + (low ? 0.133 : 0.183)
  const x = seat.x - eye[0]
  b.grid(
    48,
    5,
    (u, v) => {
      const p = point(u, 0)
      return [mix(p[0], x, 0.12 * v), mix(p[1], base, v), p[2] - 0.076 * v]
    },
    shell
  )
  const cushion = (u: number, v: number, drop = 0): V => {
    const t = 2 * u - 1
    const h = base + 0.06 * t ** 6 + 0.027 * v
    return [x + 0.211 * t, mix(h, floor + 0.095, drop), 0.097 - 0.473 * v - 0.034 * t * t]
  }
  b.grid(16, 6, cushion, [hide.pad, model === 2 || model === 4 || model === 6 ? 15 : 24])
  for (const side of [0, 1]) {
    b.grid(16, 1, (u, v) => cushion(u, side, v), [hide.side, 15])
    b.grid(6, 1, (u, v) => cushion(side, u, v), shell)
  }
  for (const d of [-1, 1]) b.box(x + d * 0.141, floor + 0.049, -0.095, 0.038, 0.098, 0.493, black)
}

export function bucketSeats(b: Batch, model: number) {
  const body = shell(model)
  const glass = canopy(body)
  const { eye } = cabinMounts[model]
  const tub = isRoadster(model) ? roadsterTub(body) : null
  for (const d of [-1, 1]) {
    bucket(b, model, seatProfile(body, glass, d), eye)
    if (tub) {
      // No B-pillar. Mount the reel to the rear bulkhead instead.
      const [x, y, z] = tub.rim(tub.back)
      seatBelt(b, model, d, sub([d * (x - 0.037), y - 0.028, z - 0.041], eye), eye)
      continue
    }
    const { frame, split } = sideWindow(body, glass, d)
    seatBelt(b, model, d, sub(frame(split + 0.018, 0.61, -0.034), eye), eye)
  }
}
