import {
  BufferGeometry,
  Color,
  DepthTexture,
  DoubleSide,
  Float32BufferAttribute,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  type Matrix4,
  Mesh,
  NearestFilter,
  type Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  Points,
  RGFormat,
  type Scene,
  ShaderMaterial,
  Uniform,
  UnsignedByteType,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
  WebGLRenderTarget,
  type Texture,
  type RenderTargetOptions,
} from 'three'
import { isAndroidApp } from '../android'
import type { FrameLimit } from '../game/profile'
import { clamp, randomSource } from '../game/math'
import { autoBudget, renderBudget, renderSize, type RenderGrade } from './renderBudget'
import type { World } from './world'
import type { City } from './architecture'
import type { Road } from './road'
import { seaLevel } from './harbour'
import { cabinPrograms } from './cockpit'
import { compileMesh } from './mesh'
import { burstGeometry, type riftBurst } from './riftBurst'
import burstVertex from './shaders/riftBurst.vert?raw'
import burstFragment from './shaders/riftBurst.frag?raw'
import windscreen from './shaders/windscreen.glsl?raw'
import final from './shaders/final.frag?raw'
import contact from './shaders/contact.frag?raw'
import wetLights from './shaders/wetLights.frag?raw'
import dropsVertex from './shaders/drops.vert?raw'
import dropsFragment from './shaders/drops.frag?raw'
import streakVertex from './shaders/streaks.vert?raw'
import streakFragment from './shaders/streaks.frag?raw'

const screenVert = `varying vec2 vUv;
  void main(){vUv=.5*position.xy+.5;gl_Position=vec4(position,1.);}`
const filterFrag = `varying vec2 vUv;
  uniform vec2 uPixel;
  uniform sampler2D uSource;
  uniform float uThreshold;
  uniform float uDay;
  vec3 extract(vec2 offset) {
    vec3 rgb=texture2D(uSource,vUv+offset*uPixel).rgb;
    float peak=max(rgb.r,max(rgb.g,rgb.b));
    // Expose the whole cloud field in daylight. Only the sun, lamps and
    // specular highlights should spill into the adjacent darker silhouettes.
    float gate=smoothstep(.65+.21*uDay,1.25+.28*uDay,peak);
    return rgb*mix(1.,gate*(.76-.19*uDay),uThreshold);
  }
  void main() {
    vec3 col=extract(vec2(0.))*.2;
    col+=(extract(vec2(.8,.8))+extract(vec2(.8,-.8))+extract(vec2(-.8,.8))+extract(vec2(-.8,-.8)))*.2;
    gl_FragColor=vec4(col,1.);
  }`

export type { RenderGrade } from './renderBudget'
export type Effects = {
  speed: number
  travel: number
  boost: number
  boostTint?: Color
  ignition: number
  focus?: Vector3
  burst?: ReturnType<typeof riftBurst>
  hit: number
  blur: number
  bloom: number
  fade: number
}

export class Pipeline {
  readonly renderer: WebGLRenderer
  private screen: WebGLRenderTarget
  private bloom: WebGLRenderTarget[]
  private mirror: WebGLRenderTarget
  private readonly ambient = new WebGLRenderTarget(1, 1, {
    format: RGFormat,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    depthBuffer: false,
  })
  private readonly sea = new WebGLRenderTarget(1, 1)
  private readonly seaOrigin = new Vector3()
  private readonly seaNormal = new Vector3()
  private readonly reflectedRay = new Vector3()
  private readonly virtual = new PerspectiveCamera()
  private readonly ortho = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly wetLights = new ShaderMaterial({
    vertexShader: screenVert,
    fragmentShader: wetLights,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uSource: new Uniform<Texture | null>(null),
      uSpread: new Uniform(0),
    },
  })
  private readonly filter = new ShaderMaterial({
    vertexShader: screenVert,
    fragmentShader: filterFrag,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uPixel: new Uniform(new Vector2()),
      uSource: new Uniform<Texture | null>(null),
      uThreshold: new Uniform(1),
      uDay: new Uniform(0),
    },
  })
  private readonly finish = new ShaderMaterial({
    vertexShader: screenVert,
    fragmentShader: final,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uScreen: new Uniform<Texture | null>(null),
      uDepth: new Uniform<DepthTexture | null>(null),
      uClip: new Uniform(new Vector2()),
      uAmbient: new Uniform<Texture | null>(null),
      uDay: new Uniform(0),
      uTrack: new Uniform(-1),
      uHalo: new Uniform<Texture | null>(null),
      uGlow: new Uniform<Texture | null>(null),
      uSoft: new Uniform<Texture | null>(null),
      uPixel: new Uniform(new Vector2()),
      uTime: new Uniform(0),
      uBoost: new Uniform(0),
      uBoostTint: new Uniform(new Color()),
      uIgnition: new Uniform(0),
      uFocus: new Uniform(new Vector2(0.5, 0.5)),
      uHit: new Uniform(0),
      uSpeed: new Uniform(0),
      uBlur: new Uniform(0),
      uBloom: new Uniform(1),
      uAA: new Uniform(1),
      uExposure: new Uniform(1),
      uRiftGlow: new Uniform(0),
      uMist: new Uniform(0),
      uFade: new Uniform(0),
      uCockpit: new Uniform(0),
    },
  })
  private readonly contacts = new ShaderMaterial({
    vertexShader: screenVert,
    fragmentShader: contact,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uDepth: this.finish.uniforms.uDepth,
      uClip: this.finish.uniforms.uClip,
      uPixel: this.finish.uniforms.uPixel,
      uFrustum: new Uniform(new Vector4()),
    },
  })
  private readonly tri = new Mesh(new BufferGeometry(), this.filter)
  private readonly studioPrograms: ShaderMaterial[] = []
  private readonly cabin = cabinPrograms()
  private compilingCabin?: Promise<void>
  cabinReady = false
  private readonly splinters = new Mesh(
    burstGeometry(),
    new ShaderMaterial({
      vertexShader: burstVertex,
      fragmentShader: burstFragment,
      uniforms: {
        uScreen: this.finish.uniforms.uScreen,
        uPixel: this.finish.uniforms.uPixel,
        uFocus: this.finish.uniforms.uFocus,
        uBurst: new Uniform(new Vector4()),
      },
      transparent: true,
      premultipliedAlpha: true,
      depthTest: false,
      depthWrite: false,
      side: DoubleSide,
      forceSinglePass: true,
    })
  )
  private readonly drops = new Points(
    new BufferGeometry(),
    new ShaderMaterial({
      vertexShader: windscreen + dropsVertex,
      fragmentShader: dropsFragment,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uPixel: this.finish.uniforms.uPixel,
        uScreen: this.finish.uniforms.uScreen,
        uCockpit: this.finish.uniforms.uCockpit,
        uSpeed: this.finish.uniforms.uSpeed,
        uTravel: new Uniform(0),
        uRainAxis: new Uniform(new Vector2()),
        uWipe: new Uniform([0, 0, 0]),
        uGlassToClip: new Uniform<Matrix4 | null>(null),
        uPane: new Uniform<Texture | null>(null),
        uGlass: new Uniform(new Vector4()),
        uSpindles: new Uniform([new Vector4(), new Vector4()]),
        uStrength: new Uniform(0),
      },
    })
  )
  private readonly streaks = new Mesh(
    new InstancedBufferGeometry(),
    new ShaderMaterial({
      vertexShader: streakVertex,
      fragmentShader: streakFragment,
      uniforms: { ...this.finish.uniforms, uTravel: new Uniform(0) },
      transparent: true,
      premultipliedAlpha: true,
      depthTest: false,
      depthWrite: false,
      side: DoubleSide,
      forceSinglePass: true,
    })
  )
  private grade: RenderGrade = 'auto'
  private scale = 1
  private mirrorQuality = 1
  private width = 0
  private height = 0
  private frames = 0
  private interval = 0
  private meterLimit: FrameLimit = 60
  private sizeClass = ''
  private readonly android = isAndroidApp()
  private readonly maxSide: number
  private maxMsaa = 2
  private autoMsaa = !this.android
  detail: RenderGrade = 'auto'
  widthPx = 0
  heightPx = 0
  calls = 0
  tris = 0
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({
      canvas,
      powerPreference: 'high-performance',
      antialias: false,
      alpha: false,
      stencil: false,
    })
    const gl = this.renderer.getContext() as WebGL2RenderingContext
    this.maxSide = Math.min(this.renderer.capabilities.maxTextureSize, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE))
    const hdr = !!gl.getExtension('EXT_color_buffer_float')
    const sampleCounts = hdr ? gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) : null
    this.maxMsaa = Math.min(4, Math.max(0, ...(sampleCounts ?? [])))
    const opts: RenderTargetOptions = { depthBuffer: true, type: hdr ? HalfFloatType : UnsignedByteType }
    this.screen = new WebGLRenderTarget(4, 4, opts)
    this.mirror = new WebGLRenderTarget(4, 4, opts)
    this.bloom = Array.from({ length: 5 }, () => new WebGLRenderTarget(4, 4, { ...opts, depthBuffer: false }))
    this.tri.geometry.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
    this.tri.frustumCulled = false
    const rng = randomSource(53128)
    const seeds = new Float32Array(420 * 3)
    for (let i = 0; i < seeds.length; i += 3) {
      seeds[i] = rng() * 2 - 1
      seeds[i + 1] = rng()
      seeds[i + 2] = rng()
    }
    this.drops.geometry.setAttribute('position', new Float32BufferAttribute(seeds, 3))
    this.drops.frustumCulled = false
    this.drops.renderOrder = 2
    const lanes = new Float32Array(144 * 4)
    for (let i = 0; i < lanes.length; i++) lanes[i] = i % 4 ? rng() : rng() * 2 - 1
    const lines = this.streaks.geometry
    lines.setIndex([0, 1, 2, 2, 1, 3])
    lines.setAttribute('position', new Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3))
    lines.setAttribute('aSeed', new InstancedBufferAttribute(lanes, 4))
    this.streaks.frustumCulled = false
    this.splinters.frustumCulled = false
    this.splinters.renderOrder = 1
    this.tri.add(this.streaks, this.splinters, this.drops)
    this.renderer.info.autoReset = false
    this.renderer.setPixelRatio(1)
  }

  resize(width: number, height: number, quality: RenderGrade) {
    if (quality !== this.grade) {
      // A small viewport can keep the same texture size across grades.
      if (this.hasSeaReflection && quality !== 'high' && quality !== 'ultra') this.releaseSea()
      this.grade = quality
      this.scale = 1
      this.autoMsaa = !this.android
      this.resetMeter()
    }
    this.width = Math.max(1, width)
    this.height = Math.max(1, height)
    const { detail, pixels, samples } = renderBudget(quality, this.android, this.maxMsaa, this.autoMsaa)
    const { w, h } = renderSize(this.width, this.height, devicePixelRatio, pixels, this.maxSide, this.scale)
    // A depth resolve is only needed by contact shading. Release the
    // attachment with MSAA if the adaptive meter has to scale down.
    const contacts =
      !this.android && (detail === 'high' || detail === 'ultra' || (detail === 'auto' && this.autoMsaa))
    const sizeClass = w + 'x' + h + quality + samples + Number(contacts)
    if (this.sizeClass === sizeClass) return
    this.sizeClass = sizeClass
    this.detail = detail
    this.widthPx = w
    this.heightPx = h
    this.renderer.setSize(w, h, false)
    if (this.screen.samples !== samples || !!this.screen.depthTexture !== contacts) {
      this.screen.dispose()
      this.screen.samples = samples
      this.screen.depthTexture = contacts ? new DepthTexture(w, h) : null
    }
    this.screen.setSize(w, h)
    this.ambient.setSize(contacts ? w / 2 : 1, contacts ? h / 2 : 1)
    this.mirrorQuality = { low: 0, auto: this.scale < 0.76 ? 0.3 : 0.45, medium: 0.38, high: 0.52, ultra: 0.73 }[
      detail
    ]
    this.mirror.setSize(
      Math.max(16, Math.round(w * this.mirrorQuality)),
      Math.max(16, Math.round(h * this.mirrorQuality))
    )
    const waterScale = quality === 'ultra' ? 0.37 : 0.28
    this.sea.setSize(Math.max(16, Math.round(w * waterScale)), Math.max(16, Math.round(h * waterScale)))
    this.bloom.forEach((rt, i) => rt.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))))
    this.finish.uniforms.uPixel.value.set(1 / w, 1 / h)
    this.finish.uniforms.uAA.value = detail === 'low' || samples > 0 ? 0 : 1
  }

  resetMeter() {
    this.frames = 0
    this.interval = 0
  }

  meter(dt: number, limit: FrameLimit) {
    if (this.grade !== 'auto' || dt > 0.15) return
    if (this.meterLimit !== limit) {
      this.meterLimit = limit
      this.resetMeter()
    }
    this.frames++
    this.interval += dt
    if (this.interval < (this.autoMsaa ? 1.65 : 2.7)) return
    const { scale, msaa } = autoBudget(this.frames / this.interval, limit, this.scale, this.autoMsaa)
    if (scale !== this.scale || msaa !== this.autoMsaa) {
      this.scale = scale
      this.autoMsaa = msaa
      this.resize(this.width, this.height, this.grade)
    }
    this.resetMeter()
  }

  private reflect(
    world: World,
    road: Road,
    camera: PerspectiveCamera,
    anchor: Vector3,
    normal: Vector3,
    sea = false
  ) {
    const mirror = this.virtual
    const eye = camera.position
    mirror.position.copy(eye).addScaledVector(normal, 2 * (anchor.dot(normal) - eye.dot(normal)))
    mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion).reflect(normal)
    const dir = camera.getWorldDirection(this.reflectedRay).reflect(normal)
    mirror.lookAt(dir.add(mirror.position))
    mirror.projectionMatrix.copy(camera.projectionMatrix)
    mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
    mirror.updateMatrixWorld()
    const target = sea ? this.sea : this.mirror
    const matrix = sea ? world.water.uSeaVP : road.matrix
    matrix.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
    if (sea) world.water.uSea.value = target.texture
    else road.mirror.value = target.texture
    const fleet = world.fleet.visible
    const effects = world.fx.visible
    const surface = world.road.visible
    world.uniforms.uReflection.value = sea ? 2 : 1
    world.uniforms.uPlane.value.set(normal.x, normal.y, normal.z, anchor.dot(normal))
    world.road.visible = false
    world.fx.visible = false
    if (sea) world.fleet.visible = false
    try {
      this.renderer.setRenderTarget(target)
      world.render(this.renderer, mirror)
    } finally {
      world.uniforms.uReflection.value = 0
      world.road.visible = surface
      world.fx.visible = effects
      world.fleet.visible = fleet
    }
  }

  // Reuse two levels of the glow pyramid. Only the wet street reads them,
  // before present() replaces both with the current screen's highlights.
  private wetReflection() {
    this.streaks.visible = this.drops.visible = this.splinters.visible = false
    this.tri.material = this.wetLights
    const { uSource, uSpread } = this.wetLights.uniforms
    uSource.value = this.mirror.texture
    uSpread.value = 0
    this.renderer.setRenderTarget(this.bloom[1])
    this.renderer.render(this.tri, this.ortho)
    uSource.value = this.bloom[1].texture
    uSpread.value = 0.013
    this.renderer.setRenderTarget(this.bloom[2])
    this.renderer.render(this.tri, this.ortho)
    return this.bloom[2].texture
  }

  // Three defers attribute and uniform discovery to first use. Query the
  // linked programs together, before a draw would have to wait for earlier
  // work in the GPU queue. Don't touch a concurrent load's pending programs.
  private async finishCompile(start: number, jobs: Promise<unknown>[]) {
    const programs = this.renderer.info.programs?.slice(start)
    await Promise.all(jobs)
    for (const p of programs ?? []) if (p.program) p.getUniforms()
  }

  // Compile the two fullscreen passes alongside the city. Use the same
  // destinations as present(), without compiling the hidden race effects.
  prepareStudio(world: World, camera: PerspectiveCamera) {
    const r = this.renderer
    const start = r.info.programs?.length ?? 0
    const previous = r.getRenderTarget()
    try {
      r.setRenderTarget(this.screen)
      const scene = r.compileAsync(world.scene, camera)
      // Keep the body, glass and studio floor programs between scenes.
      // Dropping the last car on a retry would otherwise force a new link.
      // Retain only shader inputs, never a car's uniforms or textures.
      const surfaces = new Set<ShaderMaterial>()
      for (const group of [world.fleet, world.road])
        group.traverse(node => {
          if (node instanceof Mesh && node.material instanceof ShaderMaterial) surfaces.add(node.material)
        })
      for (const { vertexShader, fragmentShader, defines, side, transparent, forceSinglePass } of surfaces)
        this.studioPrograms.push(
          new ShaderMaterial({ vertexShader, fragmentShader, defines, side, transparent, forceSinglePass })
        )
      r.compile(compileMesh(this.studioPrograms), camera)
      const bloom = r.compileAsync(new Mesh(this.tri.geometry, this.filter), this.ortho)
      r.setRenderTarget(null)
      const finish = r.compileAsync(new Mesh(this.tri.geometry, this.finish), this.ortho)
      return this.finishCompile(start, [scene, bloom, finish])
    } finally {
      r.setRenderTarget(previous)
    }
  }

  prepareSurfaces(camera: PerspectiveCamera, ...surfaces: Object3D[]) {
    const r = this.renderer
    const start = r.info.programs?.length ?? 0
    const previous = r.getRenderTarget()
    try {
      r.setRenderTarget(this.screen)
      return this.finishCompile(
        start,
        surfaces.map(object => r.compileAsync(object, camera))
      )
    } finally {
      r.setRenderTarget(previous)
    }
  }

  // Start linking while the exterior is visible. An immediate request
  // for the cabin can keep displaying the last frame and the loading UI.
  prepareCabin(camera: PerspectiveCamera) {
    return (this.compilingCabin ??= this.prepareSurfaces(camera, compileMesh(this.cabin)).then(() => {
      this.cabinReady = true
    }))
  }

  // The hidden strips, jets and lamp trails would otherwise compile on
  // the first hard acceleration. Match the destination of each pass and
  // restore it before yielding to the rest of the track loader.
  prepareTrack(city: City, camera: PerspectiveCamera, rift = false) {
    const { world } = city
    const r = this.renderer
    const start = r.info.programs?.length ?? 0
    const previous = r.getRenderTarget()
    try {
      r.setRenderTarget(this.screen)
      const programs = [
        city.prepare(r, camera),
        r.compileAsync(world.road, camera),
        r.compileAsync(world.fx, camera),
      ]
      if (this.screen.depthTexture)
        programs.push(r.compileAsync(new Mesh(this.tri.geometry, this.contacts), this.ortho))
      const rain = rift || world.theme === 0
      if (rain && this.mirrorQuality > 0)
        programs.push(r.compileAsync(new Mesh(this.tri.geometry, this.wetLights), this.ortho))
      r.setRenderTarget(null)
      programs.push(r.compileAsync(this.streaks, this.ortho))
      // A dry starting grid can lead directly into the rain. The droplet
      // distortion program must already exist before the crossing frame.
      if (rain) programs.push(r.compileAsync(this.drops, this.ortho))
      if (rift) programs.push(r.compileAsync(this.splinters, this.ortho))
      return Promise.all([this.finishCompile(start, programs), this.prepareCabin(camera)])
    } finally {
      r.setRenderTarget(previous)
    }
  }

  draw(world: World, road: Road, camera: PerspectiveCamera, anchor: Vector3, normal: Vector3, fx: Effects) {
    const r = this.renderer
    // The water follows the horizon, independently of the asphalt. Use the
    // very same transformed sea plane that the harbour and its foam sit on.
    const bay = world.theme === 1 && this.hasSeaReflection
    if (bay) {
      this.seaNormal.copy(world.uniforms.uGravity.value).negate()
      this.seaOrigin.copy(world.uniforms.uCityShift.value).addScaledVector(this.seaNormal, seaLevel)
      this.reflect(world, road, camera, this.seaOrigin, this.seaNormal, true)
    } else world.water.uSea.value = null
    world.water.uSeaActive.value = Number(bay)
    world.uniforms.uPlane.value.set(normal.x, normal.y, normal.z, anchor.dot(normal))
    // Dry bitumen has no coherent mirror image. Retain the full planar
    // pass for rain, polished dream decks, ice and the studio floor.
    const mirror = this.mirrorQuality > 0 && road.planarReflection
    road.reflected.value = Number(mirror)
    if (mirror) this.reflect(world, road, camera, anchor, normal)
    else road.mirror.value = null
    road.wetLights.value =
      mirror && world.theme === 0 && !world.uniforms.uStudio.value ? this.wetReflection() : null
    // Keep depth testing in every view. Only contact shading samples the
    // resolved depth image, so the studio needs just the MSAA colour copy.
    this.screen.resolveDepthBuffer = !!this.screen.depthTexture && !world.uniforms.uStudio.value
    r.setRenderTarget(this.screen)
    world.render(r, camera)
    road.wetLights.value = null
    world.water.uSeaActive.value = 0
    this.present(world, fx, world.lens.exposure, camera)
  }

  // Static studio lighting is already on the car. Skip the city, road,
  // reflections, mirrors and weather passes in the room.
  drawStage(world: World, stage: Scene, camera: PerspectiveCamera, bloom: boolean) {
    this.screen.resolveDepthBuffer = false
    this.renderer.setRenderTarget(this.screen)
    this.renderer.render(stage, camera)
    this.present(
      world,
      { speed: 0, travel: 0, boost: 0, ignition: 0, hit: 0, blur: 0, bloom: Number(bloom), fade: 0 },
      1.2
    )
  }

  private present(world: World, fx: Effects, exposure: number, camera?: PerspectiveCamera) {
    const r = this.renderer
    this.calls = r.info.render.calls
    this.tris = r.info.render.triangles
    const uni = this.finish.uniforms
    this.streaks.visible = this.drops.visible = this.splinters.visible = false
    uni.uDepth.value = this.screen.depthTexture
    uni.uAmbient.value = null
    if (camera && this.screen.depthTexture && !world.uniforms.uStudio.value) {
      const m = camera.projectionMatrix.elements
      uni.uClip.value.set(camera.near, 1 - camera.near / camera.far)
      this.contacts.uniforms.uFrustum.value.set(1 / m[0], 1 / m[5], m[8], m[9])
      this.tri.material = this.contacts
      r.setRenderTarget(this.ambient)
      r.render(this.tri, this.ortho)
      uni.uAmbient.value = this.ambient.texture
    } else uni.uClip.value.set(0, 0)
    uni.uTrack.value = world.uniforms.uStudio.value ? -1 : world.theme
    uni.uDay.value = this.filter.uniforms.uDay.value =
      world.theme === 1 || world.theme === 3 ? 1 - world.uniforms.uTunnel.value : 0
    if (fx.bloom > 0.001) {
      this.tri.material = this.filter
      for (let i = 0; i < this.bloom.length; i++) {
        const from = i === 0 ? this.screen : this.bloom[i - 1]
        this.filter.uniforms.uSource.value = from.texture
        this.filter.uniforms.uThreshold.value = i === 0 ? 1 : 0
        const radius = i === 0 ? 1 : 1.38
        this.filter.uniforms.uPixel.value.set(radius / from.width, radius / from.height)
        r.setRenderTarget(this.bloom[i])
        r.render(this.tri, this.ortho)
      }
    }
    this.tri.material = this.finish
    uni.uScreen.value = this.screen.texture
    uni.uHalo.value = this.bloom[1].texture
    uni.uGlow.value = this.bloom[3].texture
    uni.uSoft.value = this.bloom[4].texture
    uni.uTime.value = world.uniforms.uTime.value
    uni.uBoost.value = fx.boost
    if (fx.boostTint) uni.uBoostTint.value = fx.boostTint
    uni.uIgnition.value = fx.ignition
    const focus = fx.focus
    uni.uFocus.value.set(
      focus ? clamp(0.5 + focus.x * 0.5, 0.31, 0.69) : 0.5,
      focus ? clamp(0.5 + focus.y * 0.5, 0.36, 0.72) : 0.5
    )
    uni.uHit.value = fx.hit
    uni.uSpeed.value = fx.speed
    uni.uBlur.value = fx.blur
    uni.uBloom.value = fx.bloom
    uni.uExposure.value = exposure
    uni.uRiftGlow.value = world.lens.riftGlow
    uni.uMist.value = world.lens.mist
    uni.uFade.value = fx.fade
    uni.uCockpit.value = Number(world.lens.cockpit)
    // Follow the air over the car even when driving against the course.
    // Rain has its own clock so drops still move on a stationary lens.
    this.streaks.visible = !!focus && (fx.boost > 0.01 || fx.speed > 0.37) && fx.fade < 0.01
    this.streaks.geometry.instanceCount = this.detail === 'low' ? 60 : 144
    this.streaks.material.uniforms.uTravel.value = fx.travel
    if (fx.burst && fx.burst.strength > 0.001) {
      const { phase, strength, seed } = fx.burst
      this.splinters.material.uniforms.uBurst.value.set(phase, strength, seed, Number(this.detail === 'low'))
      this.splinters.visible = true
    }
    this.drops.material.uniforms.uTravel.value = world.lens.travel
    // The transparent point sprites render after the final opaque triangle.
    // They refract the same HDR target without an extra full-screen pass.
    this.drops.visible = world.lens.drops > 0.001
    if (this.drops.visible) {
      this.drops.geometry.setDrawRange(0, this.detail === 'low' || world.uniforms.uReduced.value ? 170 : 420)
      this.drops.material.uniforms.uRainAxis.value = world.lens.rainAxis
      this.drops.material.uniforms.uWipe.value = world.lens.wipers
      this.drops.material.uniforms.uGlassToClip.value = world.lens.glassToClip
      this.drops.material.uniforms.uPane.value = world.lens.pane
      this.drops.material.uniforms.uGlass.value = world.lens.glass
      this.drops.material.uniforms.uSpindles.value = world.lens.spindles
      this.drops.material.uniforms.uStrength.value = world.lens.drops * (1 - fx.fade)
    }
    r.setRenderTarget(null)
    r.render(this.tri, this.ortho)
  }

  private get hasSeaReflection() {
    return this.grade === 'high' || this.grade === 'ultra'
  }

  releaseSea() {
    this.sea.dispose()
  }

  dispose() {
    this.releaseSea()
    this.screen.dispose()
    this.ambient.dispose()
    this.contacts.dispose()
    this.wetLights.dispose()
    this.bloom.forEach(t => t.dispose())
    this.mirror.dispose()
    this.tri.geometry.dispose()
    this.drops.geometry.dispose()
    this.drops.material.dispose()
    this.filter.dispose()
    this.finish.dispose()
    for (const material of this.studioPrograms) material.dispose()
    for (const material of this.cabin) material.dispose()
    this.streaks.geometry.dispose()
    this.streaks.material.dispose()
    this.splinters.geometry.dispose()
    this.splinters.material.dispose()
    // The canvas keeps its context. A leftover image flip would invalidate the
    // next renderer's initial 3D texture uploads on that same canvas.
    this.renderer.resetState()
    this.renderer.dispose()
  }
}
