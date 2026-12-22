import {
  BufferGeometry,
  CustomBlending,
  DoubleSide,
  Float32BufferAttribute,
  Frustum,
  Group,
  Matrix4,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  type PerspectiveCamera,
  PlaneGeometry,
  ShaderMaterial,
  type Texture,
  Uniform,
  Vector2,
} from 'three'
import { smooth } from '../game/math'
import type { RiftGate, RiftRoute } from '../game/rift'
import type { Track } from '../game/track'
import type { Vehicle } from '../game/vehicle'
import type { City } from './architecture'
import { PortalFrame, portalBottom, portalTop, portalWidth } from './portalFrame'
import { riftShards } from './riftShards'
import { skylineGeometry } from './riftSkyline'
import { vergePoint, type RiftWindow, type RiftTear } from './riftWindows'
import vertexShader from './shaders/rift.vert?raw'
import fragmentShader from './shaders/rift.frag?raw'
import roadShader from './shaders/riftRoad.frag?raw'
import shardVertex from './shaders/riftShards.vert?raw'
import shardFragment from './shaders/riftShards.frag?raw'
import skyline from './shaders/riftSky.glsl?raw'
import skyVertex from './shaders/riftSky.vert?raw'
import skyFragment from './shaders/riftSky.frag?raw'

const glass = {
  vertexShader,
  fragmentShader,
  transparent: true,
  premultipliedAlpha: true,
  forceSinglePass: true,
  side: DoubleSide,
  depthWrite: false,
}

// Draw over sky with depth testing, before the local car and verge glass.
const aperture = {
  ...glass,
  transparent: false,
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: OneMinusSrcAlphaFactor,
}

// Batch both verges by the world on the other side. Follow the actual
// guardrail so a long tear in a bend never cuts through a live lane.
function windows(track: Track, list: RiftTear[]) {
  const xyz = [],
    normals = [],
    uv = [],
    data = [],
    centers = [],
    indices = []
  for (const w of list) {
    const n = Math.max(4, Math.ceil((2 * w.span) / track.step))
    const center = vergePoint(track, w, 0.5, 0.5)
    const rows = [0]
    for (const y of [2.36, 4.7]) {
      const v = (y - w.lift) / w.height
      if (v > 0 && v < 1) rows.push(v)
    }
    rows.push(1)
    const stride = rows.length
    for (let i = 0; i <= n; i++) {
      for (const v of rows) {
        const p = vergePoint(track, w, i / n, v)
        const j = xyz.length / 3
        xyz.push(p.x, p.y, p.z)
        normals.push(center.rx, 0, center.rz)
        centers.push(center.x, center.y, center.z, w.height)
        uv.push(w.side < 0 ? i / n : 1 - i / n, v)
        data.push(w.seed, w.s, w.stage, w.side)
        if (i && v) indices.push(j - stride - 1, j - stride, j - 1, j - stride, j, j - 1)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(xyz, 3))
  g.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setAttribute('aWindow', new Float32BufferAttribute(data, 4))
  g.setAttribute('aCenter', new Float32BufferAttribute(centers, 4))
  g.setIndex(indices)
  return g
}

function ground(track: Track, s: number) {
  const xyz = [],
    uv = [],
    indices = []
  // Match the source road's tessellation, including the crossfall of the pass.
  const center = Math.round(s / track.step)
  for (let row = -11; row <= 11; row++) {
    const at = (center + row) * track.step
    for (let i = 0; i <= 4; i++) {
      const x = i / 2 - 1
      const p = track.at(at, track.half * x)
      const j = xyz.length / 3
      xyz.push(p.x, p.y + 0.017, p.z)
      uv.push(x, at - s)
      if (row > -11 && i) indices.push(j - 6, j - 5, j, j - 6, j, j - 1)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(xyz, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  return g
}

class Opening {
  readonly frame
  readonly stage
  readonly surface
  readonly seam
  private readonly opacity = new Uniform(0)
  private readonly approach = new Uniform(0)
  private readonly trailing = new Uniform(0)
  private readonly screenView = new Uniform(0)
  private readonly image = new Uniform<Texture | null>(null)

  constructor(
    city: City,
    gate: RiftGate,
    private readonly reverse: boolean
  ) {
    this.frame = new PortalFrame(gate, reverse)
    this.stage = gate.index + Number(reverse)
    const { center, rotation, track, s } = this.frame.entrance
    const uniforms = {
      uTime: city.clock,
      uOpacity: this.opacity,
      uApproach: this.approach,
      uTrailing: this.trailing,
      uScreenView: this.screenView,
      uSeed: new Uniform(gate.progress * 93.17),
      uView: this.image,
      uCrop: new Uniform(this.frame.crop),
    }
    const plane = new PlaneGeometry(2 * portalWidth * track.half, portalTop - portalBottom)
    plane.translate(0, (portalTop + portalBottom) / 2, 0)
    // Composite after the opaque skyline, but before the local chassis.
    // The driver can orbit a car straddling the threshold without the
    // surface cutting its nose off. Keep the same premultiplied edge.
    this.surface = new Mesh(plane, new ShaderMaterial({ ...aperture, uniforms }))
    this.surface.renderOrder = 5
    this.surface.position.copy(center)
    this.surface.quaternion.copy(rotation)
    this.surface.updateMatrixWorld()
    this.seam = new Mesh(
      ground(track, s),
      new ShaderMaterial({
        ...glass,
        fragmentShader: roadShader,
        uniforms,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    )
    this.seam.renderOrder = 1
    this.surface.visible = this.seam.visible = false
    city.world.fx.add(this.seam)
  }

  update(driver: Vehicle, frustum: Frustum, eye: PerspectiveCamera, remote: PerspectiveCamera, view?: Texture) {
    this.surface.visible = this.seam.visible = false
    if (driver.riftStage !== this.stage || !view) return false
    const distance = (this.frame.entrance.s - driver.s) * (this.reverse ? -1 : 1)
    if (distance < 0 || distance >= (this.reverse ? 74 : 215)) return false
    this.opacity.value = 1 - (this.reverse ? smooth(10, 74, distance) : smooth(143, 215, distance))
    this.approach.value = 1 - smooth(0, 17, distance)
    this.seam.visible = true
    this.trailing.value = this.reverse && distance < 12 ? this.frame.trailingRoad(remote, eye) : 0
    if (this.trailing.value > 0) {
      this.image.value = view
      return true
    }
    if (!frustum.intersectsObject(this.surface) || !this.frame.aim(remote, eye, this.approach.value)) return false
    this.surface.position.copy(this.frame.center)
    this.screenView.value = Number(this.frame.screenView)
    this.image.value = view
    this.surface.visible = true
    return true
  }
}

export class RiftPortals {
  readonly scenery = new Group()
  private readonly pieces: Mesh<BufferGeometry, ShaderMaterial>[] = []
  private readonly openings: Opening[] = []
  private readonly driver = new Uniform(new Vector2())
  readonly low = new Uniform(0)
  private readonly frustum = new Frustum()
  private readonly matrix = new Matrix4()

  constructor(
    city: City,
    track: Track,
    route: RiftRoute,
    list: RiftWindow[],
    cracks: RiftTear[],
    panoramas: Map<Track, Texture[]>,
    seed: number
  ) {
    const daylight = new Uniform(Number(track.index === 1 || track.index === 3))
    const shared = { uTime: city.clock, uDriver: this.driver, uDay: daylight, uLow: this.low }
    const large = list.filter(w => route.trackAt(w.stage) === track)
    // A wet road, bay or rear mirror can reflect the luminous openings.
    city.world.city.add(this.scenery)
    const views = [...panoramas]
      .filter(([other]) => other !== track)
      .sort(([a], [b]) => a.index - b.index)
      .map(([, images]) => images[0])
    const sky = new Mesh(
      skylineGeometry(track, seed, views.length),
      new ShaderMaterial({
        ...aperture,
        vertexShader: skyline + '\n' + skyVertex,
        fragmentShader: skyline + '\n' + skyFragment,
        uniforms: {
          ...shared,
          uFog: city.world.uniforms.uFog,
          uScenes: new Uniform(Array.from({ length: 4 }, (_, i) => views[i % views.length])),
        },
      })
    )
    sky.frustumCulled = false
    // Do not paint the local skyline over the live destination in the gate.
    sky.renderOrder = 4.5
    this.pieces.push(sky)
    this.scenery.add(sky)
    for (const [view, images] of panoramas)
      for (const [i, image] of images.entries()) {
        const group = large.filter(w => w.view === view && i === w.vista % images.length)
        if (!group.length) continue
        const mat = new ShaderMaterial({
          ...glass,
          defines: { VERGE: 1 },
          uniforms: { ...shared, uView: new Uniform(image) },
        })
        const mesh = new Mesh(windows(track, group), mat)
        this.pieces.push(mesh)
        this.scenery.add(mesh)
      }
    const small = cracks.filter(w => route.trackAt(w.stage) === track)
    const hairlines = new Mesh(
      windows(track, small),
      new ShaderMaterial({
        ...glass,
        defines: { VERGE: 1, HAIRLINE: 1 },
        uniforms: shared,
      })
    )
    this.pieces.push(hairlines)
    this.scenery.add(hairlines)
    const shards = new Mesh(
      riftShards(track, route, large, small),
      new ShaderMaterial({
        ...glass,
        vertexShader: shardVertex,
        fragmentShader: shardFragment,
        uniforms: shared,
      })
    )
    shards.frustumCulled = false
    shards.renderOrder = 1
    this.pieces.push(shards)
    city.world.road.add(shards)
    for (const gate of route.gates) {
      if (gate.from !== track && gate.to !== track) continue
      const opening = new Opening(city, gate, gate.to === track)
      this.scenery.add(opening.surface)
      this.openings.push(opening)
      this.pieces.push(opening.surface, opening.seam)
    }
  }

  placeDriver(s: number, stage: number) {
    this.driver.value.set(s, stage)
    // A scene seen through the live opening must never read its own render
    // target, even when this route revisits a previously active map.
    for (const opening of this.openings) opening.surface.visible = false
  }

  update(driver: Vehicle, eye: PerspectiveCamera, remote: PerspectiveCamera, view: Texture) {
    this.placeDriver(driver.s, driver.riftStage)
    eye.updateMatrixWorld()
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse))
    let active: PortalFrame | undefined
    for (const opening of this.openings) {
      if (opening.update(driver, this.frustum, eye, remote, active ? undefined : view)) active = opening.frame
    }
    return active
  }

  dispose() {
    this.scenery.removeFromParent()
    for (const mesh of this.pieces) {
      mesh.removeFromParent()
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
}
