import {
  Box3,
  DepthTexture,
  DoubleSide,
  LessEqualCompare,
  LinearFilter,
  Matrix4,
  Mesh,
  OrthographicCamera,
  RedFormat,
  Scene,
  ShaderMaterial,
  Uniform,
  UnsignedShortType,
  Vector2,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import type { Track } from '../game/track'

// World-space key light for each course. Sky discs, reflections, vehicle
// shadows and the static shadow camera must all use this same direction.
export function courseLight(index: number, target = new Vector3()) {
  if (index === 1) return target.set(0.364, 0.119, -1).normalize()
  if (index === 3) return target.set(-0.49, 0.148, -1).normalize()
  if (index === 4) return target.set(-0.18, 0.29, -1).normalize()
  return target.set(0.13, 0.34, -1).normalize()
}

// Fit in light space. At a low sun angle the entire bridge projects to a
// narrow strip, so a square enclosing the city would waste most of the map.
export function sunlightCamera(track: Track, sun: Vector3) {
  const center = new Vector3(track.mapX, 0, track.mapZ)
  const camera = new OrthographicCamera(-1, 1, 1, -1, 1, 3200)
  camera.position.copy(center).addScaledVector(sun, 1600)
  camera.lookAt(center)
  camera.updateMatrixWorld()
  const bounds = new Box3()
  const point = new Vector3()
  for (const p of track.nodes)
    bounds.expandByPoint(point.set(p.x, p.y, p.z).applyMatrix4(camera.matrixWorldInverse))
  camera.left = bounds.min.x - 110
  camera.right = bounds.max.x + 110
  camera.top = bounds.max.y + 65
  camera.bottom = bounds.min.y - 65
  camera.updateProjectionMatrix()
  return camera
}

// Only the structures near the course cast baked shadows. Reusing their
// geometry leaves the live scene, its visibility and its materials untouched.
export class Sunlight {
  readonly uniforms = {
    uSunDepth: new Uniform<DepthTexture | null>(null),
    uSunVP: new Uniform(new Matrix4()),
    uSunTexel: new Uniform(new Vector2()),
  }
  private target?: WebGLRenderTarget

  bake(renderer: WebGLRenderer, track: Track, sun: Vector3, structures: readonly Mesh[], low: boolean) {
    this.clear()
    if (low || (track.index !== 1 && track.index !== 3)) return
    const width = Math.min(renderer.capabilities.maxTextureSize, 4096)
    const height = width / 2
    const depth = new DepthTexture(width, height, UnsignedShortType)
    depth.compareFunction = LessEqualCompare
    depth.magFilter = depth.minFilter = LinearFilter
    const target = new WebGLRenderTarget(width, height, { depthTexture: depth, format: RedFormat })
    this.target = target
    const camera = sunlightCamera(track, sun)
    const scene = new Scene()
    const caster = new ShaderMaterial({
      side: DoubleSide,
      colorWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: 1.3,
      polygonOffsetUnits: 2,
      // Keep turbine blades, crowds and the perforated wire mesh out of
      // the bake. Higher surface codes belong to static port and city structures.
      vertexShader: `attribute vec4 surface;
        void main() {
          bool moving=surface.a>=32. && surface.a<37.;
          gl_Position=(moving || surface.a==21.) ? vec4(2.,2.,2.,1.) : projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: 'void main(){gl_FragColor=vec4(0.);}',
    })
    for (const m of structures) {
      const mesh = new Mesh(m.geometry, caster)
      mesh.matrixAutoUpdate = false
      m.updateWorldMatrix(true, false)
      mesh.matrix.copy(m.matrixWorld)
      scene.add(mesh)
    }
    const previous = renderer.getRenderTarget()
    try {
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      this.uniforms.uSunVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      this.uniforms.uSunDepth.value = depth
      this.uniforms.uSunTexel.value.set(1 / width, 1 / height)
    } finally {
      renderer.setRenderTarget(previous)
      caster.dispose()
    }
  }

  clear() {
    this.target?.dispose()
    this.target = undefined
    this.uniforms.uSunDepth.value = null
    this.uniforms.uSunTexel.value.set(0, 0)
  }
}
