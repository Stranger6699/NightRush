import type { Mesh } from 'three'
import { mod, randomSource } from '../game/math'
import type { Track } from '../game/track'
import { type City, billboard, dark, neon, offset, steel, wall } from './architecture'
import { Batch, type V } from './mesh'

type Actor = {
  at: number
  mesh: Mesh
  pose: (mesh: Mesh, seconds: number) => void
  detail?: boolean
}

// City owns and disposes all of the batches. Geometry stays static.
// Using race time means a photo or a replay seek puts the traffic back in place.
export class StreetScene {
  private readonly actors: Actor[] = []
  constructor(
    private readonly city: City,
    private readonly track: Track
  ) {
    if (track.index === 1) {
      for (const [s, d] of [
        [54, 1],
        [150, -1],
        [245, 1],
        [track.length * 0.568, 1],
        [track.length * 0.912, -1],
      ])
        this.stand(s, d)
    }
    if (track.index === 3) {
      for (const [i, f] of [0.014, 0.06, 0.145, 0.246, 0.486, 0.754, 0.872].entries())
        this.drone(track.length * f, i % 2 ? 1 : -1)
    }
  }

  private actor(batch: Batch, at: number, pose: Actor['pose'], detail = false) {
    const mesh = this.city.batch(batch)!
    // The initial cube-map capture should not bake moving objects into the car paint.
    mesh.visible = false
    this.actors.push({ at, mesh, pose, detail })
    return mesh
  }

  update(location: number, seconds: number, low: boolean) {
    const range = low ? 132 : 255
    for (const a of this.actors) {
      a.mesh.visible = !(low && a.detail) && Math.abs(this.track.delta(location, a.at)) < range
      if (a.mesh.visible) a.pose(a.mesh, seconds)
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
  }

  private stand(at: number, side: number) {
    const rand = randomSource(Math.round(at) * 17)
    const shirts = [0xff3c55, 0xf9cc49, 0x28dbf1, 0x625af7, 0xe4e3ef, 0xf48641]
    const platform = new Batch()
    const seats = this.track.half + 4.23
    for (let row = 0; row < 2; row++) {
      const crowd = new Batch()
      for (let i = -13; i <= 13; i++) {
        const p = this.track.at(at + i * 0.84 + 0.3 * row, side * (seats + 1.13 * row))
        const direction = p.yaw + side * (1.23 + rand() * 0.28)
        const base = 1.42 + row * 0.73
        const pt = (x: number, y: number, z = 0) => offset(p.x, p.y + base, p.z, direction, x, y, z)
        platform.box(p.x, p.y + base - 0.21, p.z, 1.6, 0.42, 1.15, wall, p.yaw)
        const h = 1.5 + rand() * 0.32
        const jersey = shirts[Math.floor(rand() * shirts.length)]
        const skin = [0xb8755a, 0xedbd96, 0x9c6549, 0xd19079][Math.floor(rand() * 4)]
        crowd.tube(pt(0, h * 0.48), pt(0, h * 0.84), 0.194, jersey, 6, 0.252)
        if (rand() < 0.44) crowd.tube(pt(0, h * 0.65), pt(0, h * 0.7), 0.225, 0xe5ecfa, 6, 0.235)
        crowd.tube(pt(0, h * 0.84), pt(0, h * 0.986), 0.138, skin, 7, 0.154)
        crowd.tube(pt(0, h * 0.94), pt(0, h + 0.035), 0.168, dark, 7, 0.108)
        if (rand() < 0.3) crowd.box(...pt(0, h * 0.91, 0.119), 0.226, 0.046, 0.04, dark, direction)
        if (rand() < 0.37) crowd.box(...pt(0, h - 0.04, 0.11), 0.309, 0.049, 0.29, jersey, direction)
        for (const d of [-1, 1]) {
          const raised = rand() > 0.36
          const reach = d * (0.11 + rand() * 0.34)
          const height = h + (raised ? 0.05 + rand() * 0.23 : -0.55)
          const hand = pt(reach, height, 0.35)
          const elbow = pt(d * 0.32, h - (raised ? 0.09 : 0.57), 0.16)
          crowd.beam(pt(d * 0.16, h * 0.78), elbow, 0.146, 0.148, jersey)
          crowd.beam(elbow, hand, 0.111, 0.11, skin)
          if (raised && rand() < 0.55)
            crowd.beam(
              hand,
              pt(reach + d * (rand() - 0.5) * 0.47, height + 0.42, 0.39),
              0.079,
              0.079,
              neon(rand() < 0.5 ? 0x47faff : 0xffcc32, 1.91)
            )
          crowd.beam(pt(d * 0.115, h * 0.51), pt(d * 0.148, -0.09), 0.161, 0.175, dark)
        }
        if (i % 6 === 0 && row === 0) {
          const q = this.track.at(at + i * 0.84, side * (seats - 1.03))
          const sponsor = i === 0 ? 16 : Math.abs(i) === 6 ? 12 : 17
          billboard(platform, q.x, q.y + 1.53, q.z, 4.84, 1.12, p.yaw + (side * Math.PI) / 2, sponsor, 0.97)
          platform.box(q.x, q.y + 2.27, q.z, 0.083, 0.074, 5.1, steel, p.yaw)
          platform.box(q.x, q.y + 2.36, q.z, 0.045, 0.031, 5.1, neon(0x5bffff, 1.4), p.yaw)
          platform.box(...offset(q.x, q.y, q.z, p.yaw, side * 0.081, 1.95, 0), 0.105, 0.89, 0.105, wall, p.yaw)
          platform.box(p.x, p.y - 3, p.z, 0.39, 9, 0.41, steel, p.yaw)
        }
      }
      this.actor(
        crowd,
        at,
        (mesh, time) => {
          mesh.position.y = 0.064 * Math.sin(time * (row ? 6.7 : 8.2) + at)
        },
        row === 1
      )
    }
    this.city.batch(platform)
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
    this.actor(b, at, (mesh, time) => {
      const phase = time * 0.93 + at * 0.07
      const p = this.track.at(at + 17 * Math.sin(phase), side * (this.track.half - 2.12))
      mesh.position.set(p.x, p.y + 5.32 + 0.45 * Math.sin(phase * 2), p.z)
      mesh.rotation.set(0.11, -p.yaw - side * 0.29, 0.087 * Math.sin(phase), 'YXZ')
    })
  }
}
