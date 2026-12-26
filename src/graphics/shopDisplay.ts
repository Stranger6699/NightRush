import { randomSource } from '../game/math'
import { dark, neon, panel } from './architecture'
import type { Batch, V } from './mesh'
import { shopProps } from './shopProps'

type Point = (x: number, h: number, z: number) => V
type UV = [number, number, number, number]

// The props use the same glass shader as the room behind them, but move
// independently against it as the driver passes the shop.
export function shopDisplay(
  b: Batch,
  pt: Point,
  yaw: number,
  id: number,
  span: number,
  door: number,
  seed: number
) {
  const rand = randomSource(seed)
  const warm = id !== 0 && id !== 4 && id !== 5
  const prop = (x: number, base: number, z: number, w: number, h: number, uv: UV, gain = 1, tilt = 0) => {
    const side = (d: number, y: number) => pt(x + w * d * 0.5, y, z + tilt * d)
    b.quad(
      side(-1, base),
      side(1, base),
      side(1, base + h),
      side(-1, base + h),
      [warm ? 0xffebca : 0xd2dff1, 56, gain],
      uv
    )
  }
  const plant = (x: number, h: number) => {
    const uv = shopProps.plants[Math.floor(rand() * 2)]
    prop(x, 0.11, 0.79, h * 0.58, h, uv, 1.04, -0.153)
    prop(x - 0.04, 0.11, 0.9, h * 0.37, h * 0.87, uv, 0.89, 0.184)
  }
  const staff = (x: number) => {
    const h = 1.53 + rand() * 0.34
    prop(x, 0.1, 0.53, h * 0.486, h, shopProps.staff[Math.floor(rand() * 3)], 0.98)
  }
  const counter = (x: number, w: number, h: number) => {
    prop(x, 0.11, 1.162, w, h - 0.11, shopProps.oak, 0.93)
    for (const d of [-1, 1]) {
      const p = (y: number, z: number) => pt(x + (d * w) / 2, y, z)
      b.quad(p(0.11, 0.61), p(0.11, 1.16), p(h, 1.16), p(h, 0.61), 0x4c2b19)
    }
    const plank = (a: number, z: number) => pt(x + a * w * 0.5, h, z)
    b.quad(plank(-1, 0.61), plank(1, 0.61), plank(1, 1.18), plank(-1, 1.18), [0xa76d49, 15])
    panel(b, ...pt(x, h, 1.184), w + 0.061, 0.059, yaw, neon(0xbc8551, 0.68))
  }
  const books = (x: number, w: number, h: number) => {
    const count = Math.max(1, Math.floor(w / (0.28 + rand() * 0.09)))
    const step = w / count
    const first = Math.floor(rand() * shopProps.covers.length)
    for (let k = 0; k < count; k++) {
      const at = x + (k + 0.5 - count / 2) * step
      const top = h + 0.28 + rand() * 0.116
      const r = Math.min(step * 0.44, (top - h) * 0.331)
      const lean = 0.104 + rand() * 0.094
      const jacket = (s: number, t: number) => pt(at + s * r, h + (top - h) * t, 1.105 - lean * t)
      b.quad(
        jacket(-1, 0),
        jacket(1, 0),
        jacket(1, 1),
        jacket(-1, 1),
        [0xffe4c7, 56, 0.96 + rand() * 0.31],
        shopProps.covers[(first + k * 3) % shopProps.covers.length]
      )
    }
  }
  const pendant = (x: number) => {
    const h = 2.71 + rand() * 0.74
    const lift = h + 0.208
    panel(b, ...pt(x, (lift + 4.18) * 0.5, 0.94), 0.023, 4.18 - lift, yaw, dark)
    b.tube(pt(x, lift, 0.94), pt(x, h + 0.036, 0.94), 0.051, [0x8d6342, 15], 8, 0.229, false)
    b.tube(pt(x, h + 0.036, 0.94), pt(x, h - 0.056, 0.94), 0.224, neon(0xffdea7, 1.73), 7, 0.106, false)
  }

  // Each bay has room for a single low display or an open view inside.
  return (i: number, middle: number) => {
    const style = (i + seed) % 5
    const x = middle + (rand() - 0.5) * span * 0.22
    if (i === door) {
      const left = rand() < 0.5 ? -1 : 1
      prop(middle + span * 0.27 * left, 1.65, 1.457, 0.302, 0.34, shopProps.hours, 1.03)
      if (id === 6 || id === 5 || id === 3)
        prop(middle + span * 0.28 * left, 1.32, 1.467, 0.201, 0.268, shopProps.notices, 0.83)
      return
    }
    if (style === 2 || (id === 5 && style === 0)) staff(x)
    if (id === 6) {
      if (style !== 4) pendant(x + rand() * 0.27)
      if (style === 1) {
        plant(x, 1.71 + rand() * 0.59)
        return
      }
      const w = span * (0.58 + rand() * 0.21)
      const h = 0.89 + rand() * 0.206
      counter(x, w, h)
      const caseWidth = style === 2 ? 0.66 : 0.45
      const small = style === 0 ? 3 : style === 2 ? 0 : style === 3 ? 2 : 1
      const side = style % 2 ? 1 : -1
      const end = x + side * (w / 2 - caseWidth * 0.56)
      prop(end, h + 0.012, 0.97, caseWidth, caseWidth * 0.84, shopProps.stock[small], 1.21, 0.065)
      books(x - side * caseWidth * 0.56, w - caseWidth * 1.28, h + 0.018)
    } else if (id === 3 || id === 7) {
      if (style % 2) plant(x, 1.34 + rand() * 0.71)
      if (style === 0) {
        counter(x, span * 0.61, 0.96)
        prop(x + 0.41, 0.961, 0.89, 0.49, 0.42, shopProps.stock[3], 1.03)
      }
    } else if (id === 1 || id === 2) {
      if (style === 1 || style === 4) plant(x, 1.65 + rand() * 0.64)
      if (style === 0) pendant(x)
    } else if (id === 0 || id === 5) {
      if (style === 3) plant(x, 1.91)
      if (style === 2) {
        counter(x, span * 0.62, 0.94)
        prop(x - 0.17, 0.95, 0.86, 0.68, 0.59, shopProps.stock[0], 0.86)
      }
    }
  }
}
