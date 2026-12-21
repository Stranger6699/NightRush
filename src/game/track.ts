import { CatmullRomCurve3, Vector3 } from 'three'
import { courses, supportsMode, type Course } from './catalog'
import { dreamLayout, type DreamLayout } from './dream'
import { angleDiff, clamp, mix, mod, wrap } from './math'

export interface RoadPoint {
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
  curvature: number
  rx: number
  rz: number
}

export type Turn = { s: number; k: number; grade: 1 | 2 | 3 }

export class Track {
  readonly turns: Turn[] = []
  readonly course: Course
  readonly length: number
  readonly climb: number
  readonly count: number
  readonly step: number
  readonly half: number
  readonly nodes: RoadPoint[]
  readonly pads: { s: number; offset: number }[]
  readonly dream?: DreamLayout
  readonly path: string
  readonly mapScale: number
  readonly mapX: number
  readonly mapZ: number

  constructor(
    public readonly index: number,
    dream = false
  ) {
    const c = (this.course = courses[index])
    const curve = new CatmullRomCurve3(
      c.points.map(([x, z, y]) => new Vector3(x * c.scale, y ?? 0, z * c.scale)),
      true,
      'centripetal'
    )
    curve.arcLengthDivisions = 5000
    const length = (this.length = curve.getLength())
    this.count = Math.ceil(length / 2.4)
    this.step = length / this.count
    this.half = c.width / 2
    const nodes = (this.nodes = Array.from({ length: this.count }, (_, i): RoadPoint => {
      const p = curve.getPointAt(i / this.count)
      const t = curve.getTangentAt(i / this.count)
      const yaw = Math.atan2(t.x, -t.z)
      return {
        x: p.x,
        z: p.z,
        y: p.y,
        yaw,
        rx: Math.cos(yaw),
        rz: Math.sin(yaw),
        pitch: Math.asin(t.y),
        curvature: 0,
      }
    }))
    let climb = 0
    for (let i = 0; i < nodes.length; i++) {
      climb += Math.max(0, nodes[(i + 1) % nodes.length].y - nodes[i].y)
      nodes[i].curvature =
        angleDiff(nodes[mod(i - 2, nodes.length)].yaw, nodes[(i + 2) % nodes.length].yaw) / (4 * this.step)
    }
    this.climb = Math.round(climb)
    this.pads = c.pads.map(([s, o]) => ({ s: s * length, offset: o * this.half }))
    if (dream) {
      this.dream = dreamLayout(this)
      for (const { index, ...position } of this.dream.pads) Object.assign(this.pads[index], position)
    }
    // Use the peak direction change through the bend, not just the first
    // threshold crossing. This keeps the arrow stable as the car approaches.
    let bend: Turn | undefined
    for (let i = 0; i < nodes.length; i++) {
      const s = i * this.step
      const k = angleDiff(nodes[i].yaw, this.node(s + 52).yaw)
      if (Math.abs(k) < 0.31) {
        bend = undefined
        continue
      }
      if (!bend || bend.k * k < 0) {
        bend = { s: s + 16, k, grade: 1 }
        this.turns.push(bend)
      }
      if (Math.abs(k) > Math.abs(bend.k)) bend.k = k
      bend.grade = Math.abs(bend.k) >= 0.59 ? 3 : Math.abs(bend.k) >= 0.4 ? 2 : 1
    }
    const x = nodes.map(n => n.x)
    const z = nodes.map(n => n.z)
    this.mapX = (Math.max(...x) + Math.min(...x)) / 2
    this.mapZ = (Math.max(...z) + Math.min(...z)) / 2
    this.mapScale = 176 / Math.max(Math.max(...x) - Math.min(...x), Math.max(...z) - Math.min(...z))
    this.path =
      nodes
        .filter((_, i) => !(i % 4))
        .map((p, i) => {
          const m = this.map(p)
          return (i === 0 ? 'M' : 'L') + m.x.toFixed(2) + ',' + m.y.toFixed(2)
        })
        .join(' ') + ' Z'
  }

  map(p: { x: number; z: number }) {
    return { x: 100 + (p.x - this.mapX) * this.mapScale, y: 100 + (p.z - this.mapZ) * this.mapScale }
  }

  node(s: number) {
    return this.nodes[mod(Math.round(s / this.step), this.count)]
  }

  at(s: number, offset = 0): RoadPoint {
    const t = mod(s, this.length) / this.step
    const a = this.nodes[Math.floor(t) % this.count]
    const b = this.nodes[(Math.floor(t) + 1) % this.count]
    const k = t % 1
    const rx = mix(a.rx, b.rx, k)
    const rz = mix(a.rz, b.rz, k)
    return {
      x: mix(a.x, b.x, k) + offset * rx,
      z: mix(a.z, b.z, k) + offset * rz,
      y: mix(a.y, b.y, k),
      yaw: a.yaw + angleDiff(a.yaw, b.yaw) * k,
      rx,
      rz,
      pitch: mix(a.pitch, b.pitch, k),
      curvature: mix(a.curvature, b.curvature, k),
    }
  }

  // Local projection keeps progress continuous at the start line and on hairpins.
  project(x: number, z: number, prevS: number) {
    const i = Math.round(prevS / this.step)
    let best = Infinity,
      s = prevS
    for (let j = i - 3; j <= i + 2; j++) {
      const a = this.nodes[mod(j, this.count)],
        b = this.nodes[mod(j + 1, this.count)]
      const dx = b.x - a.x,
        dz = b.z - a.z
      const h = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz))
      const error = (x - a.x - dx * h) ** 2 + (z - a.z - dz * h) ** 2
      if (error < best) {
        best = error
        s = (j + h) * this.step
      }
    }
    const p = this.at(s)
    return { s, p, offset: (x - p.x) * p.rx + (z - p.z) * p.rz }
  }

  inTunnel(s: number) {
    const t = mod(s, this.length) / this.length
    return this.course.tunnels.some(([a, b]) => t >= a && t < b)
  }

  delta(from: number, to: number) {
    return wrap(to - from, this.length)
  }

  // Dream laps occupy different surfaces. Cars close together across a lap
  // line still interact, while lapped traffic is a whole deck away. Fixed
  // landmarks and pads repeat every lap and always use delta() instead.
  trafficDelta(from: number, to: number) {
    return this.dream ? to - from : this.delta(from, to)
  }

  nextTurn(s: number, look: number) {
    for (let d = 8; d <= look; d += 7) {
      const k = angleDiff(this.node(s + d).yaw, this.node(s + d + 50).yaw)
      if (Math.abs(k) > 0.42) return { d, k }
    }
    return null
  }
}

// A replay, retry and finish camera share the exact same pad positions.
// Never move the pads on a cached time trial or on its recorded ghost.
const standardTracks = new Map<number, Track>()
const dreamTracks = new Map<number, Track>()
export function trackFor(index: number, dream = false) {
  if (dream && !supportsMode(index, 'dream')) index = 0
  const cache = dream ? dreamTracks : standardTracks
  if (!cache.has(index)) cache.set(index, new Track(index, dream))
  return cache.get(index)!
}
