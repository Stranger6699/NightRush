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
import { clamp, randomSource } from '../game/math'
import type { Race } from '../game/race'
import { profiles } from './body'
import type { CarModel, World } from './world'
import { type V } from './mesh'

const rainVertex = `attribute float atEnd;
  uniform float uTime;
  uniform vec3 uVelocity;
  uniform float uRain;
  varying float vAlpha;
  void main(){
    vec3 area=vec3(53.,17.,53.);
    vec3 motion=vec3(-1.8,-14.-position.y*.252,1.);
    vec3 p=mod(position+motion*uTime-cameraPosition+area*.5,area)-area*.5;
    float strength=fract(position.x*.617+position.z*.271);
    p+=(motion-uVelocity)*atEnd*(.009+.013*strength);
    float k=1.-smoothstep(16.,26.,length(p.xz));
    vAlpha=(.092+strength*.177)*k*mix(.91,.23,atEnd)*uRain;
    gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+p,1.);
  }`
const rainFrag = `varying float vAlpha;void main(){gl_FragColor=vec4(.59,.75,1.,vAlpha);}`

const particleVertex = `
  uniform float uHeight;
  attribute vec4 tint;
  attribute vec2 shape;
  varying vec4 vTint;
  varying float vShape;
  void main() {
    vec4 eye=modelViewMatrix*vec4(position,1.);
    vTint=tint;
    vShape=shape.y;
    gl_PointSize=clamp(shape.x*uHeight*projectionMatrix[1][1]*.5/max(.04,-eye.z),1.,600.);
    gl_Position=projectionMatrix*eye;
  }`
const particleFrag = `
  varying vec4 vTint;
  varying float vShape;
  void main(){
    vec2 q=2.*gl_PointCoord-1.;
    float r=length(q);
    float k=1.-smoothstep(0.,1.,r);
    if (vShape<.5) k=exp(-r*r*4.)*(1.-smoothstep(.72,1.,r));
    else if(vShape<1.5) {
      k=pow(max(0.,1.-r),3.)+.34*exp(-abs(q.y)*79.)*max(0.,1.-abs(q.x));
    } else if(vShape<2.5) k=pow(k,.83);
    else k=exp(-r*4.)*(1.-smoothstep(.5,.94,r));
    gl_FragColor=vec4(vTint.rgb,k*vTint.a);
  }`

const capacity = 1536
const maxTracks = 960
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
const blue: V = [0.22, 0.64, 1.9],
  red: V = [1.5, 0.019, 0.041],
  white: V = [0.46, 0.74, 1.1]

export class EffectsSystem {
  private readonly rng = randomSource(7117)
  private xyz = attr(capacity, 3)
  private tint = attr(capacity, 4)
  private shape = attr(capacity, 2)
  private readonly points: Points<BufferGeometry, ShaderMaterial>
  private readonly particles: Puff[] = []
  private readonly rain: LineSegments<BufferGeometry, ShaderMaterial>
  private readonly skids: Mesh<BufferGeometry, ShaderMaterial>
  private readonly lines = attr(maxTracks * 6, 3)
  private readonly life = attr(maxTracks * 6, 1)
  private readonly tracks = attr(maxTracks * 6, 2)
  private prevSkid: Vector3[] = []
  private lineIndex = 0
  private count = 0
  private hitFrame = 0
  private prevTime = 0

  constructor(private world: World) {
    const g = new BufferGeometry()
    g.setAttribute('position', this.xyz)
    g.setAttribute('tint', this.tint)
    g.setAttribute('shape', this.shape)
    this.points = new Points(
      g,
      new ShaderMaterial({
        vertexShader: particleVertex,
        fragmentShader: particleFrag,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        uniforms: { uHeight: new Uniform(768) },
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
        uniforms: { uVelocity: new Uniform(new Vector3()), uTime: world.uniforms.uTime, uRain: new Uniform(1) },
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
        uniforms: { uTime: world.uniforms.uTime, uNoise: world.uniforms.uNoise },
        forceSinglePass: true,
        vertexShader: `attribute float birth;attribute vec2 tread;uniform float uTime;
        varying float vAlpha;varying vec3 vRubber;
        void main(){
          vAlpha=tread.y*(1.-smoothstep(.96,5.,uTime-birth));
          vRubber=vec3(position.xz,tread.x);
          gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
        }`,
        fragmentShader: `varying float vAlpha;varying vec3 vRubber;uniform sampler2D uNoise;
        void main(){
          float w=abs(vRubber.z);
          float edge=1.-smoothstep(.61,1.,w);
          float groove=smoothstep(.036,.135,abs(w-.38));
          float textureMix=texture2D(uNoise,vRubber.xy*.74).a;
          gl_FragColor=vec4(.011,.012,.024,vAlpha*(.42+.51*textureMix)*edge*(.61+.39*groove));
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

  reset() {
    this.hitFrame = 0
    this.prevSkid.length = this.particles.length = this.count = this.lineIndex = 0
    this.prevTime = 0
    this.life.array.fill(-20)
    this.life.needsUpdate = true
    this.skids.geometry.setDrawRange(0, 0)
  }

  private point(pos: Vector3, radius: number, rgb: V, alpha: number, kind = 0) {
    if (this.count >= capacity || alpha < 0.001) return
    this.xyz.setXYZ(this.count, pos.x, pos.y, pos.z)
    this.tint.setXYZW(this.count, rgb[0], rgb[1], rgb[2], alpha)
    this.shape.setXY(this.count, radius, kind)
    this.count++
  }

  private skidMarks(car: CarModel, time: number, strength: number) {
    const next: Vector3[] = []
    const z = profiles[car.model].rearAxle
    for (const side of [-1, 1])
      for (const w of [0.762, 1.01]) {
        next.push(new Vector3(w * side, 0.018, z).applyMatrix4(car.root.matrixWorld))
      }
    if (this.prevSkid.length) {
      const distance = next[0].distanceTo(this.prevSkid[0])
      if (distance < 0.21) return
      if (distance < 10)
        for (const k of [0, 2]) {
          const a = this.prevSkid[k],
            b = this.prevSkid[k + 1],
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
          this.lines.needsUpdate = this.life.needsUpdate = this.tracks.needsUpdate = true
        }
    }
    this.prevSkid = next
  }

  impact(strength: number) {
    this.hitFrame = clamp(this.hitFrame + strength)
  }

  update(models: CarModel[], race: Race | null, h: number, rain: boolean, dt: number, level: number) {
    this.count = 0
    const time = this.world.uniforms.uTime.value
    const player = race?.player
    const wet = this.world.theme === 0
    this.rain.visible = rain && wet && this.world.uniforms.uTunnel.value < 0.98
    if (this.rain.visible) {
      const v = player?.speed || 0,
        yaw = player?.heading || 0
      this.rain.geometry.setDrawRange(0, Math.floor(2350 * level) * 2)
      this.rain.material.uniforms.uVelocity.value.set(Math.sin(yaw) * v, 0, -Math.cos(yaw) * v)
      this.rain.material.uniforms.uRain.value =
        (1 - this.world.uniforms.uTunnel.value) * (player?.speed ? 0.82 : 0.72)
    }
    this.points.material.uniforms.uHeight.value = h
    for (let i = 0; i < models.length; i++) {
      const car = models[i]
      if (!car.root.visible || i >= 6) continue
      car.root.updateMatrixWorld()
      const driver = race?.all[i]
      const pos = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(car.root.matrixWorld)
      const { length: len } = profiles[car.model]
      const fast = driver && (driver.boosting || driver.padBoost > 0.04)
      const throttle = driver?.throttle ?? 0
      const shift = !!driver && driver.shiftTimer > 0.116 && driver.gear > 1 && throttle > 0.75
      for (const side of [-1, 1]) {
        this.point(pos(side * 0.651, 0.706, len + 0.147), 1.34, red, 0.28 + (driver?.brake || 0) * 0.26, 1)
        this.point(pos(side * 0.716, profiles[car.model].nose - 0.079, -len - 0.145), 1.48, white, 0.41, 1)
        if (fast || shift) {
          const burst = fast ? 1 : 0.41
          const jet = fast ? blue : ([1.9, 0.38, 0.063] as V)
          for (const x of car.model === 2 ? [0.704] : [0.578, 0.747]) {
            const phase = time * 53 + x * 77 + side * 8
            const length = burst * (0.86 + 0.114 * Math.sin(phase) + 0.068 * Math.sin(phase * 2.14))
            for (let k = 0; k < 11; k++) {
              const t = k / 11
              const p = pos(
                side * x + 0.018 * t * Math.cos(phase + t * 9),
                0.231 + 0.026 * t * Math.sin(phase + t * 7),
                len + 0.2 + t * length
              )
              this.point(p, (0.237 - 0.14 * t) * burst, jet, (1.1 - t) * 0.98, 0)
            }
          }
          this.point(pos(side * 0.653, 0.23, len + 0.31), 1.48, jet, 0.49, 1)
        }
        if (driver && dt > 0 && !driver.finish && driver.speed > 14) {
          const drift = driver.drift > 0.21 && Math.abs(driver.slip) > 0.08
          const spray = wet && this.world.uniforms.uTunnel.value < 0.45
          if ((drift || spray) && this.rng() < dt * level * (drift ? 120 : 22)) {
            const tint: V = drift ? [0.682, 0.69, 0.94] : [0.53, 0.69, 1]
            const at = pos(side * 0.91, 0.112, len - 0.48)
            const v = new Vector3(
              side * (this.rng() - 0.4) * 2,
              0.37 + this.rng() * 1.43,
              0.3 + this.rng() * 1.91
            ).applyQuaternion(car.root.quaternion)
            this.particles.push({
              p: at,
              v,
              tint,
              age: 0,
              life: drift ? 0.59 : 0.27,
              radius: 0.47,
              expand: drift ? 3.4 : 2.87,
              alpha: drift ? 0.36 : 0.17,
              kind: 0,
              gravity: 0,
            })
          }
        }
      }
      if (i === 0) {
        if (
          driver &&
          !driver.finish &&
          (driver.drift > 0.26 || driver.brake > 0.86) &&
          driver.speed > 10 &&
          time > this.prevTime
        ) {
          this.skidMarks(car, time, (0.36 + 0.35 * driver.drift) * (wet ? 0.8 : 1))
        } else if (!driver || driver.brake < 0.81) this.prevSkid.length = 0
        if (driver && this.hitFrame > 0) {
          const side = driver.impactSide
          for (let n = 0; n < Math.ceil(28 * this.hitFrame * level); n++) {
            const v = new Vector3(
              -side * this.rng() * 6,
              1.6 + this.rng() * 6,
              3 + this.rng() * 14
            ).applyQuaternion(car.root.quaternion)
            this.particles.push({
              p: pos(side * 1.092, 0.18 + this.rng() * 0.52, 0.32 + this.rng() * 1.6),
              v,
              tint: [2.3, 1.13, 0.27],
              age: 0,
              life: 0.2 + this.rng() * 0.38,
              radius: 0.068 + this.rng() * 0.068,
              expand: -0.04,
              alpha: 2,
              kind: 2,
              gravity: 15.6,
            })
          }
          this.hitFrame = 0
        }
      }
    }
    for (let j = this.particles.length - 1; j >= 0; j--) {
      const f = this.particles[j]
      f.age += dt
      if (f.age >= f.life) {
        this.particles[j] = this.particles[this.particles.length - 1]
        this.particles.pop()
        continue
      }
      f.v.y -= f.gravity * dt
      f.p.addScaledVector(f.v, dt)
      this.point(f.p, f.radius + f.expand * f.age, f.tint, f.alpha * (1 - f.age / f.life), f.kind)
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
    this.xyz.needsUpdate = this.tint.needsUpdate = this.shape.needsUpdate = true
    this.prevTime = time
  }
  dispose() {
    for (const m of [this.points, this.skids, this.rain]) {
      m.removeFromParent()
      m.geometry.dispose()
      m.material.dispose()
    }
  }
}
