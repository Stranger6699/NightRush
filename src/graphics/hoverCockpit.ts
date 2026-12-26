import { smooth, TAU } from '../game/math'
import { cabinMounts, instrumentScale } from './carProfile'
import { curve } from './carShell'
import { hoverScreen } from './hoverBike'
import { bikeMirrors, displays, handlebars, instrumentRack } from './hoverControls'
import { fairing } from './hoverForm'
import { graphite, recess, rim, seal, socket, spindle } from './hoverHardware'
import { carbon, face, finish, light, navigationFrame, panelWrap, rearMirror, windowFrame } from './interior'
import { sub, type Batch, type Surface, type V } from './mesh'

// Each display has its own die-cast shell, raised retaining lip and recessed
// lens. The outboard lenses face slightly inwards, towards the rider.
function housing(b: Batch, display: typeof displays.speed) {
  const { x, y, z, w, h } = display
  const aux = display === displays.camera
  const tilt = Math.sign(x) * 0.055
  const at = (u: number, v: number, d: number): V => [x + u, y + v, z + d + u * tilt - v * Math.abs(tilt)]
  const margin = aux ? 0.0095 : 0.012
  const shell = rim(b, at, w + margin * 2, h + margin * 2, margin + 0.0035, 32)
  const alloy: Surface = [0x252832, 1]
  const thick = aux ? 0.027 : 0.04
  shell.lid(0.009, -thick, carbon)
  shell.band(0.009, -thick, 0.002, -thick + 0.007, carbon)
  shell.band(0.002, -thick + 0.007, 0.001, -0.011, carbon)
  shell.band(0.001, -0.011, 0.001, -0.008, recess)
  shell.band(0.001, -0.008, 0, -0.007, graphite)
  shell.band(0, -0.007, 0, 0.001, alloy)
  shell.band(0, 0.001, 0.0016, 0.0032, graphite)
  shell.band(0.0016, 0.0032, 0.0024, 0.0034, alloy)
  shell.band(0.0024, 0.0034, margin - 0.0018, 0.0034, [0x13161c, 0])
  shell.band(margin - 0.0018, 0.0034, margin - 0.001, 0.0026, alloy)
  shell.band(margin - 0.001, 0.0026, margin, -0.001, seal)
  if (!aux) {
    for (const i of [-1, 1])
      for (const j of [-1, 1])
        socket(b, at(i * (w * 0.5 + 0.004), j * (h * 0.5 + 0.004), 0.0034), [-tilt, Math.abs(tilt), 1], 0.0044)
  }
  return at
}

function instruments(b: Batch) {
  instrumentRack(b, true)
  const scale = instrumentScale(8)
  const { speed, camera, route, track } = displays
  const { y, z } = speed
  const pink = 0xff54c4,
    aqua = 0x32ebff
  housing(b, speed)
  face(b, 0, y, z, speed.w, speed.h, [0x090c13, finish.cluster])
  const digit = (id: number, x: number, h: number, w: number, col: number) =>
    face(b, x, h, z + 0.0008, w * 0.76, w * 1.342, [col, id, 1.16], [0.12, 0.11, 0.88, 0.89])
  const label = (i: number, x: number, h: number, w: number, col: number) =>
    face(b, x, h, z + 0.0008, w, 0.0135, [col, 4], [i * 0.25, 0.544, (i + 1) * 0.25, 0.706])
  for (let i = 0; i < 3; i++) {
    digit(5 + i, (i - 1) * 0.032 * scale, y, 0.034, 0xeff7ff)
    digit(9 + i, 0.0732 + (i - 1) * 0.017 * scale, y + 0.007, 0.0175, aqua)
  }
  digit(8, -0.08, y + 0.005, 0.026, pink)
  face(b, 0.101, y + 0.004, z + 0.0008, 0.011, 0.017, [aqua, 12], [0.843, 0.544, 0.907, 0.706])
  label(0, -0.08, y - 0.022, 0.04, 0xe3ecfa)
  label(1, 0, y - 0.032, 0.05, 0xe3ecfa)
  label(2, 0.08, y - 0.025, 0.047, aqua)
  for (let i = 0; i < 24; i++) {
    const t = (i + 0.5) / 24
    face(
      b,
      (i - 11.5) * 0.0085,
      y + 0.036,
      z + 0.0008,
      0.0067,
      0.008,
      [t > 0.8 ? 0xff3556 : pink, 13, 1.14],
      [t, 0, t, 1]
    )
  }
  for (let i = 0; i < 10; i++) {
    const t = (i + 0.5) / 10
    face(b, 0.079 + (i - 4.5) * 0.0053, y - 0.01, z + 0.0008, 0.0049, 0.0035, [aqua, 14, 1.15], [t, 0, t, 1])
  }
  for (const display of [route, track]) {
    const { x, w, h } = display
    const left = x < 0 ? 0 : 0.5
    const at = housing(b, display)
    b.grid(
      1,
      1,
      (u, v) => at(w * (u - 0.5), h * (v - 0.5), 0),
      [aqua, navigationFrame + 20],
      [left, 0, left + 0.5, 1]
    )
  }
  housing(b, camera)
  face(b, camera.x, camera.y, camera.z, camera.w, camera.h, [0xffffff, rearMirror + 26])
  for (const d of [-1, 1]) {
    const offset = d * 0.051
    face(b, offset, y - 0.004, z + 0.0008, 0.001, 0.055, light(0x354256))
    for (let i = 0; i < 3; i++)
      face(b, offset, y + 0.012 - 0.013 * i, z + 0.0011, 0.0013, 0.004, light(i === 0 ? pink : aqua, 0.58))
  }
}

function screenTrim(b: Batch) {
  const { eye } = cabinMounts[8]
  const edge = (u: number, v: number, t: number): V => {
    const p = sub(hoverScreen(u, v), eye)
    p[2] += t
    return p
  }
  // A rolled clear edge catches a narrow pale line of sky. It follows the
  // same arched perimeter used by the rain mask and the exterior glazing.
  b.grid(
    10,
    40,
    (u, v) => {
      const p = edge(1, v, 0.002 * Math.sin(u * TAU))
      p[1] += 0.0022 * Math.cos(u * TAU)
      return p
    },
    [0x89a9bb, windowFrame + finish.glass]
  )
  b.grid(1, 40, (u, v) => edge(0.993 + 0.004 * u, v, 0.0023), [0xc4e5f1, windowFrame + 3, 0.75])
  for (const side of [0, 1]) {
    const d = 1 - 2 * side
    b.grid(16, 2, (u, v) => edge(u, side + d * v * 0.013, 0.002), [0x222838, windowFrame + 2])
    b.grid(16, 2, (u, v) => edge(u, side + d * (0.001 + 0.004 * v), 0.003), [0x85b1c1, windowFrame + 1])
    for (let j = 0; j < 3; j++) socket(b, edge(0.516 + 0.116 * j, side + d * 0.008, 0.004), [0, 0, 1], 0.0052)
  }
}

function raceTank(b: Batch) {
  // Only the forward nacelle is part of the shared bonnet mesh. Continue
  // the tank behind the steering head as far as the rider can see.
  const tank = fairing(
    b,
    [0xffffff, 25],
    [
      [-0.536, 0, -0.608, 0.144, 0.083],
      [-0.315, 0, -0.564, 0.225, 0.115],
      [-0.076, 0, -0.574, 0.24, 0.129],
    ],
    0.34,
    20
  )
  b.grid(10, 6, (u, v) => tank(-0.473 + 0.377 * u, (v - 0.5) * 0.49, 0.003), carbon)
  // At the rider's end the carbon strip carries the saddle latch.
  const lock = spindle(b, tank(-0.327, 0, 0.003), [0, 1, 0], 24)
  const brass: Surface = [0xb79b7d, 1]
  lock.band(0.0205, -0.002, 0.0205, 0.001, seal)
  lock.band(0.0205, 0.001, 0.018, 0.0025, brass)
  lock.band(0.018, 0.0025, 0.0168, 0.0016, recess)
  lock.band(0.0168, 0.0016, 0.016, 0.0025, brass)
  lock.lid(0.016, 0.0025, brass)
  b.box(...lock.center(0.0025), 0.0047, 0.0006, 0.017, recess)
}

function spine(b: Batch, parked: boolean) {
  // The parked exterior supplies its own tank, filler and carbon strip.
  if (!parked) raceTank(b)
  const twill: Surface = [0x282d3b, panelWrap + 2]
  const hood = fairing(
    b,
    parked ? seal : carbon,
    [
      [-0.553, 0, -0.477, 0.059, 0.044],
      [-0.492, 0, -0.471, 0.073, 0.066],
      [-0.399, 0, -0.465, 0.092, 0.063],
      [-0.338, 0, -0.51, 0.081, 0.038],
    ],
    0.32,
    24
  )
  // The fibres turn over the curved headstock. Use distance around the
  // mould for their UVs so the weave follows the steep rear return.
  if (parked)
    b.grid(20, 28, (u, v) => hood(-0.55 + 0.21 * v, (2 * u - 1) * 0.811, 0.002), twill, [0, 0, 0.178, 0.244])
  for (const d of [-1, 1]) {
    const lift = parked ? 0.003 : 0.001
    b.grid(10, 1, (u, v) => hood(-0.548 + 0.192 * u, d * (0.79 + 0.04 * v), lift), recess)
    socket(b, hood(-0.46, d * 0.47, lift), [d * 0.42, 1, 0.22], 0.005)
  }
}

// In the garage the camera can follow the whole pad from the tank to
// the tail. Use the body mould's longitudinal stations in world metres.
function touringSaddle(b: Batch) {
  const { eye } = cabinMounts[8]
  const width = curve(
    [-0.034, 0.121, 0.1],
    [0.205, 0.15, 0.123],
    [0.397, 0.174, 0.11],
    [0.531, 0.183, 0],
    [0.638, 0.151, -0.32]
  )
  const base = curve(
    [-0.034, 0.824, -0.05],
    [0.205, 0.815, -0.02],
    [0.37, 0.814, 0],
    [0.531, 0.846, 0.42],
    [0.638, 0.901, 0.51]
  )
  const height = curve(
    [-0.034, 0.054, 0.024],
    [0.205, 0.06, 0.026],
    [0.397, 0.071, 0.08],
    [0.531, 0.083, 0.07],
    [0.638, 0.058, -0.26]
  )
  const hide: Surface = [0x37353a, panelWrap + 15]
  const pad = (a: number, t: number, lift = 0): V => {
    const s = Math.sin(a),
      c = Math.cos(a),
      q = Math.acos(c)
    const z = 0.049 + t * 0.048 + 0.024 * Math.min(q, 1.18) ** 2
    const ribs = t > 0 && t < 10 ? Math.sin(Math.PI * t) ** 2 : 0
    const roll = smooth(0.72, 1.1, q) * smooth(1.57, 1.12, q) * smooth(0.025, 0.091, z) * smooth(0.612, 0.545, z)
    const h = lift + 0.009 * ribs * smooth(0.85, 0.6, q) + 0.009 * roll
    return sub(
      [s * (width(z) * (1 + 0.414 * c * c) + h), base(z) + c * (height(z) * (1 + 0.414 * s * s) + h), z],
      eye
    )
  }
  b.grid(28, 112, (u, v) => pad((2 * u - 1) * 1.18, -2 + 14 * v), hide, [0, 0, 0.435, 0.672])
  b.grid(12, 112, (u, v) => pad(1.18 + (TAU - 2.36) * u, -2 + 14 * v), hide, [0, 0, 0.59, 0.672])
  for (const t of [-2, 12]) {
    const z = 0.049 + t * 0.048
    const center = sub([0, base(z), z], eye)
    const edge = (i: number) => pad(i <= 28 ? (i / 14 - 1) * 1.18 : 1.18 + ((TAU - 2.36) * (i - 28)) / 12, t)
    for (let i = 0; i < 40; i++) b.tri(center, edge(i), edge(i + 1), seal)
  }
  // One rounded welt turns continuously around all ten padded ribs.
  const border = (x: number, y: number, q: number, h: number) =>
    pad(x * (0.804 + 0.076 * q) * (1 - 0.14 * y ** 14), 5.02 + y * (5.1 + 0.177 * q) * (1 - 0.076 * x ** 10), h)
  for (const side of [-1, 1]) {
    for (const end of [false, true]) {
      const edge = (u: number, v: number, h: number) =>
        end ? border(2 * v - 1, side, u, h) : border(side, 2 * v - 1, u, h)
      const count = end ? 30 : 62
      b.grid(4, count, (u, v) => edge(u, v, 0.0004 + 0.0021 * Math.sin(Math.PI * u)), seal)
      for (let i = 0; i < count; i++)
        b.grid(1, 1, (u, v) => edge(0.43 + 0.128 * u, (i + 0.54 * v) / count, 0.003), [0xafa49b, 15])
    }
  }
}

function saddle(b: Batch) {
  // The saddle already belongs to the exterior body in shoulder view.
  // Wrap its raised rear pad in the same transversely quilted leather.
  const { eye } = cabinMounts[8]
  const pad = (u: number, v: number, h = 0): V => {
    const t = 2 * u - 1
    const rib = Math.sin(Math.PI * 3 * v) ** 2 * smooth(0.88, 0.686, Math.abs(t))
    const lift = h + 0.008 * rib
    return sub(
      [0.146 * t, 0.896 + 0.047 * v - 0.022 * t * t + lift, 0.454 + 0.113 * v + 0.014 * t * t - 0.6 * lift],
      eye
    )
  }
  b.grid(24, 24, (u, v) => pad(u, v), [0x3e3b3f, 15])
  for (const edge of [0, 1]) b.grid(1, 24, (u, v) => pad(edge, v, -0.025 * u), [0x282631, 15])
  for (const t of [0.066, 0.914]) {
    b.grid(3, 14, (u, v) => pad(t + 0.02 * u, v, 0.001 + 0.0011 * Math.sin(Math.PI * u)), [0x15161c, 15])
    for (let i = 0; i < 15; i++)
      b.grid(1, 1, (u, v) => pad(t + 0.008 + 0.004 * u, (i + 0.53 * v) / 15, 0.0025), [0xb4a797, 15])
  }
}

export function hoverCockpit(cabin: Batch, backSeat: Batch, rim: Batch, parked = false) {
  screenTrim(cabin)
  instruments(cabin)
  bikeMirrors(cabin, true)
  spine(cabin, parked)
  const hardware = handlebars(rim, true, parked)
  if (parked) touringSaddle(backSeat)
  else saddle(backSeat)
  return hardware
}
