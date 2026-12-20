import { mix, TAU } from '../game/math'
import { cabinMounts, mirrorMount, wheelMount } from './carProfile'
import { alloy, carbon, darkMetal, paint, rubber } from './carShell'
import { carbon as weave, leftMirror, steel } from './interior'
import { sleeve } from './hoverForm'
import { add, sub, type Batch, type Surface, type V } from './mesh'

// The handlebar is a single rotating part seen from the saddle. From the
// chase camera it is baked into the same mesh as the rider and the frame.
export const bikeHub = (): V => {
  const { eye } = cabinMounts[8],
    hub = wheelMount(8)
  return add(eye, [0, hub.y, hub.z])
}

export function bikeMirrors(b: Batch, inside: boolean) {
  const { eye } = cabinMounts[8]
  const at = (p: V) => (inside ? sub(p, eye) : p)
  const frame: Surface = inside ? [0x282d3b, leftMirror + 2] : carbon
  const chrome: Surface = inside ? [0x8994ac, leftMirror + 1] : alloy
  const seal: Surface = inside ? [0x0e1421, leftMirror] : rubber
  const cap: Surface = inside ? [0xffffff, leftMirror + 25] : paint
  for (const side of [-1, 1]) {
    const mount = mirrorMount(8, side)
    const arm = (u: number, v: number, r = 1): V => {
      const a = u * TAU,
        c = Math.cos(a) * r,
        s = Math.sin(a) * r
      const tip = mount.point(-side * 0.047 + 0.013 * s, -0.013 - 0.009 * s, -0.033 + 0.012 * c)
      const arc = Math.sin(Math.PI * v)
      return at([
        mix(side * (0.201 + 0.016 * s), tip[0], v),
        mix(1.02 - 0.012 * s, tip[1], v) + 0.057 * arc,
        mix(-0.85 + 0.033 * c, tip[2], v) - arc * (0.049 + 0.013 * c),
      ])
    }
    b.grid(12, 8, arm, frame)
    b.grid(12, 2, (u, v) => arm(u, 0.111 + 0.037 * v, 1.08), chrome)
    const outline = (u: number) => {
      const c = Math.cos(TAU * u),
        s = Math.sin(TAU * u)
      return [c * (1 + 0.31 * s * s), s * (1 + 0.37 * c * c)]
    }
    const section = (u: number, r: number, d?: number) => {
      const [x, y] = outline(u)
      const h = x * 0.086 * r,
        v = y * 0.042 * r + side * h * 0.098
      return at(mount.point(h, v, d ?? mount.surface(h, v)))
    }
    const bowl = (u: number, v: number) =>
      section(u, 1.119 * Math.sin(v * 1.753 + 0.013), -0.071 * Math.cos(v * 1.753 + 0.013))
    for (const h of [0, 0.5]) b.grid(12, 8, (u, v) => bowl(h + u * 0.5, v), h === 0 ? cap : frame)
    for (let i = 0; i < 24; i++) b.tri(bowl(i / 24, 0), bowl((i + 1) / 24, 0), section(0, 0, -0.071), frame)
    b.grid(24, 2, (u, v) => section(u, 1.095 - 0.095 * v, 0.0137 + 0.005 * v), seal)
    b.grid(24, 2, (u, v) => section(u, 1.016 - 0.016 * v), chrome)
    b.grid(
      24,
      6,
      (u, v) => section(u, 0.001 + 0.999 * v),
      inside ? [0xffffff, leftMirror + (side < 0 ? 18 : 23)] : [0x909db1, 2],
      (_, u, v) => {
        const [x, y] = outline(u)
        return [0.5 + 0.5 * x * v, 0.5 + 0.5 * y * v]
      }
    )
    if (!inside)
      b.grid(
        12,
        1,
        (u, v) =>
          section(
            side > 0 ? 0.016 + 0.023 * v : 0.484 - 0.023 * v,
            0.5 + 0.53 * u,
            -0.072 * Math.sqrt(1 - ((0.5 + 0.53 * u) / 1.12) ** 2)
          ),
        [0xff8e34, 6, 1.19]
      )
  }
}

// The outboard displays sit just behind the raked sides of the screen.
// Build their backing and support struts in both views from the same jig.
export const displays = {
  speed: { x: 0, y: -0.335, z: -0.626, w: 0.232, h: 0.101 },
  camera: { x: 0, y: -0.248, z: -0.66, w: 0.163, h: 0.054 },
  route: { x: -0.218, y: -0.234, z: -0.64, w: 0.14, h: 0.126 },
  track: { x: 0.218, y: -0.234, z: -0.64, w: 0.14, h: 0.126 },
}

export function instrumentRack(b: Batch, inside: boolean) {
  const { eye } = cabinMounts[8]
  const p = (x: number, y: number, z: number): V => (inside ? [x, y, z] : add([x, y, z], eye))
  const brace = inside ? weave : carbon
  const rim = inside ? steel : darkMetal
  for (const { x, y, z, w, h } of Object.values(displays)) {
    // The exterior screens are dark with the ignition off in the showroom.
    b.box(...p(x, y, z - 0.03), w + 0.002, h + 0.003, 0.033, brace)
    if (!inside) {
      b.box(...p(x, y, z - 0.013), w + 0.009, h + 0.006, 0.017, rim)
      b.box(...p(x, y, z - 0.004), w, h, 0.003, [0x0a1823, 2])
      // These low-resolution indicators share the rider visibility flag.
      // Cockpit mode replaces them with the live displays.
      if (h > 0.06) {
        const strip = (dx: number, dy: number, width: number, height: number, color: number) => {
          const at = (u: number, v: number) => p(x + (dx + width * u) * w, y + (dy + height * v) * h, z)
          b.quad(at(0, 0), at(1, 0), at(1, 1), at(0, 1), [color, 24, 1.4])
        }
        strip(-0.41, 0.29, 0.82, 0.062, 0x52e7ff)
        for (let j = 0; j < 6; j++) strip(-0.402 + j * 0.14, -0.32, 0.096, 0.108, j < 4 ? 0xff50b8 : 0x893157)
      }
    }
  }
  const start = b.count
  b.beam(p(0.045, -0.444, -0.64), p(0.107, -0.303, -0.69), 0.034, 0.025, brace)
  b.beam(p(0.066, -0.267, -0.69), p(0.203, -0.267, -0.676), 0.028, 0.024, brace)
  b.beam(p(0.059, -0.254, -0.69), p(0.097, -0.39, -0.647), 0.02, 0.023, rim)
  b.beam(p(0.156, -0.425, -0.7), p(0.23, -0.244, -0.678), 0.054, 0.042, brace)
  b.tube(p(0.176, -0.351, -0.674), p(0.205, -0.351, -0.674), 0.021, rim, 8)
  b.tube(p(0.204, -0.351, -0.674), p(0.21, -0.351, -0.674), 0.013, brace, 6)
  b.mirrorX(start)
  b.box(...p(0, -0.413, -0.645), 0.188, 0.056, 0.049, brace)
  b.box(...p(0, -0.432, -0.609), 0.136, 0.036, 0.039, rim)
}

// Materials 24/25 identify everything that should disappear when the
// vehicle is parked. In first person the knuckles need their own finishes.
function glove(b: Batch, inside: boolean, origin: V) {
  const p = (x: number, y: number, z: number) => add(origin, [x, y, z])
  const leather: Surface = [0x192134, 24]
  const trim: Surface = [0x336ada, inside ? 15 : 24]
  const armor: Surface = [0xc6d6ea, inside ? 1 : 24]
  const visor: Surface = [0x242c45, inside ? 2 : 25]
  const wrist = p(0.288, 0.068, 0.158)
  sleeve(b, p(0.286, 0.063, -0.018), wrist, 0.062, 0.047, leather, 0.827, 16)
  sleeve(b, p(0.284, 0.106, -0.004), p(0.287, 0.097, 0.119), 0.061, 0.039, trim, 0.49, 12)
  // Individual fingers curl under the lever, ending on the grip.
  for (let i = 0; i < 4; i++) {
    const x = 0.248 + 0.025 * i
    const z = 0.014 + 0.0075 * i
    const joint = p(x, 0.062, z - 0.038)
    sleeve(b, p(x, 0.029, z - 0.007), joint, 0.012, 0.014, leather, 1, 8)
    sleeve(b, joint, p(x, 0.103, z + 0.011), 0.014, 0.017, leather, 1, 8)
    sleeve(b, p(x, 0.096, z - 0.012), p(x, 0.118, z + 0.036), 0.014, 0.016, armor, 0.8, 8)
    sleeve(b, p(x, 0.11, z + 0.028), p(x, 0.123, z + 0.059), 0.013, 0.011, visor, 0.79, 8)
  }
  sleeve(b, p(0.226, 0.046, 0.019), p(0.251, 0.072, 0.104), 0.015, 0.023, leather, 0.86, 10)
  sleeve(b, p(0.283, 0.126, 0.047), p(0.288, 0.118, 0.091), 0.042, 0.031, armor, 0.32, 12)
  const cuff = sleeve(b, p(0.284, 0.064, 0.084), p(0.291, 0.051, 0.207), 0.042, 0.062, leather, 0.88, 12)
  b.grid(12, 3, (u, v) => cuff(u, 0.194 + 0.077 * v, 0.002), trim)
  b.grid(12, 3, (u, v) => cuff(u, 0.303 + 0.144 * v, 0.003), armor)
  if (inside) {
    const forearm = sleeve(b, wrist, p(0.363, -0.038, 0.521), 0.053, 0.097, leather, 0.917, 16)
    b.grid(16, 3, (u, v) => forearm(u, 0.188 + 0.152 * v, 0.003), trim)
    b.grid(16, 3, (u, v) => forearm(u, 0.354 + 0.052 * v, 0.002), armor)
  }
}

export function handlebars(b: Batch, inside: boolean) {
  const origin: V = inside ? [0, 0, 0] : bikeHub()
  const p = (x: number, y: number, z: number) => add(origin, [x, y, z])
  const grip: Surface = inside ? [0x141929, 24] : rubber
  const frame = inside ? weave : carbon
  const chrome = inside ? steel : alloy
  const metal: Surface = inside ? [0x484e64, 1] : darkMetal
  const stripe: Surface = inside ? [0x43cbf5, 3] : [0x53e9fa, 6]
  b.tube(p(0, -0.089, 0), p(0, 0.004, 0), 0.068, frame, 16, 0.046)
  b.tube(p(0, 0.004, 0), p(0, 0.019, 0), 0.04, chrome, 24)
  b.tube(p(0, 0.019, 0), p(0, 0.022, 0), 0.033, grip, 24)
  b.tube(p(0, 0.022, 0), p(0, 0.024, 0), 0.029, stripe, 24)
  b.tube(p(0, 0.024, 0), p(0, 0.025, 0), 0.027, metal, 24)
  b.tube(p(0, 0.025, 0), p(0, 0.027, 0), 0.023, grip, 20)
  if (inside) {
    const tip = (x: number, z: number): V => [x, 0.0274, z]
    b.quad(
      tip(-0.021, 0.01),
      tip(0.021, 0.01),
      tip(0.021, -0.01),
      tip(-0.021, -0.01),
      [0xc5edff, 4],
      [0.35, 0, 0.65, 0.245]
    )
  }
  const start = b.count
  b.beam(p(0.016, -0.014, 0), p(0.157, 0.014, -0.02), 0.052, 0.029, metal)
  b.tube(p(0.118, -0.133, -0.03), p(0.135, 0.032, -0.027), 0.034, frame, 14)
  b.tube(p(0.134, 0.027, -0.027), p(0.136, 0.047, -0.026), 0.027, chrome, 14)
  b.tube(p(0.136, 0.047, -0.026), p(0.137, 0.052, -0.026), 0.019, grip, 8)
  b.tube(p(0.137, 0.052, -0.026), p(0.137, 0.055, -0.026), 0.011, metal, 6)
  b.tube(p(0.137, 0.055, -0.026), p(0.137, 0.056, -0.026), 0.006, grip, 6)
  // Hydraulic line under each brake lever.
  b.grid(
    8,
    12,
    (u, v) => {
      const a = TAU * u,
        dip = Math.sin(Math.PI * v)
      return p(
        0.206 - 0.149 * v + 0.005 * Math.cos(a),
        0.062 - 0.077 * v - 0.036 * dip + 0.005 * Math.cos(a),
        -0.031 - 0.014 * v - 0.021 * dip + 0.005 * Math.sin(a)
      )
    },
    grip
  )
  b.tube(p(0.135, 0.007, -0.023), p(0.215, 0.069, 0), 0.021, chrome, 12)
  b.tube(p(0.196, 0.069, -0.008), p(0.369, 0.058, 0.042), 0.022, grip, 14)
  b.tube(p(0.352, 0.059, 0.037), p(0.37, 0.058, 0.042), 0.024, metal, 12)
  b.tube(p(0.37, 0.058, 0.042), p(0.38, 0.057, 0.045), 0.019, chrome, 12, 0.014)
  b.tube(p(0.187, 0.071, -0.011), p(0.227, 0.069, 0), 0.041, frame, 12)
  b.tube(p(0.223, 0.069, -0.001), p(0.228, 0.069, 0.001), 0.034, stripe, 12)
  b.tube(p(0.206, 0.055, -0.017), p(0.221, 0.067, -0.079), 0.014, metal, 10)
  b.tube(p(0.221, 0.067, -0.079), p(0.36, 0.067, -0.034), 0.008, chrome, 10, 0.006)
  b.tube(p(0.36, 0.067, -0.034), p(0.374, 0.064, -0.026), 0.011, chrome, 8)
  b.mirrorX(start)
  for (const side of [-1, 1]) {
    const paint: Surface = inside ? [side === 1 ? 0xff2448 : 0x48dfef, 1] : [side === 1 ? 0xff2448 : 0x48dfef, 5]
    b.box(...p(side * 0.204, 0.108, -0.006), 0.034, 0.008, 0.032, grip)
    b.box(...p(side * 0.204, 0.113, -0.006), 0.024, 0.008, 0.025, paint)
    b.box(...p(side * 0.204, 0.088, 0.026), 0.027, 0.013, 0.009, metal)
    b.box(...p(side * 0.204, 0.066, 0.029), 0.024, 0.011, 0.009, grip)
    if (inside) {
      for (let j = 0; j < 3; j++) b.box(...p(side * 0.204, 0.117, -0.011 + 0.006 * j), 0.016, 0.0017, 0.002, grip)
      b.box(...p(side * 0.204, 0.089, 0.031), 0.011, 0.0013, 0.001, chrome)
      b.box(...p(side * 0.204, 0.069, 0.034), 0.011, 0.0013, 0.001, chrome)
      b.box(...p(side * 0.204, 0.089, 0.031), 0.0013, 0.009, 0.001, chrome)
      const panel = (u: number, v: number, h: number) =>
        p(side * (0.043 + 0.077 * u), 0.009 + 0.014 * u + 0.011 * v + h, 0.025 - 0.008 * u - 0.028 * v + h)
      b.grid(8, 3, (u, v) => panel(u, v, 0), frame)
      b.grid(8, 3, (u, v) => panel(0.036 + 0.928 * u, 0.12 + 0.76 * v, 0.001), grip)
      for (const d of [0, 1]) b.grid(8, 2, (u, v) => panel(u, d, -0.013 * v), metal)
      for (let i = 0; i < 7; i++) {
        const t = (i + 0.5) / 7,
          x = 0.073 + 0.125 * i
        const at = (u: number, v: number) => panel(x + 0.099 * u, 0.21 + 0.58 * v, 0.0019)
        b.quad(at(0, 0), at(1, 0), at(1, 1), at(0, 1), side < 0 ? [0xff2144, 21, 1.25] : [0x80ffe8, 22, 1.25], [
          t,
          0,
          t,
          1,
        ])
      }
    }
  }
  const hands = b.count
  glove(b, inside, origin)
  b.mirrorX(hands)
}
