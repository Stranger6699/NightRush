import {
  DepthTexture,
  DoubleSide,
  LessEqualCompare,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  RedFormat,
  Scene,
  ShaderMaterial,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import visibility from './visibility.glsl?raw'

// Stationary car, orbiting camera. Capture one set of depth maps on a car
// change. All six cameras, reflections and close-ups share the same sky.
const columns = 6
const count = columns ** 2
const radius = 2.85
const size = 512

export const screenVertex = `
  varying vec2 vScreen;
  void main() {
    vScreen=position.xy;
    gl_Position=vec4(position.xy,0.,1.);
  }
`

export class StudioLighting {
  private readonly cameras: OrthographicCamera[] = []
  private readonly atlas: WebGLRenderTarget
  private readonly ground = new WebGLRenderTarget(512, 512, {
    format: RedFormat,
    minFilter: LinearMipmapLinearFilter,
    generateMipmaps: true,
    depthBuffer: false,
  })
  private readonly depth = new ShaderMaterial({
    vertexShader: `attribute vec4 surface;
      void main() {
        // Hide the race driver and the transparent portions of the decal cards.
        gl_Position = surface.w==10. || surface.w==24. || surface.w==25. ? vec4(2.,2.,2.,1.)
          : projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: 'void main(){ gl_FragColor=vec4(1.); }',
    colorWrite: false,
    side: DoubleSide,
  })
  private readonly contact: Mesh<PlaneGeometry, ShaderMaterial>
  readonly uniforms
  readonly shader =
    `#define SAMPLES ${count}
    #define TILES ${columns}.
    #define EXTENT ${radius}
    ` + visibility
  readonly floorTexture = this.ground.texture

  constructor(renderer: WebGLRenderer) {
    const w = Math.min(size, Math.floor(renderer.capabilities.maxTextureSize / columns)) * columns
    const texture = new DepthTexture(w, w)
    texture.compareFunction = LessEqualCompare
    texture.magFilter = texture.minFilter = LinearFilter
    this.atlas = new WebGLRenderTarget(w, w, { format: RedFormat, depthTexture: texture })
    const frames: Matrix4[] = []
    // Fibonacci directions cover the entire sphere. Lower samples supply
    // bounced floor light around the rocker panels and inside the wheel wells.
    for (let i = 0; i < count; i++) {
      const y = 1 - (1.74 * (i + 0.5)) / count,
        phi = i * Math.PI * (3 - Math.sqrt(5))
      const r = Math.sqrt(1 - y * y)
      const view = new OrthographicCamera(-radius, radius, radius, -radius, 0, 2 * radius)
      view.position.set(radius * r * Math.cos(phi), 0.72 + radius * y, radius * r * Math.sin(phi))
      view.lookAt(0, 0.72, 0)
      view.updateMatrixWorld()
      frames.push(new Matrix4().multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse))
      this.cameras.push(view)
    }
    this.uniforms = { uDepthAtlas: { value: texture }, uFrames: { value: frames } }
    this.contact = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: screenVertex,
        depthTest: false,
        depthWrite: false,
        fragmentShader:
          this.shader +
          `
        varying vec2 vScreen;
        void main(){
          float lit = visibility(vec3(4.*vScreen.x,0.,4.*vScreen.y),vec3(0.,1.,0.));
          gl_FragColor=vec4(lit);
        }`,
      })
    )
    this.contact.frustumCulled = false
  }

  bake(renderer: WebGLRenderer, car: Scene) {
    const previous = renderer.getRenderTarget()
    const tile = this.atlas.width / columns
    car.overrideMaterial = this.depth
    try {
      renderer.setRenderTarget(this.atlas)
      renderer.clear()
      for (let i = 0; i < count; i++) {
        this.atlas.viewport.set((i % columns) * tile, Math.floor(i / columns) * tile, tile, tile)
        renderer.setRenderTarget(this.atlas)
        renderer.render(car, this.cameras[i])
      }
      renderer.setRenderTarget(this.ground)
      renderer.render(this.contact, this.cameras[0])
    } finally {
      car.overrideMaterial = null
      renderer.setRenderTarget(previous)
    }
  }

  dispose() {
    this.atlas.dispose()
    this.ground.dispose()
    this.depth.dispose()
    this.contact.geometry.dispose()
    this.contact.material.dispose()
  }
}
