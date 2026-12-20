import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  LineSegments,
  Mesh,
  Points,
  ShaderMaterial,
  Uniform,
  Vector3,
} from 'three'
import { clamp, damp, randomSource, smooth } from '../game/math'
import { glows } from '../game/catalog'
import type { Race } from '../game/race'
import type { Vehicle } from '../game/vehicle'
import { profiles } from './carProfile'
import { emitters } from './body'
import { Airflow } from './airflow'
import type { ribbonCoordinates } from './dreamFrame'
import dreamRibbon from './shaders/dreamRibbon.glsl?raw'
import type { CarModel, World } from './world'
import { fromHex, hex, type V } from './mesh'
import { portalLight, tireWater, wetRoad } from './weather'

const rainVertex = `attribute float atEnd;
  uniform float uTime;
  uniform vec3 uVelocity;
  uniform mat3 uCityFrame;
  uniform vec4 uHeadlights;
  uniform float uRain;
  varying float vAlpha;
  void main(){
    vec3 area=vec3(53.,17.,53.);
    vec3 motion=vec3(-1.8,-14.-position.y*.252,1.);
    // Rotate each drop around the local road, not around the map origin.
    // This keeps the rain coherent through a bend and in all three mirrors.
    vec3 anchor=vec3(uHeadlights.x,0.,uHeadlights.y);
    vec3 eye=(cameraPosition-anchor)*uCityFrame+anchor;
    vec3 p=mod(position+motion*uTime-eye+area*.5,area)-area*.5;
    float strength=fract(position.x*.617+position.z*.271);
    float k=1.-smoothstep(16.,26.,length(p.xz));
    p=uCityFrame*p+(uCityFrame*motion-uVelocity)*atEnd*(.009+.013*strength);
    vAlpha=(.092+strength*.177)*k*mix(.91,.23,atEnd)*uRain;
    gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+p,1.);
  }`
// A long streak can start outside the car and end behind the glass. Fade
// each fragment by its view depth in metres, including over-shoulder views.
const rainFrag = `varying float vAlpha;
  uniform float uCockpit;
  void main(){
    float inside=uCockpit*smoothstep(1./2.1,1./1.7,gl_FragCoord.w);
    gl_FragColor=vec4(.59,.75,1.,vAlpha*(1.-inside));
  }`

const particleVertex = `
  uniform float uHeight;
  uniform vec3 uVelocity;
  uniform float uReduced;
  attribute vec4 tint;
  attribute vec2 shape;
  attribute vec3 velocity;
  varying vec4 vTint;
  varying float vShape;
  varying vec3 vStreak;
  void main() {
    vec4 eye=modelViewMatrix*vec4(position,1.);
    vTint=tint;
    vShape=shape.y;
    float size=shape.x;
    vStreak=vec3(1.,0.,1.);
    if (shape.y==2. && eye.z<-.05 && uReduced<.5) {
      // Project the motion relative to the camera through the lens. Each
      // spark or splash forms one continuous streak, even on a slow frame.
      vec3 rel=mat3(viewMatrix)*(velocity-uVelocity);
      vec2 travel=rel.xy-rel.z*eye.xy/eye.z;
      float distance=length(travel);
      if(distance>.1){
        size+=min(6.*size,distance*.0039);
        vStreak=vec3(travel/distance,size/shape.x);
      }
    }
    gl_PointSize=clamp(size*uHeight*projectionMatrix[1][1]*.5/max(.04,-eye.z),1.,600.);
    gl_Position=projectionMatrix*eye;
    // A flare has a single depth across its whole disc. A small bias keeps
    // the painted surround from slicing through it at oblique angles.
    if(shape.y==1. && eye.z<-.2){
      vec4 bias=projectionMatrix*(eye+vec4(0.,0.,.095,0.));
      gl_Position.z=bias.z*gl_Position.w/bias.w;
    }
  }`
const particleFrag = `
  uniform sampler2D uNoise;
  varying vec4 vTint;
  varying float vShape;
  varying vec3 vStreak;
  void main(){
    vec2 q=2.*gl_PointCoord-1.;
    float r=length(q);
    float k=1.-smoothstep(0.,1.,r);
    if (vShape<.5) k=exp(-r*r*4.)*(1.-smoothstep(.72,1.,r));
    else if(vShape<1.5) {
      k=pow(max(0.,1.-r),3.)+.34*exp(-abs(q.y)*79.)*max(0.,1.-abs(q.x));
    } else if(vShape<2.5) {
      q.y=-q.y;
      float along=dot(q,vStreak.xy);
      float across=dot(q,vec2(-vStreak.y,vStreak.x));
      float end=max(0.,abs(along)-1.+1./vStreak.z);
      float width=length(vec2(across,end))*vStreak.z;
      k=(1.-smoothstep(.08,1.,width))*(.67+.33*along);
    }
    else {
      vec2 turbulence=texture2D(uNoise,q*.19+vShape).rg;
      float cloud=length(q+(turbulence-.5)*.69);
      k=(1.-smoothstep(.0,.98,cloud))*(1.-smoothstep(.61,.98,r));
      k*=1.-smoothstep(.17,.68,q.y);
    }
    // Premultiplied colour keeps vapour translucent, lamps and fire additive.
    float alpha=k*vTint.a;
    gl_FragColor=vec4(vTint.rgb*alpha,vShape>2.5 ? alpha : 0.);
  }`

const capacity = 1536
const maxTracks = 2048
const footprint = () => Array.from({ length: 4 }, () => new Vector3())
const attr = (n: number, sz: number) => new BufferAttribute(new Float32Array(n * sz), sz).setUsage(DynamicDrawUsage)

interface Puff {
  p: Vector3
  v: Vector3
  tint: V
  age: number
  life: number
  radius: number
  expand: number
  alpha: number
  kind: number
  gravity: number
}
const backfire: V = [1.9, 0.38, 0.063]
const fieldColors = glows.map(g => hex(fromHex(g.hex), 1.23))
const blue: V = [0.22, 0.64, 1.9],
  red: V = [1.5, 0.019, 0.041],
  ember: V = [2.3, 1.13, 0.27],
  spray: V = [0.42, 0.66, 1],
  vapor: V = [0.67, 0.71, 0.85],
  white: V = [0.46, 0.74, 1.1]

export class EffectsSystem {
  private readonly rng = randomSource(7117)
  private xyz = attr(capacity, 3)
  private tint = attr(capacity, 4)
  private shape = attr(capacity, 2)
  private velocity = attr(capacity, 3)
  private readonly motion = new Uniform(new Vector3())
  private readonly points: Points<BufferGeometry, ShaderMaterial>
  private readonly airflow: Airflow
  private readonly particles: Puff[] = []
  private readonly rain: LineSegments<BufferGeometry, ShaderMaterial>
  private readonly skids: Mesh<BufferGeometry, ShaderMaterial>
  private readonly lines = attr(maxTracks * 6, 3)
  private readonly life = attr(maxTracks * 6, 1)
  private readonly tracks = attr(maxTracks * 6, 2)
  private readonly skidAttributes = [this.lines, this.life, this.tracks]
  private bindRibbon?: ReturnType<typeof ribbonCoordinates>
  private readonly previous = Array.from({ length: 6 }, () => ({ points: footprint(), time: -1, hit: 0 }))
  private next = footprint()
  private readonly temp = new Vector3()
  private live = 0
  private lineIndex = 0
  private count = 0
  private hitFrame = 0

  constructor(private world: World) {
    this.airflow = new Airflow(world)
    const g = new BufferGeometry()
    g.setAttribute('position', this.xyz)
    g.setAttribute('tint', this.tint)
    g.setAttribute('shape', this.shape)
    g.setAttribute('velocity', this.velocity)
    this.points = new Points(
      g,
      new ShaderMaterial({
        vertexShader: particleVertex,
        fragmentShader: particleFrag,
        transparent: true,
        premultipliedAlpha: true,
        depthWrite: false,
        uniforms: {
          uHeight: new Uniform(768),
          uNoise: world.uniforms.uNoise,
          uVelocity: this.motion,
          uReduced: world.uniforms.uReduced,
        },
      })
    )
    const rain = new BufferGeometry()
    const pos = [],
      end = []
    for (let i = 0; i < 2350; i++) {
      const v = [this.rng() * 53, this.rng() * 17, this.rng() * 53]
      pos.push(...v, ...v)
      end.push(0, 1)
    }
    rain.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
    rain.setAttribute('atEnd', new BufferAttribute(new Float32Array(end), 1))
    this.rain = new LineSegments(
      rain,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        vertexShader: rainVertex,
        fragmentShader: rainFrag,
        uniforms: {
          uVelocity: this.motion,
          uTime: world.uniforms.uTime,
          uRain: new Uniform(1),
          uCityFrame: world.uniforms.uCityFrame,
          uHeadlights: world.uniforms.uHeadlights,
          uCockpit: new Uniform(0),
        },
      })
    )
    const skid = new BufferGeometry()
    skid.setAttribute('position', this.lines)
    skid.setAttribute('birth', this.life)
    skid.setAttribute('tread', this.tracks)
    this.skids = new Mesh(
      skid,
      new ShaderMaterial({
        transparent: true,
        side: DoubleSide,
        depthWrite: false,
        uniforms: {
          uTime: world.uniforms.uTime,
          uNoise: world.uniforms.uNoise,
          uDreamRoad: world.uniforms.uDreamRoad,
        },
        forceSinglePass: true,
        vertexShader:
          dreamRibbon +
          `
        attribute float birth;attribute vec2 tread;uniform float uTime;
        varying float vAlpha;varying vec3 vRubber;
        void main(){
          vAlpha=tread.y*(1.-smoothstep(1.6,6.5,uTime-birth));
          vRubber=vec3(position.xz,tread.x);
          vec3 p=position;
          #ifdef DREAM_RIBBON
          p=twistRibbon(p);
          #endif
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
        fragmentShader: `varying float vAlpha;varying vec3 vRubber;uniform sampler2D uNoise;
        void main(){
          float w=abs(vRubber.z);
          float edge=1.-smoothstep(.61,1.,w);
          float groove=smoothstep(.036,.135,abs(w-.38));
          float textureMix=texture2D(uNoise,vRubber.xy*.74).a;
          gl_FragColor=vec4(.011,.012,.024,vAlpha*(.62+.38*textureMix)*edge*(.64+.36*groove));
        }`,
      })
    )
    for (const surface of [this.points, this.rain, this.skids]) {
      surface.frustumCulled = false
      world.fx.add(surface)
    }
    this.points.renderOrder = 5
    this.skids.renderOrder = 3
    this.rain.renderOrder = 6
    this.reset()
  }

  // Older marks are visible in the mirrors after the car has rolled on.
  // Only Dream Race needs the two extra dynamic vertex buffers.
  setRibbon(bind?: ReturnType<typeof ribbonCoordinates>) {
    if (this.bindRibbon === bind) return
    const { geometry, material } = this.skids
    if (this.bindRibbon) {
      geometry.dispose()
      geometry.deleteAttribute('aRibbon')
      geometry.deleteAttribute('aTurns')
      this.skidAttributes.length = 3
      delete material.defines.DREAM_RIBBON
    }
    if (bind) {
      for (const name of ['aRibbon', 'aTurns']) {
        const data = attr(this.lines.count, 4)
        geometry.setAttribute(name, data)
        this.skidAttributes.push(data)
      }
      material.defines.DREAM_RIBBON = 1
    }
    material.needsUpdate = true
    this.bindRibbon = bind
  }

  reset() {
    this.hitFrame = 0
    this.world.lens.travel = this.world.lens.drops = this.world.lens.mist = 0
    this.world.lens.exposure = 1
    this.live = this.count = this.lineIndex = 0
    for (const state of this.previous) {
      state.time = -1
      state.hit = 0
    }
    this.life.array.fill(-20)
    this.life.needsUpdate = true
    this.skids.geometry.setDrawRange(0, 0)
  }

  private mounted(car: CarModel, x: number, y: number, z: number) {
    return this.temp.set(x, y, z).applyMatrix4(car.frame.matrixWorld)
  }
  private point(pos: Vector3, radius: number, rgb: V, alpha: number, kind = 0) {
    if (this.count >= capacity || alpha < 0.001) return
    this.xyz.setXYZ(this.count, pos.x, pos.y, pos.z)
    this.tint.setXYZW(this.count, rgb[0], rgb[1], rgb[2], alpha)
    this.shape.setXY(this.count, radius, kind)
    this.count++
  }

  private skidMarks(car: CarModel, i: number, time: number, strength: number) {
    const prev = this.previous[i]
    const elapsed = time - prev.time
    if (prev.time >= 0 && elapsed < (i === 0 ? 1 / 45 : 1 / 21)) return
    const { rearAxle: z, trackHalf, tireHalfWidth } = profiles[car.model]
    const next = this.next
    for (let k = 0; k < 4; k++) {
      const x = trackHalf + (k % 2 ? 1 : -1) * (tireHalfWidth - 0.016)
      next[k].set((k < 2 ? -1 : 1) * x, 0.023, z).applyMatrix4(car.footprint)
    }
    if (prev.time >= 0 && elapsed < 0.15) {
      const distance = next[0].distanceTo(prev.points[0])
      if (distance < 0.18) return
      if (distance < Math.min(10, 126 * elapsed + 0.6))
        for (const k of [0, 2]) {
          const a = prev.points[k],
            b = prev.points[k + 1],
            c = next[k + 1],
            d = next[k]
          let j = (this.lineIndex % maxTracks) * 6
          for (const p of [a, b, c, a, c, d]) {
            this.lines.setXYZ(j, p.x, p.y, p.z)
            this.tracks.setXY(j, p === a || p === d ? -1 : 1, strength)
            this.life.setX(j, time)
            j++
          }
          this.lineIndex++
          this.skids.geometry.setDrawRange(0, Math.min(maxTracks, this.lineIndex) * 6)
          this.bindRibbon?.(this.skids.geometry, j - 6, 6)
          for (const attribute of this.skidAttributes) {
            attribute.addUpdateRange((j - 6) * attribute.itemSize, 6 * attribute.itemSize)
            attribute.needsUpdate = true
          }
        }
    }
    this.next = prev.points
    prev.points = next
    prev.time = time
  }

  private particle() {
    // Reuse the high-water mark of the pool across retries and replay seeks.
    return (this.particles[this.live++] ??= {
      p: new Vector3(),
      v: new Vector3(),
      tint: white,
      age: 0,
      life: 0,
      radius: 0,
      expand: 0,
      alpha: 0,
      kind: 0,
      gravity: 0,
    })
  }

  private surfacePlume(
    car: CarModel,
    driver: Vehicle,
    side: number,
    dt: number,
    level: number,
    rain: boolean,
    skid: number,
    front = false
  ) {
    const speed = smooth(10, 78, driver.speed)
    const z = front ? profiles[car.model].frontAxle : profiles[car.model].rearAxle
    const x = profiles[car.model].trackHalf * side
    const at = this.temp.set(x, 0.084, z).applyMatrix4(car.footprint)
    const water = tireWater(driver.track, driver.s - z, at.x, at.z, this.world.uniforms.uNoise.value)
    // Lift fans blow spray away from a wet road without leaving rubber.
    if ((water && !rain) || (front && water < 0.47) || (car.hovering && !water)) return
    const rate = car.hovering ? water * speed * 108 : water ? speed * (68 + 128 * water) + 58 * skid : 100 * skid
    if (rate < 1) return
    if (car.footprint !== car.root.matrixWorld) at.set(x, 0.084, z).applyMatrix4(car.root.matrixWorld)
    const count = Math.floor(this.rng() + dt * level * rate)
    for (let k = 0; k < count && this.live < capacity; k++) {
      const f = this.particle()
      const droplet = water && this.rng() < 0.42
      const lag = (dt * (k + this.rng())) / count
      // Spread emissions along the contact path between rendered poses.
      f.p.copy(at)
      if (!droplet) f.p.y += 0.13
      f.p.x -= lag * driver.speed * Math.sin(driver.heading)
      f.p.z += lag * driver.speed * Math.cos(driver.heading)
      const spread = water ? (droplet ? 3 : 1.8) + this.rng() * (3.1 + 4 * speed) : this.rng() * 2.2
      const height = water ? 0.86 + this.rng() * (droplet ? 5.2 : 2.53) : 1.07 + this.rng() * 1.76
      f.v.set(side * spread, height, this.rng() * 2).applyQuaternion(car.root.quaternion)
      // The plume is carried forward before the surrounding air slows it.
      const carry = driver.speed * (water ? 0.68 : 0.41)
      f.v.x += carry * Math.sin(driver.heading)
      f.v.z -= carry * Math.cos(driver.heading)
      f.age = lag - dt
      f.life = (water ? 0.21 : 0.42) + this.rng() * 0.18
      f.tint = water ? spray : vapor
      f.radius = droplet ? 0.013 + this.rng() * 0.032 : water ? 0.48 : 0.57
      f.expand = droplet ? 0.015 : water ? 4.8 : 5.1
      f.alpha = droplet ? 1.28 : water ? 0.26 + 0.09 * water : 0.43
      f.kind = droplet ? 2 : 3 + this.rng()
      f.gravity = droplet ? 13 : water ? 3 : 0
    }
  }

  private sparks(car: CarModel, driver: Vehicle, force: number, level: number) {
    const side = driver.impactSide
    const angle = driver.yaw - driver.track.node(driver.s).yaw
    const corner = -(car.hovering ? 1.03 : 1.5) * clamp(side * Math.sin(angle) * 4, -1, 1)
    const count = Math.ceil((6 + 28 * force) * level)
    for (let k = 0; k < count && this.live < capacity; k++) {
      const f = this.particle()
      f.p
        .set(
          side * (driver.halfWidth + 0.045),
          (car.hovering ? 0.39 : 0.17) + this.rng() * 0.46,
          corner + this.rng() - 0.5
        )
        .applyMatrix4(car.root.matrixWorld)
      f.v
        .set(-side * this.rng() * 5, 1.6 + this.rng() * 5.2, 3 + this.rng() * 14)
        .applyQuaternion(car.root.quaternion)
      f.tint = ember
      f.age = 0
      f.life = 0.16 + this.rng() * 0.31
      f.radius = 0.026 + this.rng() * 0.033
      f.expand = -0.039
      f.alpha = 1.7
      f.kind = 2
      f.gravity = 16
    }
  }

  impact(strength: number) {
    this.hitFrame = clamp(this.hitFrame + strength)
  }

  update(
    models: CarModel[],
    race: Race | null,
    h: number,
    rain: boolean,
    dt: number,
    level: number,
    reduced = false,
    cockpit = false
  ) {
    this.count = 0
    const time = this.world.uniforms.uTime.value
    const player = race?.player
    const wet = this.world.theme === 0
    const light = race ? portalLight(race.track, race.player.s, reduced) : { cover: 0, exposure: 1 }
    this.world.uniforms.uTunnel.value = light.cover
    this.airflow.update(race?.result ? null : race)
    const lens = this.world.lens
    lens.exposure = light.exposure
    lens.cockpit = cockpit
    lens.drops = rain && wet && race ? (1 - light.cover) * (reduced ? 0.42 : 1) : 0
    lens.travel = reduced || !race ? 0 : race.player.s + race.elapsed * 3.4
    const lead = race?.draftTarget ? race.rivals.find(r => r.id === race.draftTarget) : undefined
    const wake = race && !race.result && lead && wetRoad(race.track, lead.s) ? race.wake : 0
    lens.mist = lens.drops ? damp(lens.mist, wake * lens.drops, wake ? 7 : 5, dt) : 0
    this.rain.visible = rain && !reduced && wet && light.cover < 0.98
    const v = player?.speed || 0,
      yaw = player?.heading || 0
    this.motion.value.set(Math.sin(yaw) * v, 0, -Math.cos(yaw) * v)
    if (this.rain.visible) {
      this.rain.geometry.setDrawRange(0, Math.floor(2350 * level) * 2)
      this.rain.material.uniforms.uCockpit.value = Number(cockpit)
      this.rain.material.uniforms.uRain.value =
        (1 - this.world.uniforms.uTunnel.value) * (player?.speed ? 0.82 : 0.72)
    }
    this.points.material.uniforms.uHeight.value = h
    for (let i = 0; i < models.length; i++) {
      const car = models[i]
      const prev = this.previous[i]
      if (!car.root.visible && i !== 0) {
        prev.time = -1
        continue
      }
      car.root.updateMatrixWorld()
      const driver = race?.all[i]
      if (driver && player) {
        const near = i === 0 || Math.abs(driver.track.trafficDelta(driver.s, player.s)) < (level < 1 ? 58 : 110)
        const gripLoss = driver.drift * smooth(0.065, 0.24, Math.abs(driver.slip))
        const skid = Math.max(gripLoss, smooth(0.82, 0.99, driver.brake) * 0.72)
        const moving = near && !race?.result && !driver.finish && !driver.eliminatedAt && driver.speed > 10
        if (dt > 0) {
          if (moving) {
            const amount = level * (i === 0 ? 1 : 0.66) * (reduced ? 0.52 : 1)
            this.surfacePlume(car, driver, -1, dt, amount, rain, skid)
            this.surfacePlume(car, driver, 1, dt, amount, rain, skid)
            if (wet && rain && !reduced && level === 1 && driver.speed > 24) {
              this.surfacePlume(car, driver, -1, dt, amount * 0.42, rain, skid, true)
              this.surfacePlume(car, driver, 1, dt, amount * 0.42, rain, skid, true)
            }
          }
          if (moving && !car.hovering && skid > 0.12 && driver.immunity === 0) {
            const wet = wetRoad(driver.track, driver.s)
            this.skidMarks(car, i, time, (0.43 + 0.5 * skid) * (wet ? 0.64 : 1))
          } else prev.time = -1
          // Replay plays the recorded rise in collision force without firing
          // a race event. Seeking to a single pose never emits new particles.
          const rise = driver.collision > prev.hit + 0.05 ? driver.collision : 0
          const force = i === 0 ? Math.max(rise, this.hitFrame) : rise
          if (force && driver.impactSide) this.sparks(car, driver, force, level)
          if (i === 0) this.hitFrame = 0
        }
        prev.hit = driver.collision
      }
      if (!car.root.visible || driver?.rescueRemaining) continue
      const { front, rear, outlets } = emitters[car.model]
      const fast = driver?.powered
      const throttle = driver?.throttle ?? 0
      const shift = !!driver && driver.shiftTimer > 0.116 && driver.gear > 1 && throttle > 0.75
      for (let side = -1; side <= 1; side += 2) {
        if (car.hovering) {
          const glow = car.paintJob.glow
          const color = glow ? fieldColors[glow] : blue
          const energy = (0.33 + 0.22 * throttle + 0.21 * Number(!!fast)) * car.visibility
          if (glow) {
            const { frontAxle, rearAxle } = profiles[car.model]
            this.point(this.mounted(car, side * 0.31, 0.21, frontAxle), 0.53, color, energy * 0.69)
            this.point(this.mounted(car, side * 0.39, 0.21, rearAxle), 0.64, color, energy * 0.85)
          }
          for (const [x, y, z] of outlets)
            this.point(this.mounted(car, side * x, y, z + 0.034), 0.47 + 0.15 * throttle, color, energy)
        }
        this.point(
          this.mounted(car, side * rear[0], rear[1], rear[2]),
          car.hovering ? 0.74 : 1.13,
          red,
          (0.2 + (driver?.brake || 0) * 0.31) * car.visibility,
          1
        )
        this.point(
          this.mounted(car, side * front[0], front[1], front[2]),
          car.hovering ? 0.94 : 1.29,
          white,
          0.32 * car.visibility,
          1
        )
        if ((fast || shift) && !race?.result && !driver?.eliminatedAt) {
          const burst = fast ? 1 : 0.41
          const jet = fast ? blue : backfire
          for (const [x, y, z] of outlets) {
            const phase = (reduced ? 0 : (race?.elapsed ?? time) * 53) + x * 77 + side * 8
            const length = burst * (0.86 + 0.114 * Math.sin(phase) + 0.068 * Math.sin(phase * 2.14))
            for (let k = 0; k < 11; k++) {
              const t = k / 11
              const p = this.mounted(
                car,
                side * x + 0.018 * t * Math.cos(phase + t * 9),
                y + 0.026 * t * Math.sin(phase + t * 7),
                z + 0.018 + t * length
              )
              this.point(p, (0.237 - 0.14 * t) * burst, jet, (1.1 - t) * 0.98 * car.visibility, 0)
            }
            this.point(
              this.mounted(car, side * x, y, z + 0.127),
              1.26,
              jet,
              (0.49 * burst * car.visibility) / outlets.length,
              1
            )
          }
        }
      }
    }
    for (let j = this.live - 1; j >= 0; j--) {
      const f = this.particles[j]
      f.age += dt
      if (f.age >= f.life || (!rain && f.tint === spray)) {
        this.particles[j] = this.particles[--this.live]
        this.particles[this.live] = f
        continue
      }
      const ageStep = Math.min(dt, f.age)
      if (f.kind > 2.5) {
        const drag = Math.exp(-ageStep * 3)
        f.v.x *= drag
        f.v.z *= drag
      }
      f.v.addScaledVector(this.world.uniforms.uGravity.value, f.gravity * ageStep)
      f.p.addScaledVector(f.v, ageStep)
      const radius = f.radius + f.expand * f.age,
        alpha = f.alpha * (1 - f.age / f.life)
      if (f.kind === 2 && this.count < capacity) this.velocity.setXYZ(this.count, f.v.x, f.v.y, f.v.z)
      this.point(f.p, radius, f.tint, alpha, f.kind)
    }
    if (!race) {
      // Distant soft pools of light and street-lamp flares in the paddock.
      for (const [x, y, d, k] of [
        [-6.03, 6.04, 13.4, 0],
        [10.44, 5.21, 13.2, 1],
        [-12.59, 8.17, 10.72, 0],
        [13.86, 6.04, -11.3, 1],
        [-2.08, 7.61, -18.3, 0],
      ]) {
        const p = new Vector3(x * 0.738 + d * 0.674, y, x * 0.674 - d * 0.738)
        this.point(p, 5.7, k ? [1, 0.33, 0.61] : white, 0.41, 1)
        this.point(p.clone().add(new Vector3(0, -1, 0)), 6.8, k ? [1, 0.24, 0.49] : white, 0.11, 0)
      }
    }
    this.points.geometry.setDrawRange(0, this.count)
    if (this.count > 0) {
      for (const attribute of [this.xyz, this.tint, this.shape, this.velocity]) {
        attribute.addUpdateRange(0, this.count * attribute.itemSize)
        attribute.needsUpdate = true
      }
    }
  }
  dispose() {
    this.airflow.dispose()
    for (const m of [this.points, this.skids, this.rain]) {
      m.removeFromParent()
      m.geometry.dispose()
      m.material.dispose()
    }
  }
}
