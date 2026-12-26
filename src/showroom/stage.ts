import {
  Color,
  DoubleSide,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector3,
  Vector4,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { cars, glows, stockPaint, type PaintJob } from '../game/catalog'
import { displayGeometry, type Geometry } from './model'
import { profiles } from './models/chassis'
import { asphaltMap } from '../graphics/textures'
import { carDecals, clearDecals, wheelColors } from './livery'
import mesh from './body.vert?raw'
import surfaces from './carFinish.glsl?raw'
import finish from './finish.frag?raw'
import floor from './floor.frag?raw'
import { StudioLighting, screenVertex } from './lighting'
import { LampBloom } from './lamps'
import { Framing, designView, views, type Orbit } from './views'

// Pigments are specified for a neutral photographic studio. The index
// follows the garage palette, without changing its night-time swatches.
export const finishes = [
  '#e2e6e9',
  '#f2fe06',
  '#ff1832',
  '#282c39',
  '#126fd9',
  '#ff780e',
  '#0bc7ac',
  '#ff6ba3',
  '#a74eec',
  '#818390',
]

export class Showroom {
  private readonly renderer: WebGLRenderer
  private readonly lighting: StudioLighting
  private readonly bloom = new LampBloom()
  private readonly noise = asphaltMap()
  private readonly opaque = new Scene()
  private readonly glazing = new Scene()
  private readonly solid: ShaderMaterial
  private readonly clear: ShaderMaterial
  private readonly camera = new PerspectiveCamera()
  private readonly reflection = new WebGLRenderTarget(512, 384, {
    minFilter: LinearMipmapLinearFilter,
    generateMipmaps: true,
  })
  private readonly backdrop: Mesh<PlaneGeometry, ShaderMaterial>
  private model = -1
  private geometry?: Geometry
  private framing!: Framing
  private readonly mirrored = new PerspectiveCamera()

  constructor(readonly canvas: HTMLCanvasElement) {
    const renderer = (this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false }))
    renderer.autoClear = false
    renderer.setClearColor(0, 0)
    this.lighting = new StudioLighting(renderer)
    const uniforms = {
      ...this.lighting.uniforms,
      uModel: { value: 0 },
      uDesign: { value: null },
      uNoise: { value: this.noise },
      uDecals: { value: 1 },
      uNight: { value: 0 },
      uInspect: { value: 0 },
      uLamps: { value: 1 },
      uPaint: { value: new Color() },
      uGlow: { value: new Color() },
      uWheels: { value: new Color() },
    }
    const options = {
      uniforms,
      side: DoubleSide,
      vertexShader: mesh,
      fragmentShader: 'const float PI=3.141592653589793;\n' + surfaces + this.lighting.shader + finish,
    }
    this.solid = new ShaderMaterial(options)
    // The front and rear panes share a buffer. Draw the far (inside)
    // faces first, otherwise the nearest glass writes depth before the
    // tint on the opposite pane has had a chance to reach the framebuffer.
    this.clear = new ShaderMaterial({ ...options, transparent: true, forceSinglePass: false })
    this.backdrop = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        depthWrite: false,
        depthTest: false,
        vertexShader: screenVertex,
        fragmentShader: floor,
        uniforms: {
          uEye: { value: new Vector3() },
          uRay: { value: new Matrix4() },
          uReflection: { value: this.reflection.texture },
          uNoise: uniforms.uNoise,
          uNight: uniforms.uNight,
          uInspect: uniforms.uInspect,
          uLamps: uniforms.uLamps,
          uAxles: { value: new Vector4() },
          uShadow: { value: this.lighting.floorTexture },
          uMirror: { value: 1 },
          uOverhead: { value: 0 },
        },
      })
    )
    this.backdrop.frustumCulled = false
  }

  select(index: number, job: PaintJob = stockPaint(cars[index])) {
    if (this.model !== index) {
      this.model = index
      const u = this.solid.uniforms
      const p = profiles[index]
      this.releaseCar()
      const g = (this.geometry = displayGeometry(index))
      this.framing = new Framing(index, g)
      this.opaque.position.y = this.glazing.position.y = this.framing.rideHeight
      this.opaque.add(new Mesh(g.body, this.solid))
      this.glazing.add(new Mesh(g.glass, this.clear))
      if (g.wheel) {
        for (const z of [p.frontAxle, p.rearAxle]) {
          for (const sign of [-1, 1]) {
            const wheel = new Mesh(z > 0 && g.rearWheel ? g.rearWheel : g.wheel, this.solid)
            wheel.scale.x = sign
            wheel.position.set(sign * p.trackHalf, p.hubHeight, z)
            this.opaque.add(wheel)
          }
        }
      }
      u.uDesign.value = carDecals(index)
      u.uModel.value = index
      this.backdrop.material.uniforms.uAxles.value.set(p.trackHalf, p.tireHalfWidth, p.frontAxle, p.rearAxle)
      this.lighting.bake(this.renderer, this.opaque)
    }
    const u = this.solid.uniforms
    u.uPaint.value.set(finishes[job.paint]).convertLinearToSRGB()
    u.uWheels.value.set(wheelColors[job.wheels]).convertLinearToSRGB()
    u.uGlow.value.set(job.glow ? glows[job.glow].hex : '#185c78').convertLinearToSRGB()
    u.uDecals.value = job.decals
  }

  inspect(mode: number) {
    this.solid.uniforms.uInspect.value = mode
  }

  lights(night: boolean, lamps: boolean) {
    this.solid.uniforms.uNight.value = Number(night)
    this.solid.uniforms.uLamps.value = Number(lamps)
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false)
    this.bloom.resize(w, h)
    const scale = Math.min(0.5, 1024 / w)
    this.reflection.setSize(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)))
  }

  render(view: Orbit) {
    const r = this.renderer,
      camera = this.camera
    const aspect = this.canvas.width / this.canvas.height
    const u = this.backdrop.material.uniforms
    u.uMirror.value = 1 - Math.min(1, Math.max(0, (view.elevation - 20) / 29))
    const frustum = this.framing.frame(view, aspect, camera, this.mirrored)
    if (u.uMirror.value > 0) {
      r.setRenderTarget(this.reflection)
      r.clear()
      r.render(this.opaque, this.mirrored)
      r.render(this.glazing, this.mirrored)
      r.setRenderTarget(null)
    }
    u.uOverhead.value = Math.max(0, (view.elevation - 62) / 28)
    u.uEye.value.copy(camera.position)
    u.uRay.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
    r.clear()
    r.render(this.backdrop, camera)
    r.render(this.opaque, camera)
    r.render(this.glazing, camera)
    if (!this.solid.uniforms.uInspect.value) this.bloom.render(r, this.opaque, camera, this.solid)
    return frustum
  }

  // Exports use their own resolution, even from a narrow split-screen
  // view. Always restore the live lens shift and size after readback.
  photo(view: Orbit, longSide = 2560) {
    const { width: w, height: h } = this.canvas
    const scale = longSide / Math.max(w, h)
    const result = document.createElement('canvas')
    result.width = Math.max(1, Math.round(w * scale))
    result.height = Math.max(1, Math.round(h * scale))
    try {
      this.resize(result.width, result.height)
      this.render(view)
      result.getContext('2d')!.drawImage(this.canvas, 0, 0)
    } finally {
      this.resize(w, h)
      this.render(view)
    }
    return result
  }

  sheet(view: Orbit, width = 1200) {
    const { width: w, height: h } = this.canvas
    const result = document.createElement('canvas')
    result.width = width * 2
    const height = Math.round((width * 2) / 3)
    result.height = height * 3
    const ctx = result.getContext('2d')!
    try {
      const samples = Math.min(2, 2400 / width)
      this.resize(Math.round(width * samples), Math.round(height * samples))
      ctx.imageSmoothingQuality = 'high'
      for (let i = 0; i < views.length; i++) {
        this.render(designView(i))
        ctx.drawImage(this.canvas, (i % 2) * width, Math.floor(i / 2) * height, width, height)
      }
    } finally {
      this.resize(w, h)
      this.render(view)
    }
    return result
  }

  private releaseCar() {
    this.opaque.clear()
    this.glazing.clear()
    this.geometry?.body.dispose()
    this.geometry?.glass.dispose()
    this.geometry?.wheel?.dispose()
    this.geometry?.rearWheel?.dispose()
    this.geometry = undefined
  }

  dispose() {
    this.releaseCar()
    this.lighting.dispose()
    this.bloom.dispose()
    this.reflection.dispose()
    this.backdrop.geometry.dispose()
    this.backdrop.material.dispose()
    this.solid.dispose()
    this.clear.dispose()
    this.noise.dispose()
    clearDecals()
    this.renderer.dispose()
  }
}
