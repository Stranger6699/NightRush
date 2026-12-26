import { darkMetal as graphite } from './carShell'
import type { Batch, Surface, V } from '../../graphics/mesh'

export type Panel = (u: number, v: number) => V
export type Opening = (u: number, v: number, recess?: number) => V

export const returnSteps = 12

// The exhibit tessellates long strips more finely than the nominal grid.
// Count the actual segments so caps share every sample with the last band.
export function stripSegments(b: Batch, n: number, path: Panel, finish: Surface, rows: 1 | 3 = 1) {
  const start = b.indexCount
  b.grid(n, rows, path, finish)
  return (b.indexCount - start) / (6 * rows)
}

export function cap(b: Batch, n: number, rim: (u: number) => V, center: V, finish: Surface) {
  for (let i = 0; i < n; i++) b.tri(rim(i / n), rim((i + 1) / n), center, finish)
}

// A moulded insert in the local coordinates of a light or a duct.
// Depth increases inwards, including parts mounted on the side returns.
export function moulding(
  b: Batch,
  point: Opening,
  nx: number,
  ny: number,
  depth: number,
  finish: Surface,
  edge: Surface = graphite
) {
  b.grid(nx, ny, point, finish)
  b.grid(nx, ny, (u, v) => point(u, v, depth), edge)
  for (const end of [0, 1]) {
    b.grid(nx, 1, (u, v) => point(u, end, depth * v), edge)
    b.grid(1, ny, (u, v) => point(end, v, depth * u), edge)
  }
}
