import {
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
} from 'three'
import { dreamRoll, type DreamLayout } from '../game/dream'
import { randomSource } from '../game/math'
import type { PlantLighting } from './refinery'
import type { RouteLighting } from './routeLighting'
import type { World } from './world'
import vertexShader from './shaders/airLight.vert?raw'
import dreamRibbon from './shaders/dreamRibbon.glsl?raw'
import fragmentShader from './shaders/airLight.frag?raw'

// One translucent draw. Each light and each packet of steam has a fixed
// source, with all movement reconstructed from the race clock on the GPU.
export function airLight(world: World, route: RouteLighting, plant?: PlantLighting, layout?: DreamLayout) {
  const positions: number[] = []
  const parameters: number[] = []
  for (const bank of route.lamps) {
    for (const lamp of bank) {
      positions.push(lamp.x, lamp.y - 0.07, lamp.z)
      parameters.push(lamp.sign, lamp.key, 0, 0)
    }
  }
  const rand = randomSource(841)
  for (const vent of plant?.vents ?? []) {
    const rate = 0.073 + rand() * 0.044
    const offset = rand()
    for (let i = 0; i < 9; i++) {
      positions.push(...vent)
      parameters.push(0, offset + i / 9, rate, rand())
    }
  }
  // The steam, sodium lamps and aviation beacons turn with the refinery.
  // They share the street-light draw but never connect to the power grid.
  for (const light of plant?.lamps ?? []) {
    positions.push(...light)
    parameters.push(2, 0, 0, 0)
  }
  for (const light of plant?.beacons ?? []) {
    positions.push(...light)
    parameters.push(3, 0, 0, 0)
  }
  const geo = new InstancedBufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  geo.setIndex([0, 1, 2, 0, 2, 3])
  geo.setAttribute('origin', new InstancedBufferAttribute(new Float32Array(positions), 3))
  geo.setAttribute('params', new InstancedBufferAttribute(new Float32Array(parameters), 4))
  geo.instanceCount = positions.length / 3
  if (layout) {
    // Only the fixtures attached to the road need ribbon coordinates.
    const basis = new InstancedBufferAttribute(new Float32Array(4 * geo.instanceCount), 4)
    const turns = new InstancedBufferAttribute(new Float32Array(4 * geo.instanceCount), 4)
    let i = 0
    for (const bank of route.lamps) {
      for (const { x, z, s } of bank) {
        const p = route.track.node(s)
        const offset = (x - p.x) * p.rx + (z - p.z) * p.rz
        basis.setXYZW(i, p.rx, p.rz, s, offset)
        turns.setXYZW(i, dreamRoll(2, s, layout), dreamRoll(3, s, layout), p.y, Math.sin(p.pitch))
        i++
      }
    }
    geo.setAttribute('aRibbon', basis)
    geo.setAttribute('aTurns', turns)
  }
  const mesh = new Mesh(
    geo,
    new ShaderMaterial({
      uniforms: world.uniforms,
      defines: layout ? { DREAM_RIBBON: 1 } : {},
      vertexShader: layout ? dreamRibbon + '\n' + vertexShader : vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true,
    })
  )
  mesh.frustumCulled = false
  world.fx.add(mesh)
  return mesh
}
