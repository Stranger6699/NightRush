import {
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three'
import { damp, smooth } from '../game/math'
import type { Race } from '../game/race'
import { emitters } from './body'
import { vehicleRange } from './boost'
import type { CarModel, World } from './world'

type Model = Pick<CarModel, 'root' | 'frame' | 'model' | 'hovering' | 'visibility' | 'boost'>
type Scene = Pick<World, 'fx' | 'theme'> & { uniforms: Pick<World['uniforms'], 'uTunnel'> }

const slots = 6
const segments = 8
const anchors = () => new InstancedBufferAttribute(new Float32Array(slots * 2 * 4), 4).setUsage(DynamicDrawUsage)

// Keep the newest point on the lamp itself. Commit a sample every 20 cm
// even in quarter-speed replay, so the buffer always spans the full trail.
class LampPath {
  private readonly samples = Array.from({ length: 14 }, () => new Vector3())
  private first = 0
  size = 0

  record(p: Vector3, rearward: Vector3, limit: number) {
    const { samples, first } = this
    const last = samples[first]
    if (this.size) {
      const distance = last.distanceToSquared(p)
      // A short correction to a remote pose can also move a lamp backwards.
      // Never fold that part of the streak forward over the car.
      if (distance > limit * limit || rearward.dot(last) < rearward.dot(p) - 0.025) this.size = 0
      else if (distance < 1e-9) return
      else if (this.size > 1 && last.distanceToSquared(samples[(first + 1) % samples.length]) < 0.2 ** 2) {
        last.copy(p)
        return
      }
    }
    this.first = (first + samples.length - 1) % samples.length
    samples[this.first].copy(p)
    this.size = Math.min(this.size + 1, samples.length)
  }

  behind(out: Vector3, metres: number) {
    let start = this.samples[this.first]
    let length = 0
    for (let j = 1; j < this.size; j++) {
      const end = this.samples[(this.first + j) % this.samples.length]
      const span = start.distanceTo(end)
      if (length + span >= metres) {
        out.lerpVectors(start, end, (metres - length) / span)
        return metres
      }
      length += span
      start = end
    }
    out.copy(start)
    return length
  }
}

// Fit one short quadratic through the actual lamp positions at the head,
// halfway back and end. Camera-facing edges meet along a shared tangent,
// including in a banked turn or when orbiting a paused frame.
const vertexShader = `
  attribute vec4 aHead, aControl, aTail;
  varying vec4 vTrace;
  void main(){
    float t=position.x;
    vec3 a=mix(aHead.xyz,aControl.xyz,t);
    vec3 b=mix(aControl.xyz,aTail.xyz,t);
    vec3 p=(viewMatrix*vec4(mix(a,b,t),1.)).xyz;
    vec3 travel=mat3(viewMatrix)*(b-a);
    vec2 dir=travel.xy*p.z-travel.z*p.xy;
    dir*=inversesqrt(max(.000001,dot(dir,dir)));
    // Fade the lamps head-on and before a passing car reaches the lens.
    float facing=-dot(p,travel)*inversesqrt(max(.000001,dot(p,p)*dot(travel,travel)));
    float gain=smoothstep(-.76,-.19,facing)*smoothstep(.45,1.92,-p.z);
    float width=aControl.w*(1.-.47*t)*(1.+clamp((-.18-p.z)*.019,0.,.84));
    p.xy+=vec2(-dir.y,dir.x)*width*position.y;
    vTrace=vec4(t,position.y,aHead.w*gain,aTail.w);
    gl_Position=projectionMatrix*vec4(p,1.);
  }`
const fragmentShader = `
  varying vec4 vTrace;
  void main(){
    float t=vTrace.x;
    float d=abs(vTrace.y);
    // Conserve the energy of the narrow filament when it spans < 1 pixel.
    float pixel=.52*fwidth(vTrace.y);
    float sigma=max(.115,pixel);
    float core=exp(-d*d/(sigma*sigma))*.115/sigma;
    float halo=exp(-5.4*d*d);
    // The two fine edges of the light guide meet as the exposure fades.
    // Pick up a little violet from the jet without losing the brake red.
    float edge=d-(.6-.29*t);
    float width=max(.079,pixel);
    float rim=exp(-edge*edge/(width*width))*.079/width*(1.-smoothstep(.17,.91,t));
    vec3 c=vec3(.97,.125,.155)*core+vec3(.71,.015,.113)*halo+vec3(.46,.034,.098)*rim;
    c.b+=.18*t*(core+halo)+.32*vTrace.w*(rim+.68*t*halo);
    float fade=smoothstep(0.,.06,t)*(1.-t)*(1.-.32*t);
    gl_FragColor=vec4(c*vTrace.z*fade,0.);
  }`

export class LightTrails {
  private readonly cars = Array.from({ length: slots }, () => ({
    paths: [new LampPath(), new LampPath()],
    load: 0,
  }))
  private readonly head = anchors()
  private readonly control = anchors()
  private readonly tail = anchors()
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>
  private readonly lamp = new Vector3()
  private readonly rearward = new Vector3()
  private readonly mid = new Vector3()
  private readonly end = new Vector3()
  private time = -1

  constructor(private readonly world: Scene) {
    const g = new InstancedBufferGeometry()
    const points = [],
      indices = []
    for (let j = 0; j <= segments; j++) {
      points.push(j / segments, -1, 0, j / segments, 1, 0)
    }
    // Low quality skips alternating samples of the same curve.
    for (const step of [2, 4])
      for (let k = 0; k < segments * 2; k += step) indices.push(k, k + 1, k + step, k + step, k + 1, k + step + 1)
    g.setAttribute('position', new Float32BufferAttribute(points, 3))
    g.setIndex(indices)
    g.setAttribute('aHead', this.head)
    g.setAttribute('aControl', this.control)
    g.setAttribute('aTail', this.tail)
    this.mesh = new Mesh(
      g,
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        forceSinglePass: true,
        premultipliedAlpha: true,
      })
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 4
    world.fx.add(this.mesh)
    this.reset()
  }

  reset() {
    this.mesh.visible = false
    this.mesh.geometry.instanceCount = 0
    this.time = -1
    for (const car of this.cars) car.paths[0].size = car.paths[1].size = car.load = 0
  }

  update(models: Model[], race: Race | null, dt: number, reduced: boolean, low: boolean) {
    if (!race || race.result || reduced || dt < 0) return this.reset()
    const elapsed = race.elapsed - this.time
    if (elapsed < 0 || elapsed > Math.min(0.26, dt * 1.5 + 0.02)) this.reset()
    this.time = race.elapsed
    const range = low ? 39 : 76
    const sun = this.world.theme === 1 || this.world.theme === 3 ? 1 - this.world.uniforms.uTunnel.value : 0
    let count = 0
    for (let i = 0; i < slots; i++) {
      const state = this.cars[i],
        car = models[i],
        d = race.all[i]
      const gap = d ? vehicleRange(race, d) : 0
      // The cockpit hides the local model but a photo can reveal it
      // without advancing time. Keep sampling those lamps off camera.
      if (
        !car ||
        (!car.root.visible && i !== 0) ||
        !d ||
        d.speed <= 13 ||
        d.rescueRemaining ||
        d.eliminatedAt ||
        d.finish ||
        d.online?.dnf ||
        !car.visibility ||
        gap >= range
      ) {
        state.paths[0].size = state.paths[1].size = state.load = 0
        continue
      }
      const cornering = Math.max(
        smooth(0.058, 0.28, Math.abs(d.slip)),
        0.53 * smooth(0.012, 0.049, Math.abs(d.lean))
      )
      const target = Math.min(1, 0.68 * d.brake + 0.45 * cornering)
      state.load = damp(state.load, target, target > state.load ? 34 : 13, dt)
      const { power, ignition } = car.boost
      const load = Math.min(1, state.load + 0.43 * power + 0.08 * ignition)
      const length = Math.min(2.24, d.speed * (0.013 + 0.028 * load))
      const gain = smooth(13, 31, d.speed) * (0.145 * smooth(20, 81, d.speed) + 0.41 * load)
      const alpha = gain * car.visibility * (1 + 0.23 * sun) * (1 - smooth(range * 0.46, range, gap))
      const width = (car.hovering ? 0.076 : 0.12) * (1 + 0.24 * load)
      const [x, y, z] = emitters[car.model].rear
      this.rearward.setFromMatrixColumn(car.frame.matrixWorld, 2)
      const limit = dt > 0 ? 0.65 + 1.36 * d.speed * Math.max(dt, elapsed) : 0
      for (let j = 0; j < 2; j++) {
        const path = state.paths[j]
        const p = this.lamp.set(j ? x : -x, y, z).applyMatrix4(car.frame.matrixWorld)
        path.record(p, this.rearward, limit)
        if (!car.root.visible || path.size < 2 || alpha < 0.002) continue
        const span = path.behind(this.end, length)
        if (span < 0.05) continue
        path.behind(this.mid, span * 0.5)
        this.mid.multiplyScalar(2).addScaledVector(p, -0.5).addScaledVector(this.end, -0.5)
        this.head.setXYZW(count, p.x, p.y, p.z, alpha * smooth(0, 0.39, span))
        this.control.setXYZW(count, this.mid.x, this.mid.y, this.mid.z, width)
        this.tail.setXYZW(count++, this.end.x, this.end.y, this.end.z, 0.76 * power + 0.24 * ignition)
      }
    }
    this.mesh.visible = count > 0
    this.mesh.geometry.instanceCount = count
    if (!count) return
    this.mesh.geometry.setDrawRange(low ? segments * 6 : 0, segments * (low ? 3 : 6))
    this.head.needsUpdate = this.control.needsUpdate = this.tail.needsUpdate = true
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
