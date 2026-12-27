import { BufferGeometry, DataUtils, Float16BufferAttribute, Float32BufferAttribute, Material, Mesh } from 'three'
import { TAU } from '../game/math'

export type V = [number, number, number]
export type Surface = number | [number, number, number?]
type UV = [number, number, number, number]
type Projection = (p: V, u: number, v: number) => [number, number]

export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k]
export const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
export const unit = (v: V) => mul(v, 1 / (Math.hypot(v[0], v[1], v[2]) || 1))
const channel = (value: number, power: number) => ((value & 255) * power) / 255
export const hex = (n: number, power = 1): V => [channel(n >> 16, power), channel(n >> 8, power), channel(n, power)]
export const fromHex = (s: string) => parseInt(s.slice(1), 16)

// Multiple loaded cities dominate the geometry budget. Store just their
// unit normals and HDR pigments in half precision. Keep world coordinates
// and atlas UVs at full precision, even on the long alpine road.
function half(data: Float64Array, size: number) {
  const attr = new Float16BufferAttribute(data.length, size)
  for (let i = 0; i < data.length; i++) attr.array[i] = DataUtils.toHalfFloat(data[i])
  return attr
}

function grow(data: Float64Array, size: number) {
  const result = new Float64Array(size)
  result.set(data)
  return result
}

// Three keys programs by the presence of normals, even for custom shaders.
// Advertise the same layout as a finished batch when linking before build.
export function compileMesh(material: Material | Material[]) {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(0, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(0, 3))
  return new Mesh(geometry, material)
}

/** Static surfaces are joined at build time. One draw per material / city block
 * instead of one draw per lamp, trim strip or window. Coordinates are in metres. */
export class Batch {
  protected pos = new Float64Array(0)
  protected normal = new Float64Array(0)
  private uv = new Float64Array(0)
  private surface = new Float64Array(0)
  private readonly index: number[] = []
  private vertices = 0

  // Grow all four streams together, retaining double precision for the
  // vehicle chord tests and transforms until the final GPU conversion.
  private reserve(count: number) {
    if (3 * count <= this.pos.length) return
    const capacity = Math.max(256, this.vertices * 2, count)
    this.pos = grow(this.pos, 3 * capacity)
    this.normal = grow(this.normal, 3 * capacity)
    this.uv = grow(this.uv, 2 * capacity)
    this.surface = grow(this.surface, 4 * capacity)
  }

  get count() {
    return this.vertices
  }

  get indexCount() {
    return this.index.length
  }

  // An adaptive batch can replace the last patch with a finer grid while
  // preserving every earlier material boundary and vertex reference.
  protected rewind(vertexCount: number, indexCount: number) {
    this.vertices = vertexCount
    this.index.length = indexCount
  }

  // Uniform scaling about the local origin preserves all surface normals.
  scaleFrom(start: number, scale: number) {
    for (let i = 3 * start; i < 3 * this.vertices; i++) this.pos[i] *= scale
  }

  // Untextured parts can store a constant hinge point or lamp address.
  // Limit a write by surface type when a batch also contains textured faces.
  setUVFrom(start: number, u: number, v: number, type?: number) {
    for (let i = 2 * start; i < 2 * this.vertices; i += 2) {
      if (type !== undefined && this.surface[2 * i + 3] !== type) continue
      this.uv[i] = u
      this.uv[i + 1] = v
    }
  }

  // Duplicate a complete run of faces across the centre plane. With the
  // same winding after reflection, cross products change sign in Y and Z.
  mirrorX(start: number) {
    const end = this.count
    const offset = end - start
    const stop = this.index.length
    let first = stop
    while (first > 0 && this.index[first - 1] >= start) first--
    this.reserve(end + offset)
    this.pos.copyWithin(3 * end, 3 * start, 3 * end)
    this.normal.copyWithin(3 * end, 3 * start, 3 * end)
    this.uv.copyWithin(2 * end, 2 * start, 2 * end)
    this.surface.copyWithin(4 * end, 4 * start, 4 * end)
    this.vertices += offset
    for (let i = 3 * end; i < 3 * this.vertices; i += 3) {
      this.pos[i] *= -1
      this.normal[i + 1] *= -1
      this.normal[i + 2] *= -1
    }
    for (let i = first; i < stop; i++) this.index.push(this.index[i] + offset)
  }

  vertex(p: V, n: V, surface: Surface, u: number, v: number) {
    this.reserve(this.vertices + 1)
    const i = this.vertices++
    const flat = typeof surface === 'number'
    const color = flat ? surface : surface[0]
    const power = flat ? 1 : (surface[2] ?? 1)
    this.pos[3 * i] = p[0]
    this.pos[3 * i + 1] = p[1]
    this.pos[3 * i + 2] = p[2]
    this.normal[3 * i] = n[0]
    this.normal[3 * i + 1] = n[1]
    this.normal[3 * i + 2] = n[2]
    this.surface[4 * i] = channel(color >> 16, power)
    this.surface[4 * i + 1] = channel(color >> 8, power)
    this.surface[4 * i + 2] = channel(color, power)
    this.surface[4 * i + 3] = flat ? 0 : surface[1]
    this.uv[2 * i] = u
    this.uv[2 * i + 1] = v
    return i
  }

  quad(a: V, b: V, c: V, d: V, s: Surface, uv: UV = [0, 0, 1, 1]) {
    const n = unit(cross(sub(b, a), sub(d, a)))
    const i = this.vertex(a, n, s, uv[0], uv[1])
    this.vertex(b, n, s, uv[2], uv[1])
    this.vertex(c, n, s, uv[2], uv[3])
    this.vertex(d, n, s, uv[0], uv[3])
    this.index.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  tri(a: V, b: V, c: V, s: Surface) {
    const n = unit(cross(sub(b, a), sub(c, a)))
    const i = this.vertex(a, n, s, 0, 0)
    this.vertex(b, n, s, 1, 0)
    this.vertex(c, n, s, 1, 1)
    this.index.push(i, i + 1, i + 2)
  }

  grid(
    nx: number,
    ny: number,
    fn: (u: number, v: number) => V,
    s: Surface,
    uv: UV | Projection = [0, 0, 1, 1],
    normalAt?: (point: V) => V
  ) {
    const base = this.count
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const u = i / nx,
          v = j / ny
        const p = fn(u, v)
        let n: V
        if (normalAt) n = normalAt(p)
        else {
          const dx = sub(i === nx ? p : fn(u + 0.001, v), i === 0 ? p : fn(u - 0.001, v))
          const dy = sub(j === ny ? p : fn(u, v + 0.001), j === 0 ? p : fn(u, v - 0.001))
          n = unit(cross(dx, dy))
        }
        if (typeof uv === 'function') this.vertex(p, n, s, ...uv(p, u, v))
        else this.vertex(p, n, s, uv[0] + u * (uv[2] - uv[0]), uv[1] + v * (uv[3] - uv[1]))
        if (i === nx || j === ny) continue
        const k = base + j * (nx + 1) + i
        this.index.push(k, k + 1, k + nx + 2, k, k + nx + 2, k + nx + 1)
      }
  }

  oriented(center: V, x: V, y: V, z: V, s: Surface) {
    const p = (i: number, j: number, k: number): V => [
      center[0] + (i * x[0] + j * y[0] + k * z[0]) * 0.5,
      center[1] + (i * x[1] + j * y[1] + k * z[1]) * 0.5,
      center[2] + (i * x[2] + j * y[2] + k * z[2]) * 0.5,
    ]
    const a = p(-1, -1, 1),
      b = p(1, -1, 1),
      c = p(1, 1, 1),
      d = p(-1, 1, 1)
    const e = p(-1, -1, -1),
      f = p(1, -1, -1),
      g = p(1, 1, -1),
      h = p(-1, 1, -1)
    this.quad(a, b, c, d, s)
    this.quad(f, e, h, g, s)
    this.quad(e, a, d, h, s)
    this.quad(b, f, g, c, s)
    this.quad(d, c, g, h, s)
    this.quad(e, f, b, a, s)
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, s: Surface, yaw = 0) {
    const rx = Math.cos(yaw),
      rz = Math.sin(yaw)
    this.oriented([x, y, z], [w * rx, 0, w * rz], [0, h, 0], [-d * rz, 0, d * rx], s)
  }

  beam(a: V, b: V, w: number, h: number, s: Surface) {
    const z = sub(b, a),
      dir = unit(z)
    const x = unit(cross(Math.abs(dir[1]) < 0.999 ? [0, 1, 0] : [0, 0, 1], dir))
    this.oriented(mul(add(a, b), 0.5), mul(x, w), mul(cross(dir, x), h), z, s)
  }

  /** Cylinder between arbitrary endpoints, optionally tapered or hollow. */
  tube(a: V, b: V, r: number, s: Surface, segments = 12, rEnd = r, caps = true) {
    const axis = unit(sub(b, a))
    const right = unit(cross(Math.abs(axis[1]) < 0.98 ? [0, 1, 0] : [0, 0, 1], axis))
    const up = cross(axis, right)
    const point = (angle: number) => add(mul(right, Math.cos(angle)), mul(up, Math.sin(angle)))
    for (let i = 0; i < segments; i++) {
      const p1 = point((i * TAU) / segments),
        p2 = point(((i + 1) * TAU) / segments)
      const t = add(a, mul(p1, r)),
        u = add(a, mul(p2, r)),
        v = add(b, mul(p2, rEnd)),
        w = add(b, mul(p1, rEnd))
      this.quad(t, u, v, w, s)
      if (caps) {
        this.tri(a, u, t, s)
        this.tri(b, w, v, s)
      }
    }
  }

  // Annulus in local XY (tail lights) or YZ (wheels).
  ring(
    pos: V,
    outer: number,
    inner: number,
    s: Surface,
    segments = 32,
    axis: 'x' | 'z' = 'z',
    start = 0,
    span = TAU
  ) {
    const p = (a: number, r: number): V =>
      axis === 'z'
        ? [pos[0] + Math.cos(a) * r, pos[1] + Math.sin(a) * r, pos[2]]
        : [pos[0], pos[1] + Math.cos(a) * r, pos[2] + Math.sin(a) * r]
    for (let i = 0; i < segments; i++) {
      const a = start + (span * i) / segments,
        b = start + (span * (i + 1)) / segments
      this.quad(p(a, outer), p(b, outer), p(b, inner), p(a, inner), s)
    }
  }

  geometry(compact = false, compactSurface = compact) {
    const geo = new BufferGeometry()
    const attribute = (data: Float64Array, size: number, packed = false) => {
      const values = data.subarray(0, size * this.vertices)
      return packed ? half(values, size) : new Float32BufferAttribute(values, size)
    }
    geo.setAttribute('position', attribute(this.pos, 3))
    geo.setAttribute('normal', attribute(this.normal, 3, compact))
    geo.setAttribute('uv', attribute(this.uv, 2))
    geo.setAttribute('surface', attribute(this.surface, 4, compactSurface))
    geo.setIndex(this.index)
    geo.computeBoundingSphere()
    return geo
  }

  mesh<T extends Material>(material: T, compact = false) {
    return new Mesh(this.geometry(compact), material)
  }
}
