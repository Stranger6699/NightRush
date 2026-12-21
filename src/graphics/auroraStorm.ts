import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  type PerspectiveCamera,
  Points,
  ShaderMaterial,
  Uniform,
  Vector3,
  Vector4,
} from 'three'
import { icePatches } from '../game/auroraDanger'
import { stormStrength, stormWind } from '../game/auroraWeather'
import { randomSource, smooth } from '../game/math'
import type { Race } from '../game/race'
import type { Track } from '../game/track'
import { warningBoards } from './auroraWarnings'
import { SnowPlumes } from './snowPlumes'
import { StormDebris } from './stormDebris'
import type { World } from './world'
import atmosphere from './shaders/atmosphere.glsl?raw'
import beam from './shaders/auroraBeam.glsl?raw'
import snowVertex from './shaders/blizzard.vert?raw'
import snowFragment from './shaders/blizzard.frag?raw'

const count = 12600
function snowField(world: World, wind: Vector4, velocity: Vector3) {
  const rand = randomSource(18374)
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(Float32Array.from({ length: count * 3 }, rand), 3))
  g.setAttribute('seed', new Float32BufferAttribute(Float32Array.from({ length: count }, rand), 1))
  const height = new Uniform(1)
  const flakes = new Points(
    g,
    new ShaderMaterial({
      vertexShader: beam + snowVertex,
      fragmentShader: snowFragment,
      uniforms: { ...world.uniforms, uHeight: height, uWind: new Uniform(wind), uVelocity: new Uniform(velocity) },
      transparent: true,
      depthWrite: false,
    })
  )
  flakes.frustumCulled = false
  flakes.renderOrder = 6
  flakes.onBeforeRender = renderer => {
    height.value = renderer.getRenderTarget()?.height ?? renderer.domElement.height
  }
  return flakes
}

function warningMesh(world: World, track: Track) {
  return warningBoards(track).mesh(
    new ShaderMaterial({
      uniforms: world.uniforms,
      side: DoubleSide,
      vertexShader: `
      attribute vec4 surface;
      varying vec3 vWorld;
      varying vec3 vColor;
      void main(){
        vWorld=position;
        vColor=surface.rgb*mix(.4,1.24,surface.w);
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
      fragmentShader:
        atmosphere +
        `
      varying vec3 vWorld;
      varying vec3 vColor;
      void main(){
        gl_FragColor=vec4(fogged(vColor,vWorld),1.);
      }`,
    })
  )
}

export class AuroraStorm {
  private readonly wind = new Vector4()
  private readonly velocity = new Vector3()
  private readonly flakes
  private readonly powder: SnowPlumes
  private readonly debris: StormDebris
  private readonly signs
  constructor(
    private readonly world: World,
    track: Track
  ) {
    this.flakes = snowField(world, this.wind, this.velocity)
    this.powder = new SnowPlumes(world)
    this.debris = new StormDebris(world, track)
    this.signs = warningMesh(world, track)
    world.fx.add(this.flakes)
    world.scene.add(this.signs)
  }

  update(race: Race, camera: PerspectiveCamera, low: boolean, reduced: boolean) {
    const { player, track } = race
    const { uStorm, uTime, uIcePatch, uMouth } = this.world.uniforms
    const time = reduced ? 0 : uTime.value
    const strength = (uStorm.value = stormStrength(track, player.s, time))
    // No two patches share a visible stretch. Feed the road only the one
    // near the player, including the section visible in the rear mirrors.
    uIcePatch.value.set(0, 0, 0)
    for (const { start, end, side } of icePatches) {
      if (Math.abs(track.delta(player.s, (start + end) * 0.5)) < 289) {
        uIcePatch.value.set(start, end, side)
        break
      }
    }
    this.flakes.visible = !reduced && (strength > 0.001 || uMouth.value.w === 1)
    if (this.flakes.visible) {
      stormWind(time, this.wind)
      const eye = camera.position
      const range = Math.hypot(eye.x - player.x, eye.z - player.z)
      const speed = player.speed * (1 - smooth(16, 39, range))
      this.velocity.set(
        Math.sin(player.heading) * speed,
        Math.sin(player.pitch) * speed,
        -Math.cos(player.heading) * speed
      )
      this.flakes.geometry.setDrawRange(0, low ? 6700 : count)
      if (strength) this.powder.drift(race, this.wind, strength, low)
    }
    this.debris.update(race, this.powder, low, reduced)
    this.powder.finish()
  }

  dispose() {
    this.powder.dispose()
    this.debris.dispose()
    for (const mesh of [this.flakes, this.signs]) {
      mesh.removeFromParent()
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    this.world.uniforms.uStorm.value = 0
    this.world.uniforms.uIcePatch.value.set(0, 0, 0)
  }
}
