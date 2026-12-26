import { DataTexture, LinearFilter, LinearMipmapLinearFilter, type Mesh, RedFormat, Vector4 } from 'three'
import { clamp } from '../game/math'

// Slice the static harbour at its water level. The one-channel distance
// field follows the actual hulls, island walls, piers and turbine footings.
// Only an eight-metre band around each intersecting edge needs rasterising.
export function waterline(meshes: readonly Mesh[], level: number, x: number, z: number, size = 2048) {
  const field = new Uint8Array(size * size)
  const offsetX = size * 0.5 - x,
    offsetZ = size * 0.5 - z
  const radius = 8
  const paint = (ax: number, az: number, bx: number, bz: number) => {
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - radius))
    const z0 = Math.max(0, Math.floor(Math.min(az, bz) - radius))
    const x1 = Math.min(size, Math.ceil(Math.max(ax, bx) + radius))
    const z1 = Math.min(size, Math.ceil(Math.max(az, bz) + radius))
    const dx = bx - ax,
      dz = bz - az
    const scale = 1 / Math.max(1e-8, dx * dx + dz * dz)
    for (let j = z0; j < z1; j++) {
      for (let i = x0; i < x1; i++) {
        const px = i + 0.5 - ax,
          pz = j + 0.5 - az
        const t = clamp((px * dx + pz * dz) * scale)
        const d = Math.sqrt((px - t * dx) ** 2 + (pz - t * dz) ** 2)
        const index = j * size + i
        if (d < radius) field[index] = Math.max(field[index], Math.round(255 * (1 - d / radius)))
      }
    }
  }
  for (const m of meshes) {
    // All static city batches are already expressed in world metres.
    const geo = m.geometry,
      ids = geo.index
    // Dream Race rolls the deck independently of the sea. Its supports
    // leave the water, so a fixed wake would float below an empty span.
    if (!ids || !m.visible || geo.hasAttribute('aRibbon')) continue
    const p = geo.getAttribute('position')
    const slice = (a: number, b: number, c: number) => {
      const height = level - p.getY(a)
      const u = height / (p.getY(b) - p.getY(a))
      const v = height / (p.getY(c) - p.getY(a))
      const x = p.getX(a),
        z = p.getZ(a)
      paint(
        offsetX + x + (p.getX(b) - x) * u,
        offsetZ + z + (p.getZ(b) - z) * u,
        offsetX + x + (p.getX(c) - x) * v,
        offsetZ + z + (p.getZ(c) - z) * v
      )
    }
    for (let k = 0; k < ids.count; k += 3) {
      const a = ids.getX(k),
        b = ids.getX(k + 1),
        c = ids.getX(k + 2)
      const lowA = p.getY(a) < level,
        lowB = p.getY(b) < level,
        lowC = p.getY(c) < level
      if (lowA === lowB && lowA === lowC) continue
      if (lowA === lowB) slice(c, a, b)
      else if (lowA === lowC) slice(b, c, a)
      else slice(a, b, c)
    }
  }
  const texture = new DataTexture(field, size, size, RedFormat)
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return { texture, bounds: new Vector4(offsetX, offsetZ, 1 / size, radius) }
}
