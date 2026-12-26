import { Uint8BufferAttribute, type BufferGeometry } from 'three'
import { brakeLevers, finish, pedals, wipers } from './interior'
import type { V } from './mesh'

// The dash, steering wheel and rear trim each form a rigid assembly.
// Bake their short-range shadows separately, in their own local spaces.
// A byte per vertex also keeps reflections out of the shaded crevices.
export function shadeCabin(geometry: BufferGeometry, eye: V = [0, 0, 0], density = 128) {
  const { position: p, normal: n, surface } = geometry.attributes
  const indices = geometry.index!.array
  const contact = new Uint8BufferAttribute(p.count, 1, true)
  contact.array.fill(255)
  geometry.setAttribute('contact', contact)
  const steps = 7
  const pad = steps + 3
  geometry.computeBoundingBox()
  const { min, max } = geometry.boundingBox!
  const length = (size: number) => Math.ceil(size * density) + pad * 2
  const row = length(max.x - min.x)
  const layer = row * length(max.y - min.y)
  const cells = new Uint32Array(Math.ceil((layer * length(max.z - min.z)) / 32))
  const cell = (x: number, y: number, z: number) =>
    Math.floor(x) + pad + (Math.floor(y) + pad) * row + (Math.floor(z) + pad) * layer
  // One bit per voxel. Sample the actual triangles, including the walls of
  // the recessed openings. Leave moving pedals and wiper arms out of the bake.
  const fixed = (id: number) =>
    (id < wipers || id >= wipers + 64) && (id < pedals || id >= pedals + 64) && id < brakeLevers
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2]
    const id = surface.getW(a),
      kind = id % 32
    if (!fixed(id) || (kind >= 4 && kind <= 14) || kind === 27) continue
    const x = (p.getX(a) - min.x) * density
    const y = (p.getY(a) - min.y) * density
    const z = (p.getZ(a) - min.z) * density
    const dx = (p.getX(b) - p.getX(a)) * density
    const dy = (p.getY(b) - p.getY(a)) * density
    const dz = (p.getZ(b) - p.getZ(a)) * density
    const ex = (p.getX(c) - p.getX(a)) * density
    const ey = (p.getY(c) - p.getY(a)) * density
    const ez = (p.getZ(c) - p.getZ(a)) * density
    const width = Math.max(1, Math.ceil(1.4 * Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz))))
    const height = Math.max(1, Math.ceil(1.4 * Math.max(Math.abs(ex), Math.abs(ey), Math.abs(ez))))
    for (let j = 0; j <= height; j++) {
      const v = j / height
      const count = Math.ceil(width * (1 - v))
      for (let k = 0; k <= count; k++) {
        const u = count ? (k * (1 - v)) / count : 0
        const bit = cell(x + u * dx + v * ex, y + u * dy + v * ey, z + u * dz + v * ez)
        cells[bit >>> 5] |= 1 << (bit & 31)
      }
    }
  }
  // Each pair of opposite directions contributes a single hemisphere ray.
  const rays = []
  for (let x = -1; x <= 1; x++)
    for (let y = -1; y <= 1; y++)
      for (let z = -1; z <= 1; z++)
        if (x + y * row + z * layer > 0)
          rays.push({ x, y, z, stride: x + y * row + z * layer, scale: 1 / Math.hypot(x, y, z) })
  for (let i = 0; i < p.count; i++) {
    const id = surface.getW(i)
    const kind = id % 32
    if (!fixed(id) || (kind > 2 && kind !== 15 && kind !== 24 && kind !== finish.rubber && kind !== finish.suede))
      continue
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const nx = n.getX(i),
      ny = n.getY(i),
      nz = n.getZ(i)
    const side = (x - eye[0]) * nx + (y - eye[1]) * ny + (z - eye[2]) * nz > 0 ? -1 : 1
    const start = cell(
      (x - min.x) * density + nx * side,
      (y - min.y) * density + ny * side,
      (z - min.z) * density + nz * side
    )
    let blocked = 0,
      sum = 0
    for (const d of rays) {
      const dot = side * (nx * d.x + ny * d.y + nz * d.z)
      if (!dot) continue
      const weight = Math.abs(dot) * d.scale
      const stride = dot < 0 ? -d.stride : d.stride
      sum += weight
      let bit = start
      for (let k = 1; k <= steps; k++) {
        bit += stride
        if (cells[bit >>> 5] & (1 << (bit & 31))) {
          blocked += weight * (1 - k / (steps + 1))
          break
        }
      }
    }
    const factor = 1 - (0.86 * blocked) / (sum || 1)
    contact.setX(i, factor)
    surface.setXYZ(i, surface.getX(i) * factor, surface.getY(i) * factor, surface.getZ(i) * factor)
  }
}
