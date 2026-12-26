import { BufferAttribute, type BufferGeometry } from 'three'
import { mix, smooth } from '../../game/math'
import { cross, mul, sub, unit, add, type V } from '../../graphics/mesh'
import { crown, type Shell } from './carShell'

// Transverse section of a closed joint, in metres. A folded paint edge,
// two nearly vertical returns and the seal at the bottom. The symmetry
// keeps the two panels at the same height on either side of a gap.
const edges = [-0.00375, -0.00265, -0.00215, -0.00184, 0.00184, 0.00215, 0.00265, 0.00375]
const height = [0, 0.00038, 0.00126, 0.0088, 0.0088, 0.00126, 0.00038, 0]
const slope = [0, 0.686, 3.36, 0, 0, -3.36, -0.686, 0]

function corner(a: number, b: number, r: number) {
  const x = r - a,
    y = r - b
  return r - Math.min(0, Math.max(x, y)) - Math.hypot(Math.max(x, 0), Math.max(y, 0))
}

function deckEnds(s: Shell, z: number, v: number) {
  const [wind, , , trunk] = s.p.roof
  const bow = s.m === 1 || s.m === 5 || s.m === 7 ? 0.235 : s.m === 4 ? 0.05 : 0.152
  const hood = wind - 0.024 + bow * (v / 0.788) ** 2 - z
  const boot = z - (trunk + 0.011 - 0.138 * (v / 0.786) ** 2)
  return Math.max(hood, boot)
}

function distance(s: Shell, p: V, tag: number, u: number, v: number) {
  // A straight shutline wraps onto the rounded door top under the
  // window seal. The two lower corners turn into the sill.
  if (tag === 23) return corner(u, v, 0.066)
  const [x, , z] = p
  const [hinge, sill] = s.door(p)
  const door = Math.min(corner(hinge, sill, 0.066), Math.abs(x) - 0.707)
  // The front valance provides its own horizontal and vertical
  // coordinates where the bonnet curves across the width of the nose.
  if (v < 0) return corner(-u, -(v + 1), s.m === 6 ? 0.064 : s.m === 5 ? 0.037 : 0.016)
  return Math.max(door, corner(u - v, deckEnds(s, z, v), 0.024))
}

type Point = { p: V; n: V; d: number; u: number; v: number; index?: number; source?: number }
function between(a: Point, b: Point, d: number): Point {
  const t = (d - a.d) / (b.d - a.d)
  const lerp = (x: V, y: V): V => [mix(x[0], y[0], t), mix(x[1], y[1], t), mix(x[2], y[2], t)]
  return { p: lerp(a.p, b.p), n: unit(lerp(a.n, b.n)), d, u: mix(a.u, b.u, t), v: mix(a.v, b.v, t) }
}

function cut(polygon: Point[], d: number, lower: boolean) {
  const result: Point[] = []
  let prev = polygon[polygon.length - 1]
  for (const pt of polygon) {
    if ((prev.d - d) * (pt.d - d) < 0) result.push(between(prev, pt, d))
    if (lower ? pt.d >= d : pt.d <= d) result.push(pt)
    prev = pt
  }
  return result
}

// Split the actual triangles of the shell at every fold. Clipping the
// existing tessellation also handles an opening next to a curved duct,
// without painting a dark stripe or laying a second skin over the door.
function snap(d: number) {
  // Do not split the same fold twice after packing in single precision.
  if (Math.abs(d) < 0.004) for (const edge of edges) if (Math.abs(d - edge) < 0.000012) return edge
  return d
}

// On each bumper the tooling line travels from the lamp to the wheel.
// Distance along the diagonal in plan stays monotone around the corner.
// No helper face remains in the finished part.
function bumperTool(s: Shell, path: V[], sign: number) {
  // Follow the actual inner edge of each wheel arch, including the tight
  // returns on the SP. The RS has a separate overlapping arch extension.
  const arch = s.m !== 3
  const axle = sign < 0 ? s.p.frontAxle : s.p.rearAxle
  const distanceToLip = ([, y, z]: V) => Math.hypot(z - axle, y - crown) - s.opening
  const coordinate = (x: number, z: number) => Math.abs(x) - sign * z
  const cuts = path.map(([x, y, z]) => ({ k: coordinate(x, z), x, y, z }))
  const start = cuts[0].k - (cuts[0].x < 0.03 ? 0.02 : 0),
    end = cuts[cuts.length - 1].k
  let low = 2,
    high = 0
  for (const { y } of cuts) {
    low = Math.min(low, y)
    high = Math.max(high, y)
  }
  const locate = (k: number) => {
    let a = 0,
      b = cuts.length - 1
    while (b - a > 1) {
      const j = (a + b) >> 1
      if (cuts[j].k < k) a = j
      else b = j
    }
    return cuts[a].y + ((cuts[b].y - cuts[a].y) * (k - cuts[a].k)) / (cuts[b].k - cuts[a].k)
  }
  return {
    near(x: number, y: number, z: number) {
      if (y < low - 0.087 || y > high + 0.087) return false
      const k = coordinate(x, z)
      return k > start - 0.094 && k < end + 0.094
    },
    height(p: V) {
      // Keep the line level over the raised bead as it rolls under.
      const x = arch && distanceToLip(p) < 0.031 ? s.side(p[2], p[1])[0] : p[0]
      return p[1] - locate(coordinate(x, p[2]))
    },
    fold(p: V) {
      const k = coordinate(p[0], p[2])
      const lip = arch ? distanceToLip(p) : Infinity
      const fade = arch ? smooth(0, 0.014, lip) : smooth(0.012, 0.043, end - k)
      return { strength: smooth(0, 0.022, k - start) * fade, axial: 1 - smooth(0.032, 0.068, lip) }
    },
  }
}

// Race meshes share their vertices between detail levels. Store the same
// cuts in the unused pigment channels of the painted faces. The fragment
// shader rounds the corners and filters the seal to its projected width.
export function jointDistances(
  g: BufferGeometry,
  s: Shell,
  cuts: { nose: V[]; tail: V[]; bumperVertices: number }
) {
  const front = bumperTool(s, cuts.nose, -1)
  const rear = bumperTool(s, cuts.tail, 1)
  const { position, surface, uv } = g.attributes
  for (let i = 0; i < cuts.bumperVertices; i++) {
    const tag = surface.getW(i)
    if (tag !== 22 && tag !== 1 && tag !== 23) continue
    const p: V = [position.getX(i), position.getY(i), position.getZ(i)]
    if (tag === 22) {
      const [hinge, sill] = s.door(p)
      surface.setXYZ(i, hinge, sill, deckEnds(s, p[2], uv.getY(i)))
      continue
    }
    const tool = p[2] < s.p.frontAxle - 0.09 ? front : p[2] > s.p.rearAxle + 0.09 ? rear : null
    if (tool && tool.near(...p)) surface.setXYZ(i, tool.height(p), tool.fold(p).strength, 0)
  }
}

export function stampJoints(g: BufferGeometry, s: Shell, cuts?: { nose: V[]; tail: V[]; bumperEnd?: number }) {
  const front = cuts && bumperTool(s, cuts.nose, -1),
    rear = cuts && bumperTool(s, cuts.tail, 1)
  let tool: ReturnType<typeof bumperTool> | undefined
  const measure = (p: V, tag: number, u: number, v: number) =>
    snap(tool ? tool.height(p) : distance(s, p, tag, u, v))
  const attributes = g.attributes
  const { position, normal, surface, uv } = attributes
  const points: Point[] = []
  const reverse = new Uint8Array(position.count)
  const local = (i: number) => {
    if (points[i]) return points[i]
    const p: V = [position.getX(i), position.getY(i), position.getZ(i)]
    const n: V = [normal.getX(i), normal.getY(i), normal.getZ(i)]
    const tag = surface.getW(i),
      u = uv.getX(i),
      v = uv.getY(i)
    // At the valances the rolled crown becomes vertical and can even
    // turn slightly back on itself. Use the fore/aft direction there.
    const across = p[0] * n[0]
    const longitudinal = p[2] > s.finish ? n[2] : p[2] < s.start ? -n[2] : 0
    const up = tool ? across + longitudinal : tag === 23 ? across : n[1] + 0.644 * longitudinal + 0.582 * across
    // The two halves use opposite parameter directions. Point both
    // normals and triangle windings outwards before folding the seal.
    let index = i
    if (up < 0) {
      reverse[i] = 1
      if (tool || tag === 23) {
        // A bumper patch may share its vertices with another part of
        // the moulding outside the clipping band. Keep that winding.
        index = position.count + extras.position.length / 3
        extras.position.push(p[0], p[1], p[2])
        extras.normal.push(-n[0], -n[1], -n[2])
        extras.uv.push(u, v)
        extras.surface.push(1, 1, 1, tag)
      } else normal.setXYZ(i, -n[0], -n[1], -n[2])
    }
    const d = measure(p, tag, u, v)
    return (points[i] = { p, n: up < 0 ? mul(n, -1) : n, d, u, v, index, source: merged.get(i) ?? i })
  }
  const extras: { [key: string]: number[] } = { position: [], normal: [], surface: [], uv: [] }
  // Retain the full-resolution shell. Store the triangulated cut in
  // native index format to avoid growing and repacking a JS number[].
  const old = g.index!.array
  let indices = new Uint32Array(old.length + Math.ceil(old.length / 4))
  let cursor = 0
  function triangle(a: number, b: number, c: number) {
    if (cursor + 3 > indices.length) {
      const expanded = new Uint32Array(2 * indices.length + 3)
      expanded.set(indices)
      indices = expanded
    }
    indices[cursor++] = a
    indices[cursor++] = b
    indices[cursor++] = c
  }
  const keyOf = (i: number, j: number) => Math.min(i, j) * 0x1000000 + Math.max(i, j)
  // Preserve the exact mating edges where a vent, window seal or sill
  // follows a chord. Inside the skin use the analytic transverse section,
  // including the shoulder roll that catches the long studio strips.
  const border = new Set<number>()
  const stations = new Map<string, number>()
  const merged = new Map<number, number>()
  const seamVertex = (i: number) => {
    const id = merged.get(i)
    if (id !== undefined) return id
    const x = Math.round(position.getX(i) * 1e6),
      y = Math.round(position.getY(i) * 1e6),
      z = Math.round(position.getZ(i) * 1e6)
    const key = x + ' ' + y + ' ' + z
    const j = stations.get(key) ?? i
    merged.set(i, j)
    stations.set(key, j)
    return j
  }
  for (let i = 0; i < old.length; i += 3) {
    if (surface.getW(old[i]) !== 23) continue
    for (let j = 0; j < 3; j++) {
      const key = keyOf(seamVertex(old[i + j]), seamVertex(old[i + ((j + 1) % 3)]))
      if (!border.delete(key)) border.add(key)
    }
  }
  const shaped = (p: V) => p[1] > 0.46 && p[2] > s.p.frontAxle + 0.1 && p[2] < s.p.rearAxle - 0.1
  const transverse = (p: V) => {
    const [x, y, z] = p,
      h = 0.00007
    const f = (w: number, t: number) => s.side(w, t)[0]
    return unit([Math.sign(x) * 2 * h, f(z, y - h) - f(z, y + h), f(z - h, y) - f(z + h, y)])
  }
  // A 66 mm radius on the lower corners of the door spans only two
  // or three of the main skin's quads. Refine just the curved spans of
  // the cut. Neighbours use the same edge midpoint and chord tolerance.
  const midpoints = new Map<number, Point | null>()
  const half = (a: Point, b: Point, tag: number) => {
    const fair =
      tag === 23 &&
      !tool &&
      (shaped(a.p) || shaped(b.p)) &&
      (Math.abs(a.p[1] - b.p[1]) > 0.0075 || Math.abs(a.p[2] - b.p[2]) > 0.028)
    if (!fair && !bisect(a, b)) return null
    const i = a.index!,
      j = b.index!
    const key = keyOf(i, j)
    if (midpoints.has(key)) return midpoints.get(key)!
    const p = mul(add(a.p, b.p), 0.5)
    const n = fair ? transverse(p) : unit(add(a.n, b.n))
    const edge = fair && border.has(keyOf(a.source ?? i, b.source ?? j))
    if (edge && !bisect(a, b)) {
      midpoints.set(key, null)
      return null
    }
    if (fair && !edge) p[0] = Math.sign(p[0]) * s.side(p[2], p[1])[0]
    const [u, v] = tag === 23 ? s.door(p) : [(a.u + b.u) * 0.5, (a.v + b.v) * 0.5]
    const d = measure(p, tag, u, v)
    if (!fair && Math.abs(d - (a.d + b.d) * 0.5) < 0.000073) {
      midpoints.set(key, null)
      return null
    }
    const q = { p, n, u, v, d, index: position.count + extras.position.length / 3 }
    extras.position.push(p[0], p[1], p[2])
    if (edge) {
      border.add(keyOf(a.source ?? i, q.index))
      border.add(keyOf(b.source ?? j, q.index))
    }
    extras.normal.push(n[0], n[1], n[2])
    extras.uv.push(u, v)
    extras.surface.push(1, 1, 1, tag)
    midpoints.set(key, q)
    return q
  }
  const bisect = (a: Point, b: Point) => {
    if (Math.min(a.d, b.d) > 0.015 || Math.max(a.d, b.d) < -0.015) return 0
    const x = a.p[0] - b.p[0],
      y = a.p[1] - b.p[1],
      z = a.p[2] - b.p[2]
    const len = x * x + y * y + z * z
    return len > 0.006 ** 2 ? len : 0
  }
  const stamp = (x: Point, y: Point, z: Point, tag: number, flipped: boolean, level = 0): void => {
    const min = Math.min(x.d, y.d, z.d),
      max = Math.max(x.d, y.d, z.d)
    if (
      level < 4 &&
      ((min <= 0.015 && max >= -0.015) || (tag === 23 && !tool && (shaped(x.p) || shaped(y.p) || shaped(z.p))))
    ) {
      const ab = half(x, y, tag),
        bc = half(y, z, tag),
        ca = half(z, x, tag)
      if (ab || bc || ca) {
        // Split every marked edge in the same pass so both neighbours
        // refine in lockstep. A triangle never produces more than four.
        const split = (p: Point, q: Point, r: Point) => stamp(p, q, r, tag, flipped, level + 1)
        const pair = (a: Point, b: Point, c: Point, m: Point, n: Point) => {
          split(a, m, n)
          split(m, b, n)
          split(a, n, c)
        }
        if (ab && bc && ca) {
          split(x, ab, ca)
          split(y, bc, ab)
          split(z, ca, bc)
          split(ab, bc, ca)
        } else if (ab && bc) pair(x, y, z, ab, bc)
        else if (bc && ca) pair(y, z, x, bc, ca)
        else if (ca && ab) pair(z, x, y, ca, ab)
        else if (ab) {
          split(x, ab, z)
          split(ab, y, z)
        } else if (bc) {
          split(y, bc, x)
          split(bc, z, x)
        } else if (ca) {
          split(z, ca, y)
          split(ca, x, y)
        }
        return
      }
    }
    if (min > edges[edges.length - 1] || max < edges[0]) {
      triangle(x.index!, flipped ? z.index! : y.index!, flipped ? y.index! : z.index!)
      return
    }
    // The in-surface gradient points across the channel. Blend it into
    // the original normal along the rolled lips, retain a crisp rubber bed.
    const e1 = sub(y.p, x.p),
      e2 = sub(z.p, x.p)
    const gradient = unit(cross(sub(mul(e2, y.d - x.d), mul(e1, z.d - x.d)), cross(e1, e2)))
    const tri = [x, y, z]
    for (let k = 0; k <= edges.length; k++) {
      const lo = edges[k - 1] ?? -Infinity,
        hi = edges[k] ?? Infinity
      if (max <= lo || min >= hi) continue
      let poly = tri
      if (min < lo) poly = cut(poly, lo, true)
      if (max > hi) poly = cut(poly, hi, false)
      if (poly.length < 3) continue
      const first = position.count + extras.position.length / 3
      const bed = k === 4,
        wall = k === 3 || k === 5
      for (const v of poly) {
        const t = bed || wall || (k > 0 && k < edges.length) ? (v.d - lo) / (hi - lo) : 0
        const { strength, axial } = tool ? tool.fold(v.p) : { strength: 1, axial: 0 }
        const deep = strength * mix(height[k - 1] ?? 0, height[k] ?? 0, t)
        const slopeAtPoint = wall ? (k === 3 ? 24 : -24) : mix(slope[k - 1] ?? 0, slope[k] ?? 0, t)
        // Close the last few millimetres towards the wheel, across
        // the rolled lip. Following the rapidly turning local normal
        // here can fold the floor of the channel back through the paint.
        const axis: V = axial
          ? [mix(v.n[0], Math.sign(v.p[0]), axial), v.n[1] * (1 - axial), v.n[2] * (1 - axial)]
          : v.n
        const p = sub(v.p, mul(axis, deep))
        const n = unit(add(v.n, mul(gradient, strength * slopeAtPoint)))
        extras.position.push(p[0], p[1], p[2])
        extras.normal.push(n[0], n[1], n[2])
        extras.uv.push(v.u, v.v)
        const seal = strength > 0.17 || axial > 0
        if (bed && seal) extras.surface.push(0.031, 0.033, 0.041, 3)
        else if (wall && seal) extras.surface.push(0.083, 0.091, 0.109, 3)
        else extras.surface.push(1, 1, 1, tag)
      }
      for (let j = 2; j < poly.length; j++)
        triangle(first, first + j - (flipped ? 0 : 1), first + j - (flipped ? 1 : 0))
    }
  }
  for (let i = 0; i < old.length; i += 3) {
    const a = old[i],
      b = old[i + 1],
      c = old[i + 2]
    const tag = surface.getW(a)
    tool = undefined
    if (cuts && i < (cuts.bumperEnd ?? old.length) && (tag === 1 || tag === 23)) {
      const z = position.getZ(a)
      if (z < s.p.frontAxle - 0.09) tool = front
      else if (z > s.p.rearAxle + 0.09) tool = rear
      if (tool && !tool.near(position.getX(a), position.getY(a), z)) {
        triangle(a, b, c)
        continue
      }
    }
    if (!tool && tag !== 22 && tag !== 23) {
      triangle(a, b, c)
      continue
    }
    const x = local(a),
      y = local(b),
      z = local(c)
    stamp(x, y, z, tag, reverse[a] + reverse[b] + reverse[c] >= 2)
  }
  for (const name of Object.keys(extras)) {
    const { array, itemSize } = attributes[name]
    const packed = new Float32Array(array.length + extras[name].length)
    packed.set(array)
    packed.set(extras[name], array.length)
    g.setAttribute(name, new BufferAttribute(packed, itemSize))
  }
  g.setIndex(new BufferAttribute(indices.slice(0, cursor), 1))
  return g
}
