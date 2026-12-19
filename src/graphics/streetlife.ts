import { randomSource, TAU } from '../game/math'
import type { Track } from '../game/track'
import type { Batch, Surface, V } from './mesh'
import { canvasMap } from './textures'
import { outsideBend, overpassFractions, place } from './trackside'

// Three clusters with different silhouettes and a backlit bus timetable.
// Cut the foliage into small groups, leaving gaps between the twigs.
export function streetAtlas() {
  const rand = randomSource(2331)
  return canvasMap(512, 512, c => {
    for (let k = 0; k < 3; k++) {
      c.save()
      c.translate(128 + (k % 2) * 256, 384 - Math.floor(k / 2) * 256)
      for (let i = 0; i < 53; i++) {
        const a = rand() * TAU,
          r = 85 * Math.sqrt(rand())
        const x = r * Math.cos(a),
          y = r * Math.sin(a)
        c.strokeStyle = '#293445'
        c.lineWidth = 1.8
        c.beginPath()
        c.moveTo(x * 0.24, 24 + y * 0.17)
        c.quadraticCurveTo(x * 0.51, 13 + y * 0.6, x, y)
        c.stroke()
        for (let j = 0; j < 45; j++) {
          const angle = rand() * TAU,
            radius = 28 * Math.sqrt(rand())
          const u = x + radius * Math.cos(angle),
            v = y + radius * Math.sin(angle)
          const shade = Math.floor(71 + rand() * 118 - 0.53 * v)
          c.fillStyle = 'rgb(' + shade + ',' + shade + ',' + shade + ')'
          c.beginPath()
          c.ellipse(u, v, 3 + rand() * 6, 1 + rand() * 3, angle + rand() * 0.89, 0, TAU)
          c.fill()
        }
      }
      c.restore()
    }
    c.translate(256, 0)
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

function tree(b: Batch, pt: Point, yaw: number, rand: () => number) {
  b.box(...pt(0, 0.36), 2.51, 0.72, 1.32, 0x515061, yaw)
  b.box(...pt(0, 0.736), 2.59, 0.117, 1.42, metal, yaw)
  b.box(...pt(0, 0.795), 2.31, 0.09, 1.13, 0x272035, yaw)
  const size = 0.83 + rand() * 0.23
  const h = 2.5 * size,
    lean = (rand() - 0.5) * 0.21
  b.tube(pt(0, 0.78), pt(lean, h), 0.165, 0x503846, 7, 0.087, false)
  const shade = [0x347861, 0x486e4e, 0x297771, 0x656f50][Math.floor(rand() * 4)]
  const start = rand() * TAU
  for (let i = 0; i < 6; i++) {
    const a = start + i * 2.4
    const x = lean + Math.cos(a) * (0.93 - i * 0.126) * size
    const z = Math.sin(a) * (0.67 - i * 0.117) * size
    const y = h + (0.94 + i * 0.222 + rand() * 0.27) * size
    b.tube(pt(lean, h - 0.37 + rand() * 0.33), pt(x, y, z), 0.077, 0x493344, 5, 0.021, false)
    // The cards stay fixed in world space. Intersecting, tilted clusters
    // give the crown depth from the chase camera and from the side.
    for (let j = 0; j < 3; j++) {
      const axis = a + (j * TAU) / 3
      const w = (1.17 + rand() * 0.41) * size
      const rise = w * (0.73 + rand() * 0.28)
      const tilt = (rand() - 0.5) * 1.36
      const tip = (u: number, v: number) =>
        pt(
          x + Math.cos(axis) * w * u - Math.sin(axis) * tilt * v,
          y + rise * v,
          z + Math.sin(axis) * w * u + Math.cos(axis) * tilt * v
        )
      const cell = Math.floor(rand() * 3)
      const u = (cell % 2) * 0.5,
        v = Math.floor(cell / 2) * 0.5
      b.quad(
        tip(-1, -1),
        tip(1, -1),
        tip(1, 1),
        tip(-1, 1),
        [shade, 23, 0.75 + rand() * 0.41],
        [u + 0.006, v + 0.006, u + 0.494, v + 0.494]
      )
    }
  }
}

function shelter(b: Batch, pt: Point, yaw: number) {
  b.box(...pt(0, 2.93), 6.32, 0.234, 1.94, metal, yaw)
  b.box(...pt(0, 2.79, 0.78), 6.24, 0.089, 0.21, [0xc3f1ff, 2, 1.67], yaw)
  b.box(...pt(0, 1.47, -0.78), 5.84, 2.77, 0.079, 0x253647, yaw)
  for (const d of [-1, 1]) {
    b.box(...pt(2.83 * d, 1.44, -0.72), 0.17, 2.88, 0.17, metal, yaw)
    b.beam(pt(2.83 * d, 2.12, -0.72), pt(2.83 * d, 2.89, 0.87), 0.109, 0.12, metal)
    b.box(...pt(-0.67 + 1.34 * d, 0.29, -0.31), 0.136, 0.58, 0.44, metal, yaw)
  }
  b.box(...pt(-0.67, 0.516, -0.31), 3.68, 0.151, 0.65, 0x91524b, yaw)
  b.box(...pt(-0.67, 1.05, -0.594), 3.68, 0.408, 0.115, 0x91524b, yaw)
  b.box(...pt(2.08, 1.35, -0.661), 1.37, 2.29, 0.14, dark, yaw)
  b.quad(
    pt(1.44, 0.296, -0.569),
    pt(2.72, 0.296, -0.569),
    pt(2.72, 2.404, -0.569),
    pt(1.44, 2.404, -0.569),
    [0xffffff, 24, 1.13],
    [0.508, 0.508, 0.992, 0.992]
  )
  b.box(...pt(2.88, 2.64, 0.31), 0.085, 0.397, 1.09, [0x2abea8, 2, 1.02], yaw)
}

function spectator(b: Batch, pt: Point, x: number, rand: () => number) {
  const start = b.count
  const h = 1.55 + rand() * 0.28
  const coat: Surface = [[0xb09e4b, 0x284d74, 0x8f3b46, 0x717284][Math.floor(rand() * 4)], 34]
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
  b.tube(pt(x, h * 0.39), pt(x, h * 0.812), 0.228, coat, 7, 0.21)
  b.tube(pt(x, h * 0.804), pt(x, h * 0.965), 0.103, skin, 7, 0.142, false)
  b.tube(pt(x, h * 0.937, -0.018), pt(x, h + 0.029, -0.018), 0.156, [dark, 34], 7, 0.084)
  const cap = [0x96304a, 0x27496e, 0x245863, 0x484098, 0xf18b32][Math.floor(rand() * 5)]
  const top = (a: number, r: number, y: number) => pt(x + 0.169 + r * Math.cos(a), h + y, 0.179 + r * Math.sin(a))
  b.tube(top(0, 0, -0.32), top(0, 0, 0.52), 0.019, [0xc9cddd, 34], 5, 0.012, false)
  for (let i = 0; i < 9; i++) {
    const a = (i * TAU) / 9,
      d = ((i + 1) * TAU) / 9
    const fabric: Surface = [cap, 34, i % 2 ? 0.93 : 1.16]
    b.tri(top(0, 0, 0.491), top(a, 0.426, 0.37), top(d, 0.426, 0.37), fabric)
    b.quad(top(a, 0.426, 0.37), top(a, 0.709, 0.182), top(d, 0.709, 0.182), top(d, 0.426, 0.37), fabric)
  }
  b.setUVFrom(start, rand() * TAU, pt(0, 0)[1])
}

export function sidewalk(b: Batch, t: Track, i: number, side: number) {
  if (i % 12 !== (side > 0 ? 6 : 1) || i > t.count - 6) return
  const s = t.step * i
  if (t.inTunnel(s - 9) || t.inTunnel(s + 9) || outsideBend(t, s, side)) return
  if (overpassFractions.some(f => Math.abs(t.delta(s, t.length * f)) < 11)) return
  if (Math.abs(t.delta(s, (Math.round((3 * s) / t.length) * t.length) / 3)) < 8) return
  const p = t.nodes[i]
  const rand = randomSource(127 + 361 * i)
  const pt: Point = (x, h, z = 0) => place(p, side * (t.half + 2.46 - z), 0.16 + h, x * side)
  const yaw = p.yaw + (side * Math.PI) / 2
  const choice = rand()
  if (choice < 0.52) tree(b, pt, yaw, rand)
  else if (choice < 0.61 && Math.abs(p.curvature) < 0.006) shelter(b, pt, yaw)
  else if (choice < 0.84) {
    spectator(b, pt, 0, rand)
    if (rand() < 0.66) spectator(b, pt, -1.61, rand)
  }
}
