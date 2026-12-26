import { mix, randomSource, TAU } from '../game/math'
import type { Track } from '../game/track'
import type { Batch, Surface, V } from './mesh'
import { canvasMap } from './textures'
import { outsideBend, overpassFractions, place } from './trackside'
import { paintStreetArt, streetArt, streetHeight, streetWidth } from './streetArt'

// Three clusters with different silhouettes and a backlit bus timetable.
// Cut the foliage into small groups, leaving gaps between the twigs.
export function streetAtlas() {
  const rand = randomSource(2331)
  return canvasMap(streetWidth, streetHeight, c => {
    paintStreetArt(c)
    for (let k = 0; k < 3; k++) {
      c.save()
      c.translate(128 + k * 256, 128)
      for (let i = 0; i < 43; i++) {
        const a = rand() * TAU,
          r = 88 * Math.sqrt(rand()) * (0.88 + 0.12 * Math.cos((k + 2) * a))
        const x = r * Math.cos(a),
          y = (0.85 + k * 0.07) * r * Math.sin(a)
        c.strokeStyle = '#141923'
        c.lineWidth = 1.6
        c.beginPath()
        c.moveTo(x * 0.24, 24 + y * 0.17)
        c.quadraticCurveTo(x * 0.51, 13 + y * 0.6, x, y)
        c.stroke()
        for (let j = 0; j < 31; j++) {
          const angle = rand() * TAU,
            radius = 26 * Math.sqrt(rand())
          const u = x + radius * Math.cos(angle),
            v = y + radius * Math.sin(angle)
          const shade = Math.floor(21 + rand() ** 3 * 177 - 0.52 * v)
          c.fillStyle = 'rgb(' + shade + ',' + shade + ',' + shade + ')'
          c.beginPath()
          c.ellipse(u, v, 2.8 + rand() * 4.1, 1.1 + rand() * 1.2, angle + rand() * 0.89, 0, TAU)
          c.fill()
        }
      }
      c.restore()
    }
    c.translate(768, 0)
    c.fillStyle = '#132340'
    c.fillRect(0, 0, 256, 256)
    c.fillStyle = '#36ecda'
    c.fillRect(0, 0, 256, 54)
    c.fillStyle = '#081525'
    c.font = 'bold 35px "Exo 2", Arial'
    c.fillText('N07', 13, 40)
    c.font = 'bold 22px "Microsoft Yahei",sans-serif'
    c.fillText('中环夜行线', 104, 36, 138)
    const names = ['雾港', '中环', '极夜大厦', '空中庭园']
    for (let i = 0; i < names.length; i++) {
      const v = 82 + 46 * i
      c.fillStyle = '#36ecda'
      if (i < 3) c.fillRect(24, v, 4, 46)
      c.beginPath()
      c.arc(26, v, 8, 0, TAU)
      c.fill()
      c.fillStyle = '#d9faff'
      c.fillText(names[i], 51, v + 8)
      c.fillText('0' + (i + 1), 201, v + 8)
    }
  })
}

type Point = (along: number, y: number, inset?: number) => V
const metal: Surface = [0x4d5469, 15]
const dark = 0x191c2d

function tree(b: Batch, pt: Point, yaw: number, rand: () => number, tall = false) {
  const planter = tall || rand() > 0.54 ? 0.39 : 0.05
  b.box(...pt(0, planter / 2), 2.23, planter, 1.27, metal, yaw)
  b.quad(
    pt(-1, planter + 0.015, 0.56),
    pt(1, planter + 0.015, 0.56),
    pt(1, planter + 0.015, -0.56),
    pt(-1, planter + 0.015, -0.56),
    0x18161b
  )
  const size = tall ? 1.25 : 0.88 + rand() * 0.43
  const h = tall ? 5.26 : 3.26 * size,
    lean = (rand() - 0.5) * 0.31
  b.tube(pt(0, planter), pt(lean, h), 0.138 * size, 0x312628, 7, 0.076, false)
  const shade = [0x30552c, 0x597334, 0x245448, 0x426829][Math.floor(rand() * 4)]
  if (planter > 0.1) {
    for (const d of [-1, 1]) {
      const shrub = (x: number, y: number) => pt(0.48 * d + x, planter + y, 0.21 + x * d * 0.48)
      b.quad(
        shrub(-0.73, -0.13),
        shrub(0.73, -0.13),
        shrub(0.73, 0.6),
        shrub(-0.73, 0.6),
        [0x729344, 23],
        streetArt.leaves[d + 1]
      )
    }
  }
  const start = rand() * TAU
  for (let i = 0; i < 6; i++) {
    const a = start + i * 2.4
    const x = lean + Math.cos(a) * (1.54 - i * 0.21) * size
    const z = Math.sin(a) * (0.84 - i * 0.141) * size
    const y = h + (0.47 + i * (tall ? 0.76 : 0.41) + rand() * 0.46) * size
    b.tube(pt(lean, h - 0.47 + rand() * 0.41), pt(x, y, z), 0.067, 0x302228, 4, 0.024, false)
    // The cards stay fixed in world space. Intersecting, tilted clusters
    // give the crown depth from the chase camera and from the side.
    for (let j = 0; j < 3; j++) {
      const axis = a + (j * TAU) / 3
      const w = (1.42 + rand() * 0.43) * size
      const rise = w * (0.73 + rand() * 0.28)
      const tilt = (rand() - 0.5) * 1.48
      const tip = (u: number, v: number) =>
        pt(
          x + Math.cos(axis) * w * u - Math.sin(axis) * tilt * v,
          y + rise * v,
          z + Math.sin(axis) * w * u + Math.cos(axis) * tilt * v
        )
      const cell = Math.floor(rand() * 3)
      b.quad(
        tip(-1, -1),
        tip(1, -1),
        tip(1, 1),
        tip(-1, 1),
        [j === 1 && z < -0.17 ? 0x535e32 : shade, 23, 0.61 + rand() * 0.59 + 0.038 * i],
        streetArt.leaves[cell]
      )
    }
  }
}

function shelter(b: Batch, pt: Point, yaw: number) {
  const blue: Surface = [0x175181, 15]
  const glass: Surface = [0x506580, 55]
  const lamp: Surface = [0xb9e4ff, 2, 1.73]
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, surface: Surface) =>
    b.box(...pt(x, y, z), w, h, d, surface, yaw)
  const roof = (x: number, u: number, lift = 0) => pt(x, 2.58 + 1.68 * u * (1 - u) + lift, u * 2.18 - 1.09)
  b.grid(1, 10, (u, v) => roof((u - 0.5) * 6.21, v), glass, [0, 0, 6.21, 2.42])
  for (const x of [-2.93, -0.96, 1.01, 2.98]) {
    box(x, 1.33, -0.83, 0.102, 2.66, 0.102, blue)
    b.beam(pt(x, 2.09, -0.83), roof(x, 0.52, -0.05), 0.084, 0.086, blue)
    b.grid(1, 8, (u, v) => roof(x + (u - 0.5) * 0.125, v, 0.024), blue)
    for (const d of [-1, 1]) b.grid(1, 8, (u, v) => roof(x + d * 0.0625, v, 0.024 - 0.113 * u), blue)
  }
  b.quad(
    pt(-2.9, 0.2, -0.83),
    pt(2.9, 0.2, -0.83),
    pt(2.9, 2.58, -0.83),
    pt(-2.9, 2.58, -0.83),
    glass,
    [0, 0, 5.8, 2.38]
  )
  for (const y of [0.2, 2.54]) box(0, y, -0.83, 5.91, 0.088, 0.121, blue)
  for (const d of [-1, 1]) {
    const x = d < 0 ? -2.93 : 2.98
    box(0, 2.56, 1.09 * d, 6.33, 0.136, 0.09, blue)
    box(x, 1.36, 0.63, 0.115, 2.72, 0.115, blue)
    for (const z of [-0.83, 0.63]) box(x, 0.117, z, 0.179, 0.234, 0.186, metal)
    box(x, 0.2, -0.1, 0.088, 0.083, 1.47, blue)
    b.quad(pt(x, 0.2, -0.83), pt(x, 0.2, 0.63), pt(x, 2.56, 0.63), pt(x, 2.56, -0.83), glass, [0, 0, 1.46, 2.36])
    box(-0.86 + 1.42 * d, 0.24, -0.34, 0.123, 0.48, 0.43, metal)
    // The cast seat brackets also pick up the slats of the backrest.
    const bracket = -0.86 + 1.42 * d
    box(bracket, 0.412, -0.423, 0.098, 0.057, 0.74, metal)
    b.beam(pt(bracket, 0.419, -0.666), pt(bracket, 1.084, -0.806), 0.097, 0.082, metal)
    b.beam(pt(bracket, 0.443, -0.14), pt(bracket, 0.73, -0.229), 0.051, 0.052, metal)
    box(bracket, 0.726, -0.477, 0.077, 0.05, 0.55, metal)
    box(x, 2.355, -0.08, 0.13, 0.36, 1.47, blue)
    const [u, v, r, top] = streetArt.timetable
    const tag = (z: number, y: number) => pt(x + d * 0.076, y, -0.08 + d * z)
    b.quad(
      tag(0.72, 2.19),
      tag(-0.72, 2.19),
      tag(-0.72, 2.52),
      tag(0.72, 2.52),
      [0xffffff, 24, 1.09],
      [u, top - (top - v) * 0.2, r, top]
    )
  }
  box(0, 2.85, 0.43, 6.06, 0.115, 0.142, blue)
  for (const x of [-1.96, 0, 1.96]) box(x, 2.77, 0.43, 1.58, 0.057, 0.11, lamp)
  for (const z of [-0.49, -0.31, -0.13]) box(-0.86, 0.483, z, 3.45, 0.093, 0.156, 0x895244)
  for (const y of [0.84, 1.01]) box(-0.86, y, -0.711, 3.45, 0.144, 0.088, 0x875247)
  box(2.08, 1.35, -0.661, 1.37, 2.29, 0.14, dark)
  b.quad(
    pt(1.44, 0.296, -0.569),
    pt(2.72, 0.296, -0.569),
    pt(2.72, 2.404, -0.569),
    pt(1.44, 2.404, -0.569),
    [0xffffff, 24, 1.13],
    streetArt.timetable
  )
}

// Parked night buses sit in the transit offices' recessed aprons. The
// boarding island and the guardrail keep them separate from the race.
export function transitBay(b: Batch, t: Track, at: number, side: number) {
  const p = t.at(at)
  const yaw = p.yaw + (side * Math.PI) / 2
  const pt: Point = (x, h, z = 0) => place(p, side * (t.half + 6.07 - z), 0.16 + h, x * side)
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, surface: Surface) =>
    b.box(...pt(x, y, z), w, h, d, surface, yaw)
  const enamel: Surface = [0xbcc5c8, 15]
  const blue: Surface = [0x264664, 15]
  const glazing: Surface = [0x182934, 15]
  const [u, v, r, top] = streetArt.timetable
  b.quad(pt(-7, 0.01, 1.72), pt(7, 0.01, 1.72), pt(7, 0.01, -1.72), pt(-7, 0.01, -1.72), 0x222734)
  b.quad(pt(-4.99, 0.021, 1.33), pt(4.92, 0.021, 1.33), pt(4.92, 0.021, -1.33), pt(-4.99, 0.021, -1.33), 0x0e1118)
  box(0, 0.72, 0, 9.74, 0.87, 2.37, blue)
  box(0, 1.23, 0, 9.81, 0.44, 2.38, enamel)
  box(0.066, 2.04, 0, 9.6, 1.31, 2.35, dark)
  box(0.056, 2.82, 0, 9.61, 0.27, 2.37, enamel)
  box(1.61, 3.09, 0, 3.57, 0.37, 1.79, [0x65727f, 6])
  box(-2.67, 3.01, 0, 1.42, 0.11, 1.48, metal)
  box(-4.87, 0.47, 0, 0.34, 0.26, 2.35, metal)
  box(4.89, 0.51, 0, 0.23, 0.31, 2.35, metal)
  box(4.891, 0.237, 0.83, 0.116, 0.094, 0.128, dark)
  box(4.927, 0.98, 0, 0.03, 0.162, 0.54, 0xd89f42)
  for (let i = 0; i < 6; i++) box(4.894, 1.015 + i * 0.034, -0.69, 0.071, 0.021, 0.53, dark)
  const screen = (z: number, h: number, lip = 0) => pt(-5.01 + 0.142 * (h - 1.07) - lip, h, z)
  b.quad(screen(-1.04, 1.07), screen(1.04, 1.07), screen(1.04, 2.91), screen(-1.04, 2.91), dark)
  b.quad(
    screen(-0.993, 1.23, 0.014),
    screen(0.993, 1.23, 0.014),
    screen(0.993, 2.38, 0.014),
    screen(-0.993, 2.38, 0.014),
    glazing
  )
  box(-4.92, 0.89, 0, 0.18, 0.38, 2.08, blue)
  box(-4.966, 0.83, 0, 0.12, 0.189, 0.7, [0x171a21, 6])
  box(-5.054, 0.531, 0, 0.031, 0.141, 0.45, 0xe7bf57)
  for (const d of [-1, 1]) {
    box(0, 0.063, d * 1.72, 14.2, 0.12, 0.16, metal)
    box(0, 1.11, d * 1.2, 9.77, 0.102, 0.034, 0xa22439)
    box(0, 2.74, d * 1.19, 9.49, 0.093, 0.047, blue)
    b.quad(
      screen(d * 1.04, 1.07),
      pt(-4.72, 1.07, d * 1.18),
      pt(-4.72, 2.91, d * 1.18),
      screen(d * 1.04, 2.91),
      dark
    )
    const blade = (z: number, h: number) => screen(d * 0.49 + z, h, 0.032)
    b.beam(blade(-0.39, 1.17), blade(0.09, 1.35), 0.035, 0.031, dark)
    b.beam(blade(-0.29, 1.34), blade(0.36, 1.39), 0.042, 0.03, dark)
    b.beam(pt(-4.64, 2.55, d * 1.12), pt(-5.04, 2.41, d * 1.42), 0.076, 0.064, dark)
    box(-5.05, 2.24, d * 1.42, 0.158, 0.397, 0.19, metal)
    for (let j = 0; j < 5; j++) {
      const x = (j - 2) * 1.81
      const corner = (a: number, h: number) => pt(x + a, h, d * 1.19)
      if (d === 1 && (j === 0 || j === 3)) {
        box(x, 1.51, 1.21, 1.33, 2.31, 0.092, dark)
        for (const s of [-1, 1]) {
          box(x + s * 0.32, 1.67, 1.27, 0.56, 1.72, 0.041, [0x233943, 15])
          box(x + s * 0.12, 1.29, 1.314, 0.051, 0.43, 0.06, metal)
        }
        box(x, 0.391, 1.27, 1.31, 0.053, 0.12, enamel)
        box(x, 0.346, 1.273, 1.11, 0.037, 0.088, [0xf8dfb1, 2, 0.79])
      } else {
        const [left, low, right, high] = streetArt.carriage[j % 2]
        const crop = (right - left) * 0.12
        b.quad(
          corner(-0.83, 1.51),
          corner(0.83, 1.51),
          corner(0.83, 2.53),
          corner(-0.83, 2.53),
          [0xb1c5d3, 24, 0.73],
          j > 2 ? [right - crop, low, left, high] : [left + crop, low, right, high]
        )
        b.quad(corner(-0.83, 2.33), corner(0.83, 2.33), corner(0.83, 2.361), corner(-0.83, 2.361), dark)
      }
    }
    const end = (z: number, h: number) => (d < 0 ? screen(-z, h, 0.036) : pt(4.912, h, z))
    if (d > 0) {
      b.quad(end(1.04, 1.29), end(-1.04, 1.29), end(-1.04, 2.41), end(1.04, 2.41), glazing)
      box(4.884, 0.977, 0, 0.07, 0.392, 1.17, [0x1a212a, 6])
    }
    b.quad(
      end(0.77, 2.48),
      end(-0.77, 2.48),
      end(-0.77, 2.79),
      end(0.77, 2.79),
      [0xefefe1, 24, 0.94],
      [u, top - (top - v) * 0.2, r, top]
    )
    box(-4.97, 0.83, d * 0.88, 0.137, 0.29, 0.45, dark)
    box(-5.042, 0.861, d * 0.819, 0.056, 0.123, 0.247, [0xffe5bc, 2, 1.43])
    box(-5.041, 0.798, d * 1.028, 0.048, 0.15, 0.082, [0xff861b, 2, 1.1])
    box(4.896, 0.96, d * 0.984, 0.078, 0.54, 0.193, [0xf01e24, 2, 1.19])
    box(4.942, 1.056, d * 0.984, 0.035, 0.065, 0.179, [0xef9024, 2, 0.91])
    box(4.942, 0.854, d * 0.984, 0.035, 0.073, 0.179, [0xa6a2a7, 15])
    for (const s of [-1, 1]) {
      const x = s < 0 ? -2.29 : 3.09
      const rim = (a: number, r: number, z: number) => pt(x + r * Math.cos(a), 0.46 + r * Math.sin(a), d * z)
      b.grid(9, 1, (u, v) => rim(Math.PI * u, 0.44 + 0.104 * v, 1.218), dark)
      b.grid(18, 1, (u, v) => rim(TAU * u, 0.44, 1.041 + 0.209 * v), 0x11121a)
      b.grid(18, 1, (u, v) => rim(TAU * u, 0.44 - 0.197 * v, 1.25 + 0.021 * v), 0x10121a)
      b.grid(18, 1, (u, v) => rim(TAU * u, 0.243 - 0.051 * v, 1.271 + 0.019 * v), enamel)
      b.grid(18, 1, (u, v) => rim(TAU * u, 0.192 - 0.105 * v, 1.29 - 0.027 * v), [0x575f6e, 15])
      for (let i = 0; i < 9; i++) {
        const a = (i * TAU) / 9
        b.tri(rim(a, 0, 1.313), rim(a, 0.088, 1.263), rim(a + TAU / 9, 0.088, 1.263), metal)
        const vent = (w: number, r: number) => rim(a + w, r, 1.292)
        b.quad(vent(-0.16, 0.151), vent(0.16, 0.151), vent(0.166, 0.186), vent(-0.166, 0.186), 0x0b0f15)
      }
      box(x, 1.23, d * 1.2, 0.151, 0.059, 0.066, [0xff8e14, 2, 0.96])
    }
  }
}

function spectator(b: Batch, pt: Point, x: number, rand: () => number) {
  const start = b.count
  const h = 1.55 + rand() * 0.28
  const coat: Surface = [[0x846247, 0x284d74, 0x793441, 0x515568][Math.floor(rand() * 4)], 34]
  const skin: Surface = [rand() < 0.5 ? 0xd98a69 : 0xb4765d, 34]
  for (const side of [-1, 1]) {
    b.beam(pt(x + 0.079 * side, 0.79), pt(x + 0.12 * side, 0.065), 0.13, 0.14, [dark, 34])
    b.box(...pt(x + 0.12 * side, 0.075, 0.041), 0.139, 0.126, 0.255, [dark, 34])
    b.beam(pt(x + 0.17 * side, h * 0.8), pt(x + 0.27 * side, h * 0.61), 0.139, 0.144, coat)
    b.beam(
      pt(x + 0.27 * side, h * 0.61),
      pt(x + 0.17 * side, h * (side === 1 ? 0.76 : 0.45), side === 1 ? 0.21 : 0.14),
      0.12,
      0.117,
      coat
    )
  }
  const pose = rand()
  const longCoat = pose > 0.55
  const hair: Surface = [longCoat ? 0x372626 : 0x1e1819, 34]
  // A narrowing waist, coat collar, jawline and curved hairline keep the
  // silhouettes readable from the driver's seat and between the umbrellas.
  const profile =
    (y: number, width: number, depth: number, z = 0) =>
    (u: number) =>
      pt(x + width * Math.cos(u * TAU), y * h, z + depth * Math.sin(u * TAU))
  const waist = profile(0.575, 0.191, 0.132)
  const shoulder = profile(0.777, 0.229, 0.149)
  const collar = profile(0.832, 0.106, 0.097)
  const ear = profile(0.939, 0.108, 0.116, 0.023)
  const crown = profile(0.997, 0.088, 0.103, 0.006)
  const band = (low: typeof ear, high: typeof ear, mat: Surface) =>
    b.grid(
      8,
      1,
      (u, v) => {
        const a = low(u),
          b = high(u)
        return [mix(a[0], b[0], v), mix(a[1], b[1], v), mix(a[2], b[2], v)]
      },
      mat
    )
  band(profile(longCoat ? 0.344 : 0.42, 0.235, 0.165), waist, coat)
  band(waist, shoulder, coat)
  band(shoulder, collar, coat)
  band(collar, profile(0.858, 0.065, 0.077, 0.018), skin)
  band(profile(0.857, 0.066, 0.091, 0.056), ear, skin)
  band(ear, crown, hair)
  band(crown, profile(1.018, 0.012, 0.012), hair)
  const cap = [0x95343c, 0x20324a, 0x29434c, 0x292839, 0x3e5367][Math.floor(pose * 5)]
  const top = (a: number, r: number, y: number) =>
    pt(x + 0.169 + r * Math.cos(a), h + y + (pose - 0.5) * r * 0.43 * Math.sin(a), 0.179 + r * Math.sin(a))
  b.tube(top(0, 0, -0.425), top(0, 0, 0.52), 0.016, [0xc9cddd, 34], 5, 0.011, false)
  for (let i = 0; i < 9; i++) {
    const a = (i * TAU) / 9,
      d = ((i + 1) * TAU) / 9
    const fabric: Surface = [cap, 34, i % 2 ? 0.93 : 1.16]
    b.tri(top(0, 0, 0.491), top(a, 0.426, 0.37), top(d, 0.426, 0.37), fabric)
    const eave = top((a + d) / 2, 0.665, 0.224)
    b.tri(top(a, 0.426, 0.37), top(a, 0.709, 0.164), eave, fabric)
    b.tri(top(a, 0.426, 0.37), eave, top(d, 0.426, 0.37), fabric)
    b.tri(top(d, 0.426, 0.37), eave, top(d, 0.709, 0.164), fabric)
  }
  b.setUVFrom(start, rand() * TAU, pt(0, 0)[1])
}

// The central station turn, bookshop outside the tunnel and the straight
// leading to the first train are laid out in metres, independent of the seed.
const stops = [
  [61, -1, 'tree'],
  [79, 1, 'tree'],
  [97, -1, 'tree'],
  [99, 1, 'shelter'],
  [137, 1, 'tree'],
  [148, -1, 'shelter'],
  [149, 1, 'crowd'],
  [164, -1, 'tree'],
  [173, 1, 'tree'],
  [1132, 1, 'tree'],
  [1145, 1, 'crowd'],
  [1156, -1, 'station'],
  [1159, 1, 'tree'],
  [1163, -1, 'tree'],
  [1184, -1, 'tree'],
  [1185, 1, 'crowd'],
  [1193, 1, 'shelter'],
  [1199, 1, 'tree'],
  [1202, -1, 'tree'],
  [1210, 1, 'tree'],
  [1226, 1, 'tree'],
  [1242, 1, 'tree'],
  [1259, 1, 'tree'],
  [1951, -1, 'crowd'],
  [1959, -1, 'tree'],
  [1965, -1, 'crowd'],
  [1959, 1, 'shelter'],
  [1972, 1, 'tree'],
] as const

export function sidewalk(b: Batch, t: Track, i: number, side: number) {
  const s = t.step * i
  const stop = stops.find(([at, d]) => d === side && i === Math.round(at / t.step))
  if (!stop) {
    if (i % 8 !== (side > 0 ? 5 : 3) || i > t.count - 6) return
    if (stops.some(([at, d]) => side === d && Math.abs(s - at) < 13)) return
    if (overpassFractions.some(f => Math.abs(t.delta(s, t.length * f)) < 11)) return
  }
  if (t.inTunnel(s - 9) || t.inTunnel(s + 9)) return
  if (Math.abs(t.delta(s, (Math.round((3 * s) / t.length) * t.length) / 3)) < 8) return
  const p = t.nodes[i]
  const rand = randomSource(127 + 361 * i)
  const pt: Point = (x, h, z = 0) => place(p, side * (t.half + 2.91 - z), 0.16 + h, x * side)
  const yaw = p.yaw + (side * Math.PI) / 2
  const choice = rand()
  let kind = stop?.[2]
  if (!kind) {
    if (choice < 0.54) kind = 'tree'
    else if (outsideBend(t, s, side)) return
    else if (choice < 0.61 && Math.abs(p.curvature) < 0.006) kind = 'shelter'
    else if (choice < 0.75) kind = 'crowd'
    else return
  }
  if (kind === 'tree') tree(b, pt, yaw, rand)
  else if (kind === 'crowd') {
    spectator(b, pt, 0, rand)
    if (rand() < 0.66) spectator(b, pt, -1.61, rand)
  } else {
    shelter(b, pt, yaw)
    if (kind === 'station') tree(b, (x, y, z = 0) => pt(x + 1.67, y, z - 1.97), yaw, rand, true)
  }
}
