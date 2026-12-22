import { BufferGeometry, Float32BufferAttribute } from 'three'
import { randomSource, smooth, TAU } from '../game/math'
import type { RiftRoute } from '../game/rift'

// Match the front and back of the same gate. Use actual metres either
// side of the seam, independent of the two circuits' different lengths.
export function riftBurst(route: RiftRoute, stage: number, s: number, speed: number) {
  if (speed <= 5) return
  const next = route.gates[stage]
  const last = route.gates[stage - 1]
  const exit = last && s >= last.targetS && s < last.targetS + 33
  const gate = exit ? last : next
  if (!gate) return
  const metres = exit ? s - gate.targetS : s - gate.s
  if (metres <= -21 || metres >= 33) return
  const phase = (metres + 21) / 54
  const strength = smooth(5, 34, speed) * smooth(0, 0.31, phase) * (1 - smooth(0.45, 1, phase))
  return { phase, strength, seed: gate.progress * 93.17 }
}

// Triangulate two uneven rings once. At the start of the split, adjacent
// faces share vertices. Each then rotates around its own centre, refracting
// a slightly different part of the same scene. Leave a hole for the road.
export function burstGeometry() {
  const random = randomSource(0x42555253)
  type Point = [number, number]
  const sectorCount = 35
  const sector = TAU / sectorCount
  const ring = (start: number, width: number, shift: number) =>
    Array.from({ length: sectorCount }, (_, i): Point => {
      const a = (i + shift + random() * 0.62) * sector
      const x = Math.cos(a)
      const y = Math.sin(a)
      const r = (start + width * random()) / Math.max(Math.abs(x), Math.abs(y))
      return [x * r, y * r]
    })
  const positions: number[] = []
  const facets: number[] = []
  const barycentric: number[] = []
  const triangle = (a: Point, b: Point, c: Point, fleck: number) => {
    const cx = (a[0] + b[0] + c[0]) / 3
    const cy = (a[1] + b[1] + c[1]) / 3
    const id = random()
    for (const p of [a, b, c]) {
      positions.push(p[0], p[1], 0)
      facets.push(cx, cy, id, fleck)
    }
    barycentric.push(0, 0, 1, 0, 0, 1)
  }
  const inner = ring(0.178, 0.127, 0)
  const middle = ring(0.337, 0.127, 0.43)
  const outer = ring(0.54, 0.12, 0)
  for (let i = 0; i < sectorCount; i++) {
    const j = (i + 1) % sectorCount
    triangle(inner[i], middle[i], inner[j], 0)
    triangle(middle[i], middle[j], inner[j], 0)
    triangle(middle[i], outer[i], outer[j], 0)
    triangle(middle[i], outer[j], middle[j], 0)
  }
  // Thin splinters leave the banks with greater angular velocity.
  for (const [x, y] of [...inner, ...middle]) {
    const spread = 0.017 + random() * 0.046
    const length = 0.08 + random() * 0.34
    triangle([x, y], [x + y * spread, y - x * spread], [x * (1 + length), y * (1 + length)], 1)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('aFacet', new Float32BufferAttribute(facets, 4))
  geometry.setAttribute('uv', new Float32BufferAttribute(barycentric, 2))
  return geometry
}
