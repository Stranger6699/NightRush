import { mix, TAU } from '../game/math'
import { Batch, type V } from './mesh'
import {
  accent,
  bezel,
  black,
  carbon,
  consoleFrame,
  face,
  hide,
  leftMirror,
  light,
  navigationFrame,
  projected as pt,
  pillars,
  rearMirror,
  steel,
  windowFrame,
  wipers,
} from './interior'
import { wiperMount } from './weather'

// The roof, cowling, side glass and doors are laid out on the reference image
// plane, then projected to their individual depths to retain head parallax.
function line(b: Batch, a: V, c: V, width: number, color: number, kind = 0, group = windowFrame) {
  const x = c[0] - a[0],
    y = c[1] - a[1],
    k = (width * 0.5) / Math.hypot((x * 16) / 9, y)
  const l = (p: V, d: number) => pt(p[0] - (y * k * d * 9) / 16, p[1] + (x * k * d * 16) / 9, p[2])
  b.quad(l(a, -1), l(c, -1), l(c, 1), l(a, 1), [color, group + kind])
}

function glass(b: Batch, left: boolean) {
  const x = left ? 0.106 : 0.792,
    y = left ? 0.46 : 0.135,
    d = left ? 1.04 : 0.573
  const w = left ? 0.145 : 0.204,
    h = left ? 0.13 : 0.106
  const group = left ? leftMirror : rearMirror
  // Slightly tapered convex door mirror and a flatter interior mirror.
  const layer = (pad: number, depth: number, color: number, kind: number) => {
    const W = w + pad * 1.125,
      H = h + pad * 2
    b.grid(
      6,
      24,
      (u, v) => {
        const r = (left ? 0.3 : 0.17) * H
        const t = Math.max(0, Math.abs((v - 0.5) * H) - H * 0.5 + r)
        const dx = (u - 0.5) * (W - 1.125 * (r - Math.sqrt(Math.max(0, r * r - t * t))))
        const shape = left ? 0.011 * (0.5 - v) + 0.005 * Math.cos(v * Math.PI) : 0.003 * (v - 0.5)
        const dy = H * (0.5 - v) * (1 + (left ? 0.095 : 0.025) * (u - 0.5))
        return pt(
          x + dx + shape,
          y + dy - (left ? 0.009 : 0.004) * (u - 0.5),
          d + depth + (0.5 - u) * (left ? 0.165 : 0.068)
        )
      },
      [color, kind + group]
    )
  }
  layer(0.017, 0.018, 0x171925, 0)
  layer(0.011, 0.012, 0x5a697e, 1)
  layer(0.008, 0.006, 0x0e1016, 0)
  layer(0, 0, 0xffffff, left ? 18 : 19)
}

function surround(b: Batch, model: number) {
  // Curved roof lining and the upper frit band.
  const lip = (u: number) => 0.014 + Math.pow(Math.abs(u - 0.59), 2) * 0.23 + (model === 1 ? 0.012 : 0)
  b.grid(34, 1, (u, v) => pt(1.18 * u - 0.08, mix(-0.16, lip(u), v), 0.38 + 0.074 * v), [black, pillars])
  b.grid(34, 1, (u, v) => pt(1.18 * u - 0.08, lip(u) + v * 0.006, 0.449), [0x485367, pillars])
  for (const left of [true, false]) {
    // The driver sits near the left door. The far pillar nearly leaves view.
    const pillar = (u: number, v: number, bias = 0): V => {
      const top = left ? mix(-0.097, 0.184, u) : mix(1.05, 1.198, u)
      const foot = left ? mix(0.217, 0.294, u) : mix(0.944, 1.04, u)
      const xx = mix(top, foot, v) + (left ? 0.045 * Math.sin(Math.PI * v) * (1 - u) ** 2 : 0)
      const yy = mix(-0.078, 0.549, v) + 0.013 * Math.sin(Math.PI * v)
      const dd = mix(0.419, 0.905, v) - 0.039 * Math.sin(Math.PI * u) + bias
      return pt(xx, yy, dd)
    }
    const band = (a: number, c: number, color: number, offset: number) => {
      b.grid(8, 14, (u, v) => pillar(mix(a, c, u), v, offset), [color, pillars])
    }
    band(0, 1, 0x282936, 0)
    band(0, 0.13, black, -0.004)
    band(0.136, 0.161, 0x646b80, -0.004)
    band(0.827, 0.91, 0x444654, -0.004)
    band(0.91, 1.013, black, -0.006)
    if (left)
      for (let i = 15; i < 109; i++) {
        const v = i / 110
        b.quad(pillar(1.021, v), pillar(1.037, v), pillar(1.037, v + 0.0046), pillar(1.021, v + 0.0046), [
          black,
          pillars,
        ])
      }
  }
  // Mirror stalks, sail panel, stem and mirror housings stay behind the glass.
  b.quad(pt(0.138, 0.424, 1.16), pt(0.27, 0.445, 0.89), pt(0.278, 0.57, 0.82), pt(0.142, 0.483, 1.16), [
    black,
    pillars,
  ])
  line(b, [0.126, 0.452, 1.114], [0.244, 0.476, 0.945], 0.018, 0x51586a, 1, pillars)
  line(b, [0.782, -0.04, 0.68], [0.791, 0.129, 0.669], 0.057, black, 0, rearMirror)
  line(b, [0.774, -0.04, 0.664], [0.785, 0.116, 0.654], 0.006, 0x464958, 1, rearMirror)
  glass(b, true)
  glass(b, false)
  // Small tweeter at the foot of the A pillar.
  const [sx, sy, sz] = pt(0.247, 0.527, 0.764)
  b.tube([sx, sy, sz - 0.026], [sx, sy, sz], 0.027, [black, windowFrame], 28, 0.022)
  b.ring([sx, sy, sz + 0.001], 0.022, 0.019, [0x747b8b, windowFrame + 1], 28)
  for (let i = -3; i <= 3; i++) {
    const h = 0.0049 * i,
      span = 2 * Math.sqrt(0.017 ** 2 - h * h)
    b.box(sx, sy + h, sz + 0.001, span, 0.0012, 0.001, [0x454c62, windowFrame])
  }
  // Both blades, their sprung arms and the small metal joints stay in
  // the dashboard batch. The shader rotates each assembly about its hinge.
  for (const i of [0, 1] as const) {
    const x = wiperMount[i],
      group = wipers + 32 * i
    line(b, [x + 0.041, 0.537, 1.202], [x + 0.248, 0.516, 1.199], 0.0055, black, 0, group)
    line(b, [x + 0.054, 0.534, 1.198], [x + 0.235, 0.516, 1.195], 0.0014, 0x515863, 1, group)
    line(b, [x, wiperMount[2], 1.194], [x + 0.11, 0.532, 1.191], 0.007, 0x181d29, 0, group)
    line(b, [x + 0.107, 0.531, 1.19], [x + 0.154, 0.525, 1.187], 0.0042, 0x181d29, 0, group)
    line(b, [x + 0.139, 0.527, 1.184], [x + 0.155, 0.525, 1.184], 0.009, 0x252835, 0, group)
  }
}

function panels(b: Batch, model: number) {
  const color = accent[model]
  const edge = (x: number) => 0.54 + 0.011 * Math.sin(x * 9) - 0.008 * Math.sin(x * 20)
  // Roll the cowl into the door beneath the tweeter. The leather return
  // follows the same edge as the top surface even on a wide windshield.
  const cowl = (u: number, v: number, bias = 0, front = 0): V => {
    const x = 0.26 + u * 0.922 - 0.05 * (1 - u) ** 20 * Math.sin((v * Math.PI) / 2)
    const y = mix(edge(x), 0.659 + 0.034 * Math.cos(x * 7), v)
    const depth = mix(1.133 - 0.157 * v, 0.893 - 0.082 * v, (1 - u) ** 22)
    return pt(x, y + front * 0.123, mix(depth, 0.916, front) + bias)
  }
  b.grid(60, 10, cowl, [0x393d4e, windowFrame])
  b.grid(60, 1, (u, v) => cowl(u, v * 0.063, -0.009), [black, windowFrame])
  b.grid(6, 10, (u, v) => cowl(0.014 * u, v, -0.008 - 0.004 * Math.sin(u * Math.PI)), [0x222635, windowFrame])
  b.grid(1, 10, (u, v) => cowl(0.012 + 0.003 * u, v, -0.012), [0x566070, windowFrame + 1])
  b.quad(pt(0.226, 0.55, 1.24), pt(1.21, 0.53, 1.24), pt(1.21, 1.27, 0.987), pt(0.179, 1.27, 0.882), [
    0x10111b,
    windowFrame,
  ])
  // Share the boundary vertices with the front trim to avoid intersections
  // as the driver leans through a corner.
  b.grid(60, 2, (u, v) => cowl(u, 1, 0, v), [model === 1 ? 0x3e2830 : 0x282a38, windowFrame + 2])
  b.grid(60, 1, (u, v) => cowl(u, 1, -0.004, v * 0.044), [black, windowFrame])
  for (const x of [0.308, 0.88])
    for (let j = 0; j < 11; j++) {
      const u = x + j * 0.006
      line(b, [u, 0.573, 0.906], [u + 0.003, 0.591, 0.857], 0.005, black)
    }
  line(b, [0.227, 0.716, 0.855], [1.15, 0.761, 0.851], 0.022, 0x798499, 1)
  line(b, [0.227, 0.709, 0.846], [1.15, 0.754, 0.844], 0.005, color, 3)
  // Left door upper rail, recessed release lever, armrest and speaker.
  const deck = (a: number, v: number, z = 0): V =>
    pt(
      mix(-0.14, 0.278, a) - 0.063 * a ** 6 * Math.min(1, v * 6),
      mix(0.797, 0.521, a) + v,
      mix(0.452, 1.013, a) + z
    )
  b.grid(16, 2, (u, v) => deck(u, v * 0.79, 0.018), [0x161821, windowFrame])
  b.grid(8, 12, (u, v) => deck(u, v * 0.119, -0.064 * Math.sin(v * 2.14)), [0x343744, windowFrame])
  b.grid(4, 1, (u, v) => deck(u, 0.009 + v * 0.014, -0.025), [black, windowFrame])
  b.grid(4, 1, (u, v) => deck(u, 0.087 + v * 0.007, -0.069), [0x73798c, windowFrame + 1])
  b.grid(4, 1, (u, v) => deck(u, 0.097 + v * 0.004, -0.069), [color, windowFrame + 3])
  b.grid(7, 2, (u, v) => deck(0.476 + u * 0.395 + 0.036 * v, 0.129 + v * 0.086, -0.037), [0x070912, windowFrame])
  b.grid(
    10,
    5,
    (u, v) => deck(0.54 + u * 0.296 + 0.024 * v, 0.144 + v * 0.028, -0.061 - 0.008 * Math.sin(Math.PI * v)),
    [0x8991a2, windowFrame + 1]
  )
  b.grid(8, 1, (u, v) => deck(0.579 + 0.216 * u, 0.167 + 0.005 * v, -0.074), [0x292c3a, windowFrame])
  b.grid(5, 2, (u, v) => deck(0.49 + 0.04 * u, 0.139 + 0.036 * v, -0.057), [0x4f535e, windowFrame + 1])
  b.grid(5, 2, (u, v) => deck(0.495 + 0.03 * u, 0.146 + 0.006 * v, -0.062), [0xff4635, windowFrame + 3, 0.8])
  // Contrast stitching above the door switch bank.
  for (let i = 0; i < 49; i++) {
    const t = 0.343 + i * 0.012
    b.grid(1, 1, (u, v) => deck(t + u * 0.007, 0.286 - 0.059 * t + 0.0019 * v, -0.031), [color, windowFrame + 15])
  }
  b.grid(12, 7, (u, v) => deck(u, 0.314 - 0.059 * u + v * 0.109, -0.127 - 0.025 * Math.sin(Math.PI * v)), [
    0x313440,
    windowFrame,
  ])
  for (let i = 0; i < 4; i++) {
    const a = 0.491 + i * 0.084
    b.grid(2, 1, (u, v) => deck(a + u * 0.066 + v * 0.014, 0.321 - 0.06 * a + v * 0.045, -0.167), [
      black,
      windowFrame,
    ])
    b.grid(
      2,
      4,
      (u, v) =>
        deck(a + 0.004 + u * 0.057 + v * 0.012, 0.325 - 0.06 * a + v * 0.035, -0.17 - 0.009 * Math.sin(v * 2.1)),
      [0x323645, windowFrame]
    )
    b.grid(1, 1, (u, v) => deck(a + 0.021 + u * 0.031, 0.336 - 0.06 * a + v * 0.004, -0.183), [
      0xb9d2df,
      windowFrame + 3,
    ])
  }
  // Passenger-side recess tapers into the door at the edge of the window.
  b.quad(pt(0.813, 0.78, 0.872), pt(1.13, 0.724, 0.799), pt(1.13, 1.21, 0.77), pt(0.824, 1.23, 0.8), [
    black,
    windowFrame,
  ])
  line(b, [0.826, 0.786, 0.815], [1.14, 0.716, 0.752], 0.019, 0x535568, 1)
  line(b, [0.831, 0.817, 0.812], [1.14, 0.778, 0.749], 0.005, color, 3)
  line(b, [0.872, 0.894, 0.798], [1.09, 1.061, 0.739], 0.054, 0x313442)
  line(b, [0.863, 0.873, 0.795], [1.11, 1.059, 0.732], 0.009, 0x969da8, 1)
}

function cluster(b: Batch, model: number) {
  const color = accent[model]
  const z = -0.817,
    y = -0.323
  bezel(b, 0, y, z - 0.012, 0.428, 0.185, 0.037, carbon, 0.15)
  bezel(b, 0, y, z - 0.004, 0.403, 0.165, 0.016, steel, 0.17)
  bezel(b, 0, y, z, 0.389, 0.156, 0.009, light(0x05070c), 0.16)
  for (const d of [-1, 1]) {
    b.beam([d * 0.187, y + 0.06, z + 0.002], [d * 0.157, y - 0.054, z + 0.002], 0.007, 0.007, light(color, 0.76))
    b.beam([d * 0.171, y + 0.06, z + 0.002], [d * 0.141, y - 0.054, z + 0.002], 0.003, 0.003, light(color, 0.63))
  }
  const text = (i: number, x: number, h: number, w: number, col: number) =>
    face(b, x, h, z + 0.004, w, 0.021, [col, 4], [i * 0.25, 0.5, (i + 1) * 0.25, 0.75])
  const digit = (id: number, x: number, h: number, w: number, col: number) =>
    face(b, x, h, z + 0.005, w, w * 1.445, [col, id, 1.25], [0, 0.08, 1, 0.92])
  for (let i = 0; i < 3; i++) digit(5 + i, (i - 1) * 0.032, y + 0.001, 0.039, 0xe5f4ff)
  digit(8, -0.082, y, 0.033, color)
  for (let i = 0; i < 3; i++) digit(9 + i, 0.082 + (i - 1) * 0.017, y + 0.002, 0.022, 0x89f6ff)
  text(0, -0.082, y - 0.033, 0.055, 0xd4dfed)
  text(1, 0, y - 0.037, 0.064, 0xd4dfed)
  text(2, 0.088, y - 0.033, 0.054, 0x61eaff)
  face(b, 0.112, y, z + 0.005, 0.017, 0.029, [0x89f6ff, 12], [0.835, 0.5, 0.915, 0.75])
  for (let i = 0; i < 27; i++) {
    const x = i - 13,
      t = (i + 0.5) / 27
    const arc = model === 2 ? 0.000124 * x * x : model === 1 ? Math.abs(x) * 0.00123 : 0.000087 * x * x
    face(
      b,
      x * 0.00766,
      y + 0.044 - arc,
      z + 0.004,
      0.0061,
      0.009,
      [t > 0.81 ? 0xff3248 : color, 13, 1.33],
      [t, 0, t, 1]
    )
  }
  for (let i = 0; i < 11; i++) {
    const t = (i + 0.5) / 11
    face(b, 0.089 + (i - 5) * 0.0046, y - 0.018, z + 0.004, 0.0037, 0.0048, [0x19deff, 14, 1.4], [t, 0, t, 1])
  }
}

function outlet(b: Batch, x: number, y: number, z: number, w: number, model: number) {
  const g = consoleFrame,
    color = accent[model]
  if (model === 2) {
    const r = w * 0.5
    b.tube([x, y, z - 0.034], [x, y, z], r, [black, g], 32)
    b.ring([x, y, z + 0.001], r, r - 0.005, [0x9499b3, g + 1], 32)
    b.ring([x, y, z + 0.002], r - 0.006, r - 0.008, [color, g + 3, 0.8], 32)
    for (let j = -2; j < 3; j++) {
      const h = r * 0.22 * j
      b.box(x, y + h, z + 0.004, 2 * Math.sqrt((r - 0.01) ** 2 - h * h), 0.0028, 0.004, [0x3f4557, g])
    }
  } else {
    const h = model === 0 ? 0.074 : 0.065
    bezel(b, x, y, z - 0.006, w + 0.016, h + 0.014, 0.014, [0x81889a, g + 1])
    bezel(b, x, y, z, w, h, 0.015, [black, g])
    for (let i = -2; i <= 2; i++)
      b.box(x, y + i * 0.011, z + 0.002, w - 0.015, 0.0035, 0.008, [i === 0 ? 0x697080 : 0x383b49, g])
    b.box(x, y, z + 0.007, 0.029, 0.009, 0.008, [0xa5afbe, g + 1])
    b.box(x, y, z + 0.012, 0.018, 0.002, 0.001, [color, g + 3])
  }
}

function controls(b: Batch, model: number) {
  const color = accent[model],
    g = consoleFrame
  const x = 0.426,
    y = -0.298,
    z = -0.786
  // The navigation panel is slightly canted towards the driver.
  bezel(b, x, y, z - 0.006, 0.39, 0.183, 0.017, [0x626a7b, navigationFrame + 1], 0.18)
  bezel(b, x, y, z, 0.376, 0.177, 0.009, [black, navigationFrame], 0.19)
  b.grid(3, 1, (u, v) => [x + (u - 0.5) * 0.333, y + (v - 0.5) * 0.148, z + 0.002 + u * 0.004], [
    color,
    navigationFrame + 20,
  ])
  b.box(x, y - 0.088, z + 0.007, 0.323, 0.004, 0.007, [color, navigationFrame + 3, 0.79])
  const cx = 0.361
  // Recessed centre stack. Keep its lips behind the steering wheel, including
  // when the driver's eye moves laterally under braking.
  const tunnel = (u: number, v: number, bias = 0): V => [
    0.384 - 0.023 * v + (u - 0.5) * (0.402 + 0.023 * v),
    -0.389 - 0.291 * v,
    -0.73 + 0.042 * v + bias,
  ]
  b.grid(8, 4, tunnel, [0x1c1f29, g])
  for (const side of [0, 1]) {
    const sign = side ? -1 : 1
    b.grid(6, 3, (u, v) => tunnel(side + u * sign * 0.033, v, 0.002 + 0.004 * Math.sin(u * Math.PI)), [
      0x777d93,
      g + 1,
    ])
    b.grid(1, 1, (u, v) => tunnel(side + (0.034 + u * 0.008) * sign, v, 0.005), [color, g + 3, 0.66])
  }
  bezel(b, cx, -0.452, -0.661, 0.369, 0.196, 0.04, [0x2b2d38, g + 2], 0.26)
  const ventW = model === 2 ? 0.087 : 0.126
  for (const d of [-1, 1]) {
    outlet(b, cx + d * 0.084, -0.393, -0.654, ventW, model)
    const k = cx + d * 0.126
    b.tube([k, -0.461, -0.665], [k, -0.461, -0.619], 0.028, [0x252835, g], 24, 0.024)
    b.ring([k, -0.461, -0.618], 0.024, 0.02, [0x9297ae, g + 1], 24)
    b.ring([k, -0.461, -0.617], 0.019, 0.017, [d < 0 ? 0xff462a : 0x54e4ff, g + 3], 24)
    b.box(k, -0.448, -0.615, 0.0028, 0.007, 0.002, [0xeff9ff, g + 3])
    for (let tick = -4; tick <= 4; tick++) {
      const a = (tick * TAU) / 12
      b.beam(
        [k + 0.025 * Math.sin(a), -0.461 + 0.025 * Math.cos(a), -0.617],
        [k + 0.028 * Math.sin(a), -0.461 + 0.028 * Math.cos(a), -0.617],
        0.0013,
        0.0014,
        [0xb2b7c9, g + 1]
      )
    }
  }
  bezel(b, cx, -0.458, -0.633, 0.192, 0.05, 0.008, [black, g])
  for (let i = 0; i < 5; i++) {
    const k = cx + (i - 2) * 0.037
    b.box(k, -0.457, -0.627, 0.032, 0.024, 0.012, [0x353746, g])
    b.box(k, -0.446, -0.619, 0.031, 0.002, 0.002, [0x687484, g + 1])
    const glyph: [number, number] = [i === 0 ? color : 0xbac1dd, g + 3]
    if (i === 0 || i === 2) {
      b.ring(
        [k, -0.457, -0.619],
        0.007,
        0.0054,
        glyph,
        16,
        'z',
        i === 0 ? TAU * 0.345 : 0,
        i === 0 ? TAU * 0.81 : TAU
      )
      b.box(k, -0.454, -0.618, 0.002, 0.008, 0.002, glyph)
    } else if (i === 1 || i === 3) {
      b.box(k, -0.457, -0.619, 0.013, 0.002, 0.002, glyph)
      if (i === 3) b.box(k, -0.457, -0.618, 0.002, 0.013, 0.002, glyph)
    } else {
      for (let j = -1; j <= 1; j++) b.box(k + j * 0.005, -0.457, -0.618, 0.002, 0.012, 0.001, glyph)
    }
  }
  b.tri([cx, -0.379, -0.643], [cx - 0.011, -0.398, -0.643], [cx + 0.011, -0.398, -0.643], [0xff3628, g + 3])
  b.tri([cx, -0.386, -0.642], [cx - 0.005, -0.394, -0.642], [cx + 0.005, -0.394, -0.642], [black, g])
  // The outer vent sits in a padded return joined to the instrument hood.
  // Keep its base and cap on the same projection on narrow tablets.
  bezel(b, -0.272, -0.31, -0.766, 0.26, 0.155, 0.041, [0x252835, g], 0.48)
  bezel(b, -0.305, -0.307, -0.74, 0.16, 0.127, 0.018, [0x141623, g + 2], model === 2 ? 0.84 : 0.35)
  outlet(b, -0.308, -0.303, -0.725, model === 2 ? 0.102 : 0.117, model)
  outlet(b, 0.699, -0.322, -0.747, model === 2 ? 0.098 : 0.142, model)
}

function column(b: Batch, model: number) {
  const color = accent[model]
  // Steering column, shroud and ribbed boot behind the hub.
  bezel(b, 0, -0.463, -0.75, 0.261, 0.169, 0.031, 0x181923)
  b.tube([0, -0.462, -0.758], [0, -0.38, -0.668], 0.079, black, 36, 0.055)
  for (let i = 0; i < 4; i++) {
    const r = 0.056 + i * 0.0055
    b.ring([0, -0.38 - 0.013 * i, -0.666 - 0.015 * i], r, r - 0.005, 0x272a36, 36)
  }
  // Shift paddles remain fixed while the rim turns.
  for (const d of [-1, 1]) {
    const a = d * 0.142
    bezel(b, a, -0.352, -0.701, 0.044, 0.134, 0.017, black)
    bezel(b, a, -0.351, -0.695, 0.038, 0.125, 0.018, steel)
    bezel(b, a, -0.351, -0.692, 0.028, 0.109, 0.006, model === 2 ? 0x31303d : carbon)
    face(b, a, -0.337, -0.69, 0.017, 0.003, light(color))
    if (d > 0) face(b, a, -0.337, -0.69, 0.003, 0.017, light(color))
    face(b, a, -0.305, -0.69, 0.019, 0.003, light(color, 0.82))
    for (let i = 0; i < 5; i++) face(b, a, -0.37 - i * 0.005, -0.69, 0.017, 0.002, steel)
    b.beam([d * 0.043, -0.409, -0.707], [a, -0.364, -0.71], 0.015, 0.022, hide)
  }
}

export function dashboard(b: Batch, model: number) {
  surround(b, model)
  panels(b, model)
  cluster(b, model)
  controls(b, model)
  column(b, model)
}
