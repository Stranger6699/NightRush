import { mix, smooth, TAU } from '../../game/math'
import { sub, type Batch, type Surface, type V } from '../../graphics/mesh'
import { VehicleBatch } from '../../graphics/vehicleBatch'
import { alloy, carbon, gap, paint } from './carShell'

type Seat = (u: number, v: number) => V

const cavity: Surface = 0x05070b
const lining: Surface = 0x151920
const surround: Surface = [0x222630, 3]

// A centre plate is attached to the grille crossbeam. The rolled bead and
// inset enamel face share the same four corner centres on each layer.
export function grilleBadge(b: Batch, y: number, z: number) {
  b.box(0, y, z + 0.025, 0.177, 0.027, 0.05, gap)
  const rim = (radius: number, depth: number) =>
    Array.from({ length: 20 }, (_, i): V => {
      const quadrant = Math.floor(i / 5)
      const theta = (TAU / 4) * (quadrant + (i % 5) / 4)
      const x = quadrant === 0 || quadrant === 3 ? 0.105 : -0.105
      const h = quadrant < 2 ? 0.0175 : -0.0175
      return [x + radius * Math.cos(theta), y + h + radius * Math.sin(theta), z + depth]
    })
  const seat = rim(0.004, 0.005)
  let last = seat
  const turn = (radius: number, depth: number, finish: Surface) => {
    const next = rim(radius, depth)
    for (let i = 0; i < last.length; i++) {
      const j = (i + 1) % last.length
      b.quad(last[i], last[j], next[j], next[i], finish)
    }
    last = next
  }
  turn(0.0055, 0.003, surround)
  turn(0.0055, -0.006, surround)
  turn(0.0047, -0.0078, alloy)
  turn(0.0032, -0.0085, [0xdbdbd7, 5])
  turn(0.0023, -0.0076, alloy)
  for (let i = 0; i < last.length; i++) {
    const j = (i + 1) % last.length
    b.tri([0, y, z + 0.005], seat[i], seat[j], gap)
    b.tri([0, y, z - 0.0076], last[j], last[i], gap)
  }
  b.quad(
    [0.101, y - 0.018, z - 0.009],
    [-0.101, y - 0.018, z - 0.009],
    [-0.101, y + 0.018, z - 0.009],
    [0.101, y + 0.018, z - 0.009],
    [0xffffff, 10],
    [0.089, 0.197, 0.911, 0.77]
  )
}

// Measure the actual aperture before shaping the return. A 30 mm fillet
// across a short fog duct and one at the end of a full-width grille need
// very different fractions of their respective UV rectangles.
export function intakeFrame(seat: Seat, centre: boolean, radius: number, trim: 'chrome' | 'satin' | 'carbon') {
  const half = centre ? 1 : 0.5
  const width = Math.hypot(...sub(seat(1, 0.5), seat(0, 0.5))) * half
  const height = Math.hypot(...sub(seat(0.5, 1), seat(0.5, 0))) / 2
  const r = Math.min(radius, 0.84 * Math.min(width, height))
  const bright = trim === 'chrome'
  const gauge = Math.min(bright ? Math.min(0.019, r * 0.38) : trim === 'satin' ? 0.013 : 0.011, 0.25 * height)
  // Ease the corner towards a quarter circle but stop just short of the
  // singular diagonal (0.5), preserving the area of the innermost clamp
  // cells. The same contour then continues all the way down the duct.
  const bend = (a: number) => 1 - Math.sqrt(1 - 0.465 * a * a)
  const fillet = (u: number, v: number, depth: number): [number, number] => {
    const x = centre ? u : 2 * u - 1,
      y = 2 * v - 1
    const a = Math.min(1, Math.max(0, 1 - ((1 - Math.abs(x)) * width) / r))
    const b = Math.min(1, Math.max(0, 1 - ((1 - Math.abs(y)) * height) / r))
    const returnLip = bright ? 0.004 * smooth(0.018, 0.029, depth) : 0
    const h = gauge * smooth(0, 0.012, depth) + returnLip + 0.005 * smooth(0.012, 0.105, depth)
    const dx = x - (Math.sign(x) * r * a * bend(b)) / width
    const dy = y - (Math.sign(y) * r * b * bend(a)) / height
    return [1 - half + half * dx * (1 - h / width), 0.5 + 0.5 * dy * (1 - h / height)]
  }
  // The painted skin rolls back into a dark reveal. A separate highlight
  // follows the turned edge of the moulding, then the carbon duct wall.
  const bead: Surface = bright ? [0xb4b6b8, 5] : trim === 'satin' ? [0x55575b, 3] : [0x303339, 3]
  const back: Surface = bright ? [0x686d71, 5] : surround
  const edge = (b: Batch, n: number, at: (u: number, fraction: number, depth: number) => V) => {
    // Keep the paint on the outward face. The tight inner radius turns
    // away from the bumper and belongs to the flexible seal.
    b.grid(n, 2, (u, v) => at(u, 0.195 * v, 0.00036 * v * v), paint)
    b.grid(n, 2, (u, v) => at(u, 0.195 + 0.095 * v, 0.00036 + v * (0.00175 + 0.00249 * v)), surround)
    b.grid(n, 1, (u, v) => at(u, 0.29 + 0.1 * v, 0.0046), gap)
    b.grid(n, 3, (u, v) => at(u, 0.39 + 0.36 * v, 0.002 + 0.0026 * (2 * v - 1) ** 2), bead)
    b.grid(n, 2, (u, v) => at(u, 0.75 + 0.21 * v, 0.0046 + 0.0032 * v + 0.0022 * v * v), back)
    b.grid(n, 1, (u, v) => at(u, 0.96 + 0.04 * v, 0.01 + 0.009 * v), carbon)
  }
  return { fillet, edge }
}

// Half pitches horizontally, thirds of a row vertically. Adjacent cells
// evaluate their common edges from the same integer lattice, even where a
// wing turns back and compresses the projected width of the brake duct.
const offsets = [
  [0, 2],
  [1, 1],
  [1, -1],
  [0, -2],
  [-1, -1],
  [-1, 1],
]

// Work in the plane of the mesh. A quarter turn places a side screen
// on the right flank before the whole assembly is mirrored.
const unturned = (p: V) => p
const turnOut = ([z, y, inward]: V): V => [-inward, y, z]

// Project the curved seat into the front elevation. The grating is
// punched at a constant pitch and then trimmed to the stamped frame.
// Stretching a rectangular texture grid across a wedge would shear its
// outermost cells into diamonds. The points on the mirror plane lie
// inside one continuous opening, so omit that side of the trim.
function aperture(seat: Seat, n: number, m: number, centre: boolean) {
  const grid = Array.from({ length: m + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => seat(i / n, j / m)))
  const edge: [V, V][] = []
  for (let i = 0; i < n; i++) {
    edge.push([grid[0][i], grid[0][i + 1]], [grid[m][i], grid[m][i + 1]])
  }
  for (let j = 0; j < m; j++) {
    edge.push([grid[j][n], grid[j + 1][n]])
    if (!centre) edge.push([grid[j][0], grid[j + 1][0]])
  }
  const triangle = (a: V, b: V, c: V) => {
    const p = sub(b, a),
      q = sub(c, a)
    const inv = 1 / (p[0] * q[1] - p[1] * q[0])
    return { a, p, q, inv }
  }
  const panels: ReturnType<typeof triangle>[] = []
  for (let j = 0; j < m; j++)
    for (let i = 0; i < n; i++) {
      const a = grid[j][i],
        d = grid[j + 1][i + 1]
      panels.push(triangle(a, grid[j][i + 1], d), triangle(a, d, grid[j + 1][i]))
    }
  const points = grid.flat()
  const xs = points.map(p => p[0]),
    ys = points.map(p => p[1])
  const bounds = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  // Signed distance along each edge of a cell is shared with its
  // neighbour. The cut is under the clamp, half way across its width.
  const project = (x: number, y: number) => {
    let inside = false,
      nearest = Infinity,
      z = 0
    for (const [a, c] of edge) {
      const dx = c[0] - a[0],
        dy = c[1] - a[1]
      const u = x - a[0],
        v = y - a[1]
      if (a[1] > y !== c[1] > y && u < (dx * v) / dy) inside = !inside
      const t = Math.max(0, Math.min(1, (u * dx + v * dy) / (dx * dx + dy * dy)))
      const d = (u - t * dx) ** 2 + (v - t * dy) ** 2
      if (d < nearest) {
        nearest = d
        z = mix(a[2], c[2], t)
      }
    }
    if (inside)
      for (const { a, p, q, inv } of panels) {
        const u = x - a[0],
          v = y - a[1]
        const s = (u * q[1] - v * q[0]) * inv,
          t = (v * p[0] - u * p[1]) * inv
        if (s >= 0 && t >= 0 && s + t <= 1) {
          z = a[2] + s * p[2] + t * q[2]
          break
        }
      }
    // Avoid tangent contacts where a corner of a hole just kisses the
    // receiver. Both neighbouring strips get the same, tiny clearance.
    const distance = Math.max(0.000085, Math.sqrt(nearest)) * (inside ? 1 : -1)
    return { z, distance }
  }
  return { bounds, project }
}

// Keep the passage parallel to the direction of airflow. Offsetting each
// ring along its local normal would close holes on the swept duct ends.
function honeycomb(b: Batch, seat: Seat, nx: number, ny: number, centre: boolean, subdued: boolean, side: boolean) {
  const modelSpace = side ? turnOut : unturned
  const localSeat: Seat = side
    ? (u, v) => {
        const [x, y, z] = seat(u, v)
        return [z, y, -x]
      }
    : seat
  const finish: Surface = subdued ? [0x393b40, 3] : [0x57585c, 3]
  const bore = subdued ? 0.864 : 0.819
  const pitch = subdued ? 0.022 : 0.0196
  const chord = sub(localSeat(1, 0.5), localSeat(0, 0.5))
  const dx = (pitch * chord[0]) / Math.hypot(...chord) / 2,
    dy = pitch / Math.sqrt(12)
  const {
    bounds: [minX, right, minY, top],
    project,
  } = aperture(localSeat, nx * 2, ny * 2, centre)
  const left = centre ? 0 : minX - 0.62 * dx,
    bottom = minY - dy
  const point = (x: number, y: number, r: number, trim = false) => {
    const { z, distance } = project(x, y)
    const front = modelSpace([x, y, z + 0.0016 + r * 0.0005])
    const back = modelSpace([x, y, z + 0.0116])
    return { x, y, front, back, r, d: trim ? 0 : distance }
  }
  type Point = ReturnType<typeof point>
  const cut = (a: Point, c: Point) => {
    const t = a.d / (a.d - c.d)
    return point(mix(a.x, c.x, t), mix(a.y, c.y, t), mix(a.r, c.r, t), true)
  }
  const trimmed = (ring: Point[]) => {
    const poly: Point[] = []
    let a = ring[3]
    for (const c of ring) {
      if (a.d * c.d < 0) poly.push(cut(a, c))
      if (c.d >= 0) poly.push(c)
      a = c
    }
    if (poly.length < 3) return
    for (let k = 2; k < poly.length; k++) {
      b.tri(poly[0].front, poly[k - 1].front, poly[k].front, finish)
      b.tri(poly[0].back, poly[k].back, poly[k - 1].back, lining)
    }
    a = poly[poly.length - 1]
    for (const c of poly) {
      if ((a.r === 1 && c.r === 1) || (!a.d && !c.d)) b.quad(c.front, a.front, a.back, c.back, lining)
      a = c
    }
  }
  const stations = new Map<number, Point>()
  const stride = Math.ceil((top - bottom) / dy) + 6
  const corner = (i: number, j: number) => {
    const key = i * stride + j
    let p = stations.get(key)
    if (!p) {
      p = point(left + i * dx, bottom + j * dy, 0)
      stations.set(key, p)
    }
    return p
  }
  for (let j = 0; j * dy < top - bottom + 2 * dy; j += 3)
    for (let i = j % 2; i * dx < right - left + dx; i += 2) {
      const edge = offsets.map(([u, v]) => ({
        outer: corner(i + u, j + v),
        inner: point(left + (i + u * bore) * dx, bottom + (j + v * bore) * dy, 1),
      }))
      for (let k = 0; k < (centre && !i ? 3 : 6); k++) {
        const a = edge[k].outer,
          c = edge[(k + 1) % 6].outer,
          h = edge[(k + 1) % 6].inner,
          q = edge[k].inner
        if (Math.min(a.d, c.d, h.d, q.d) <= 0) {
          if (Math.max(a.d, c.d, h.d, q.d) > 0) trimmed([a, c, h, q])
          continue
        }
        b.quad(a.front, c.front, h.front, q.front, finish)
        b.quad(q.front, h.front, h.back, q.back, lining)
        b.quad(q.back, h.back, c.back, a.back, lining)
      }
    }
}

// Interlace two families of diagonal wires in the swept brake ducts.
// An integer lattice keeps alternate crossings exactly half a pitch apart.
// Each wire has a drawn, four-sided section and ends inside the clamp.
function braid(b: Batch, seat: Seat) {
  const pitch = 0.021
  const columns = Math.max(1, Math.round(Math.hypot(...sub(seat(1, 0.5), seat(0, 0.5))) / pitch))
  const rows = Math.max(1, Math.round(Math.hypot(...sub(seat(0.5, 1), seat(0.5, 0))) / pitch))
  const wire: Surface = [0x767571, 3]
  const shade: Surface = [0x444347, 3]
  const profile = (x: number, y: number, slope: number, lift: number) => {
    const at = (side: number, offset: number) => {
      const p = seat((x - slope * side) / columns, (y + side) / rows)
      p[2] += 0.006 + lift + offset
      return p
    }
    return [at(0, -0.00125), at(0.049, 0), at(0, 0.00125), at(-0.049, 0)]
  }
  for (const slope of [-1, 1]) {
    for (let i = 1; i < columns + rows; i++) {
      const start = Math.max(0, i - rows),
        end = Math.min(i, columns)
      let previous: V[] | undefined
      for (let j = start * 4; j <= end * 4; j++) {
        const x = j / 4
        const y = slope === -1 ? i - x : rows - i + x
        const lift = 0.00165 * slope * Math.cos(j * Math.PI * 0.5)
        const next = profile(x, y, slope, lift)
        if (previous) {
          for (let k = 0; k < 4; k++) {
            const e = (k + 1) % 4
            b.quad(previous[k], next[k], next[e], previous[e], k === 0 ? wire : k === 3 ? shade : lining)
          }
        } else b.quad(next[0], next[1], next[2], next[3], lining)
        previous = next
      }
      if (previous) b.quad(previous[3], previous[2], previous[1], previous[0], lining)
    }
  }
}

// The screen fits under a narrow retaining lip, with a dark radiator face
// behind the perforations. Its four returns share the last row of the duct.
export function radiatorGrille(
  b: Batch,
  seat: Seat,
  nx: number,
  ny: number,
  {
    along,
    centre,
    subdued = false,
    span = 1,
    side = false,
    woven = false,
  }: {
    along: (t: number) => number
    centre: boolean
    subdued?: boolean
    span?: number
    side?: boolean
    woven?: boolean
  }
) {
  const behind = ([x, y, z]: V, d: number): V => (side ? [x - d, y, z] : [x, y, z + d])
  const width = Math.hypot(...sub(seat(1, 0.5), seat(0, 0.5)))
  const height = Math.hypot(...sub(seat(0.5, 1), seat(0.5, 0)))
  const du = 0.004 / width,
    dv = 0.004 / height
  const inset = (u: number, v: number, t: number, depth: number) =>
    behind(seat(mix(centre ? 0 : du * t, 1 - du * t, u), mix(dv * t, 1 - dv * t, v)), depth)
  // Keep the real duct and its retaining lip. At racing distances the
  // screen's individual wires are subpixel, so filter them in carFinish.
  if (b instanceof VehicleBatch)
    b.grid(nx, ny, (u, v) => inset(along(u) * span, along(v), 0.5, 0.002), [
      subdued ? 0x343742 : 0x595d68,
      side ? 20 : 13,
    ])
  else if (woven) braid(b, (u, v) => inset(u, v, 0.5, 0))
  else honeycomb(b, (u, v) => inset(along(u) * span, along(v), 0.5, 0), nx, ny, centre, subdued, side)
  const depth = side ? 0.024 : 0.034
  const rim = (edge: number, vertical: boolean) => {
    const n = vertical ? ny : nx
    const rail = (t: number, r: number, d: number) =>
      vertical ? inset(edge, along(t), r, d) : inset(along(t), edge, r, d)
    b.grid(n, 1, (u, v) => rail(u, v, -0.001 * v), surround)
    b.grid(n, 1, (u, v) => rail(u, 1, mix(-0.001, 0.014, v)), lining)
    b.grid(n, 1, (u, v) => rail(u, 1 - v, 0.014), lining)
    b.grid(n, 1, (u, v) => rail(u, 0, mix(0.014, depth, v)), lining)
  }
  rim(0, false)
  rim(1, false)
  if (!centre) rim(0, true)
  rim(1, true)
  b.grid(nx, ny, (u, v) => behind(seat(along(u), along(v)), depth), side ? [0x232933, 20] : cavity)
}
