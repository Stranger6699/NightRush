import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat, Vector4 } from 'three'
import { clamp, mix, smooth } from '../game/math'
import type { canopy } from '../showroom/models/carCabin'
import { profiles } from '../showroom/models/chassis'
import { darkMetal, rubber } from '../showroom/models/carShell'
import { hoverScreen } from './hoverBike'
import { wipers } from './interior'
import { sub, type Batch, type Surface, type V } from './mesh'

// Use a plane parallel to the screen rake to measure the blades and rotate
// their arms. Only their depth bends to follow the compound curve. Projecting
// directly in the canopy's tapered (t,u) would shorten a blade near the roof.
export function windscreen(model: number, { pane, front }: ReturnType<typeof canopy>) {
  const [wind, header] = profiles[model].roof
  const base = pane(wind, 0)
  const rise = pane(header, 0)[1] - base[1]
  const run = header - wind
  const height = Math.hypot(rise, run)
  const width = 2 * pane(wind, front.edge)[0]
  const along = (p: V) => ((p[1] - base[1]) * rise + (p[2] - wind) * run) / height
  const point = (x: number, y: number) => {
    // Invert the projected pane, allowing both for the bowed lower edge
    // and the narrowing of the A-pillars towards the roof.
    let t = wind + (run * y) / height
    let u = (x * 2 * front.edge) / width
    for (let i = 0; i < 5; i++) {
      const p = pane(t, u)
      t = clamp(t + ((y - along(p)) * run) / height, wind, header)
      u = clamp(u + (x - p[0]) / 0.75, -0.97, 0.97)
    }
    const position = pane(t, u)
    const mask =
      smooth(front.edge, front.edge - 0.025, Math.abs(u)) *
      smooth(front.start, front.start + 0.022, t) *
      smooth(front.end, front.end - 0.017, t)
    return { position, mask }
  }
  // Spindle position, parked angle and distance to the blade tip. The
  // passenger blade clears the driver's spindle when both are stowed.
  const spindle = (u: number, angle: number, reach: number) => {
    const p = pane(front.start - 0.012, u)
    return new Vector4(p[0], along(p), angle, reach)
  }
  const spindles = [
    spindle(0.021, [0.124, 0.217, 0.105, 0.122, 0.042, 0.225, 0.134, 0.233][model], model === 6 ? 0.58 : 0.63),
    spindle(
      0.727,
      [-0.105, -0.194, -0.078, -0.101, -0.027, -0.18, -0.114, -0.177][model],
      [0.56, 0.57, 0.533, 0.548, 0.55, 0.571, 0.508, 0.56][model]
    ),
  ]
  const glass = new Vector4(width, height, 0.046, 0.081)
  return { point, glass, spindles, rise, run }
}

type Screen = ReturnType<typeof windscreen>

// The H1 has a small, tapered deflector. Its exposed upper edge sheds
// droplets into the slipstream. There are no blades or rear pane.
export function bikeWindscreen() {
  const height = Math.hypot(...sub(hoverScreen(1, 0.5), hoverScreen(0, 0.5)))
  const width = 2 * hoverScreen(0, 1)[0]
  const glass = new Vector4(width, height, 0, 0)
  const point = (x: number, y: number) => {
    const v = 0.5 + x / width
    const u = y / height
    return {
      position: hoverScreen(u, v),
      mask: smooth(0, 0.05, Math.min(u, 1 - u, v, 1 - v)),
    }
  }
  return { point, glass, spindles: [new Vector4(), new Vector4()] }
}

// Looking back through the rear window reverses lateral coordinates. The
// glass follows the rear roof stations, including the smaller VX aperture.
export function rearWindow({ pane, rear }: ReturnType<typeof canopy>) {
  const { start: top, end: base, edge } = rear
  const width = 2 * pane(base, edge)[0]
  const height = Math.hypot(...sub(pane(top, 0), pane(base, 0)))
  const glass = new Vector4(width, height, 0, 0)
  const point = (x: number, y: number) => ({
    position: pane(mix(base, top, y / height), (-2 * edge * x) / width),
    mask: 1,
  })
  return { glass, point }
}

// Bake a small position field once. Wipers and rain sample the same surface
// on the GPU, with no per-frame mesh uploads or screen-space corrections.
export function paneTexture({ point, glass }: Pick<Screen, 'point' | 'glass'>, eye: V) {
  const nx = 48,
    ny = 36
  const data = new Uint16Array((nx + 1) * (ny + 1) * 4)
  let i = 0
  for (let j = 0; j <= ny; j++) {
    for (let k = 0; k <= nx; k++) {
      const { position, mask } = point((k / nx - 0.5) * glass.x, (j / ny) * glass.y)
      for (let d = 0; d < 3; d++) data[i++] = DataUtils.toHalfFloat(position[d] - eye[d])
      data[i++] = DataUtils.toHalfFloat(mask)
    }
  }
  const texture = new DataTexture(data, nx + 1, ny + 1, RGBAFormat, HalfFloatType)
  texture.minFilter = texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

// The exterior uses the same parked blades. The cockpit additionally stores
// the physical position on the screen in UV so each arm has a fixed pivot.
export function wiperBlades(b: Batch, { point, glass, spindles, rise, run }: Screen, eye?: V) {
  for (const [i, pivot] of spindles.entries()) {
    const c = Math.cos(pivot.z),
      s = Math.sin(pivot.z)
    const group = wipers + i * 32
    const blade: Surface = eye ? [0x14161d, group] : rubber
    const arm: Surface = eye ? [0x333844, group + 1] : darkMetal
    const strip = (n: number, at: (u: number, v: number) => V, finish: Surface) => {
      const xy = (u: number, v: number): V => {
        const [r, h, lift] = at(u, v)
        return [pivot.x - c * r + s * h, pivot.y + s * r + c * h, lift]
      }
      b.grid(
        n,
        1,
        (u, v) => {
          const [x, y, lift] = xy(u, v)
          const p = point(x, y).position
          p[1] += (lift * run) / glass.y
          p[2] -= (lift * rise) / glass.y
          return eye ? sub(p, eye) : p
        },
        finish,
        (_, u, v) => {
          const [x, y] = xy(u, v)
          return [x, y]
        }
      )
    }
    const tip = (u: number) => mix(glass.w, pivot.w, u)
    strip(16, (u, v) => [tip(u), glass.z + 0.011 * (v - 0.5), 0.009], blade)
    strip(16, (u, v) => [tip(u), glass.z + 0.0055, 0.001 + 0.008 * v], blade)
    strip(10, (u, v) => [tip(0.53) * u, glass.z * u + 0.014 * (v - 0.5), 0.015], arm)
    if (eye) {
      strip(10, (u, v) => [tip(0.53) * u, glass.z * u + 0.007, 0.009 + 0.006 * v], blade)
      strip(2, (u, v) => [tip(0.45 + 0.16 * u), glass.z + 0.017 * (v - 0.5), 0.017], blade)
    }
  }
}
