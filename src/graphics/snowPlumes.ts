import {
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  type Vector4,
} from 'three'
import { mod, smooth } from '../game/math'
import type { Race } from '../game/race'
import type { RoadPoint } from '../game/track'
import type { World } from './world'
import beam from './shaders/auroraBeam.glsl?raw'

const vertex = `
  attribute vec4 center;
  attribute vec3 spread;
  attribute vec2 slope;
  varying vec2 vCorner;
  varying vec4 vLight;
  varying float vSeed;
  void main() {
    // Follow the local road grade so a bank or steep descent never
    // slices the lower half of a cloud into a straight horizontal band.
    vec2 lateral=vec2(viewMatrix[0].x,viewMatrix[2].x)*position.x*spread.x;
    vec3 offset=vec3(lateral.x,position.y*spread.y+dot(lateral,slope),lateral.y);
    vec4 eye=viewMatrix*vec4(center.xyz+offset,1.);
    vCorner=position.xy;
    vSeed=spread.z;
    float lit=auroraBeam(center.xyz);
    float close=smoothstep(1.5,4.3,-eye.z);
    float density=center.w*close*(1.-smoothstep(72.,214.,-eye.z));
    vec3 tint=vec3(.15,.24,.37)+lit*vec3(.36,.42,.49);
    vLight=vec4(tint,density);
    gl_Position=projectionMatrix*eye;
  }`
const fragment = `
  uniform sampler2D uNoise;
  uniform float uTime;
  varying vec2 vCorner;
  varying vec4 vLight;
  varying float vSeed;
  void main(){
    vec2 p=vCorner;
    vec2 uv=p*.26+vSeed+vec2(-.041,-.075)*uTime;
    vec2 whorl=texture2D(uNoise,uv).rg-.5;
    vec2 detail=texture2D(uNoise,uv*2.1+whorl*.15+uTime*.017).rg;
    float billow=length(p+whorl*.83+(detail-.5)*.39);
    float edge=(1.-smoothstep(.24,1.,billow))*(1.-smoothstep(.66,1.,length(p)));
    float light=.72+.43*detail.x+.18*p.y;
    gl_FragColor=vec4(vLight.rgb*light,vLight.a*edge);
  }`

const maxPlumes = 144
const instances = (size: number) =>
  new InstancedBufferAttribute(new Float32Array(maxPlumes * size), size).setUsage(DynamicDrawUsage)

// Wind-scoured powder, the spray from impacts and the avalanche front all
// share one translucent pass. Each puff has a position in the 3D scene.
export class SnowPlumes {
  private readonly center = instances(4)
  private readonly spread = instances(3)
  private readonly slope = instances(2)
  private readonly mesh
  private count = 0
  constructor(world: World) {
    const g = new InstancedBufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    g.setAttribute('center', this.center)
    g.setAttribute('spread', this.spread)
    g.setAttribute('slope', this.slope)
    this.mesh = new Mesh(
      g,
      new ShaderMaterial({
        vertexShader: beam + vertex,
        fragmentShader: fragment,
        uniforms: world.uniforms,
        transparent: true,
        depthWrite: false,
      })
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 4
    world.fx.add(this.mesh)
  }

  add(p: RoadPoint, x: number, y: number, z: number, width: number, height: number, seed: number, opacity: number) {
    if (opacity < 0.003 || this.count >= maxPlumes) return
    const grade = Math.tan(p.pitch)
    this.slope.setXY(this.count, p.rz * grade, -p.rx * grade)
    this.center.setXYZW(this.count, x, y, z, opacity)
    this.spread.setXYZ(this.count++, width, height, seed)
  }

  // Reconstruct a ring of low rolling drifts from fixed stations. Switching
  // laps, reversing or seeking a recording never drags a cloud with the car.
  drift(race: Race, wind: Vector4, intensity: number, low: boolean) {
    const { track, player } = race
    const spacing = track.length / 1920
    const index = Math.round(player.s / spacing)
    for (let j = index - 13; j <= index + 13; j++) {
      const i = mod(j, 1920)
      const seed = mod(i * 0.75487766, 1)
      const s = spacing * (i + 0.66 * seed)
      if (track.inTunnel(s)) continue
      const p = track.node(s)
      const cross = wind.x * p.rx + wind.y * p.rz
      const x = mod(cross * (0.46 + seed * 0.23) + seed * 151, 32) - 16
      const k = (1 - smooth(10, 16, Math.abs(x))) * (1 - smooth(52, 79, Math.abs(player.s - j * spacing)))
      const h = 0.38 + seed * 0.84
      this.add(p, p.x + p.rx * x, p.y + h, p.z + p.rz * x, 3.7 + seed * 3.82, h, seed, k * intensity * 0.34)
    }
    // Acceleration stirs up a low rolling tail even on dry stretches.
    for (const car of race.all) {
      if (car.speed < 9 || Math.abs(track.delta(player.s, car.s)) > (low ? 47 : 76) || track.inTunnel(car.s))
        continue
      const lift = smooth(9, 69, car.speed) * intensity
      const sx = Math.sin(car.heading)
      const cz = Math.cos(car.heading)
      const p = track.node(car.s)
      // Stagger successive emissions on each side so a fast car leaves
      // continuous spray rather than pulsing once per wheel revolution.
      for (let i = 0; i < 4; i++) {
        const side = i % 2 ? -1 : 1
        const f = mod(car.s * 0.044 + race.elapsed * 0.55 + side * 0.21 + (i < 2 ? 0.5 : 0), 1)
        const gap = 2.45 + 4.8 * f
        const dx = side * (0.78 + f * 0.84)
        const h = 0.34 + 0.48 * f
        this.add(
          p,
          car.x + cz * dx - sx * gap,
          car.y + h - gap * Math.sin(car.pitch),
          car.z + sx * dx + cz * gap,
          0.84 + f * 1.21,
          h,
          f,
          Math.sin(Math.PI * f) * lift * 0.27
        )
      }
    }
  }

  finish() {
    this.mesh.visible = this.count > 0
    this.mesh.geometry.instanceCount = this.count
    if (this.count) this.center.needsUpdate = this.spread.needsUpdate = this.slope.needsUpdate = true
    this.count = 0
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
