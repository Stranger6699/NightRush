import { mix, smooth, TAU } from '../game/math'
import { cabinMounts, helmetRadii } from './carProfile'
import { curve } from './carShell'
import { bikeHub } from './hoverControls'
import { sleeve } from './hoverForm'
import { add, type Batch, type Surface, type V } from './mesh'

// The exterior shader hides the complete racing suit in the garage and
// during a shoulder check. The face shield is its only reflective finish.
const leather: Surface = [0x172133, 24]
const textile: Surface = [0x333951, 24]
const pearl: Surface = [0xe5eeff, 24, 1.23]
const cobalt: Surface = [0x286ae1, 24, 1.51]
const piping: Surface = [0xff4d9d, 24, 1.64]
const shade: Surface = [0x123458, 25]

function helmet(b: Batch) {
  const [x, y, z] = cabinMounts[8].helmet
  const [rx, ry, rz] = helmetRadii
  const dome = (a: number, t: number, lift = 0): V => {
    const r = Math.cos(t),
      h = Math.sin(t)
    const jaw = smooth(-0.03, -0.64, h) * Math.max(0, Math.cos(a)) ** 3
    const spoiler = smooth(0.1, 0.52, h) * Math.max(0, -Math.cos(a)) ** 5
    return [
      x + (rx + lift) * r * Math.sin(a),
      y + ry * h + 0.012 * r * Math.cos(a),
      z - (rz + lift) * r * Math.cos(a) - 0.049 * jaw + 0.024 * r * spoiler,
    ]
  }
  b.grid(32, 16, (u, v) => dome(u * TAU, mix(-1.041, 1.499, v)), pearl)
  for (const t of [-1.041, 1.499])
    for (let i = 0; i < 32; i++)
      b.tri(
        dome((i * TAU) / 32, t),
        dome(((i + 1) * TAU) / 32, t),
        [x, y + ry * Math.sign(t), z],
        t > 0 ? pearl : leather
      )
  const shield = (u: number, v: number, lift: number) => {
    const a = 2 * u - 1
    return dome(1.491 * a, mix(-0.205 + 0.191 * a * a, 0.346 - 0.047 * a * a, v), lift)
  }
  b.grid(24, 6, (u, v) => shield(u, v, 0.009), shade)
  for (const side of [0, 1]) {
    b.grid(24, 2, (u, v) => shield(u, side + (2 * side - 1) * v * 0.144, 0.009 - 0.011 * v), leather)
    b.grid(24, 1, (u, v) => shield(u, side + (2 * side - 1) * v * 0.047, 0.011), cobalt)
  }
  // Paired helmet stripes converge behind the crown. An asymmetric
  // forward rake of the jaw keeps the rider looking down the road.
  b.grid(32, 2, (u, v) => dome(TAU * u, -0.76 + 0.192 * v, 0.003), leather)
  b.grid(32, 1, (u, v) => dome(TAU * u, -0.545 + 0.051 * v, 0.004), piping)
  const side = b.count
  const stripe = (u: number, v: number, lift: number) => {
    const t = mix(-0.48, 1.418, v)
    return dome(Math.PI - 0.798 + 0.503 * u + 0.303 * v, t, lift)
  }
  b.grid(6, 10, (u, v) => stripe(u, v, 0.004), cobalt)
  b.grid(2, 10, (u, v) => stripe(-0.219 + 0.13 * u, v, 0.005), leather)
  b.grid(10, 2, (u, v) => dome(1.711 + 1.452 * u, 0.031 + 0.376 * u + 0.093 * v, 0.009), leather)
  b.grid(10, 1, (u, v) => dome(1.806 + 1.349 * u, 0.046 + 0.306 * u + 0.041 * v, 0.011), piping)
  // Visor pivot and chin vents.
  b.tube([x + 0.113, y + 0.01, z - 0.009], [x + 0.134, y + 0.01, z - 0.009], 0.024, leather, 12)
  b.tube([x + 0.134, y + 0.01, z - 0.009], [x + 0.137, y + 0.01, z - 0.009], 0.015, cobalt, 10)
  b.tube([x + 0.137, y + 0.01, z - 0.009], [x + 0.139, y + 0.01, z - 0.009], 0.009, pearl, 6)
  for (let i = 0; i < 3; i++)
    b.grid(4, 1, (u, v) => dome(0.12 + i * 0.112 + 0.064 * v + 0.052 * u, -0.547 + 0.191 * u, 0.004), leather)
  b.mirrorX(side)
}

function jacket(b: Batch) {
  const shoulder = curve(
    [0, 0.115, 0.38],
    [0.185, 0.147, 0],
    [0.408, 0.137, 0],
    [0.798, 0.211, 0],
    [1, 0.11, -0.59]
  )
  const rib = curve([0, 0.083, 0.29], [0.285, 0.104, 0], [0.71, 0.123, 0], [1, 0.079, -0.37])
  // Cross sections follow the forward-leaning spine. Positive depth is
  // towards the rider's back, including the raised aerodynamic hump.
  const point = (a: number, t: number, lift = 0): V => {
    const d = (rib(t) + lift) * Math.cos(a)
    return [(shoulder(t) + lift) * Math.sin(a), 0.861 + 0.415 * t + 0.688 * d, 0.409 - 0.39 * t + 0.725 * d]
  }
  b.grid(24, 20, (u, v) => point(TAU * u, v), leather)
  for (const t of [0, 1])
    for (let i = 0; i < 24; i++)
      b.tri(
        point((i * TAU) / 24, t),
        point(((i + 1) * TAU) / 24, t),
        [0, 0.861 + 0.415 * t, 0.409 - 0.39 * t],
        leather
      )
  b.tube([0, 1.218, 0.076], [0, 1.352, -0.041], 0.097, textile, 16, 0.071)
  b.tube([0, 1.244, 0.06], [0, 1.266, 0.041], 0.115, leather, 16, 0.112)
  b.grid(24, 2, (u, v) => point(TAU * u, 0.173 + 0.079 * v, 0.006), textile)
  b.grid(24, 1, (u, v) => point(TAU * u, 0.241 + 0.019 * v, 0.007), cobalt)
  const start = b.count
  // High side armour and reflective piping sit over the softer ribs.
  b.grid(10, 12, (u, v) => point(0.507 + 0.823 * u + 0.255 * v, 0.31 + 0.631 * v, 0.005), cobalt)
  b.grid(2, 12, (u, v) => point(0.584 + 0.044 * u + 0.259 * v, 0.335 + 0.598 * v, 0.008), pearl)
  b.grid(12, 6, (u, v) => point(0.105 + 1.482 * u, 0.463 + 0.25 * u + 0.155 * v, 0.011), pearl)
  b.grid(12, 2, (u, v) => point(0.134 + 1.466 * u, 0.398 + 0.25 * u + 0.043 * v, 0.01), piping)
  b.grid(
    8,
    12,
    (u, v) => {
      const t = 0.39 + 0.598 * v
      const a = u * (0.246 + 0.104 * Math.sin(Math.PI * v))
      return point(a, t, 0.008 + 0.041 * (1 - u * u) * Math.sin(Math.PI * v))
    },
    textile
  )
  for (let j = 0; j < 4; j++) {
    b.grid(
      6,
      1,
      (u, v) =>
        point(0.017 + 0.205 * u, 0.654 + 0.057 * j + 0.026 * v + 0.057 * u, 0.057 - 0.02 * u * u - 0.006 * j),
      j ? leather : piping
    )
  }
  b.mirrorX(start)
}

function limbs(b: Batch) {
  const root: V = [0.172, 1.224, 0.064],
    elbow: V = [0.32, 1.048, -0.225]
  const wrist = add(bikeHub(), [0.291, 0.06, 0.106])
  const arm = sleeve(b, [0.127, 1.252, 0.099], [0.335, 1.015, -0.263], 0.083, 0.06, leather, 0.992, 12)
  b.grid(12, 2, (u, v) => arm(u, 0.472 + 0.048 * v, 0.004), pearl)
  sleeve(b, [0.127, 1.256, 0.095], [0.241, 1.168, -0.046], 0.088, 0.079, cobalt, 0.941, 12)
  sleeve(b, root, [0.237, 1.235, -0.071], 0.071, 0.061, pearl, 0.845, 12)
  sleeve(b, [0.312, 1.072, -0.16], [0.318, 1.05, -0.302], 0.071, 0.065, textile, 1, 12)
  const guard = sleeve(b, elbow, wrist, 0.066, 0.039, leather, 0.958, 12)
  b.grid(12, 6, (u, v) => guard(u, 0.192 + 0.457 * v, 0.003), cobalt)
  b.grid(12, 1, (u, v) => guard(u, 0.552 + 0.047 * v, 0.006), piping)
  b.grid(12, 2, (u, v) => guard(u, 0.713 + 0.087 * v, 0.006), pearl)
  // Knees grip the narrow waist behind the intakes. The heels are tucked
  // up against the tail and the balls of the feet rest on the pegs.
  const thigh = sleeve(b, [0.103, 0.981, 0.417], [0.259, 0.632, -0.004], 0.1, 0.078, leather, 1.035, 16)
  b.grid(16, 3, (u, v) => thigh(u, 0.228 + 0.163 * v, 0.004), textile)
  b.grid(16, 2, (u, v) => thigh(u, 0.445 + 0.044 * v, 0.005), cobalt)
  sleeve(b, [0.246, 0.728, 0.074], [0.261, 0.608, -0.02], 0.079, 0.072, textile, 0.984, 12)
  sleeve(b, [0.295, 0.707, 0.048], [0.308, 0.61, 0.012], 0.042, 0.04, pearl, 0.85, 10)
  const calf = sleeve(b, [0.252, 0.642, 0.003], [0.243, 0.487, 0.449], 0.074, 0.055, leather, 0.953, 12)
  b.grid(12, 4, (u, v) => calf(u, 0.278 + 0.302 * v, 0.004), cobalt)
  b.grid(12, 1, (u, v) => calf(u, 0.346 + 0.036 * v, 0.007), pearl)
  sleeve(b, [0.249, 0.489, 0.175], [0.256, 0.503, 0.47], 0.056, 0.064, textile, 0.89, 12)
  sleeve(b, [0.25, 0.448, 0.167], [0.256, 0.463, 0.456], 0.058, 0.063, leather, 0.272, 12)
  sleeve(b, [0.251, 0.49, 0.161], [0.253, 0.49, 0.248], 0.051, 0.057, cobalt, 0.735, 12)
}

export function hoverRider(b: Batch) {
  helmet(b)
  jacket(b)
  const start = b.count
  limbs(b)
  b.mirrorX(start)
}
