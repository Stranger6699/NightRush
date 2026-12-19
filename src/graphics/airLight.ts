import {
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
} from 'three'
import { randomSource } from '../game/math'
import type { V } from './mesh'
import type { RouteLighting } from './routeLighting'
import type { World } from './world'
import vertexShader from './shaders/airLight.vert?raw'
import fragmentShader from './shaders/airLight.frag?raw'

// One translucent draw. Each light and each packet of steam has a fixed
// source, with all movement reconstructed from the race clock on the GPU.
export function airLight(world: World, route: RouteLighting, vents: V[]) {
  const positions: number[] = []
  const parameters: number[] = []
  for (const bank of route.lamps) {
    for (const lamp of bank) {
      positions.push(lamp.x, lamp.y - 0.07, lamp.z)
      parameters.push(lamp.sign, 0, 0, 0)
    }
  }
  const rand = randomSource(841)
  for (const vent of vents) {
    const rate = 0.073 + rand() * 0.044
    const offset = rand()
    for (let i = 0; i < 9; i++) {
      positions.push(...vent)
      parameters.push(0, offset + i / 9, rate, rand())
    }
  }
  const geo = new InstancedBufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  geo.setIndex([0, 1, 2, 0, 2, 3])
  geo.setAttribute('origin', new InstancedBufferAttribute(new Float32Array(positions), 3))
  geo.setAttribute('params', new InstancedBufferAttribute(new Float32Array(parameters), 4))
  geo.instanceCount = positions.length / 3
  const mesh = new Mesh(
    geo,
    new ShaderMaterial({
      uniforms: world.uniforms,
      vertexShader,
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
