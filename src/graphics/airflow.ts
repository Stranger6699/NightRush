import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Mesh,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three'
import { clamp, smooth } from '../game/math'
import type { Race } from '../game/race'
import { leadsForward } from '../game/strategy'
import { ribbonAngle, roadTangent } from './dreamFrame'
import type { World } from './world'

const steps = 12
const ribbons = 5 * 2
const points = ribbons * (steps + 1) * 2
const sweep = Array.from({ length: steps + 1 }, (_, i) => {
  const u = i / steps
  return {
    u,
    width: 0.18 + 0.32 * u,
    lane: 0.83 + 1.12 * u + 0.11 * Math.sin(6 * u),
    height: 0.52 + 0.38 * u + 0.32 * Math.sin(Math.PI * u),
  }
})

// Thin ribbons follow the actual road, including the crest of a bridge.
// A nearby car makes a faint wake. Only real fuel transfer lights it up.
export class Airflow {
  private readonly positions = new BufferAttribute(new Float32Array(points * 3), 3).setUsage(DynamicDrawUsage)
  private readonly coordinates = new BufferAttribute(new Float32Array(points * 4), 4).setUsage(DynamicDrawUsage)
  private readonly mesh: Mesh<BufferGeometry, ShaderMaterial>
  private readonly axis = new Vector3()
  private readonly point = new Vector3()
  private readonly bank = new Quaternion()
  constructor(private readonly world: World) {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', this.positions)
    geometry.setAttribute('ribbon', this.coordinates)
    const indices = []
    for (let i = 0; i < ribbons; i++)
      for (let j = 0; j < steps; j++) {
        const a = 2 * (i * (steps + 1) + j)
        indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
      }
    geometry.setIndex(indices)
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        transparent: true,
        premultipliedAlpha: true,
        depthWrite: false,
        side: DoubleSide,
        forceSinglePass: true,
        uniforms: { uTime: world.uniforms.uWeatherTime, uReduced: world.uniforms.uReduced },
        vertexShader: `attribute vec4 ribbon;
        varying vec4 vRibbon;
        void main() {
          vRibbon=ribbon;
          gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
        }`,
        fragmentShader: `varying vec4 vRibbon;
        uniform float uTime;
        uniform float uReduced;
        void main(){
          float s=vRibbon.x;
          float pulse=.79+.21*cos(s*8.-uTime*6.7);
          float fade=smoothstep(0.,.14,s)*(1.-smoothstep(.2,1.,s));
          float charge=vRibbon.w*(1.-uReduced);
          float edge=abs(vRibbon.y+.11*charge*sin(12.*s-uTime*8.));
          float strand=exp(-edge*edge*4.)*.44+exp(-edge*edge*66.)*.62;
          strand+=.29*exp(-pow(abs(edge-.52)*10.,2.));
          // Paired pressure ridges travel towards the receiver only
          // while nitro is transferring. Keep the passive wake dim.
          float t=fract(s*2.37-uTime*1.81+edge*.17)-.59;
          float crest=exp(-115.*t*t)+.47*exp(-830.*(t+.15)*(t+.15));
          vec3 light=vec3(.46,1.08,1.18)*(strand*pulse);
          light+=vec3(.76,1.2,1.46)*(charge*crest*exp(-edge*edge*16.));
          gl_FragColor=vec4(light*fade*vRibbon.z,0.);
        }`,
      })
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 6
    world.fx.add(this.mesh)
  }
  update(race: Race | null) {
    let n = 0
    if (race && !race.wrongWay && !race.player.rescueRemaining) {
      const { player, track } = race
      const frame = this.world.uniforms.uDreamRoad.value
      for (const r of race.rivals) {
        if (r.track !== track) continue
        const gap = r.s - player.s
        if (gap <= 4 || gap > 55 || r.online?.dnf || !leadsForward(r)) continue
        const charge = r.id === race.draftTarget ? race.draft : 0
        const strength = (0.22 + 0.64 * charge) * smooth(20, 34, r.speed) * smooth(4, 9, gap) * smooth(55, 33, gap)
        const length = Math.min(21, gap - 3.6)
        let m = n + 2 * (steps + 1)
        for (const { u, lane, width, height } of sweep) {
          const s = r.s - 2.32 - u * length
          const p = track.at(s)
          const angle = ribbonAngle(track, frame, s)
          if (angle) this.bank.setFromAxisAngle(roadTangent(this.axis, p), -angle)
          for (const side of [-1, 1]) {
            for (const edge of [-1, 1]) {
              const shift = edge * width
              const offset = clamp(r.offset + side * (lane + shift), 0.04 - track.half, track.half - 0.04)
              const index = side === -1 ? n++ : m++
              const q = this.point.set(offset * p.rx, height + shift * 0.67, offset * p.rz)
              if (angle) q.applyQuaternion(this.bank)
              this.positions.setXYZ(index, p.x + q.x, p.y + q.y, p.z + q.z)
              this.coordinates.setXYZW(index, u, edge, strength, charge)
            }
          }
        }
        n = m
      }
    }
    this.mesh.visible = n > 0
    if (!n) return
    this.mesh.geometry.setDrawRange(0, (n / 2 / (steps + 1)) * steps * 6)
    this.positions.needsUpdate = this.coordinates.needsUpdate = true
  }
  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
