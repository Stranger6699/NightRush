import {
  Color,
  DoubleSide,
  DynamicDrawUsage,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  Object3D,
  PlaneGeometry,
  ShaderMaterial,
  Uniform,
  Vector3,
  Vector4,
} from 'three'
import {
  avalancheAt,
  rockAt,
  rockBounces,
  rockBreakup,
  rockfalls,
  summitSlide,
  type Rockfall,
} from '../game/auroraDanger'
import { mod, smooth, TAU } from '../game/math'
import type { Race } from '../game/race'
import type { Track } from '../game/track'
import { rockContact } from './rockContact'
import type { SnowPlumes } from './snowPlumes'
import type { World } from './world'
import atmosphere from './shaders/atmosphere.glsl?raw'
import beam from './shaders/auroraBeam.glsl?raw'
import rockFragment from './shaders/rock.frag?raw'
import snowVertex from './shaders/avalanche.vert?raw'
import snowFragment from './shaders/avalanche.frag?raw'

const impacts = [...rockBounces, rockBreakup]

const rockVertex = `
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying vec3 vStone;
  varying float vSnow;
  void main(){
    vWorld=(instanceMatrix*vec4(position,1.)).xyz;
    mat3 basis=mat3(instanceMatrix);
    vNormal=basis*(normal/vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2])));
    vStone=position;
    vSnow=instanceColor.r;
    gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);
  }`

function stone() {
  const geo = new IcosahedronGeometry(1, 2)
  const attr = geo.attributes.position
  // Break up the silhouette without splitting shared corners. Flat normals
  // and fracture planes give the rotating stone a readable top and heel.
  for (let i = 0; i < attr.count; i++) {
    const x = attr.getX(i),
      y = attr.getY(i),
      z = attr.getZ(i)
    const r = 1 + 0.137 * Math.sin(x * 7 + z * 4) * Math.cos(y * 8 + x) + 0.082 * Math.sin(z * 15)
    attr.setXYZ(
      i,
      Math.max(-0.84 + 0.26 * z, x * r),
      Math.min(y * r, 0.81 + 0.24 * x),
      Math.max(z * r, -0.77 + 0.27 * y)
    )
  }
  geo.computeVertexNormals()
  return geo
}

function avalancheSurface(track: Track) {
  const { start, end, side } = summitSlide
  const geo = new PlaneGeometry(1, 1, 40, 106)
  const { position, normal, uv } = geo.attributes
  // Each row carries the road's centre and uphill vector. The snow expands
  // along the bend instead of stretching a straight slab across the ridge.
  for (let i = 0; i < position.count; i++) {
    const p = track.at(start + (end - start) * uv.getY(i))
    position.setXYZ(i, p.x, p.y, p.z)
    normal.setXYZ(i, p.rx * side, 0, p.rz * side)
  }
  return geo
}

function contactShadow() {
  const mesh = new Mesh(
    new PlaneGeometry(),
    new ShaderMaterial({
      uniforms: { uWeight: new Uniform(0) },
      transparent: true,
      depthWrite: false,
      vertexShader: `
      varying vec2 vOffset;
      void main(){
        vOffset=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      uniform float uWeight;
      varying vec2 vOffset;
      void main(){
        float k=1.-smoothstep(.12,1.,length(vOffset));
        gl_FragColor=vec4(.004,.009,.019,k*uWeight);
      }`,
    })
  )
  mesh.renderOrder = 3
  return mesh
}

type Rock = NonNullable<ReturnType<typeof rockAt>>
type Slide = NonNullable<ReturnType<typeof avalancheAt>>

export class StormDebris {
  private readonly blocks
  private readonly shape = new Object3D()
  private readonly corner = new Vector3()
  private readonly color = new Color()
  private readonly shadow = contactShadow()
  private readonly surface
  private readonly flow = new Uniform(new Vector4())
  constructor(
    world: World,
    private readonly track: Track
  ) {
    this.blocks = new InstancedMesh(
      stone(),
      new ShaderMaterial({
        vertexShader: rockVertex,
        fragmentShader: atmosphere + beam + rockFragment,
        uniforms: world.uniforms,
      }),
      96
    )
    this.blocks.instanceMatrix.setUsage(DynamicDrawUsage)
    this.surface = new Mesh(
      avalancheSurface(track),
      new ShaderMaterial({
        vertexShader: snowVertex,
        fragmentShader: atmosphere + beam + snowFragment,
        uniforms: { ...world.uniforms, uSlide: this.flow },
        side: DoubleSide,
        transparent: true,
        forceSinglePass: true,
      })
    )
    this.surface.renderOrder = 2
    for (const mesh of [this.blocks, this.surface]) {
      mesh.visible = mesh.frustumCulled = false
      world.fleet.add(mesh)
    }
    this.shadow.visible = false
    world.fx.add(this.shadow)
  }

  private block(
    kind: 'stone' | 'chip' | 'snow',
    s: number,
    x: number,
    h: number,
    radius: number,
    roll: number,
    opacity: number
  ) {
    if (opacity < 0.01 || radius < 0.012 || this.blocks.count >= this.blocks.instanceMatrix.count) return
    const p = this.track.at(s, x)
    const snow = kind === 'snow'
    this.shape.rotation.set(0.46 * Math.sin(roll * 0.42), -p.yaw, roll, 'YXZ')
    const scale = radius * smooth(0, 0.39, opacity)
    // The simulation collides a sphere. Fit the tumbling rock's lowest
    // actual corner to the graded road as that sphere comes to rest.
    const lift = h - radius
    if (kind === 'stone' && lift < 0.46) {
      const positions = this.blocks.geometry.attributes.position
      const grade = Math.tan(p.pitch)
      let support = 0
      for (let i = 0; i < positions.count; i++) {
        const v = this.corner.fromBufferAttribute(positions, i).applyQuaternion(this.shape.quaternion)
        support = Math.max(support, (v.x * p.rz - v.z * p.rx) * grade - v.y)
      }
      h += (scale * support - radius) * (1 - smooth(0, 0.46, lift))
    }
    this.shape.position.set(p.x, p.y + h, p.z)
    this.shape.scale.set(scale * (snow ? 1.5 : 1), scale * (snow ? 0.74 : 1), scale)
    this.shape.updateMatrix()
    this.blocks.setMatrixAt(this.blocks.count, this.shape.matrix)
    this.blocks.setColorAt(this.blocks.count++, this.color.setRGB(Number(snow), 0, 0))
  }

  private fracture(
    rock: Rock,
    contact: NonNullable<ReturnType<typeof rockContact>>,
    powder: SnowPlumes,
    low: boolean,
    reduced: boolean
  ) {
    const { car, right, loss } = contact
    const { s, offset, age, radius, opacity } = rock
    const yaw = car.yaw - this.track.at(s).yaw
    const c = Math.cos(yaw)
    const k = Math.sin(yaw)
    const burst = reduced || car.immunity ? 0 : smooth(0.02, 0.59, car.collision)
    // The part sheared off a glancing blow lies on the struck side only.
    // A head-on hit splits it around the bonnet, leaving the sightline open.
    for (let side = -1; side <= 1; side += 2) {
      const weight = smooth(-1.1, -0.04, side * right) * smooth(0, 0.69, loss)
      if (weight < 0.01) continue
      const count = burst ? (low ? 8 : 14) : 3
      for (let i = 0; i < count; i++) {
        const seed = mod(i * 0.75487766 + side * 0.29, 1)
        const slab = i < 3
        const phase = mod(age * (2.1 + seed) + seed, 1)
        const flight = slab ? 0 : burst * phase * (1 - phase) * 4
        const r = radius * weight * (slab ? 0.17 + seed * 0.18 : 0.028 + 0.067 * seed)
        const dx = side * (car.halfWidth + r * 1.2 + seed * 0.47 + flight * 0.66) - right
        const dz = slab ? (i - 1) * 0.79 : (seed - 0.65) * (1.2 + 2.54 * phase)
        const x = offset + dx * c + dz * k
        if (Math.abs(x) > this.track.half) continue
        const along = s + dz * c - dx * k
        const h = r + flight * (0.58 + seed * 1.26)
        this.block(slab ? 'stone' : 'chip', along, x, h, r, seed * TAU + flight * 3, opacity * (slab ? 1 : flight))
        if (slab && burst) {
          const p = this.track.at(along, x)
          const rise = 0.56 + phase * 0.68
          powder.add(
            p,
            p.x,
            p.y + rise,
            p.z,
            0.96 + phase * 0.89,
            rise,
            seed,
            opacity * weight * burst * Math.sin(phase * Math.PI) * 0.7
          )
        }
      }
    }
  }

  private fall(site: Rockfall, rock: Rock, race: Race, powder: SnowPlumes, low: boolean, reduced: boolean) {
    const { s, offset, height, radius, age, opacity } = rock
    const p = this.track.at(s, offset)
    const lift = height - radius
    const contact = rockContact(race.all, rock)
    const core = contact?.radius ?? radius
    // Keep the new bottom face on the road. During an overhead hit the
    // still airborne core instead follows the original ballistic centre.
    const h = lift + core + (radius - core) * smooth(0.1, 0.74, lift)
    this.block('stone', s, offset, h, core, Math.sin(s) - (reduced ? 0 : offset / radius), opacity)
    if (contact) this.fracture(rock, contact, powder, low, reduced)
    if (Math.abs(offset) < this.track.half && lift < 3.7) {
      this.shadow.visible = true
      this.shadow.position.set(p.x, p.y + 0.031, p.z)
      this.shadow.rotation.set(p.pitch - Math.PI * 0.5, -p.yaw, 0, 'YXZ')
      this.shadow.scale.set(radius * 3.27, radius * 4.07, 1)
      this.shadow.material.uniforms.uWeight.value = (opacity * 0.86) / (1 + lift)
    }
    if (reduced) return
    // Sample each impact at its exact timestamp, even on a slow frame or
    // after a seek. Fragments and powder stay behind as the boulder rolls.
    for (const hit of impacts) {
      const elapsed = age - hit
      if (elapsed < 0 || elapsed >= 0.91) continue
      const origin = rockAt(site, race.elapsed - elapsed)!
      const force = hit === rockBounces[0] ? 1 : hit === rockBreakup ? 0.78 : 0.44
      const a = this.track.at(s, origin.offset)
      const life = smooth(0, 0.11, elapsed) * (1 - smooth(0.19, 0.91, elapsed))
      for (let i = 0; i < (low ? 5 : 13); i++) {
        const seed = mod(i * 0.75487766 + hit, 1)
        const angle = i * 2.4 + hit + Math.sin(i * 1.71) * 0.64
        const d = radius * 0.44 + elapsed * (3 + 5 * seed) * force
        const x = origin.offset + d * Math.sin(angle) - site.side * elapsed
        const h = Math.max(0.04, elapsed * ((2.4 + seed * 2.61) * force - 5.6 * elapsed))
        if (Math.abs(x) < this.track.half)
          this.block('chip', s + Math.cos(angle) * d, x, h, 0.036 + 0.117 * seed, angle + elapsed * 9, life)
        if (i < 4)
          powder.add(
            a,
            a.x + Math.sin(angle) * d * 0.52,
            a.y + 0.48 + elapsed * 1.41,
            a.z + Math.cos(angle) * d * 0.52,
            0.66 + elapsed * 3.7,
            0.44 + elapsed * 1.58,
            seed,
            life * force * 0.67
          )
      }
    }
  }

  private avalanche(slide: Slide, powder: SnowPlumes, low: boolean, reduced: boolean) {
    const { front, age, strength } = slide
    const { start, end, side } = summitSlide
    this.surface.visible = true
    this.flow.value.set(reduced ? 0 : age, side * front, strength, end - start)
    if (reduced) return
    // Low dense rolls run just behind the nose. Lofted powder and
    // tumbling clumps follow the descent from the upper snowfield.
    const n = low ? 26 : 58
    for (let i = 0; i < n; i++) {
      const seed = mod(i * 0.381966, 1)
      const phase = mod(i * 0.73205 + age * (0.46 + 0.53 * seed), 1)
      const s = start + (end - start) * seed + 1.37 * Math.sin(0.52 * i + age * 1.72)
      const behind = i % 3 ? 0.53 + 14.4 * (1 - phase) ** 1.32 : 2 + 57 * (1 - phase)
      const x = front + side * behind
      if (side * x > 103) continue
      const p = this.track.at(s, x)
      const bank = smooth(6, 21, side * x)
      const bed = Math.max(0, side * x - 24) * 0.76
      const density = strength * Math.sin(phase * Math.PI) * smooth(0, 12, Math.min(s - start, end - s))
      const rise = (0.81 + 1.86 * phase) * (1 + bank * 2.4)
      powder.add(
        p,
        p.x,
        p.y + bed + rise + 0.4,
        p.z,
        3.21 + phase * 4.8,
        0.47 + rise,
        seed,
        density * (0.35 + bank * 0.38)
      )
      if (i % 2 === 0 && side * x < 14) {
        const r = 0.096 + 0.23 * bank + 0.145 * seed
        const height = 0.29 + 4.11 * bank + phase * (1 - phase) * 0.37
        this.block('snow', s, x, height, r, phase * TAU * side, density)
      }
    }
  }

  update(race: Race, powder: SnowPlumes, low: boolean, reduced: boolean) {
    this.blocks.count = 0
    this.shadow.visible = this.surface.visible = false
    const { s } = race.player
    for (const site of rockfalls) {
      if (Math.abs(this.track.delta(s, site.s)) > 208) continue
      const rock = rockAt(site, race.elapsed)
      if (rock) this.fall(site, rock, race, powder, low, reduced)
    }
    if (Math.abs(this.track.delta(s, (summitSlide.start + summitSlide.end) * 0.5)) < 276) {
      const slide = avalancheAt(race.elapsed)
      if (slide) this.avalanche(slide, powder, low, reduced)
    }
    this.blocks.visible = this.blocks.count > 0
    if (this.blocks.visible) this.blocks.instanceMatrix.needsUpdate = this.blocks.instanceColor!.needsUpdate = true
  }

  dispose() {
    this.blocks.dispose()
    for (const mesh of [this.blocks, this.surface, this.shadow]) {
      mesh.removeFromParent()
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
}
