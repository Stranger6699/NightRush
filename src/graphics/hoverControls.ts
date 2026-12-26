import { mix, smooth, TAU } from '../game/math'
import { cabinMounts, mirrorMount, wheelMount } from './carProfile'
import { alloy, carbon, darkMetal, paint, rubber } from './carShell'
import { brakeLevers, carbon as weave, finish, leftMirror, panelWrap } from './interior'
import { brakeArm, brakePin, graphite, hose, recess, rim, satin, seal, socket, spindle } from './hoverHardware'
import { glove } from './hoverGlove'
import { add, mul, sub, type Batch, type Surface, type V } from './mesh'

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
  const frame: Surface = inside ? [0x23262e, leftMirror + 2] : carbon
  const chrome: Surface = inside ? [0x737884, leftMirror + 1] : alloy
  const lining: Surface = inside ? [0x171820, leftMirror + finish.rubber] : rubber
  const cap: Surface = inside ? [0xffffff, leftMirror + 25] : paint
  for (const side of [-1, 1]) {
    const mount = mirrorMount(8, side)
    const tip = mount.point(-side * 0.068, -0.015, -0.032)
    // Start inside the outer rack stay. Bow out behind the side display
    // to leave the brake hose free through the full steering sweep.
    const foot = add(eye, [side * 0.16, -0.43, -0.693])
    const arm = hose(
      b,
      v => {
        const arc = Math.sin(Math.PI * v)
        return at([
          mix(foot[0], tip[0], v) + side * 0.078 * (1 - v) * arc,
          mix(foot[1], tip[1], v) + 0.047 * arc,
          mix(foot[2], tip[2], v) - 0.033 * arc,
        ])
      },
      0.0115,
      frame
    )
    b.grid(8, 3, (u, v) => arm(u, 0.758 + 0.158 * v, 0.0115 + 0.006 * v), lining)
    b.grid(8, 1, (u, v) => arm(u, 0.766 + 0.016 * v, 0.0127), chrome)
    b.grid(8, 2, (u, v) => arm(u, 0.88 + 0.107 * v, 0.017 + 0.003 * v), frame)
    const outline = (u: number) => {
      const c = Math.cos(TAU * u),
        s = Math.sin(TAU * u)
      return [c * (1 + 0.195 * s * s), s * (1 + 0.234 * c * c)]
    }
    const section = (u: number, r: number, d?: number) => {
      const [x, y] = outline(u)
      const h = x * 0.086 * r,
        v = y * 0.0475 * r + side * h * 0.079
      return at(mount.point(h, v, d ?? mount.surface(h, v)))
    }
    const bowl = (u: number, v: number) => {
      const a = mix(0.012, Math.PI * 0.5, v)
      return section(u, 1.119 * Math.sin(a), 0.009 - 0.08 * Math.cos(a))
    }
    b.grid(32, 6, (u, v) => bowl(u, v * 0.779), cap)
    b.grid(32, 3, (u, v) => bowl(u, 0.779 + v * 0.221), frame)
    for (let i = 0; i < 32; i++) b.tri(bowl(i / 32, 0), bowl((i + 1) / 32, 0), section(0, 0, -0.071), frame)
    // The gasket rolls all the way down to the varying depth of the glass.
    // No metal or seal may protrude over the optically active area.
    b.grid(32, 2, (u, v) => section(u, 1.119 - 0.02 * v, 0.009 + 0.01 * v), lining)
    b.grid(32, 1, (u, v) => section(u, 1.099 - 0.018 * v, 0.019 + 0.003 * v), chrome)
    b.grid(32, 2, (u, v) => section(u, 1.081 - 0.064 * v, 0.022 + 0.002 * Math.sin(2.52 * v)), lining)
    b.grid(32, 1, (u, v) => section(u, 1.017 - 0.017 * v, 0.0232), chrome)
    b.grid(
      32,
      1,
      (u, v) => {
        const p = section(u, 1)
        return add(p, mul(sub(section(u, 1, 0.0232), p), v))
      },
      lining
    )
    b.grid(
      32,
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
  camera: { x: 0, y: -0.237, z: -0.642, w: 0.154, h: 0.049 },
  route: { x: -0.221, y: -0.234, z: -0.653, w: 0.143, h: 0.127 },
  track: { x: 0.221, y: -0.234, z: -0.653, w: 0.143, h: 0.127 },
}

export function instrumentRack(b: Batch, inside: boolean) {
  const { eye } = cabinMounts[8]
  const p = (x: number, y: number, z: number): V => (inside ? [x, y, z] : add([x, y, z], eye))
  const brace = inside ? weave : carbon
  const metal = inside ? graphite : darkMetal
  if (!inside) {
    for (const { x, y, z, w, h } of Object.values(displays)) {
      b.box(...p(x, y, z - 0.03), w + 0.002, h + 0.003, 0.033, brace)
      b.box(...p(x, y, z - 0.013), w + 0.009, h + 0.006, 0.017, metal)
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
  // A bowed crossbar carries the tail display above the main unit. Both
  // side displays are held by clevises seated in the outer fairing.
  const crossbar = (u: number, v: number, d: number) => {
    const t = 2 * u - 1
    return p(0.215 * t, -0.256 - 0.031 * t * t + 0.028 * v, -0.666 - 0.024 * t * t - d)
  }
  b.grid(16, 2, (u, v) => crossbar(u, v, 0), brace)
  b.grid(16, 1, (u, v) => crossbar(u, 1, 0.023 * v), metal)
  b.grid(16, 1, (u, v) => crossbar(u, 0.96 + 0.04 * v, -0.0005), metal)
  const start = b.count
  b.beam(p(0.061, -0.427, -0.642), p(0.108, -0.262, -0.683), 0.025, 0.021, brace)
  b.beam(p(0.072, -0.252, -0.674), p(0.093, -0.33, -0.649), 0.02, 0.023, metal)
  b.beam(p(0.145, -0.452, -0.692), p(0.224, -0.276, -0.704), 0.048, 0.044, brace)
  b.beam(p(0.159, -0.441, -0.669), p(0.236, -0.272, -0.68), 0.012, 0.011, metal)
  b.beam(p(0.111, -0.4, -0.649), p(0.182, -0.327, -0.639), 0.03, 0.021, brace)
  const pivot = spindle(b, p(0.18, -0.341, -0.644), [1, 0, 0], 12)
  pivot.band(0.017, -0.014, 0.017, 0.02, metal)
  pivot.band(0.017, 0.02, 0.014, 0.022, inside ? satin : alloy)
  pivot.lid(0.014, 0.022, metal)
  if (inside) socket(b, pivot.center(0.023), [1, 0, 0], 0.007)
  b.mirrorX(start)
  b.box(...p(0, -0.426, -0.661), 0.19, 0.066, 0.061, brace)
  const foot = rim(b, (x, y, h) => p(x, -0.423 + y, -0.602 - 0.45 * y + h), 0.157, 0.027, 0.007)
  foot.band(0, -0.033, 0, -0.003, brace)
  foot.band(0, -0.003, 0.003, 0, metal)
  foot.lid(0.003, 0, brace)
}

function fittings(b: Batch, inside: boolean) {
  const origin: V = inside ? [0, 0, 0] : bikeHub()
  const p = (x: number, y: number, z: number) => add(origin, [x, y, z])
  const light: Surface = inside ? [0x2ccff9, 3, 1.15] : [0x53e9fa, 6]
  const bridge = (side: number, x: number, y: number, h: number) =>
    p(side * x, 0.004 + 0.179 * x + 0.37 * y + h, 0.018 - 0.176 * x - y + 0.37 * h)
  return {
    b,
    inside,
    origin,
    p,
    light,
    bridge,
    chrome: inside ? satin : alloy,
    metal: inside ? graphite : darkMetal,
    frame: inside ? weave : carbon,
    grip: inside ? seal : rubber,
    shade: inside ? recess : rubber,
  }
}
type Fittings = ReturnType<typeof fittings>

function stem({ b, p, inside, chrome, metal, frame, grip, light }: Fittings) {
  const base = spindle(b, p(0, 0, 0), [0, 1, 0], 32)
  base.band(0.061, -0.089, 0.046, -0.006, frame)
  base.band(0.046, -0.006, 0.046, 0.004, metal)
  base.band(0.046, 0.004, 0.039, 0.018, chrome)
  base.band(0.039, 0.018, 0.034, 0.018, chrome)
  base.band(0.034, 0.018, 0.033, 0.022, grip)
  base.band(0.033, 0.022, 0.031, 0.023, metal)
  base.band(0.031, 0.023, 0.0295, 0.026, light)
  base.band(0.0295, 0.026, 0.027, 0.026, light)
  base.band(0.027, 0.026, 0.026, 0.028, grip)
  base.band(0.026, 0.028, 0.024, 0.028, metal)
  if (!inside) {
    base.lid(0.024, 0.028, grip)
    return
  }
  // The logo lives under a domed lens. The UV orientation looks up the
  // bike's centre line even when the complete assembly turns at the stem.
  b.grid(
    32,
    4,
    (u, v) => base.point(u, 0.024 * (0.0001 + 0.9999 * v), 0.028 + 0.0021 * (1 - v * v)),
    [0x101419, finish.badge],
    (_, u, v) => [Math.cos(TAU * u) * v, Math.sin(TAU * u) * v]
  )
}

function topClamp({ b, p, inside, chrome, metal, frame, grip, shade, bridge }: Fittings) {
  // The flat on the top of each forged arm is also the seating plane for
  // the brake / throttle indicator. Neither panel floats above the metal.
  const yoke = rim(b, (x, y, h) => bridge(1, 0.088 + x, y, h), 0.144, 0.064, 0.014)
  yoke.band(0.007, -0.042, 0, -0.036, frame)
  yoke.band(0, -0.036, 0, -0.008, frame)
  yoke.band(0, -0.008, 0.003, -0.003, metal)
  yoke.band(0.003, -0.003, 0.006, 0, metal)
  yoke.lid(0.006, 0, metal)
  if (inside) {
    const lens = rim(b, (x, y, h) => bridge(1, 0.076 + x, y, h), 0.065, 0.031, 0.0055)
    lens.band(0, 0, 0.001, 0.0016, graphite)
    lens.band(0.001, 0.0016, 0.002, 0.0016, satin)
    lens.band(0.002, 0.0016, 0.0032, 0.0006, seal)
    lens.lid(0.0032, 0.0006, recess)
    const lug = rim(b, (x, y, h) => bridge(1, 0.131 + x, -0.032 - h, -0.019 + y), 0.015, 0.018, 0.003)
    lug.band(0, -0.002, 0, 0.002, graphite)
    lug.band(0, 0.002, 0.001, 0.003, satin)
    lug.lid(0.001, 0.003, satin)
  }
  const arm = rim(b, (x, y, h) => p(0.137 + h, 0.017 + h * 0.75 + y, -0.025 + h * 0.3 + x), 0.042, 0.035, 0.008)
  arm.band(0, 0, 0.0014, 0.051, chrome)
  arm.band(0.0014, 0.051, 0.0022, 0.057, metal)

  const fork = spindle(b, p(0.135, 0, -0.027), [0.102, 1, 0.022], 24)
  fork.band(0.033, -0.131, 0.033, 0.023, frame)
  fork.band(0.033, 0.023, 0.034, 0.028, metal)
  fork.band(0.034, 0.028, 0.034, 0.035, chrome)
  fork.band(0.034, 0.035, 0.026, 0.048, chrome)
  fork.band(0.026, 0.048, 0.025, 0.049, chrome)
  fork.band(0.025, 0.049, 0.016, 0.049, chrome)
  fork.band(0.016, 0.049, 0.016, 0.053, grip)
  fork.band(0.016, 0.053, 0.013, 0.055, grip)
  fork.band(0.013, 0.055, 0.0105, 0.055, shade)
  fork.band(0.0105, 0.055, 0.009, 0.058, chrome)
  // On the top fastener, transition from a round head to a recessed hex.
  b.grid(
    24,
    1,
    (u, v) => {
      const radius = 0.0048 / Math.cos(((((6 * u) % 1) - 0.5) * TAU) / 6)
      return fork.point(u, mix(0.009, radius, v), 0.058)
    },
    chrome
  )
  const hex = spindle(b, fork.center(0), [0.102, 1, 0.022], 6)
  const corner = 0.0048 / Math.cos(TAU / 12)
  hex.band(corner, 0.058, corner * 0.87, 0.0572, metal)
  hex.band(corner * 0.87, 0.0572, corner * 0.87, 0.053, grip)
  hex.lid(corner * 0.87, 0.053, shade)
}

function pressureLamps({ b, bridge }: Fittings, side: number) {
  for (let i = 0; i < 5; i++) {
    const t = (i + 0.5) / 5
    const lamp = (u: number, v: number, h: number) => {
      const x = 0.076 + (i - 2) * 0.011 + u
      return bridge(side, x, v, h)
    }
    const lens = rim(b, lamp, 0.0097, 0.022, 0.002)
    lens.band(0, 0.0005, 0.001, 0.0019, graphite)
    const at = (x: number, y: number) => lamp(0.00385 * x, 0.01 * y, 0.0019)
    b.quad(at(-1, -1), at(1, -1), at(1, 1), at(-1, 1), side < 0 ? [0xff2144, 21, 1.25] : [0x80ffe8, 22, 1.25], [
      t,
      0,
      t,
      1,
    ])
  }
}

// With the gloves hidden, the two helical cuts in the rubber are visible
// all the way to the turned weight. Only build this relief in the garage.
function knurl(b: Batch, bar: ReturnType<typeof spindle>) {
  const rubber: Surface = [0x282931, panelWrap + 15]
  b.grid(
    72,
    64,
    (u, v) => {
      const diamond = 0.5 * Math.abs(Math.cos(TAU * 18 * u) + Math.cos(TAU * 16 * v))
      const fade = smooth(0, 0.026, v) * smooth(1, 0.974, v)
      return bar.point(u, 0.022 + 0.00108 * fade * (diamond - 0.48), 0.0337 + 0.1166 * v)
    },
    rubber,
    [0, 0, 0.138, 0.116]
  )
  bar.band(0.022, 0.035, 0.0228, 0.036, seal)
  bar.band(0.0228, 0.036, 0.0228, 0.0375, seal)
  bar.band(0.0228, 0.0375, 0.0214, 0.0381, seal)
  bar.band(0.0214, 0.1459, 0.0228, 0.1465, seal)
  bar.band(0.0228, 0.1465, 0.0228, 0.148, seal)
  bar.band(0.0228, 0.148, 0.022, 0.149, seal)
}

function gripAndSwitches(
  { b, p, inside, chrome, metal, grip, frame, shade }: Fittings,
  side: number,
  parked: boolean
) {
  const axis: V = [side, -0.065, 0.288]
  const bar = spindle(b, p(side * 0.205, 0.069, -0.006), axis, parked ? 24 : 16)
  bar.band(0.024, -0.03, 0.024, 0.024, grip)
  bar.band(0.024, 0.024, 0.029, 0.026, metal)
  bar.band(0.029, 0.026, 0.029, 0.031, grip)
  bar.band(0.029, 0.031, 0.022, 0.034, grip)
  if (parked) knurl(b, bar)
  else bar.band(0.022, 0.034, 0.022, 0.15, grip)
  bar.band(0.022, 0.15, 0.024, 0.152, grip)
  bar.band(0.024, 0.152, 0.024, 0.158, metal)
  bar.band(0.024, 0.158, 0.022, 0.16, grip)
  bar.band(0.022, 0.16, 0.022, 0.178, chrome)
  bar.band(0.022, 0.178, 0.017, 0.181, chrome)
  bar.lid(0.017, 0.181, metal)
  if (parked) socket(b, bar.center(0.181), axis, 0.006)
  // A positive stop and two rolled collars secure the switch body to the bar.
  bar.band(0.025, -0.027, 0.033, -0.026, grip)
  bar.band(0.033, -0.026, 0.037, -0.021, grip)
  bar.band(0.037, -0.021, 0.04, -0.018, frame)
  bar.band(0.04, -0.018, 0.04, 0.018, frame)
  bar.band(0.04, 0.018, 0.038, 0.021, grip)
  bar.band(0.038, 0.021, 0.029, 0.023, metal)
  bar.band(0.029, 0.023, 0.024, 0.023, grip)
  const button: Surface = [side === 1 ? 0xff3344 : 0x30dfea, inside ? 15 : 5, 1.15]
  const key = (x: number, y: number, h: number) =>
    p(side * (0.207 + x), 0.109 + h - 0.09 * x + 0.22 * y, -0.001 - y + 0.19 * x + 0.22 * h)
  const rocker = rim(b, key, 0.036, 0.035, 0.006)
  rocker.band(0, -0.009, 0, 0.002, grip)
  rocker.band(0, 0.002, 0.0014, 0.004, metal)
  rocker.band(0.0014, 0.004, 0.0034, 0.004, shade)
  rocker.band(0.0034, 0.004, 0.004, 0.007, button)
  rocker.band(0.004, 0.007, 0.005, 0.008, button)
  rocker.lid(0.005, 0.008, button)
  const mark = (y: number) => (x: number, d: number) => key(x, y + d, 0.0083)
  for (const i of [-1, 0, 1]) {
    const m = mark(i * 0.0054)
    b.quad(m(-0.008, -0.001), m(0.008, -0.001), m(0.008, 0.001), m(-0.008, 0.001), shade)
  }
  const face = (x: number, y: number, h: number) =>
    p(side * (0.197 + x), 0.079 + y + 0.25 * h, 0.032 + h + 0.19 * x - 0.25 * y)
  const carrier = rim(b, face, 0.029, 0.036, 0.004)
  carrier.band(0, -0.008, 0.001, 0.003, grip)
  carrier.lid(0.001, 0.003, shade)
  for (const d of [-1, 1]) {
    const pad = (x: number, y: number, h: number) => face(x, y + d * 0.008, h)
    const keycap = rim(b, pad, 0.024, 0.0145, 0.002)
    keycap.band(0, 0.003, 0.001, 0.005, metal)
    keycap.lid(0.001, 0.005, frame)
    const line = (x: number, y: number) => pad(x, y, 0.0053)
    for (const [w, h] of d > 0
      ? [
          [0.005, 0.00065],
          [0.00065, 0.0037],
        ]
      : [[0.005, 0.00065]])
      b.quad(line(-w, -h), line(w, -h), line(w, h), line(-w, h), chrome)
  }
}

function brake({ b, p, inside, chrome, metal, grip, frame }: Fittings) {
  const pivot = p(...brakePin)
  b.tube(p(0.206, 0.066, -0.025), pivot, 0.014, metal, 12)
  const pin = spindle(b, pivot, [0, 1, 0], 12)
  pin.band(0.014, -0.015, 0.014, 0.014, frame)
  pin.band(0.014, 0.014, 0.01, 0.017, chrome)
  pin.lid(0.01, 0.017, metal)
  if (inside) socket(b, pin.center(0.017), [0, 1, 0], 0.006)
  // Dogleg in front of the fingers, then sweep back to the ball end.
  const lever = (t: number) => p(...brakeArm(t))
  const start = b.count
  const flank: Surface = inside ? [0x414147, brakeLevers + 1] : metal
  const polished: Surface = inside ? [0xa4a5aa, brakeLevers + 1] : chrome
  const edge = hose(b, lever, 0.0075, flank)
  b.grid(3, 16, (u, v) => edge(0.367 + 0.266 * u, v, 0.0078), polished)
  const end = lever(1)
  b.grid(
    14,
    8,
    (u, v) => {
      const t = (v - 0.5) * 3.136
      const r = 0.0117 * Math.cos(t)
      return add(end, [r * Math.cos(TAU * u), 0.0117 * Math.sin(t), r * Math.sin(TAU * u)])
    },
    polished
  )
  if (inside) b.setUVFrom(start, brakePin[0], brakePin[2])

  // Flexible line from the brake cylinder, routed behind the moving lever.
  const line = hose(
    b,
    t => {
      const arc = Math.sin(Math.PI * t)
      return p(
        0.205 + 0.034 * t - 0.104 * t * t + 0.148 * arc * arc,
        0.063 - 0.021 * t - 0.088 * smooth(0.26, 0.75, t),
        -0.053 - 0.102 * arc + 0.011 * t
      )
    },
    0.006,
    frame
  )
  b.grid(8, 2, (u, v) => line(u, 0.049 * v, 0.0096), metal)
  b.grid(8, 1, (u, v) => line(u, 0.049 + 0.013 * v, 0.0098 - 0.0038 * v), chrome)
  // The hoses curl under each fork. The metal ferrules follow their own
  // centre lines so the coupling cannot detach when the bar rotates.
  for (const i of [0, 1]) {
    const cable = hose(
      b,
      t => {
        const arc = Math.sin(Math.PI * t)
        return p(
          0.212 - 0.183 * t,
          0.061 - 0.105 * t - 0.055 * arc - 0.013 * i,
          -0.058 + 0.089 * t + 0.044 * arc + 0.006 * i
        )
      },
      0.005,
      i ? frame : grip
    )
    for (const t of [0.047, 0.697]) {
      b.grid(8, 1, (u, v) => cable(u, t + 0.049 * v, 0.0069), metal)
      b.grid(8, 1, (u, v) => cable(u, t + 0.049 + 0.008 * v, 0.0072 - 0.0022 * v), chrome)
    }
  }
}

export function handlebars(b: Batch, inside: boolean, parked = false) {
  const parts = fittings(b, inside)
  stem(parts)
  const start = b.count
  topClamp(parts)
  brake(parts)
  if (!parked) glove(b, inside, parts.origin)
  b.mirrorX(start)
  for (const side of [-1, 1]) {
    gripAndSwitches(parts, side, parked)
    if (inside) pressureLamps(parts, side)
  }
  // The unoccupied garage view stops at this index. Both sleeves occupy
  // the tail of the same draw call so changing poses needs no new mesh.
  const hardware = b.indexCount
  if (parked) {
    const rider = b.count
    glove(b, inside, parts.origin, true)
    b.mirrorX(rider)
  }
  return hardware
}
