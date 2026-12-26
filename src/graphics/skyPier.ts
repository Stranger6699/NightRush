import type { RoadPoint } from '../game/track'
import type { Batch, Surface, V } from './mesh'

// The bearings sit under the two longitudinal webs of the actual deck.
// The slab can pitch sharply on the long climb while the pier stays plumb.
export function skyPier(b: Batch, p: RoadPoint, edge: number) {
  const pt = (x: number, y: number, z = 0): V => [p.x + p.rx * x - p.rz * z, p.y + y, p.z + p.rz * x + p.rx * z]
  const concrete: Surface = [0x97969e, 46]
  const galvanised: Surface = [0x76777a, 15]
  const web = edge - 2.4
  const cap = web + 1.05
  const foot = -72 - p.y
  // Chamfered shaft, flared shoulders and a squared-off crosshead. Negative
  // V stores true height below the deck for formwork seams and runoff.
  const profile = (x: number, y: number, z: number) => [
    pt(-x + 0.26, y, z),
    pt(x - 0.26, y, z),
    pt(x, y, z - 0.26),
    pt(x, y, -z + 0.26),
    pt(x - 0.26, y, -z),
    pt(-x + 0.26, y, -z),
    pt(-x, y, -z + 0.26),
    pt(-x, y, z - 0.26),
  ]
  let previous = profile(2.43, foot, 1.94)
  for (const [x, y, z] of [
    [2.43, -9.8, 1.94],
    [cap, -4.52, 2.09],
    [cap, -2.67, 2.09],
  ]) {
    const next = profile(x, y, z)
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8
      const a = next[i],
        c = next[j]
      const width = Math.hypot(c[0] - a[0], c[2] - a[2])
      b.quad(previous[i], previous[j], c, a, concrete, [-width / 2, previous[i][1] - p.y, width / 2, y])
    }
    previous = next
  }
  for (let i = 1; i < 7; i += 2) b.quad(previous[0], previous[i], previous[i + 1], previous[i + 2], 0x817c7a)
  for (const side of [-1, 1]) {
    const stack = (y: number) => pt(side * web, y)
    b.box(...stack(-2.55), 1.55, 0.24, 1.73, 0x65636a, p.yaw)
    b.tube(stack(-2.43), stack(-2.06), 0.61, 0x302d36, 8, 0.61, false)
    b.box(...stack(-1.87), 1.44, 0.38, 1.62, galvanised, p.yaw)
  }
  // A cranked downpipe follows one outside shoulder, clear of both bearings.
  const elbow = [
    pt(web, -0.81 - 2.27 * Math.tan(p.pitch), 2.27),
    pt(web, -5.1, 2.27),
    pt(2, -9.93, 2.12),
    pt(2, foot, 2.12),
  ]
  for (let i = 1; i < elbow.length; i++) b.tube(elbow[i - 1], elbow[i], 0.158, galvanised, 6, 0.158, false)
  for (const [x, y, z] of elbow.slice(1, 3))
    b.tube([x, y - 0.13, z], [x, y + 0.13, z], 0.192, galvanised, 6, 0.192, false)
  b.box(...pt(web, -3.61, 2.23), 0.47, 0.13, 0.52, 0x55525b, p.yaw)
  b.box(...pt(2, -11.83, 2.1), 0.47, 0.13, 0.52, 0x55525b, p.yaw)
}
