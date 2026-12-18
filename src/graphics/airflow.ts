import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Mesh,
  ShaderMaterial,
} from 'three'
import { clamp, smooth } from '../game/math'
import type { Race } from '../game/race'
import { leadsForward } from '../game/strategy'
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
  private readonly coordinates = new BufferAttribute(new Float32Array(points * 3), 3).setUsage(DynamicDrawUsage)
  private readonly mesh: Mesh<BufferGeometry, ShaderMaterial>
  constructor(world: World) {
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
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
        forceSinglePass: true,
        uniforms: { uTime: world.uniforms.uTime, uReduced: world.uniforms.uReduced },
        vertexShader: `attribute vec3 ribbon;
        varying vec3 vRibbon;
        void main() {
          vRibbon=ribbon;
          gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
        }`,
        fragmentShader: `varying vec3 vRibbon;
        uniform float uTime;
        uniform float uReduced;
        void main(){
          float s=vRibbon.x;
          float pulse=.79+.21*cos(s*8.-uTime*6.7*(1.-uReduced));
          float fade=smoothstep(0.,.14,s)*(1.-smoothstep(.2,1.,s));
          float edge=abs(vRibbon.y);
          float strand=exp(-edge*edge*4.)*.44+exp(-edge*edge*66.)*.62;
          strand+=.29*exp(-pow(abs(edge-.52)*10.,2.));
          gl_FragColor=vec4(.46,1.08,1.18,strand*pulse*fade*vRibbon.z);
        }`,
      })
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 6
    world.fx.add(this.mesh)
  }
  update(race: Race | null) {
    let n = 0
    if (race && !race.wrongWay) {
      const { player, track } = race
      for (const r of race.rivals) {
        const gap = r.s - player.s
        if (gap <= 4 || gap > 55 || !leadsForward(r)) continue
        const strength =
          (0.22 + (r.id === race.draftTarget ? 0.64 * race.draft : 0)) *
          smooth(20, 34, r.speed) *
          smooth(4, 9, gap) *
          smooth(55, 33, gap)
        const length = Math.min(21, gap - 3.6)
        let m = n + 2 * (steps + 1)
        for (const { u, lane, width, height } of sweep) {
          const p = track.at(r.s - 2.32 - u * length)
          for (const side of [-1, 1]) {
            for (const edge of [-1, 1]) {
              const shift = edge * width
              const offset = clamp(r.offset + side * (lane + shift), 0.04 - track.half, track.half - 0.04)
              const index = side === -1 ? n++ : m++
              this.positions.setXYZ(index, p.x + offset * p.rx, p.y + height + shift * 0.67, p.z + offset * p.rz)
              this.coordinates.setXYZ(index, u, edge, strength)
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
