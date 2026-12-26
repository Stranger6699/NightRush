import { mix, smooth } from '../../game/math'
import { profiles } from './chassis'
import { topSteps } from '../../graphics/carProfile'
import { alloy as steel, carbon, darkMetal as graphite, gap as dark } from './carShell'
import type { Batch, Surface, V } from '../../graphics/mesh'
import { cap, moulding, returnSteps, stripSegments, type Panel } from './frontFittings'

// Projection beyond the foremost bumper skin, sweep around the corner,
// centre ramp limits and lift, corner lift, section depth, roll radius and
// exposed trim. All linear dimensions are metres. The GT's bumper rail
// takes up the first 17 mm of its projection, the RS has a single tow eye.
const sections = [
  [0.04, 0.013, 0.24, 0.69, 0.006, 0.003, 0.041, 0.008, 0xaaaeb2],
  [0.066, 0.013, 0.313, 0.44, 0.019, 0.002, 0.037, 0.007, 0x979990],
  [0.037, 0.009, 0.47, 0.77, 0.003, 0.006, 0.043, 0.009, 0x464a53],
  [0.039, 0.009, 0.51, 0.69, 0.003, 0.004, 0.042, 0.006, 0x666b74],
  [0.051, 0.013, 0.47, 0.624, 0.006, 0.009, 0.044, 0.012, 0xb3b1ae],
  [0.078, 0.011, 0.32, 0.56, 0.005, 0.008, 0.036, 0.007, 0x47494f],
  [0.025, 0.009, 0.395, 0.563, 0.005, 0.004, 0.044, 0.013, 0x3f4349],
  [0.063, 0.012, 0.23, 0.45, 0.003, 0.005, 0.042, 0.009, 0x939599],
]

export function splitter(b: Batch, m: number, face: Panel, cheek: Panel) {
  const [projection, turn, inner, outer, rise, kick, depth, radius, finish] = sections[m]
  // Measure the actual crown of the bumper. Its foot is set back by
  // 35–66 mm and the height of the leading point varies with each nose.
  const root = face(0, 0)[2]
  let nose = root
  for (let i = 1; i <= 48; i++) nose = Math.min(nose, face(0, i / 48)[2])
  const reach = root - nose + projection
  const heel = cheek(0, 1)
  const floor: V = [0, 0.13, heel[2]]
  const accent: Surface = [finish, 5]

  // Carry the plan tangent of the blade over the bumper joint, then
  // ease it monotonically into the short 25 mm sill return. Integrating
  // the slope gives both the outboard flare and every point in between.
  const slope = m === 0 || m === 2 ? 2 : 4
  // The GT stays nearly straight across its full-width bumper rail.
  // Roll the SP farther out around the fog lamps as well.
  const power = m === 2 ? 16 : m === 6 ? 9 : slope
  const edge = face(1, 0)
  const before = face(0.999, 0),
    after = cheek(0, 0.999)
  const incoming = (edge[0] - before[0]) / (edge[2] - before[2] + 0.001 * slope * (reach - turn))
  const outgoing = (heel[0] - after[0]) / (heel[2] - after[2])
  const run = heel[2] - edge[2] + turn
  const widthAt = (z: number) => {
    const dz = heel[2] - z
    return heel[0] + 0.025 - dz * (outgoing + ((incoming - outgoing) * (dz / run) ** 5) / 6)
  }
  const flare = widthAt(edge[2] - turn) - edge[0]

  for (const side of [false, true]) {
    const station = (u: number) => {
      const [x, y, z] = side ? cheek(0, u) : face(u, 0)
      const corner = side ? 1 : u ** 4 * (5 - 4 * u)
      const end = side ? smooth(1, 0, u) : 1
      const centre = side ? 0 : smooth(outer, inner, u)
      // Small, raised pads under the outboard brake ducts. The VX has
      // a distinct step at the two dividers, the SP a softer undercut.
      const duct = side ? 0 : (1 - centre) * smooth(1, m === 4 ? 0.743 : 0.58, u)
      const ledge = m === 1 ? 0.012 : m === 4 ? 0.014 : m === 7 ? 0.007 : 0
      const pad = side ? 0 : smooth(inner - 0.172, outer + 0.072, u) * smooth(1, 0.626, u)
      const blend = u ** power * (1 + (power - slope) * (1 - u))
      const sweep = side ? turn * end : mix(reach, turn, blend) + ledge * pad
      const wing = side ? widthAt(z - sweep) - x : flare * corner
      const length = Math.hypot(wing, sweep)
      const top = 0.14 + rise * centre + kick * corner * end + (m === 4 ? 0.002 * duct : 0)
      const height = mix(0.031, depth - 0.005, end) + (m === 6 ? 0.009 * duct : 0)
      // Roll the upper rim in section. Fade it into the straight sill
      // profile without losing the three shared knots on the flange.
      const rim = mix(0.005, radius, end)
      const bevel = mix(0.001, 0.63 * radius, end)
      const point = (inset: number, drop: number): V => {
        const amount = 1 - inset / length
        return [x + wing * amount, top - drop, z - sweep * amount]
      }
      return { y, top, height, length, end, point, rim, bevel }
    }
    type Section = ReturnType<typeof station>
    const cache = new Map<number, Section>()
    const section = (u: number) => {
      let value = cache.get(u)
      if (!value) cache.set(u, (value = station(u)))
      return value
    }
    const plane = (u: number, v: number) => {
      const { y, top, length, point, rim, bevel } = section(u)
      return point(mix(length, rim, v), mix(top - y, -bevel, v))
    }
    const shoulder = (u: number, v: number) => {
      const { end, point, rim, bevel } = section(u)
      const angle = (v * Math.PI) / 2
      return point(rim * (1 - mix(v, Math.sin(angle), end)), -bevel * mix(1 - v, Math.cos(angle), end))
    }
    const bead = (u: number, v: number) => {
      const { end, point } = section(u)
      return point(0.00215 * mix(v, v * v, end), 0.006 * v)
    }
    const roll = (u: number, v: number) => {
      const { end, height, point } = section(u)
      const inset = mix(0.00215, 0.005, v) + 0.007 * end * v ** 5
      return point(inset, mix(0.006, height, v + end * 0.069 * v * (1 - v ** 4)))
    }
    const n = side ? returnSteps : topSteps
    if (m === 0) {
      // The R7 carries a satin inlay. Key the two carbon lands into its
      // actual edges and taper the inlay down to the sill.
      const span = (u: number) => 0.064 + 0.54 * section(u).end
      b.grid(n, 1, (u, v) => plane(u, (0.5 - 0.5 * span(u)) * v), carbon)
      b.grid(n, 2, (u, v) => plane(u, 0.5 + (v - 0.5) * span(u)), [0x676e75, 5])
      b.grid(n, 1, (u, v) => plane(u, mix(0.5 + 0.5 * span(u), 1, v)), carbon)
    } else b.grid(n, 2, plane, carbon)
    b.grid(n, 3, shoulder, carbon)
    b.grid(n, 3, bead, accent)
    b.grid(n, 3, (u, v) => roll(u, v * 0.7), carbon)
    const steps = stripSegments(b, n, (u, v) => roll(u, 0.7 + 0.3 * v), carbon, 3)
    if (m === 3 && !side) {
      // A dark brushed steel scuff plate wraps the lower edge, with its
      // fasteners recessed below the leading bead and clear of the tow eye.
      const skid = (u: number, v: number, d = 0) =>
        section((0.609 - 0.024 * (2 * v - 1) ** 4) * u).point(0.0017 + d, 0.0065 + 0.021 * v)
      moulding(b, skid, 14, 4, 0.009, [0x252b34, 5])
      for (const u of [0.159, 0.584, 0.926]) {
        b.tube(skid(u, 0.5, 0.004), skid(u, 0.5, -0.0007), 0.006, dark, 12)
        b.tube(skid(u, 0.5, 0.001), skid(u, 0.5, -0.0012), 0.0042, steel, 6)
      }
    }
    if (m === 4 && !side) {
      const foot = plane(0.618, 0.756)
      const mount = face(0.552, 0.344)
      const [x, y, z] = foot
      b.tube([x, y - 0.006, z], [x, y + 0.004, z], 0.019, graphite, 12)
      b.tube([x, y + 0.004, z], [x, y + 0.009, z], 0.014, steel, 12)
      b.tube(foot, mount, 0.006, [0xd8d9d9, 5], 12)
      b.tube(mount, [mount[0], mount[1], mount[2] - 0.009], 0.011, steel, 12)
    }
    if (m === 5 && side) {
      // Two curved carbon dive planes blend into the LM's bumper cheeks.
      for (const h of [0.137, 0.332]) {
        const vane = (u: number, v: number, layer: number) => {
          const p = cheek(h + 0.145 * u ** 2, 0.076 + 0.869 * u)
          const span = v + 0.026 * v ** 4 * Math.sin(Math.PI * layer)
          p[0] += span * (0.029 + 0.058 * u) - 0.003
          p[1] += 0.025 * span ** 3 - 0.0075 * layer
          p[2] -= 0.076 * span * (1 - u)
          return p
        }
        for (const edge of [0, 1]) {
          b.grid(10, 4, (u, v) => vane(u, v, edge), carbon)
          b.grid(4, 3, (u, v) => vane(edge, u, v), graphite)
          b.grid(10, 3, (u, v) => vane(u, edge, v), edge ? [0x474a52, 5] : graphite)
        }
      }
    }
    cap(b, steps, u => roll(u, 1), floor, dark)
    if (side) {
      const end = roll(1, 1)
      const p = profiles[m]
      const x = Math.sign(end[0]) * (p.trackHalf - p.tireHalfWidth - 0.069)
      const heel: V = [x, 0.126, end[2]]
      b.tri(floor, end, heel, dark)
      b.tri(floor, heel, [x, floor[1], end[2]], dark)
    }
  }
}
