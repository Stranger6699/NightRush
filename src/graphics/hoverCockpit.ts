import { cabinMounts, instrumentScale } from './carProfile'
import { hoverScreen } from './hoverBike'
import { bikeMirrors, displays, handlebars, instrumentRack } from './hoverControls'
import { bezel, carbon, face, light, navigationFrame, rearMirror, steel, windowFrame } from './interior'
import { sub, type Batch, type V } from './mesh'

function instruments(b: Batch) {
  instrumentRack(b, true)
  const scale = instrumentScale(8)
  const { speed, camera, route, track } = displays
  const { y, z } = speed
  const black = light(0x05070c)
  const pink = 0xff59aa,
    aqua = 0x4cedff
  const panel = ({ x, y: h, z: depth, w: width, h: height }: typeof speed) => {
    bezel(b, x, h, depth - 0.009, width + 0.021, height + 0.021, 0.028, carbon, 0.24)
    bezel(b, x, h, depth - 0.005, width + 0.011, height + 0.011, 0.015, steel, 0.23)
    bezel(b, x, h, depth, width + 0.005, height + 0.005, 0.009, black, 0.22)
  }
  panel(speed)
  const digit = (id: number, x: number, h: number, w: number, col: number) =>
    face(b, x, h, z + 0.004, w * 0.76, w * 1.342, [col, id, 1.25], [0.12, 0.11, 0.88, 0.89])
  const label = (i: number, x: number, h: number, w: number, col: number) =>
    face(b, x, h, z + 0.002, w, 0.013, [col, 4], [i * 0.25, 0.544, (i + 1) * 0.25, 0.706])
  for (let i = 0; i < 3; i++) {
    digit(5 + i, (i - 1) * 0.032 * scale, y, 0.034, 0xe5f4ff)
    digit(9 + i, 0.075 + (i - 1) * 0.017 * scale, y + 0.006, 0.018, aqua)
  }
  digit(8, -0.08, y + 0.004, 0.026, pink)
  face(b, 0.1, y + 0.004, z + 0.004, 0.011, 0.017, [aqua, 12], [0.843, 0.544, 0.907, 0.706])
  label(0, -0.08, y - 0.021, 0.041, 0xd0e4ff)
  label(1, 0, y - 0.032, 0.052, 0xd0e4ff)
  label(2, 0.08, y - 0.023, 0.046, aqua)
  for (let i = 0; i < 24; i++) {
    const t = (i + 0.5) / 24
    face(
      b,
      (i - 11.5) * 0.0085,
      y + 0.036,
      z + 0.004,
      0.0067,
      0.008,
      [t > 0.8 ? 0xff3556 : pink, 13, 1.23],
      [t, 0, t, 1]
    )
  }
  for (let i = 0; i < 10; i++) {
    const t = (i + 0.5) / 10
    face(b, 0.079 + (i - 4.5) * 0.0053, y - 0.01, z + 0.004, 0.0043, 0.004, [aqua, 14, 1.3], [t, 0, t, 1])
  }
  for (const display of [route, track]) {
    const { x, y, z, w, h } = display
    const left = x < 0 ? 0 : 0.5
    panel(display)
    face(b, x, y, z + 0.001, w + 0.008, h + 0.008, carbon)
    face(b, x, y, z + 0.002, w, h, [aqua, navigationFrame + 20], [left, 0, left + 0.5, 1])
  }
  panel(camera)
  face(b, camera.x, camera.y, camera.z + 0.003, 0.159, 0.053, [0xffffff, rearMirror + 26])
  for (const d of [-1, 1]) {
    const offset = d * 0.053
    face(b, offset, y - 0.004, z + 0.003, 0.0012, 0.055, light(0x31465b))
    for (let i = 0; i < 3; i++)
      face(b, offset, y + 0.013 - 0.013 * i, z + 0.005, 0.002, 0.005, light(i === 0 ? pink : aqua, 0.74))
  }
}

function screenTrim(b: Batch) {
  const { eye } = cabinMounts[8]
  const edge = (u: number, v: number, t: number): V => {
    const p = sub(hoverScreen(u, v), eye)
    p[2] += t
    return p
  }
  // A thin machined bevel gives the spray a visible boundary even with
  // the road glowing through the very shallow screen.
  b.grid(2, 36, (u, v) => edge(0.987 + 0.017 * u, v, 0.0008), [0x122437, windowFrame])
  b.grid(2, 36, (u, v) => edge(0.995 + 0.009 * u, v, 0.0022), [0x92dced, windowFrame + 3, 0.83])
  for (const side of [0, 1]) {
    const d = 1 - 2 * side
    b.grid(16, 2, (u, v) => edge(u, side + d * v * 0.013, 0.002), [0x222838, windowFrame + 2])
    b.grid(16, 2, (u, v) => edge(u, side + d * (0.001 + 0.004 * v), 0.003), [0x75bbce, windowFrame + 3, 0.83])
    for (let j = 0; j < 3; j++) {
      const u = 0.516 + 0.116 * j
      const p = edge(u, side + d * 0.008, 0.003)
      b.tube(p, [p[0], p[1], p[2] + 0.008], 0.0052, steel, 8)
      b.tube([p[0], p[1], p[2] + 0.008], [p[0], p[1], p[2] + 0.009], 0.0027, carbon, 6)
    }
  }
}

export function hoverCockpit(cabin: Batch, backSeat: Batch, rim: Batch) {
  screenTrim(cabin)
  instruments(cabin)
  bikeMirrors(cabin, true)
  handlebars(rim, true)
  // The actual body is in view over the shoulder. Pad the raised seat
  // bolster, keeping the cooling louvers and jet cowls unobstructed.
  const { eye } = cabinMounts[8]
  const pad = (u: number, v: number, h = 0): V => {
    const t = 2 * u - 1
    return sub([0.146 * t, 0.861 + 0.137 * v - 0.021 * t * t + h, 0.468 + 0.199 * v + 0.021 * t * t], eye)
  }
  backSeat.grid(24, 8, (u, v) => pad(u, v), [0x252839, 24])
  for (const t of [0.072, 0.918]) {
    backSeat.grid(2, 12, (u, v) => pad(t + 0.009 * u, v, 0.002), [0x92afd2, 15])
    for (let i = 0; i < 12; i++)
      backSeat.grid(1, 1, (u, v) => pad(t + 0.012 + 0.004 * u, (i + 0.52 * v) / 12, 0.002), steel)
  }
}
