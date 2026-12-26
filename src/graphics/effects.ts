import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  LineSegments,
  Mesh,
  Points,
  ShaderMaterial,
  Uniform,
  Vector3,
} from 'three'
import { iceAt } from '../game/auroraDanger'
import { clamp, damp, mod, randomSource, smooth } from '../game/math'
import { glows } from '../game/catalog'
import type { Race } from '../game/race'
import { profiles } from '../showroom/models/chassis'
import { emitters } from './body'
import { Airflow } from './airflow'
import { boostTints, vehicleRange } from './boost'
import { BoostWake } from './boostWake'
import { DriveParticles } from './driveParticles'
import { Exhaust } from './exhaust'
import { LightTrails } from './lightTrails'
import { travelVector } from './vehicleAir'
import type { ribbonCoordinates } from './dreamFrame'
import auroraBeam from './shaders/auroraBeam.glsl?raw'
import dreamRibbon from './shaders/dreamRibbon.glsl?raw'
import type { CarModel, World } from './world'
import { fromHex, hex, type V } from './mesh'
import { portalLight, riftWeather, wetRoad } from './weather'

const rainCount = 5800
const rainVertex = `attribute float atEnd;
  uniform float uTime;
  uniform vec3 uVelocity;
  uniform mat3 uCityFrame;
  uniform vec4 uHeadlights;
  uniform float uRain;
  varying vec3 vRain;
  void main(){
    vec3 area=vec3(53.,17.,53.);
    vec3 motion=vec3(-1.8,-14.-position.y*.252,1.);
    // Rotate each drop around the local road, not around the map origin.
    // This keeps the rain coherent through a bend and in all three mirrors.
    vec3 anchor=vec3(uHeadlights.x,0.,uHeadlights.y);
    vec3 eye=(cameraPosition-anchor)*uCityFrame+anchor;
    vec3 p=mod(position+motion*uTime-eye+area*.5,area)-area*.5;
    float strength=fract(position.x*.617+position.z*.271);
    float k=1.-smoothstep(17.,26.,length(p.xz));
    p=uCityFrame*p+(uCityFrame*motion-uVelocity)*atEnd*(.01+.016*strength);
    // Headlamp backscatter is confined to the cone ahead of the car.
    // Drops next to the lens would otherwise read as long opaque scratches.
    vec2 q=cameraPosition.xz+p.xz-uHeadlights.xy;
    float ahead=dot(q,uHeadlights.zw);
    float crossRoad=abs(dot(q,vec2(-uHeadlights.w,uHeadlights.z)));
    float lit=smoothstep(1.,4.,ahead)*(1.-smoothstep(14.,26.,ahead));
    lit*=1.-smoothstep(1.,2.7+max(0.,ahead)*.12,crossRoad);
    float exposure=mix(.12,.36,strength)*k*mix(.97,.24,atEnd)*uRain;
    exposure*=smoothstep(.74,3.62,length(p));
    vRain=mix(vec3(.674,.793,.914),vec3(1.08,1.19,1.24),lit)*exposure;
    gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+p,1.);
  }`
// A long streak can start outside the car and end behind the glass. Fade
// each fragment by its view depth in metres, including over-shoulder views.
const rainFrag = `varying vec3 vRain;
  uniform float uCockpit;
  void main(){
    float inside=uCockpit*smoothstep(1./2.1,1./1.7,gl_FragCoord.w);
    gl_FragColor=vec4(vRain*(1.-inside),0.);
  }`

const particleVertex = `
  uniform float uHeight;
  uniform vec3 uVelocity;
  uniform float uReduced;
  uniform vec3 uJetTint[6];
  attribute vec4 tint;
  attribute vec4 shape;
  attribute vec3 velocity;
  varying vec4 vTint;
  varying float vShape;
  varying float vAge;
  varying vec3 vStreak;
  varying vec3 vFloor;
  void main() {
    vec4 eye=modelViewMatrix*vec4(position,1.);
    vTint=tint;
    vShape=shape.y;
    vAge=shape.z*(1.-uReduced);
    float size=shape.x;
    vStreak=vec3(1.,0.,1.);
    vFloor=vec3(0.,0.,1.);
    if(shape.y>=2.){
      // Fresh spray catches the outer flame. A little of the hot core
      // stays cool-white even on red cars. Older mist returns to ambient.
      vec3 light=vec3(.19,-.028,-.029)*max(0.,-shape.w);
      if(shape.w>.5){
        vec3 dye=uJetTint[int(shape.w)-1];
        light=.57*dye+vec3(.11,.21,.31)-.49*tint.rgb;
      }
      vTint.rgb+=light*(1.-smoothstep(.0,.56,shape.z));
      vTint.a*=smoothstep(.76,2.15,-eye.z)*(1.-smoothstep(72.,114.,-eye.z));
    }
    if (shape.y>=2. && shape.y<2.5 && eye.z<-.05 && uReduced<.5) {
      // Project the motion relative to the camera through the lens. Each
      // spark or splash forms one continuous streak, even on a slow frame.
      vec3 rel=mat3(viewMatrix)*(velocity-uVelocity);
      vec2 travel=rel.xy-rel.z*eye.xy/eye.z;
      float distance=length(travel);
      if(distance>.1){
        size+=min(9.*size,distance*(shape.y>2.1?.009:.0045));
        vStreak=vec3(travel/distance,size/shape.x);
      }
    }else if(shape.y>2.5){
      // Vapour uses the velocity slot for the normal at the tyre. Project
      // the fan onto the bank even with a tilted or inverted camera.
      vec2 up=(mat3(viewMatrix)*velocity).xy;
      float tilt=length(up);
      bool water=shape.y>=4. && shape.y<5.;
      float squash=water?1.68:shape.y>=5.?.46:.085;
      if(tilt>.001) vStreak=vec3(up.y,-up.x,0.)/tilt;
      vStreak.z=1.+tilt*squash*(1.-.73*shape.z);
      if(water){
        // Let a trailing sheet recede into the vanishing point in chase
        // view. Straight-on sprites would read as isolated horizontal puffs.
        vec3 path=mat3(viewMatrix)*uVelocity;
        vec2 along=path.xy-path.z*eye.xy/min(-.08,eye.z);
        float projected=length(along);
        if(projected>.1){
          along/=projected;
          float alignment=dot(vStreak.xy,along);
          float weight=.64*smoothstep(.1,3.,projected)*smoothstep(.0,.25,abs(alignment));
          vStreak.xy=normalize(mix(vStreak.xy,along*sign(alignment),weight));
        }
        vTint.a*=1.-.38*smoothstep(.17,.76,shape.z);
        // The point has a single depth. Fade its lower edge into the
        // road before the depth test cuts a hard line through the spray.
        float lift=clamp(dot(uBeamPlane.xyz,position)-uBeamPlane.w,.059,.46);
        vFloor=vec3(up*size*.5,lift);
        // Only the spray ahead can scatter the player's own headlamps.
        // Evaluate once per puff, following the same beam as the road.
        vTint.rgb+=vec3(.083,.093,.11)*auroraBeam(position);
      }
    }
    float pixels=size*uHeight*projectionMatrix[1][1]*.5/max(.04,-eye.z);
    if(shape.y>=2. && shape.y<2.5){
      // Resolve sub-pixel drops as dimmer, one-pixel-wide streaks.
      vTint.a*=min(1.,pixels/vStreak.z);
      vStreak.z=min(vStreak.z,max(1.,pixels*.89));
      if(shape.y>2.2) vTint.gb*=vec2(1.-.8*shape.z,1.-shape.z);
    }
    gl_PointSize=vTint.a<.001?1.:clamp(pixels,1.,600.);
    gl_Position=projectionMatrix*eye;
    // A flare has a single depth across its whole disc. A small bias keeps
    // the painted surround from slicing through it at oblique angles.
    if(shape.y==1. && eye.z<-.2){
      vec4 bias=projectionMatrix*(eye+vec4(0.,0.,.095,0.));
      gl_Position.z=bias.z*gl_Position.w/bias.w;
    }
  }`
const particleFrag = `
  uniform sampler2D uNoise;
  varying vec4 vTint;
  varying float vShape;
  varying float vAge;
  varying vec3 vStreak;
  varying vec3 vFloor;
  void main(){
    vec2 q=2.*gl_PointCoord-1.;
    float r=length(q);
    float k=1.-smoothstep(0.,1.,r);
    if (vShape<.5) k=exp(-r*r*4.)*(1.-smoothstep(.72,1.,r));
    else if(vShape<1.5) {
      k=pow(max(0.,1.-r),3.)+.34*exp(-abs(q.y)*79.)*max(0.,1.-abs(q.x));
    } else if(vShape<2.5) {
      q.y=-q.y;
      float along=dot(q,vStreak.xy);
      float across=dot(q,vec2(-vStreak.y,vStreak.x));
      float end=max(0.,abs(along)-1.+1./vStreak.z);
      float taper=1.+(.42-.42*along)*smoothstep(1.,3.,vStreak.z);
      float width=length(vec2(across*taper,end))*vStreak.z;
      float core=1.-smoothstep(.0,.41,width);
      k=(.81*(1.-smoothstep(.08,1.,width))+.37*core)*(.65+.35*along);
    }
    else {
      q.y=-q.y;
      vec2 p=vec2(dot(q,vStreak.xy),dot(q,vec2(-vStreak.y,vStreak.x))*vStreak.z);
      float seed=fract(vShape);
      vec2 uv=p*vec2(.23,.18)+vec2(seed,.63*seed)+vec2(.14*(seed-.5),-.089)*vAge;
      vec2 curl=texture2D(uNoise,uv).rg-.5;
      vec2 detail=texture2D(uNoise,uv*2.27+curl*.13+vAge*.037).rg-.5;
      float cloud=length(p+curl*.92+detail*.45);
      k=(1.-smoothstep(.078,1.,cloud))*(1.-smoothstep(.66,1.,r));
      k*=smoothstep(-.93,-.14,p.y)*(.91+.17*p.y+.77*detail.x+.32*curl.y);
      k*=smoothstep(.002,.127+.143*vAge,vFloor.z+dot(vFloor.xy,q));
    }
    // Premultiplied colour keeps vapour translucent, lamps and fire additive.
    float alpha=k*vTint.a;
    gl_FragColor=vec4(vTint.rgb*alpha,vShape>2.5 ? alpha : 0.);
  }`

const capacity = 1536
const maxTracks = 2048
const footprint = () => Array.from({ length: 4 }, () => new Vector3())
const treadCorners = [0, 1, 3, 0, 3, 2]
const attr = (n: number, sz: number) => new BufferAttribute(new Float32Array(n * sz), sz).setUsage(DynamicDrawUsage)

const fieldColors = glows.map(g => hex(fromHex(g.hex), 1.23))
const blue: V = [0.22, 0.64, 1.9],
  red: V = [1.5, 0.019, 0.041],
  white: V = [0.46, 0.74, 1.1]

export class EffectsSystem {
  private readonly rng = randomSource(7117)
  private xyz = attr(capacity, 3)
  private tint = attr(capacity, 4)
  private shape = attr(capacity, 4)
  private velocity = attr(capacity, 3)
  private readonly motion = new Uniform(new Vector3())
  private readonly jetTints = Array.from({ length: 6 }, () => boostTints[0])
  private readonly points: Points<BufferGeometry, ShaderMaterial>
  private readonly airflow: Airflow
  private readonly wake: BoostWake
  private readonly exhaust: Exhaust
  private readonly trails: LightTrails
  private readonly particles: DriveParticles
  private readonly rain: LineSegments<BufferGeometry, ShaderMaterial>
  private readonly skids: Mesh<BufferGeometry, ShaderMaterial>
  private readonly lines = attr(maxTracks * 6, 3)
  private readonly life = attr(maxTracks * 6, 1)
  private readonly tracks = attr(maxTracks * 6, 3)
  private readonly skidAttributes = [this.lines, this.life, this.tracks]
  private bindRibbon?: ReturnType<typeof ribbonCoordinates>
  private readonly previous = Array.from({ length: 6 }, () => ({
    points: footprint(),
    time: -1,
    hit: -1,
    strength: 0,
    metres: 0,
  }))
  private next = footprint()
  private readonly temp = new Vector3()
  private lineIndex = 0
  private count = 0
  private hitFrame = 0

  constructor(private world: World) {
    this.airflow = new Airflow(world)
    this.wake = new BoostWake(world)
    this.exhaust = new Exhaust(world)
    this.trails = new LightTrails(world)
    this.particles = new DriveParticles(world.uniforms.uNoise.value, capacity)
    const g = new BufferGeometry()
    g.setAttribute('position', this.xyz)
    g.setAttribute('tint', this.tint)
    g.setAttribute('shape', this.shape)
    g.setAttribute('velocity', this.velocity)
    this.points = new Points(
      g,
      new ShaderMaterial({
        vertexShader: auroraBeam + particleVertex,
        fragmentShader: particleFrag,
        transparent: true,
        premultipliedAlpha: true,
        depthWrite: false,
        uniforms: {
          uHeight: new Uniform(768),
          uNoise: world.uniforms.uNoise,
          uVelocity: this.motion,
          uJetTint: new Uniform(this.jetTints),
          uReduced: world.uniforms.uReduced,
          uHeadlights: world.uniforms.uHeadlights,
          uBeamMount: world.uniforms.uBeamMount,
          uBeamPlane: world.uniforms.uBeamPlane,
        },
      })
    )
    const rain = new BufferGeometry()
    const pos = [],
      end = []
    for (let i = 0; i < rainCount; i++) {
      const v = [this.rng() * 53, this.rng() * 17, this.rng() * 53]
      pos.push(...v, ...v)
      end.push(0, 1)
    }
    rain.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
    rain.setAttribute('atEnd', new BufferAttribute(new Float32Array(end), 1))
    this.rain = new LineSegments(
      rain,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        premultipliedAlpha: true,
        vertexShader: rainVertex,
        fragmentShader: rainFrag,
        uniforms: {
          uVelocity: this.motion,
          uTime: world.uniforms.uTime,
          uRain: new Uniform(1),
          uCityFrame: world.uniforms.uCityFrame,
          uHeadlights: world.uniforms.uHeadlights,
          uCockpit: new Uniform(0),
        },
      })
    )
    const skid = new BufferGeometry()
    skid.setAttribute('position', this.lines)
    skid.setAttribute('birth', this.life)
    skid.setAttribute('tread', this.tracks)
    this.skids = new Mesh(
      skid,
      new ShaderMaterial({
        transparent: true,
        side: DoubleSide,
        depthWrite: false,
        uniforms: {
          uTime: world.uniforms.uTime,
          uNoise: world.uniforms.uNoise,
          uDreamRoad: world.uniforms.uDreamRoad,
        },
        forceSinglePass: true,
        vertexShader:
          dreamRibbon +
          `
        attribute float birth;attribute vec3 tread;uniform float uTime;
        varying float vAlpha;varying vec4 vRubber;
        void main(){
          vAlpha=tread.y*(1.-smoothstep(1.6,6.5,uTime-birth));
          vRubber=vec4(position.xz,tread.xz);
          vec3 p=position;
          #ifdef DREAM_RIBBON
          p=twistRibbon(p);
          #endif
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
        fragmentShader: `varying float vAlpha;varying vec4 vRubber;uniform sampler2D uNoise;
        void main(){
          float w=abs(vRubber.z);
          // Asphalt grain stays in world space. The two ribs, fine rubber
          // streaks and slanted shoulder cuts follow the contact path.
          float grain=texture2D(uNoise,vRubber.xy*.74).a;
          vec2 streaks=texture2D(uNoise,vRubber.zw*vec2(.12,.037)).rg-.5;
          float edge=1.-smoothstep(.65,1.,w+.17*streaks.r);
          float groove=1.-smoothstep(.021,.115,abs(w-.37));
          float pitch=vRubber.w*6.1-.58*w;
          float cuts=1.-smoothstep(.028,.141,abs(fract(pitch)-.5));
          cuts*=smoothstep(.45,.67,w)*(1.-smoothstep(.19,.54,fwidth(pitch)));
          float tread=1.-.46*groove*(1.-smoothstep(.09,.32,fwidth(w)))-.39*cuts;
          float wear=clamp(.68+.33*grain+.55*streaks.g+.51*streaks.r,.33,1.);
          gl_FragColor=vec4(.011,.012,.024,vAlpha*edge*tread*wear);
        }`,
      })
    )
    for (const surface of [this.points, this.rain, this.skids]) {
      surface.frustumCulled = false
      world.fx.add(surface)
    }
    this.points.renderOrder = 5
    this.skids.renderOrder = 3
    this.rain.renderOrder = 6
    this.reset()
  }

  // Older marks are visible in the mirrors after the car has rolled on.
  // Only Dream Race needs the two extra dynamic vertex buffers.
  setRibbon(bind?: ReturnType<typeof ribbonCoordinates>) {
    if (this.bindRibbon === bind) return
    const { geometry, material } = this.skids
    if (this.bindRibbon) {
      geometry.dispose()
      geometry.deleteAttribute('aRibbon')
      geometry.deleteAttribute('aTurns')
      this.skidAttributes.length = 3
      delete material.defines.DREAM_RIBBON
    }
    if (bind) {
      for (const name of ['aRibbon', 'aTurns']) {
        const data = attr(this.lines.count, 4)
        geometry.setAttribute(name, data)
        this.skidAttributes.push(data)
      }
      material.defines.DREAM_RIBBON = 1
    }
    material.needsUpdate = true
    this.bindRibbon = bind
  }

  reset() {
    this.hitFrame = 0
    this.world.lens.travel = this.world.lens.drops = this.world.lens.mist = 0
    this.world.lens.riftGlow = 0
    this.world.lens.exposure = 1
    this.particles.reset()
    this.wake.reset()
    this.exhaust.reset()
    this.trails.reset()
    this.count = this.lineIndex = 0
    for (const state of this.previous) {
      state.time = -1
      state.hit = -1
    }
    this.life.array.fill(-20)
    this.life.needsUpdate = true
    this.skids.geometry.setDrawRange(0, 0)
  }

  private mounted(car: CarModel, x: number, y: number, z: number) {
    return this.temp.set(x, y, z).applyMatrix4(car.frame.matrixWorld)
  }
  private point(pos: Vector3, radius: number, rgb: V, alpha: number, kind = 0, age = 0, light = 0) {
    if (this.count >= capacity || alpha < 0.001) return
    this.xyz.setXYZ(this.count, pos.x, pos.y, pos.z)
    this.tint.setXYZW(this.count, rgb[0], rgb[1], rgb[2], alpha)
    this.shape.setXYZW(this.count, radius, kind, age, light)
    this.count++
  }

  private skidMarks(car: CarModel, i: number, time: number, strength: number) {
    const prev = this.previous[i]
    const elapsed = time - prev.time
    if (prev.time >= 0 && elapsed >= 0 && elapsed < (i === 0 ? 1 / 45 : 1 / 21)) return
    const { rearAxle: z, trackHalf, tireHalfWidth } = profiles[car.model]
    const next = this.next
    for (let k = 0; k < 4; k++) {
      const x = trackHalf + (k % 2 ? 1 : -1) * (tireHalfWidth - 0.016)
      next[k].set((k < 2 ? -1 : 1) * x, 0.023, z).applyMatrix4(car.footprint)
    }
    let metres = 0
    if (prev.time >= 0 && elapsed > 0 && elapsed < 0.15) {
      const distance = next[0].distanceTo(prev.points[0])
      if (distance < 0.18) return
      if (distance < Math.min(10, 126 * elapsed + 0.6)) {
        metres = prev.metres + distance
        for (let k = 0; k < 4; k += 2) {
          let j = (this.lineIndex % maxTracks) * 6
          for (const corner of treadCorners) {
            const old = corner < 2
            const edge = corner % 2
            const p = (old ? prev.points : next)[k + edge]
            this.lines.setXYZ(j, p.x, p.y, p.z)
            this.tracks.setXYZ(j, edge ? 1 : -1, old ? prev.strength : strength, old ? prev.metres : metres)
            this.life.setX(j, old ? prev.time : time)
            j++
          }
          this.lineIndex++
          this.skids.geometry.setDrawRange(0, Math.min(maxTracks, this.lineIndex) * 6)
          this.bindRibbon?.(this.skids.geometry, j - 6, 6)
          for (const attribute of this.skidAttributes) {
            attribute.addUpdateRange((j - 6) * attribute.itemSize, 6 * attribute.itemSize)
            attribute.needsUpdate = true
          }
        }
      }
    }
    this.next = prev.points
    prev.points = next
    prev.time = strength ? time : -1
    prev.metres = metres
    prev.strength = metres ? strength : 0
  }

  impact(strength: number) {
    this.hitFrame = clamp(this.hitFrame + strength)
  }

  update(
    models: CarModel[],
    race: Race | null,
    h: number,
    rain: boolean,
    dt: number,
    level: number,
    reduced = false,
    cockpit = false
  ) {
    this.count = 0
    const time = this.world.uniforms.uTime.value
    const player = race?.player
    const wet = this.world.theme === 0
    const light = race ? portalLight(race.track, race.player.s, reduced) : { cover: 0, exposure: 1 }
    this.world.uniforms.uTunnel.value = light.cover
    this.airflow.update(race?.result ? null : race)
    const lens = this.world.lens
    lens.exposure = light.exposure
    lens.cockpit = cockpit
    const transition = race?.rift && riftWeather(race.rift, race.player.riftStage, race.player.s)
    const glass = transition?.rain ?? Number(wet)
    lens.drops = rain && race ? glass * (1 - light.cover) * (reduced ? 0.42 : 1) : 0
    lens.travel = reduced || !race ? 0 : (transition?.travel ?? race.player.s) + race.elapsed * 3.4
    lens.riftGlow = reduced ? 0 : (transition?.glow ?? 0)
    const lead = race?.draftTarget ? race.rivals.find(r => r.id === race.draftTarget) : undefined
    const wake = race && !race.result && lead && wetRoad(race.track, lead.s) ? race.wake : 0
    lens.mist = lens.drops ? damp(lens.mist, wake * lens.drops, wake ? 7 : 5, dt) : 0
    this.rain.visible = rain && !reduced && wet && light.cover < 0.98 && glass > 0.001
    if (player) travelVector(this.motion.value, player, models[0].root.quaternion)
    else this.motion.value.setScalar(0)
    if (this.rain.visible) {
      this.rain.geometry.setDrawRange(0, Math.floor(rainCount * level) * 2)
      this.rain.material.uniforms.uCockpit.value = Number(cockpit)
      this.rain.material.uniforms.uRain.value =
        (1 - this.world.uniforms.uTunnel.value) * glass * (player?.speed ? 0.82 : 0.72)
    }
    this.points.material.uniforms.uHeight.value = h
    this.exhaust.begin(race?.elapsed ?? 0, reduced, level < 1)
    for (let i = 0; i < models.length; i++) {
      const car = models[i]
      const prev = this.previous[i]
      this.jetTints[i] = car.boostTint
      if (!car.root.visible && i !== 0) {
        prev.time = -1
        prev.hit = -1
        continue
      }
      car.root.updateMatrixWorld()
      const driver = race?.all[i]
      if (driver && player) {
        const near = vehicleRange(race, driver) < (level < 1 ? 58 : 110)
        const gripLoss = driver.drift * smooth(0.065, 0.24, Math.abs(driver.slip))
        const lock = smooth(0.68, 0.99, driver.brake) * smooth(10, 32, driver.speed)
        const skid = Math.max(gripLoss, lock * 0.72)
        const active =
          near &&
          !race?.result &&
          !driver.finish &&
          !driver.eliminatedAt &&
          !driver.online?.dnf &&
          !driver.rescueRemaining
        const moving = active && driver.speed > 10
        if (dt > 0) {
          if (moving || (active && rain && driver.speed > 4 && wetRoad(driver.track, driver.s)))
            this.particles.emit(car, driver, i, dt, level, rain, reduced, skid, !!race?.storm)
          // Let the last strip taper to zero as the tyres regain grip.
          if (moving && !car.hovering && (skid > 0.12 || prev.time >= 0) && driver.immunity === 0) {
            const ice = race?.storm ? iceAt(mod(driver.s, driver.track.length), driver.offset) : 0
            const deposit = wetRoad(driver.track, driver.s) ? 0.64 : 1 - 0.84 * ice
            const pressure = smooth(0.12, 0.295, skid) * (0.26 + 0.71 * skid)
            this.skidMarks(car, i, time, pressure * deposit * car.visibility)
          } else prev.time = -1
          // Replay plays the recorded rise in collision force without firing
          // a race event. Seeking to a single pose never emits new particles.
          const rise = prev.hit >= 0 && driver.collision > prev.hit + 0.05 ? driver.collision : 0
          const force = i === 0 ? Math.max(rise, this.hitFrame) : rise
          if (active && force && driver.impactSide)
            this.particles.sparks(car, driver, force, level * (reduced ? 0.32 : 1))
          if (i === 0) this.hitFrame = 0
        }
        prev.hit = driver.collision
      }
      if (!car.root.visible || driver?.rescueRemaining) continue
      const { front, rear, outlets } = emitters[car.model]
      if (driver && !race?.result && !driver.eliminatedAt && !driver.finish && !driver.online?.dnf)
        this.exhaust.emit(car, driver, car.boost.power, car.boost.ignition)
      const throttle = driver?.throttle ?? 0
      for (let side = -1; side <= 1; side += 2) {
        if (car.hovering) {
          const glow = car.paintJob.glow
          const color = glow ? fieldColors[glow] : blue
          const energy = (0.33 + 0.22 * throttle + 0.21 * car.boost.power) * car.visibility
          if (glow) {
            const { frontAxle, rearAxle } = profiles[car.model]
            this.point(this.mounted(car, side * 0.31, 0.21, frontAxle), 0.53, color, energy * 0.69)
            this.point(this.mounted(car, side * 0.39, 0.21, rearAxle), 0.64, color, energy * 0.85)
          }
          for (const [x, y, z] of outlets)
            this.point(
              this.mounted(car, side * x, y, z + 0.034),
              0.47 + 0.15 * throttle,
              color,
              energy * (1 - 0.87 * car.boost.power)
            )
        }
        this.point(
          this.mounted(car, side * rear[0], rear[1], rear[2]),
          car.hovering ? 0.74 : 1.13,
          red,
          (0.2 + (driver?.brake || 0) * 0.31) * car.visibility,
          1
        )
        this.point(
          this.mounted(car, side * front[0], front[1], front[2]),
          car.hovering ? 0.94 : 1.29,
          white,
          0.32 * car.visibility,
          1
        )
      }
    }
    this.exhaust.end()
    this.wake.update(models, race, reduced, level < 1)
    this.trails.update(models, race, dt, reduced, level < 1)
    this.particles.advance(dt, this.world.uniforms.uGravity.value, rain, reduced)
    for (let j = 0; j < this.particles.count && this.count < capacity; j++) {
      const f = this.particles.at(j)
      const age = f.age / f.life
      const cloud = f.kind > 2.5
      const axis = cloud ? f.up : f.v
      this.velocity.setXYZ(this.count, axis.x, axis.y, axis.z)
      const fade = cloud ? smooth(0, 0.008, age) * (1 - age) * (1 - 0.25 * age) : 1 - age
      this.point(f.p, f.radius + f.expand * f.age, f.tint, f.alpha * fade, f.kind, age, f.light)
    }
    if (!race) {
      // Distant soft pools of light and street-lamp flares in the paddock.
      for (const [x, y, d, k] of [
        [-6.03, 6.04, 13.4, 0],
        [10.44, 5.21, 13.2, 1],
        [-12.59, 8.17, 10.72, 0],
        [13.86, 6.04, -11.3, 1],
        [-2.08, 7.61, -18.3, 0],
      ]) {
        const p = new Vector3(x * 0.738 + d * 0.674, y, x * 0.674 - d * 0.738)
        this.point(p, 5.7, k ? [1, 0.33, 0.61] : white, 0.41, 1)
        this.point(p.clone().add(new Vector3(0, -1, 0)), 6.8, k ? [1, 0.24, 0.49] : white, 0.11, 0)
      }
    }
    this.points.geometry.setDrawRange(0, this.count)
    if (this.count > 0) {
      for (const attribute of [this.xyz, this.tint, this.shape, this.velocity]) {
        attribute.addUpdateRange(0, this.count * attribute.itemSize)
        attribute.needsUpdate = true
      }
    }
  }
  dispose() {
    this.airflow.dispose()
    this.wake.dispose()
    this.exhaust.dispose()
    this.trails.dispose()
    for (const m of [this.points, this.skids, this.rain]) {
      m.removeFromParent()
      m.geometry.dispose()
      m.material.dispose()
    }
  }
}
