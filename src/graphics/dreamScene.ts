import { Group, Mesh, ShaderMaterial, Vector3 } from 'three'
import { dreamRoll } from '../game/dream'
import { randomSource } from '../game/math'
import type { RoadPoint, Track } from '../game/track'
import { type City, neon, offset, tower } from './architecture'
import { cityAngle, orientCity, ribbonCoordinates } from './dreamFrame'
import { Batch, type Surface } from './mesh'
import { streets } from './storefronts'
import { sidewalk } from './streetlife'
import { pavement } from './trackside'

type Block = { mesh: Mesh | Group; centre: Vector3; axis: Vector3; at: number; height: number; bridge: boolean }

// Looking through the tunnel roof exposes the tops of the towers at a
// shallow angle. Only the parapet lights up, leaving the vents in silhouette.
function rooftop(batch: Batch, p: RoadPoint, y: number, w: number, light: Surface) {
  const box = (x: number, h: number, z: number, sx: number, sy: number, sz: number, color: Surface) =>
    batch.box(...offset(p.x, y, p.z, p.yaw, x, h, z), sx, sy, sz, color, p.yaw)
  const edge = w / 2 + 0.1
  box(0, 0, 0, w + 0.34, 0.38, w + 0.34, [0x373b55, 15])
  for (const side of [-1, 1]) {
    box(0, 0.21, side * edge, w + 0.36, 0.19, 0.16, light)
    box(side * edge, 0.21, 0, 0.16, 0.19, w + 0.04, light)
    const z = side * w * 0.15
    box(-0.17 * w, 0.82, z, w * 0.33, 1.32, w * 0.23, [0x20263c, 6])
    for (let i = -2; i <= 2; i++) box((-0.17 + i * 0.062) * w, 1.52, z, 0.18, 0.1, w * 0.21, 0x58647f)
  }
  box(w * 0.27, 0.5, 0, 0.7, 0.65, w * 0.74, 0x252c42)
  box(w * 0.27, 1, w * 0.34, 0.34, 0.45, 0.34, [0xff2442, 9, 2])
}

/** The track and all driving cameras use the same co-moving coordinates.
 * Street blocks have their own tangent so even on a tight bend a building
 * cannot sweep across the car. The outer skyline has a single horizon. */
export class DreamScene {
  ground?: Mesh
  private readonly blocks: Block[] = []
  private readonly skyline = new Group()
  private readonly tangent = new Vector3()
  private readonly ribbon: ShaderMaterial
  private readonly attach
  private suspended?: Mesh

  constructor(
    private readonly city: City,
    private readonly track: Track
  ) {
    const { uniforms, vertexShader, fragmentShader, side } = city.material
    this.ribbon = new ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      side,
      defines: { CITY: 1, DREAM_RIBBON: 1 },
    })
    this.attach = ribbonCoordinates(track)
  }

  // Only the local deck, railings, signs and tunnel share this material.
  // The storefronts and distant towers remain rigid while the road bends.
  trackside(mesh?: Mesh) {
    if (!mesh) return
    this.attach(mesh.geometry)
    mesh.material = this.ribbon
  }

  bindRoad() {
    const world = this.city.world
    const local = (mesh: unknown) => {
      if (!(mesh instanceof Mesh) || !(mesh.material instanceof ShaderMaterial)) return
      if (mesh.material === this.ribbon || mesh.material === this.city.material) return
      if (mesh.material.vertexShader !== this.ribbon.vertexShader) return
      this.attach(mesh.geometry)
      mesh.material.defines.DREAM_RIBBON = 1
      mesh.material.needsUpdate = true
    }
    world.road.traverse(local)
    world.city.traverse(local)
  }

  street(at: number, side: number, id: number, first: number) {
    const batch = new Batch()
    streets(batch, this.track, at, side, id)
    for (let i = first; i < Math.min(first + 14, this.track.count); i++) {
      if (this.track.inTunnel((i + 0.5) * this.track.step)) continue
      pavement(batch, this.track, i, side)
      sidewalk(batch, this.track, i, side)
    }
    const mesh = this.city.batch(batch)
    if (!mesh) return
    mesh.geometry.computeBoundingBox()
    this.block(at, mesh, mesh.geometry.boundingBox!.max.y)
  }

  crossing(at: number, batch: Batch, train?: Mesh) {
    const bridge = new Group()
    bridge.add(this.city.batch(batch)!)
    if (train) bridge.add(train)
    this.city.world.city.add(bridge)
    this.block(at, bridge, 0)
  }

  private block(at: number, mesh: Mesh | Group, height: number) {
    const p = this.track.at(at)
    this.blocks.push({
      at,
      mesh,
      height,
      bridge: mesh instanceof Group,
      centre: new Vector3(p.x, p.y, p.z),
      axis: new Vector3(p.rz, 0, -p.rx).normalize(),
    })
  }

  buildSkyline() {
    const first = this.city.meshes.length
    this.city.skyline(0, 0, 243, -24, 11309, 160)
    this.skyline.add(...this.city.meshes.slice(first))
    this.city.world.city.add(this.skyline)

    // An extra row of rooftops hangs above the windows of the original
    // tunnel. Keep the lowest aerial clear of both portals and all gantries.
    const rand = randomSource(6271)
    const crown = new Batch()
    for (let s = 1660; s < 2050; s += 39) {
      const p = this.track.at(s, 33 * rand() - 16.5)
      const h = 42 + rand() * 76
      const tip = 18 + rand() * 19
      const w = 14 + rand() * 13
      const light = neon(rand() < 0.5 ? 0x30dfff : 0xab7aff, 1.4)
      tower(crown, p.x, -h - tip, p.z, w, h, w, p.yaw, 0x253665, Math.floor(rand() * 60001), 0)
      rooftop(crown, p, -tip, w, light)
      // The near towers are outside the windows, well clear of the portal
      // and side rail even with the high replay camera.
      for (const side of [-1, 1]) {
        const q = this.track.at(s, side * (33 + rand() * 13))
        const edge = 14 + rand() * 9
        const bottom = 2 + rand() * 8
        tower(crown, q.x, -h - bottom, q.z, edge, h, edge, q.yaw, 0x212950, Math.floor(rand() * 60001), 1)
      }
    }
    this.suspended = this.city.batch(crown)
    if (this.suspended) {
      this.suspended.scale.y = -1
      this.suspended.visible = false
    }
  }

  pose(lap: number, s: number, reduced: boolean, low: boolean, enclosed: boolean, capture = false) {
    const track = this.track,
      p = track.at(s)
    const angle = cityAngle(lap, s, reduced)
    const u = this.city.world.uniforms
    orientCity(u.uCityFrame.value, u.uGravity.value, p, angle)
    u.uDreamRoad.value.set(reduced ? 0 : lap, s, dreamRoll(lap, s), track.length)
    u.uDreamRoof.value = Number(lap === 3 && !reduced)
    // All later laps can reveal the underside of the deck ahead of the car.
    // A flat ground plane would cut the descending edge off at the horizon.
    if (this.ground) this.ground.visible = !enclosed && lap < 2
    const underCity = !!u.uDreamRoof.value && s > 1330 && s < 2300
    if (this.suspended) this.suspended.visible = underCity
    const sin = Math.sin(angle),
      inverted = Math.max(0, -Math.cos(angle))
    const shift = sin * sin
    // The hanging district replaces the distant ring in the narrow field
    // of view of the tunnel on low quality.
    this.skyline.visible = !enclosed && !(low && underCity && track.inTunnel(s))
    this.tangent.set(p.rz, 0, -p.rx).normalize()
    this.skyline.quaternion.setFromAxisAngle(this.tangent, angle)
    // Slow parallax for the outer ring. Even at full inversion the tallest
    // tower is outside the playable space and nothing intersects the road.
    this.skyline.position
      .set((track.mapX - p.x) * 0.16, -78 * shift - 242 * inverted, (track.mapZ - p.z) * 0.16)
      .applyQuaternion(this.skyline.quaternion)
    this.skyline.position.x += p.x
    this.skyline.position.z += p.z
    for (const block of this.blocks) {
      const { mesh, centre, axis, at, height } = block
      mesh.visible = capture || (!enclosed && Math.abs(track.delta(s, at)) < (low ? 285 : 465))
      if (!mesh.visible) continue
      mesh.quaternion.setFromAxisAngle(axis, angle)
      const drop = block.bridge ? -16 * shift : (31 + 0.12 * height) * shift + (height + 17) * inverted
      mesh.position.copy(centre).negate()
      mesh.position.y -= drop
      mesh.position.applyQuaternion(mesh.quaternion).add(centre)
    }
  }

  dispose() {
    for (const block of this.blocks) if (block.bridge) block.mesh.removeFromParent()
    this.skyline.removeFromParent()
    this.ribbon.dispose()
  }
}
