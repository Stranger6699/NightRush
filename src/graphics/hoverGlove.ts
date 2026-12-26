import { clamp, mix, smooth, TAU } from '../game/math'
import { curve } from './carShell'
import { sleeve } from './hoverForm'
import { brakeArm, brakePin, brakeSpan } from './hoverHardware'
import { brakeLevers, panelWrap } from './interior'
import { add, mul, sub, type Batch, type Surface, type V } from './mesh'

// Two fingers cover the brake while the two outer fingers hold the bar.
// Sweep the fingertips over the same dogleg as the metal lever. Keeping
// the pivot on its pin prevents a gap opening at full brake pressure.
function coverLever(b: Batch, inside: boolean, origin: V) {
  const start = b.count
  const hide: Surface = [0x1f222c, inside ? brakeLevers + 15 : 24]
  const trim: Surface = [0x285bc8, inside ? brakeLevers + 15 : 24, 1.15]
  const seam: Surface = [0x12141b, inside ? brakeLevers + 29 : 24]
  for (let i = 0; i < 2; i++) {
    const finger = (u: number, t: number, offset = 0) => {
      const radius = 0.0122 * (0.03 + 0.97 * smooth(0, 0.116, t) * smooth(1, 0.835, t)) + offset
      const x = 0.253 + i * 0.025 + radius * Math.sin(TAU * u)
      const [, y, z] = brakeArm((x - brakePin[0]) / brakeSpan)
      const curl = (2.28 * Math.max(0, t - 0.56)) / 0.44
      const r = 0.0201 + radius * Math.cos(TAU * u)
      const arch = 0.013 * smooth(0, 0.182, t) * smooth(0.56, 0.182, t) - 0.006 * smooth(0.14, 0, t)
      const reach = (0.077 + 0.005 * i) * Math.max(0, 1 - t / 0.56)
      return add(origin, [x, y + r * Math.cos(curl) + arch, z - r * Math.sin(curl) + reach])
    }
    b.grid(12, 22, (u, v) => finger(u, v), hide)
    b.grid(
      8,
      8,
      (u, v) =>
        finger(
          (u - 0.5) * 0.413,
          0.08 + 0.349 * v,
          0.0007 + 0.0021 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v)
        ),
      trim
    )
    for (const t of [0.462, 0.503, 0.693])
      b.grid(8, 1, (u, v) => finger((u - 0.5) * 0.464, t + 0.013 * v, 0.0006), seam)
  }
  if (inside) b.setUVFrom(start, brakePin[0], brakePin[2])
}

type Cuff = (u: number, t: number, lift?: number) => V

// The garage view can look back along the sleeve. Continue the wrist
// through the bent elbow to the shoulder, turning the cross-section as
// the upper arm rises inwards. The rider's eye lies at local z = 0.519.
function jacket(b: Batch, origin: V, cuff: Cuff) {
  const x = curve(
    [0.2, 0.2882, 0.031],
    [0.91, 0.321, 0],
    [1.31, 0.286, -0.146],
    [1.88, 0.179, -0.177],
    [2.15, 0.137, -0.079]
  )
  const y = curve(
    [0.2, 0.0508, -0.071],
    [0.84, -0.001, 0],
    [1.31, 0.062, 0.235],
    [1.88, 0.198, 0.131],
    [2.15, 0.219, 0]
  )
  const radius = curve(
    [0.2, 0.058, 0.035],
    [0.713, 0.077, 0],
    [1.05, 0.073, 0],
    [1.76, 0.092, 0],
    [2.15, 0.083, -0.03]
  )
  const arm: Cuff = (u, t, lift = 0) => {
    if (t <= 0.2) return cuff(u, t, lift)
    const a = TAU * u,
      s = Math.sin(a),
      c = Math.cos(a)
    const taper = Math.sqrt(1 - 0.9999 * (Math.max(0, t - 1.9) / 0.25) ** 2)
    const bend = smooth(0.72, 1.38, t)
    const fold = 0.0013 * Math.sin(52 * t + 2 * s + 2.1 * Math.sin(8 * t)) + 0.001 * Math.sin(37 * t - 3 * s)
    const pleat = 0.0035 * Math.sin(88 * t + 3 * s) * smooth(0.8, 0.98, t) * smooth(1.29, 1.04, t) * Math.max(0, c)
    const r = (radius(t) + fold + pleat) * taper + lift
    const z = 0.085 + 0.363 * t + mix(-0.008 * s + 0.011 * c, (0.376 * s - 0.511 * c) * r, bend)
    const point = add(origin, [x(t) + r * s, y(t) + r * c * 0.917, z])
    if (t >= 0.34) return point
    const start = cuff(u, t, lift),
      weight = smooth(0.2, 0.34, t)
    return [mix(start[0], point[0], weight), mix(start[1], point[1], weight), mix(start[2], point[2], weight)]
  }
  const leather: Surface = [0x20232b, panelWrap + 15]
  // Double the section count in the elbow folds. Sampling the seam on
  // these very same rows keeps its stitches flush even at maximum zoom.
  const along = (row: number) => 0.025 * row - 0.0125 * clamp(row - 30, 0, 48)
  b.grid(
    28,
    110,
    (u, v) => arm(u, along(110 * v)),
    leather,
    (_, u, v) => [0.426 * u, 0.397 * along(110 * v)]
  )
  const cap = add(origin, [x(2.15), y(2.15), 0.085 + 0.363 * 2.15])
  for (let i = 0; i < 28; i++) b.tri(arm(i / 28, 2.15), arm((i + 1) / 28, 2.15), cap, leather)
  // An inset perforated panel and a piping line run along the outside
  // of the forearm. Keep the flexible pleats at the elbow exposed.
  const inset = (u: number, v: number, lift: number) => {
    const k = 2 * u - 1
    return arm(0.085 + 0.128 * k * (1 - 0.266 * (2 * v - 1) ** 4), 0.265 + 0.568 * v + 0.033 * k * k, lift)
  }
  b.grid(12, 24, (u, v) => inset(u, v, 0.0025), [0x172c56, panelWrap + 24], [0, 0, 0.112, 0.21])
  for (const edge of [0, 1]) {
    b.grid(1, 24, (u, v) => inset(edge, v, 0.0025 * u), [0x0f1116, 29])
    b.grid(12, 1, (u, v) => inset(u, edge, 0.0025 * v), [0x0f1116, 29])
  }
  b.grid(1, 24, (u, v) => inset(0.027 + 0.045 * u, v, 0.003), [0x2b64d9, 15])
  for (const side of [-1, 1]) {
    const thread = (u: number, row: number, h: number) => arm(side * (3 / 28 + 0.009 * u), along(row), h)
    b.grid(2, 103, (u, v) => thread(u, 6 + 103 * v, 0.00035 + 0.00054 * Math.sin(u * Math.PI)), [0x101217, 29])
    for (let i = 6; i < 107; i++) {
      b.grid(
        1,
        1,
        (u, v) => {
          const edge = 0.36 + 0.28 * u
          const a = thread(edge, i, 0.0012),
            d = thread(edge, i + 1, 0.0012)
          return add(a, mul(sub(d, a), 0.12 + 0.56 * v))
        },
        [0x68686f, 15]
      )
    }
  }
}

// The grip runs back towards the rider as it runs outboard. Wrap the
// remaining fingers around that axis. The thumb returns on the other side.
export function glove(b: Batch, inside: boolean, origin: V, parked = false) {
  const p = (x: number, y: number, z: number) => add(origin, [x, y, z])
  // Outside the cockpit, the whole suit shares the rider visibility flag.
  const leather: Surface = [0x21242c, inside ? 15 : 24]
  const vented: Surface = [0x24262d, inside ? panelWrap + 24 : 24]
  const blue: Surface = [0x2b64d9, inside ? panelWrap + 24 : 24, 1.18]
  const silver: Surface = [0xa7a6a4, inside ? panelWrap + 1 : 24]
  const welt: Surface = [0x101217, inside ? 29 : 24]
  const piping: Surface = [0xaeb1b6, inside ? 15 : 24]
  coverLever(b, inside, origin)
  for (let i = 2; i < 4; i++) {
    const x = 0.248 + 0.0252 * i
    const z = -0.006 + 0.288 * (x - 0.205)
    const y = 0.069 - 0.065 * (x - 0.205)
    const finger = (u: number, t: number, offset = 0) => {
      const a = 0.826 - (4.59 - 0.092 * i) * t
      const r = (0.0133 - 0.0015 * t) * (1 - 0.74 * smooth(0.91, 1, t)) + offset
      const dx = r * Math.sin(TAU * u)
      const reach = 0.033 + r * Math.cos(TAU * u)
      return p(x + dx, y + reach * Math.cos(a), z + reach * Math.sin(a) + 0.288 * dx)
    }
    b.grid(10, 12, (u, v) => finger(u, v), leather)
    for (const t of [0.28, 0.535]) b.grid(8, 1, (u, v) => finger(u, t + v * 0.016, 0.0006), welt)
    const guard = (u: number, v: number) => {
      const h = Math.sin(u * Math.PI) * Math.sin(v * Math.PI)
      return finger(0.412 * (u - 0.5), 0.035 + 0.216 * v, 0.0007 + 0.0035 * h)
    }
    b.grid(6, 5, guard, i === 3 ? leather : blue, [0, 0, 0.04, 0.046])
  }
  sleeve(b, p(0.226, 0.049, 0.024), p(0.265, 0.062, 0.109), 0.017, 0.027, leather, 0.89, 12)
  sleeve(b, p(0.261, 0.032, -0.004), p(0.225, 0.049, 0.049), 0.014, 0.017, leather, 0.89, 10)

  // The palm, cobalt insert, knuckle shell and its compressible backing
  // share one skin. This lets all layers follow the same wrist flexion.
  const hand = (a: number, t: number, lift = 0) => {
    const s = Math.sin(a),
      c = Math.cos(a)
    const wrist = smooth(0.31, 0.938, t)
    const root = smooth(0, 0.218, t)
    const taper = smooth(0.63, 0.92, t)
    const width = 0.045 + 0.013 * root - 0.011 * wrist - 0.012 * taper
    const thickness = 0.029 + 0.016 * root - 0.007 * wrist - 0.012 * taper
    const dx = s * (width * (1 + 0.262 * c * c) + lift)
    return p(
      0.284 + 0.009 * wrist + dx,
      0.073 +
        0.004 * root +
        0.005 * Math.sin(Math.PI * root) -
        0.017 * wrist +
        c * (thickness * (1 + 0.22 * s * s) + lift),
      -0.004 + 0.184 * t + (0.28 - 0.21 * wrist) * dx
    )
  }
  b.grid(28, 16, (u, v) => hand(TAU * u, v), vented, [0, 0, TAU * 0.048, 0.184])
  const panel = (u: number, v: number, lift: number) => {
    const a = (2 * u - 1) * (1.21 - 0.218 * v)
    const pleat = 0.0013 * Math.sin(15 * a + 2.6 * v) * smooth(0.43, 0.78, v) * smooth(1, 0.94, v)
    return hand(
      a,
      0.046 + 0.572 * v - 0.092 * a * a * v - 0.014 * Math.sin(a * 2) + 0.014 * v * Math.cos(5 * a),
      lift + pleat
    )
  }
  b.grid(20, 12, (u, v) => panel(u, v, 0.0026), blue, [0, 0, 0.213, 0.163])
  for (const end of [0, 1]) {
    b.grid(20, 1, (u, v) => panel(u, end, -0.001 + 0.0042 * v), welt)
    b.grid(1, 12, (u, v) => panel(end, v, -0.001 + 0.0042 * u), welt)
    b.grid(20, 2, (u, v) => panel(u, end + 0.026 * (v - 0.5), 0.0032), welt)
    b.grid(2, 12, (u, v) => panel(end + 0.019 * (u - 0.5), v, 0.0032), welt)
    if (!inside) continue
    for (let j = 0; j < 16; j++) {
      b.grid(1, 1, (u, v) => panel((j + 0.55 * u) / 16, end + (1 - 2 * end) * (0.023 + 0.006 * v), 0.0035), piping)
      b.grid(1, 1, (u, v) => panel(end + (1 - 2 * end) * (0.019 + 0.005 * u), (j + 0.56 * v) / 16, 0.0035), piping)
    }
  }
  // Rounded guards sit against the base of the index and little fingers.
  for (const side of [-1, 1]) {
    const patch = (u: number, v: number, k: number, h: number) => {
      const x = 2 * u - 1,
        y = 2 * v - 1
      return hand(
        side * (0.747 + 0.217 * x * k * (1 - 0.274 * y ** 2)),
        0.33 + 0.143 * y * k * (1 - 0.308 * x ** 2),
        h + 0.005 * (1 - x * x) * (1 - y * y)
      )
    }
    for (const end of [0, 1]) {
      b.grid(8, 1, (u, v) => patch(u, end, 1.13 - 0.13 * v, 0.002 + 0.004 * v), welt)
      b.grid(1, 8, (u, v) => patch(end, v, 1.13 - 0.13 * u, 0.002 + 0.004 * u), welt)
    }
    b.grid(8, 8, (u, v) => patch(u, v, 1, 0.006), leather)
  }
  const plate = (u: number, v: number, scale: number, lift: number) => {
    const x = 2 * u - 1,
      y = 2 * v - 1
    const a = scale * (0.413 + 0.028 * y) * x * (1 - 0.18 * y ** 4)
    const depth = 0.375 + 0.121 * scale * y * (1 - 0.18 * x ** 4) + 0.022 * x * x
    return hand(a, depth, lift + 0.0038 * (1 - x * x) + 0.0025 * (1 - y * y))
  }
  const steps = 16
  const shell = (s: number, h: number, to: number, height: number, material: Surface) => {
    for (const end of [0, 1]) {
      b.grid(steps, 1, (u, v) => plate(u, end, mix(s, to, v), mix(h, height, v)), material, [0, h, 0.062, height])
      b.grid(1, steps, (u, v) => plate(end, v, mix(s, to, u), mix(h, height, u)), material, [h, 0, height, 0.052])
    }
  }
  shell(1.17, 0.001, 1.09, 0.007, welt)
  shell(1.09, 0.007, 1, 0.0076, leather)
  shell(1, 0.0076, 0.974, 0.009, silver)
  shell(0.974, 0.009, 0.92, 0.011, silver)
  b.grid(steps, steps, (u, v) => plate(u, v, 0.92, 0.011), silver, [0, 0, 0.062, 0.052])

  // Roll the edge of the gauntlet into the jacket. A woven reflector
  // wraps the wrist continuously, clear of the padded knuckle guard.
  const cuff = (u: number, t: number, lift = 0) => {
    const a = TAU * u,
      s = Math.sin(a),
      c = Math.cos(a)
    const r = 0.044 + 0.035 * t + 0.007 * smooth(0, 0.12, t) + lift
    const crease = (0.0022 * Math.sin(72 * t + 2 * s) + 0.0014 * Math.sin(44 * t - 4 * s)) * smooth(0.14, 0.21, t)
    return p(
      0.282 + 0.031 * t + s * (r + crease),
      0.065 - 0.071 * t + c * (0.917 * r + crease),
      0.085 + 0.363 * t - 0.008 * s + 0.011 * c
    )
  }
  if (parked) jacket(b, origin, cuff)
  else {
    b.grid(28, 36, (u, v) => cuff(u, v), [0x20232b, inside ? panelWrap + 15 : 24], [0, 0, 0.39, 0.363])
    for (const side of [-1, 1]) {
      b.grid(1, 21, (u, v) => cuff(side * (0.112 + 0.009 * u), (5.5 + 21 * v) / 36, 0.00045), welt)
      for (let i = 0; i < 16; i++) {
        b.grid(1, 1, (u, v) => cuff(side * (0.114 + 0.002 * u), 0.162 + 0.013 * (i + v * 0.57), 0.0018), [
          0x57585f,
          inside ? 15 : 24,
        ])
      }
    }
  }
  for (const t of [0.075, 0.143]) {
    b.grid(24, 2, (u, v) => cuff(u, t + v * 0.011, 0.0015 + 0.001 * Math.sin(Math.PI * v)), welt)
    if (inside) {
      for (let i = 0; i < 24; i++) {
        b.grid(1, 1, (u, v) => cuff((i + u * 0.43) / 42 - 0.268, t + 0.004 + 0.0022 * v, 0.0028), piping)
      }
    }
  }
  b.grid(
    28,
    4,
    (u, v) => cuff(u, 0.095 + 0.038 * v, 0.002),
    [0xbbb9b6, inside ? panelWrap + 15 : 24],
    [0, 0, 0.318, 0.014]
  )
}
