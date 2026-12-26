import {
  AdditiveBlending,
  DoubleSide,
  LinearMipmapLinearFilter,
  Mesh,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  WebGLRenderTarget,
  type Camera,
  type WebGLRenderer,
} from 'three'
import { screenVertex } from './lighting'

// Render a depth-tested image of only the illuminated elements. A solid
// panel must occlude a bulb behind it. White paint and chrome never bloom.
export class LampBloom {
  private readonly light = new WebGLRenderTarget(1, 1, {
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    samples: 2,
  })
  private readonly mask = new ShaderMaterial({
    side: DoubleSide,
    uniforms: { uGlow: { value: null } },
    vertexShader: `
      attribute vec4 surface;
      uniform vec3 uGlow;
      varying vec3 light;
      void main(){
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        float tag=surface.w;
        light=vec3(0.);
        if(tag==6. || tag==7. || tag==8.) {
          float energy=tag==7.?.59:.745;
          light=clamp(surface.rgb*energy,vec3(0.),vec3(1.));
        } else if(tag==28.)light=uGlow*surface.rgb;
      }`,
    fragmentShader: `
      varying vec3 light;
      void main(){gl_FragColor=vec4(light,1.);}`,
  })
  private readonly halo = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uMask: { value: this.light.texture }, uRadius: { value: 0 }, uPower: { value: 1 } },
      vertexShader: screenVertex,
      fragmentShader: `
      uniform sampler2D uMask;
      uniform float uRadius, uPower;
      varying vec2 vScreen;
      vec3 blur(vec2 p,float level){
        vec2 t=exp2(level)*.77/vec2(textureSize(uMask,0));
        return .32*textureLod(uMask,p,level).rgb
              +.17*(textureLod(uMask,p+t,level).rgb+textureLod(uMask,p-t,level).rgb
                   +textureLod(uMask,p+vec2(t.x,-t.y),level).rgb
                   +textureLod(uMask,p-vec2(t.x,-t.y),level).rgb);
      }
      void main(){
        vec2 uv=.5+.5*vScreen;
        vec3 glow=.42*blur(uv,uRadius)+.39*blur(uv,uRadius+1.24)+.32*blur(uv,uRadius+2.48);
        gl_FragColor=vec4(glow*uPower,1.);
      }`,
    })
  )

  constructor() {
    this.halo.frustumCulled = false
  }

  resize(w: number, h: number) {
    const scale = Math.min(0.5, 1320 / Math.max(w, h))
    this.light.setSize(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)))
    this.halo.material.uniforms.uRadius.value = Math.max(0, Math.log2((Math.min(w, h) * scale) / 276))
  }

  render(renderer: WebGLRenderer, car: Scene, camera: Camera, paint: ShaderMaterial) {
    const { uLamps, uNight, uGlow } = paint.uniforms
    if (!uLamps.value) return
    this.mask.uniforms.uGlow.value = uGlow.value
    this.halo.material.uniforms.uPower.value = 0.582 + 0.654 * uNight.value
    const target = renderer.getRenderTarget()
    const previous = car.overrideMaterial
    try {
      renderer.setRenderTarget(this.light)
      renderer.clear()
      car.overrideMaterial = this.mask
      renderer.render(car, camera)
    } finally {
      car.overrideMaterial = previous
      renderer.setRenderTarget(target)
    }
    renderer.render(this.halo, camera)
  }

  dispose() {
    this.mask.dispose()
    this.light.dispose()
    this.halo.geometry.dispose()
    this.halo.material.dispose()
  }
}
