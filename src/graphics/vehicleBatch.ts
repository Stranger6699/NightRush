import { BufferGeometry } from 'three'
import { Batch, sub, type Surface, type V } from './mesh'

export function indexed(source: BufferGeometry, index: number[] | BufferGeometry['index']) {
  const result = new BufferGeometry().setIndex(index)
  for (const [name, attr] of Object.entries(source.attributes)) result.setAttribute(name, attr)
  result.boundingSphere = source.boundingSphere
  return result
}

// Keep the full profile at the edge of each panel. The small bevels,
// upholstery, optics and rubber mouldings need fewer samples than paint.
function divisions(n: number, panel: boolean) {
  if (panel || n <= 5) return n
  return Math.max(4, Math.ceil(n / 2))
}

// A second index buffer references the same vertex data. Keep both ends of
// every curve and never collapse a circular section down to a line.
function stride(n: number, panel: boolean) {
  if (panel) return n >= 4 && n % 2 === 0 ? 2 : 1
  return n >= 12 ? 4 : n >= 9 ? 3 : n >= 4 ? 2 : n
}

// A coarse chord must face the same way as the analytic normal at all
// three ends. Otherwise the reflection would turn inside out over a lip.
function aligned(p: Float64Array, n: Float64Array, a: number, b: number, c: number) {
  const ax = p[b] - p[a],
    ay = p[b + 1] - p[a + 1],
    az = p[b + 2] - p[a + 2]
  const bx = p[c] - p[a],
    by = p[c + 1] - p[a + 1],
    bz = p[c + 2] - p[a + 2]
  const x = ay * bz - az * by,
    y = az * bx - ax * bz,
    z = ax * by - ay * bx
  // Lower bumper returns also bend when the final ground clearance is
  // applied. Allow for that extra turn before selecting the chord.
  const limit = Math.abs(p[a + 2]) > 1.88 && p[a + 1] < 0.58 ? 0.29 * Math.sqrt(x * x + y * y + z * z) : 0
  return (
    x * n[a] + y * n[a + 1] + z * n[a + 2] > limit &&
    x * n[b] + y * n[b + 1] + z * n[b + 2] > limit &&
    x * n[c] + y * n[c + 1] + z * n[c + 2] > limit
  )
}

export class VehicleBatch extends Batch {
  private readonly far: number[] = []

  constructor(private readonly wheel = false) {
    super()
  }

  // Half precision is lossless for the small integer finish and brake
  // flags. Keep normals at full precision for the grazing reflections.
  override geometry() {
    return super.geometry(false, true)
  }

  nearOnly(build: () => void) {
    const before = this.far.length
    build()
    this.far.length = before
  }

  static wheelSegments(n: number) {
    return n >= 48 ? 4 * Math.ceil(n / 8) : divisions(n, false)
  }

  // The distant tyre spans the grooves, keeping the two shoulder seams
  // and the full-radius centre rib so the contact patch never lifts.
  tread(segments: number, draw: () => void) {
    const start = this.count,
      before = this.far.length
    draw()
    this.far.length = before
    const n = VehicleBatch.wheelSegments(segments)
    const last = this.count - (n + 1)
    const centre = (start + last) / 2
    for (const row of [start, centre]) {
      for (let i = 0; i < n; i += 2) {
        const a = row + i,
          b = a + centre - start
        this.far.push(a, a + 2, b + 2, a, b + 2, b)
      }
    }
  }

  private alignedGrid(start: number, nx: number, ny: number, du: number, dv: number) {
    for (let y = 0; y < ny; y += dv) {
      const next = 3 * (nx + 1) * Math.min(dv, ny - y)
      for (let x = 0; x < nx; x += du) {
        const a = 3 * (start + y * (nx + 1) + x)
        const b = a + 3 * Math.min(du, nx - x)
        if (
          !aligned(this.pos, this.normal, a, b, b + next) ||
          !aligned(this.pos, this.normal, a, b + next, a + next)
        )
          return false
      }
    }
    return true
  }

  override grid(...args: Parameters<Batch['grid']>) {
    const [cols, rows, point, surface, uv] = args
    const tag = typeof surface === 'number' ? 0 : surface[1]
    const panel = tag === 1 || tag === 22 || tag === 23 || tag === 16 || tag === 17 || tag === 30
    // Keep adjacent bands in step around the complete circumference.
    // A distant wheel, tail light or exhaust needs a circular silhouette.
    const closed = !panel && cols >= 4 && Math.hypot(...sub(point(0, 0.5), point(1, 0.5))) < 1e-7
    const wire = (cols === 12 && rows === 1) || (cols === 6 && rows >= 4)
    let nx =
      this.wheel && closed
        ? VehicleBatch.wheelSegments(cols)
        : divisions(cols, panel || wire || (closed && !this.wheel && cols >= 28))
    let ny = divisions(rows, panel)
    const start = this.count
    const first = this.indexCount
    super.grid(nx, ny, point, surface, uv)
    if (!this.alignedGrid(start, nx, ny, 1, 1)) {
      this.rewind(start, first)
      nx = cols >= 4 ? cols * 2 : cols
      ny = rows >= 4 ? rows * 2 : rows
      super.grid(nx, ny, point, surface, uv)
    }
    // Retain the broad instrument hood through the glass. The two
    // short lamp returns share their centre row with the quarter panel.
    const dash = tag === 26 && cols >= 32 && rows >= 10
    const arc = !this.wheel && nx >= 36 && nx % 3 === 0 ? 3 : nx >= 12 ? 2 : 1
    let du = closed ? arc : dash ? 1 : stride(nx, panel),
      dv = dash || (panel && (ny === 6 || ny === 10)) ? 1 : stride(ny, panel)
    while ((du > 1 || dv > 1) && !this.alignedGrid(start, nx, ny, du, dv)) {
      const u = Math.max(1, Math.floor(du / 2))
      const v = Math.max(1, Math.floor(dv / 2))
      if (du > 1 && this.alignedGrid(start, nx, ny, u, dv)) {
        du = u
        break
      }
      if (dv > 1 && this.alignedGrid(start, nx, ny, du, v)) {
        dv = v
        break
      }
      du = u
      dv = v
    }
    for (let y = 0; y < ny; y += dv) {
      const next = (nx + 1) * Math.min(dv, ny - y)
      for (let x = 0; x < nx; x += du) {
        const a = start + y * (nx + 1) + x
        const b = a + Math.min(du, nx - x)
        this.far.push(a, b, b + next, a, b + next, a + next)
      }
    }
  }

  override tube(a: V, b: V, r: number, s: Surface, segments = 12, rEnd = r, caps = true) {
    const radius = Math.max(r, rEnd)
    // Keep the seat piping, but leave individual thread stitches on the
    // inspection model. Fasteners disappear as a whole at race distance.
    if (radius < 0.001) return
    const sides = radius < 0.012 ? 6 : radius < 0.03 ? 10 : 20
    const draw = () => super.tube(a, b, r, s, Math.min(segments, sides), rEnd, caps)
    if (radius < 0.016 && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.045) this.nearOnly(draw)
    else draw()
  }

  override quad(...args: Parameters<Batch['quad']>) {
    const i = this.count
    super.quad(...args)
    this.far.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  override tri(a: V, b: V, c: V, surface: Surface) {
    const i = this.count
    super.tri(a, b, c, surface)
    this.far.push(i, i + 1, i + 2)
  }

  override mirrorX(start: number) {
    const offset = this.count - start
    const end = this.far.length
    let first = end
    while (first > 0 && this.far[first - 1] >= start) first--
    for (let i = first; i < end; i++) this.far.push(this.far[i] + offset)
    super.mirrorX(start)
  }

  distant(source: BufferGeometry) {
    return indexed(source, this.far)
  }
}
