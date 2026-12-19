import { type Mesh, Vector3 } from 'three'
import { mod, randomSource, TAU } from '../game/math'
import type { Track } from '../game/track'
import { type City, billboard, dark, neon, offset, steel, wall } from './architecture'
import { seaLevel } from './harbour'
import { Batch, type V } from './mesh'
import type { AttachFixture } from './trackside'
import { ribbonAngle, roadTangent } from './dreamFrame'

type Actor = {
  at: number
  mesh: Mesh
  pose: (mesh: Mesh, seconds: number, low: boolean) => void
  range?: number
}

// City owns and disposes all of the batches. Geometry stays static.
// Using race time means a photo or a replay seek puts the traffic back in place.
export class StreetScene {
  private readonly actors: Actor[] = []
  constructor(
    private readonly city: City,
    private readonly track: Track,
    private readonly attach?: AttachFixture
  ) {
    if (track.index === 1) {
      for (const [s, d] of [
        [38, 1],
        [150, -1],
        [245, 1],
        [track.length * 0.542, 1],
        [track.length * 0.923, -1],
      ])
        this.stand(s, d)
    }
    if (track.index === 3) {
      for (const [i, f] of [0.014, 0.06, 0.145, 0.246, 0.486, 0.754, 0.872].entries())
        this.drone(track.length * f, i % 2 ? 1 : -1)
    }
  }

  private actor(batch: Batch, at: number, pose: Actor['pose'], range?: number) {
    const mesh = this.city.batch(batch)!
    // The initial cube-map capture should not bake moving objects into the car paint.
    mesh.visible = false
    this.actors.push({ at, mesh, pose, range })
    return mesh
  }

  hide() {
    for (const a of this.actors) a.mesh.visible = false
  }

  update(location: number, seconds: number, low: boolean) {
    const range = low ? 132 : 255
    for (const a of this.actors) {
      a.mesh.visible = Math.abs(this.track.delta(location, a.at)) < (a.range ?? range)
      if (a.mesh.visible) a.pose(a.mesh, seconds, low)
    }
  }

  train(bridge: Batch, at: number, origin: V, yaw: number, direction: number) {
    const point = (x: number, y: number, z: number) => offset(...origin, yaw, x, y, z)
    const tunnelCenter = 24
    for (const d of [-1, 1]) {
      bridge.box(...point(0, 0.11, d * 0.96), 58, 0.22, 0.17, steel, yaw)
      // The tunnels hide the ends of the line as the next train arrives.
      bridge.box(...point(d * tunnelCenter, 4.93, 0), 15, 0.57, 6.2, wall, yaw)
      // Recess the dark interior behind the portal. Oblique views through
      // either end must not reveal the headlights switching on or off.
      for (const end of [-1, 1])
        bridge.box(...point(d * tunnelCenter + end * 6.4, 2.32, 0), 0.14, 4.74, 5.4, dark, yaw)
      for (const side of [-1, 1]) {
        bridge.box(...point(d * tunnelCenter, 2.35, side * 2.88), 15, 4.76, 0.47, wall, yaw)
        bridge.box(...point(d * 16.42, 2.44, side * 2.59), 0.16, 4.44, 0.16, neon(0x60ddff), yaw)
        bridge.box(...point(d * tunnelCenter, 4.43, side * 3.14), 15, 0.12, 0.13, neon(0x60ddff), yaw)
        for (let n = 0; n < 6; n++)
          bridge.box(...point(d * (17.1 + n * 2.47), 2.68, side * 3.14), 2.13, 1.41, 0.08, [0x526076, 6], yaw)
      }
    }
    const cars = new Batch()
    const centers = [-12.1, 0, 12.1]
    const firstVertices: number[] = []
    for (const x of centers) {
      const i = Math.sign(x)
      firstVertices.push(cars.count)
      cars.box(x, 0.64, 0, 11.74, 0.82, 2.72, dark)
      cars.box(x, 2.47, 0, 11.89, 3.07, 3.07, 0xe1ecfa)
      cars.box(x, 4.09, 0, 11.36, 0.24, 2.7, steel)
      cars.box(x, 4.34, 0, 3.24, 0.26, 1.8, wall)
      for (const side of [-1, 1]) {
        cars.box(x, 2.66, side * 1.548, 11.89, 1.58, 0.052, dark)
        cars.box(x, 1.67, side * 1.574, 11.84, 0.19, 0.04, neon(0xff2d85, 1.76))
        cars.box(x, 3.68, side * 1.574, 11.84, 0.105, 0.075, neon(0x3eeeff))
        for (let j = -3; j <= 3; j++) {
          const windowX = x + j * 1.6
          const door = Math.abs(j) === 2
          if (door) cars.box(windowX, 2.34, side * 1.61, 1.52, 2.65, 0.055, 0x687487)
          cars.box(
            windowX,
            2.68,
            side * 1.68,
            door ? 1 : 1.38,
            1.12,
            0.037,
            neon(j === 0 ? 0xffde97 : 0x9cdeff, 0.95)
          )
          cars.box(windowX, 3.12, side * 1.71, door ? 1 : 1.38, 0.106, 0.024, neon(0xdeffff, 1.71))
          if (door) cars.box(windowX, 2.33, side * 1.718, 0.07, 2.6, 0.04, dark)
          else {
            cars.box(windowX + 0.28, 2.28, side * 1.72, 0.38, 0.35, 0.02, wall)
            cars.box(windowX + 0.28, 2.55, side * 1.72, 0.21, 0.26, 0.02, wall)
          }
        }
      }
      if (i < 1) cars.box(x + 6.05, 2.27, 0, 0.31, 2.84, 2.74, steel)
      if (i) {
        cars.box(x + 6.03 * i, 2.14, 0, 0.22, 2.39, 2.88, dark)
        cars.box(x + 6.16 * i, 1.59, 0, 0.13, 0.14, 2.64, neon(i === direction ? 0xc3f9ff : 0xff3456, 2.3))
      }
    }
    const dx = Math.cos(yaw),
      dz = Math.sin(yaw)
    const train = this.actor(cars, at, (mesh, time) => {
      const x = direction * (mod(time * 14 + at * 0.051 + 5, 98) - 49)
      // A coach fits inside the 15 m tunnel at its midpoint. Trim each end
      // there, keeping all visible coaches contiguous in a single draw.
      let first = 0,
        end = centers.length
      while (first < end && x + centers[first] < -tunnelCenter) first++
      while (end > first && x + centers[end - 1] > tunnelCenter) end--
      if (first === end) {
        mesh.visible = false
        return
      }
      mesh.geometry.setDrawRange(starts[first], starts[end] - starts[first])
      mesh.position.set(origin[0] + dx * x, origin[1], origin[2] + dz * x)
    })
    const index = train.geometry.getIndex()!
    const starts = firstVertices.map(vertex => index.array.indexOf(vertex))
    starts.push(index.count)
    train.rotation.y = -yaw
    return train
  }

  private stand(at: number, side: number) {
    const rand = randomSource(Math.round(at) * 17)
    const shirts = [0xd74948, 0xecbd49, 0x36b3da, 0x6e62cc, 0xe4e3ef, 0xd46d41, 0x4b4a57, 0x50807c]
    const platform = new Batch()
    const shade = side === 1 ? 0x497387 : 0xa9584a
    const track = this.track
    // Both tiers follow the road slope. The cantilevers sit on their own
    // piles, with the back columns carrying the fabric sunshade.
    for (let j = -2; j <= 2; j++) {
      const s = at + j * 5.04,
        p = track.at(s)
      const pt = (x: number, y: number, dz = 0): V => {
        const q = track.at(s + dz, side * (track.half + x))
        return [q.x, q.y + y, q.z]
      }
      const span = (x: number, y: number, dz = 2.52) => [pt(x, y, -dz), pt(x, y, dz)] as const
      platform.beam(...span(4.1, 0.36), 5.4, 0.63, wall)
      platform.beam(...span(4.36, 1.02), 1.52, 0.8, steel)
      platform.beam(...span(5.91, 1.4), 1.58, 1.46, wall)
      platform.beam(pt(6.47, 0.15), pt(6.47, 4.88), 0.17, 0.18, steel)
      platform.beam(pt(6.47, 4.85), pt(3.3, 5.24), 0.13, 0.13, steel)
      platform.beam(pt(6.47, 3.77), pt(5.11, 5.02), 0.095, 0.101, steel)
      platform.beam(...span(6.47, 3.15), 0.078, 0.077, steel)
      platform.quad(...span(3.19, 5.24), pt(6.91, 4.8, 2.52), pt(6.91, 4.8, -2.52), j % 2 ? shade : 0xddd1b7)
      platform.beam(...span(3.19, 5.16), 0.14, 0.22, shade)
      platform.beam(...span(3.19, 5.02), 0.098, 0.051, neon(0xffd59a, 1.3))
      platform.beam(...span(3.45, 2.22), 0.083, 0.074, steel)
      platform.beam(...span(3.45, 2.31), 0.046, 0.036, neon(0x7affff, 1.22))
      platform.beam(pt(3.47, 0.62), pt(3.47, 2.31), 0.13, 0.15, wall)
      const sponsor = j === 0 ? 16 : Math.abs(j) === 1 ? 12 : 17
      const width = 4.74 * (1 - side * (track.half + 3.3) * p.curvature)
      billboard(platform, ...pt(3.28, 1.52), width, 1.1, p.yaw + side * Math.PI * 0.5, sponsor, 0.91)
      if (j % 2 === 0) {
        platform.beam(pt(4.45, seaLevel - 1 - p.y), pt(4.45, 0.07), 0.83, 1.01, steel)
        platform.beam(pt(4.45, -2.04), pt(1.61, 0.06), 0.31, 0.34, steel)
        platform.beam(pt(4.45, -2.04), pt(6.48, 0.06), 0.31, 0.34, steel)
        platform.beam(pt(4.45, seaLevel - p.y), pt(4.45, seaLevel + 1.07 - p.y), 1.28, 1.52, 0xd98743)
      }
    }
    const stands = this.city.batch(platform)
    this.attach?.(stands)

    const crowd = new Batch()
    let rear = 0
    for (let row = 0; row < 2; row++) {
      if (row) rear = crowd.count
      for (let i = -11; i <= 11; i++) {
        const start = crowd.count
        const seat = track.half + 4.36 + 1.55 * row
        const p = track.at(at + i + 0.27 * row + rand() * 0.13, side * seat)
        const direction = p.yaw + side * (1.02 + rand() * 0.77)
        const base = 1.42 + row * 0.71
        const pt = (x: number, y: number, z = 0) => offset(p.x, p.y + base, p.z, direction, x, y, z)
        const h = 1.5 + rand() * 0.32
        const jersey = shirts[Math.floor(rand() * shirts.length)]
        const skin = [0xb8755a, 0xedbd96, 0x9c6549, 0xd19079][Math.floor(rand() * 4)]
        const hair = [0x201d27, 0x764946, 0x593c34, 0x332732][Math.floor(rand() * 4)]
        crowd.tube(pt(0, h * 0.46), pt(0, h * 0.81), 0.171, [jersey, 34], 6, 0.23)
        if (rand() < 0.4) crowd.tube(pt(0, h * 0.66), pt(0, h * 0.71), 0.218, [0xeeeeef, 34], 6, 0.221, false)
        crowd.tube(pt(0, h * 0.81), pt(0, h * 0.97), 0.109, [skin, 34], 7, 0.143, false)
        crowd.tube(pt(0, h * 0.94, -0.024), pt(0, h + 0.024, -0.024), 0.16, [hair, 34], 7, 0.091)
        if (rand() < 0.27) crowd.box(...pt(0, h * 0.905, 0.121), 0.211, 0.043, 0.04, [dark, 34], direction)
        if (rand() < 0.29) crowd.box(...pt(0, h - 0.046, 0.1), 0.28, 0.046, 0.28, [jersey, 34], direction)
        for (const d of [-1, 1]) {
          const raised = rand() > 0.47
          const reach = d * (0.12 + rand() * 0.24)
          const height = h + (raised ? 0.015 + rand() * 0.2 : -0.55)
          const hand = pt(reach, height, 0.32)
          const elbow = pt(d * 0.317, h - (raised ? 0.12 : 0.58), 0.121)
          crowd.beam(pt(d * 0.159, h * 0.766), elbow, 0.146, 0.129, [jersey, 34])
          crowd.beam(elbow, hand, 0.105, 0.102, [skin, 34])
          if (raised && rand() < 0.57)
            crowd.beam(hand, pt(reach + d * (rand() - 0.5) * 0.51, height + 0.41, 0.37), 0.065, 0.065, [
              rand() < 0.5 ? 0x49faff : 0xffcf46,
              36,
              1.77,
            ])
          crowd.beam(pt(d * 0.102, h * 0.5), pt(d * 0.148, -0.028), 0.151, 0.162, [dark, 34])
        }
        crowd.setUVFrom(start, rand() * TAU, p.y + base)
      }
    }
    // Both tiers share one draw. Low quality stops at the front row,
    // which remains visible from the full length of the bridge.
    const mesh = this.actor(crowd, at, (m, _, low) => m.geometry.setDrawRange(0, low ? frontCount : Infinity), 535)
    this.attach?.(mesh)
    const frontCount = mesh.geometry.getIndex()!.array.indexOf(rear)
  }

  private drone(at: number, side: number) {
    const b = new Batch()
    b.box(0, 0, 0, 0.86, 0.37, 1.11, 0xe7eaf5)
    b.box(0, 0.15, 0, 0.91, 0.19, 0.88, dark)
    b.box(0, 0.258, 0, 0.57, 0.036, 0.71, neon(0x3dfff6))
    b.tube([0, -0.19, 0], [0, -0.47, 0], 0.21, steel, 8, 0.32)
    b.tube([0, -0.47, -0.21], [0, -0.47, 0.36], 0.288, dark, 12)
    b.ring([0, -0.47, 0.37], 0.235, 0.185, neon(0x47eaff, 1.68), 16)
    b.ring([0, -0.47, 0.38], 0.145, 0.11, 0x425279, 16)
    b.box(0, 0.031, 0.563, 0.69, 0.087, 0.055, neon(0x69eaff, 1.86))
    b.box(0.045, -0.408, 0.392, 0.052, 0.046, 0.01, neon(0xa1c2ec, 0.91))
    for (const d of [-1, 1]) {
      b.beam([d * 0.22, 0, -0.14], [d * 0.57, -0.77, -0.11], 0.085, 0.085, steel)
      b.box(d * 0.57, -0.75, 0, 0.083, 0.086, 0.97, dark)
      for (const dz of [-1, 1]) {
        const x = d * 1.075,
          z = dz * 0.79
        b.beam([d * 0.27, 0.012, dz * 0.25], [x, 0.25, z], 0.143, 0.18, 0xd0d7de)
        b.tube([x, 0.15, z], [x, 0.42, z], 0.136, wall, 8)
        b.tube([x, 0.11, z], [x, 0.22, z], 0.149, neon(dz === 1 ? 0xff315a : 0x28ffd1, 2.1), 8)
        const r = 0.586
        b.quad([x - r, 0.44, z - r], [x + r, 0.44, z - r], [x + r, 0.44, z + r], [x - r, 0.44, z + r], [dark, 11])
      }
    }
    // Keep the entire orbit outboard of the lamps and above the sight
    // line from the far chase camera, even on the inside of a banked bend.
    const axis = new Vector3()
    const drone = this.actor(b, at, (mesh, time) => {
      const phase = time * 0.93 + at * 0.07
      const swing = Math.sin(phase)
      const s = at + 17 * swing
      const p = this.track.at(s)
      const offset = side * (this.track.half + 4.8)
      mesh.position.set(p.rx * offset, 10.3 + 0.45 * Math.sin(phase * 2), p.rz * offset)
      mesh.rotation.set(0.25, -p.yaw - side * 0.48, 0.087 * swing, 'YXZ')
      // Apply the same bank as the nearest ring, keeping the drone rigid.
      const angle = ribbonAngle(this.track, this.city.world.uniforms.uDreamRoad.value, s)
      if (angle) {
        roadTangent(axis, p)
        mesh.position.applyAxisAngle(axis, -angle)
        mesh.rotateOnWorldAxis(axis, -angle)
      }
      mesh.position.x += p.x
      mesh.position.y += p.y
      mesh.position.z += p.z
    })
    drone.scale.setScalar(0.72)
  }
}
