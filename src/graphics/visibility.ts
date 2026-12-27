import { Box3, type BufferGeometry, Matrix4, Mesh, type ShaderMaterial, Vector3 } from 'three'
import { angleDiff, mod } from '../game/math'
import type { Track } from '../game/track'

const identity = new Matrix4()
const blockSize = 3 * 256

// A single row of towers can span nearly two kilometres. Trim contiguous
// blocks at either end without splitting the draw or reordering triangles.
// Three intersects the one material group with the existing detail range.
// The latter remains intact for shadow baking and every subsequent camera.
export function cityMesh(geometry: BufferGeometry, material: ShaderMaterial): Mesh {
  const indices = geometry.index!.array
  if (indices.length <= blockSize) return new Mesh(geometry, material)
  const mesh = new Mesh(geometry, [material])
  geometry.addGroup(0, indices.length)
  const group = geometry.groups[0]
  const { position, surface } = geometry.attributes
  const point = new Vector3()
  const blocks: (Box3 | null)[] = []
  for (let start = 0; start < indices.length; start += blockSize) {
    const box = new Box3()
    const end = Math.min(start + blockSize, indices.length)
    for (let j = start; j < end; j++) {
      const vertex = indices[j]
      const kind = surface.getW(vertex)
      // Turbines and spectators move in mesh.vert beyond their rest bounds.
      if (kind >= 32 && kind < 37) {
        box.makeEmpty()
        break
      }
      box.expandByPoint(point.fromBufferAttribute(position, vertex))
    }
    // Pad the bounds for projection rounding at the far clip plane.
    blocks.push(box.isEmpty() ? null : box.expandByScalar(4))
  }
  mesh.intersectsFrustum = frustum => {
    if (!frustum.intersectsObject(mesh)) return false
    if (!mesh.matrixWorld.equals(identity) || geometry.hasAttribute('aRibbon')) {
      group.start = 0
      group.count = indices.length
      return true
    }
    const { start, count } = geometry.drawRange
    let first = Math.floor(start / blockSize)
    let last = Math.ceil(Math.min(start + count, indices.length) / blockSize) - 1
    while (first <= last && blocks[first] && !frustum.intersectsBox(blocks[first]!)) first++
    if (first > last) return false
    while (last > first && blocks[last] && !frustum.intersectsBox(blocks[last]!)) last--
    group.start = first * blockSize
    group.count = Math.min(indices.length, (last + 1) * blockSize) - group.start
    return true
  }
  return mesh
}

// A straight ray leaving a curved tunnel must pass every cross section.
// Enclose each opening in a slightly larger circle and intersect its
// horizontal viewing angles. An empty interval proves the portal is hidden
// even if the driver looks back. Vertical bends are deliberately ignored.
function blocked(track: Track, eye: Vector3, from: number, to: number, direction: number) {
  const radius = track.half + 5
  let reference = 0,
    left = -Math.PI,
    right = Math.PI
  for (let i = from + direction * 9; (to - i) * direction > 0; i += direction * 5) {
    const p = track.nodes[i]
    const dx = p.x - eye.x,
      dz = p.z - eye.z
    const distance = Math.hypot(dx, dz)
    if (distance <= radius) continue
    const angle = Math.atan2(dx, dz)
    if (left === -Math.PI) reference = angle
    const half = Math.asin(radius / distance)
    const center = angleDiff(reference, angle)
    left = Math.max(left, center - half)
    right = Math.min(right, center + half)
    if (left > right) return true
  }
  return false
}

export function hiddenExterior(track: Track, eye: Vector3, progress: number) {
  const index = Math.round(mod(progress, track.length) / track.step)
  for (const interval of track.course.tunnels) {
    const a = Math.round(interval[0] * track.count)
    const b = Math.round(interval[1] * track.count)
    // Account for camera offsets, including the front tracking shot.
    if (index - a < 30 || b - index < 30) continue
    return blocked(track, eye, index, a, -1) && blocked(track, eye, index, b, 1)
  }
  return false
}
