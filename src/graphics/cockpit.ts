import { DoubleSide, ShaderMaterial, type Texture, Uniform, Vector2, Vector4 } from 'three'
import { cars } from '../game/catalog'
import { clamp, mod } from '../game/math'
import type { Race } from '../game/race'
import type { Track } from '../game/track'
import { Batch } from './mesh'
import { canvasMap } from './textures'
import type { World } from './world'
import { dashboard } from './fascia'
import { steering } from './steering'
import { wiperMount } from './weather'
import vertexShader from './shaders/cockpit.vert?raw'
import fragmentShader from './shaders/cockpit.frag?raw'

// The upper half holds the instrument glyphs. The lower half is a fixed map.
// Only the car markers, progress bar and gauges need to change between frames.
const mapX = 840,
  mapY = 258,
  zoom = 2.25
function atlas(model: number, track: Track) {
  const spec = cars[model]
  return canvasMap(1152, 1024, c => {
    c.fillStyle = '#fff'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = '900 126px "Barlow Condensed", sans-serif'
    for (const [i, ch] of [...'0123456789R'].entries()) c.fillText(ch, 48 + i * 96, 65, 92)
    c.font = '700 75px "Exo 2", sans-serif'
    for (const [i, label] of ['GEAR', 'KM/H', 'NITRO', '%'].entries()) c.fillText(label, i * 288 + 144, 192, 258)
    c.font = 'italic 900 112px "Exo 2", sans-serif'
    c.fillText(spec.code, 576, 446, 300)

    const accent = ['#30dfff', '#ff6747', '#ffb247'][model]
    c.translate(0, 512)
    const glow = c.createRadialGradient(850, 235, 45, 850, 235, 550)
    glow.addColorStop(0, '#182738')
    glow.addColorStop(1, '#060813')
    c.fillStyle = glow
    c.fillRect(0, 0, 1152, 512)
    c.fillStyle = '#849eb01f'
    for (let i = 0; i < 28; i++) for (let j = 0; j < 12; j++) c.fillRect(10 + 42 * i, 9 + 42 * j, 4, 4)
    c.textAlign = 'left'
    c.fillStyle = accent
    c.font = '700 44px "Exo 2", sans-serif'
    c.fillText(spec.make + '   /   ' + spec.code, 64, 91)
    c.fillStyle = '#ecf4ff'
    c.font = '900 104px "Barlow Condensed", sans-serif'
    c.fillText(track.course.en, 60, 209, 485)
    c.fillStyle = '#98b2c2'
    c.font = '700 48px "Exo 2", sans-serif'
    c.fillText((track.length / 1000).toFixed(2) + ' KM    /    ' + spec.drive, 64, 306)
    c.fillStyle = '#3a4357'
    c.fillRect(65, 399, 456, 15)
    c.translate(mapX - 100 * zoom, mapY - 100 * zoom)
    c.scale(zoom, zoom)
    const route = new Path2D(track.path)
    c.lineJoin = 'round'
    c.strokeStyle = accent + '38'
    c.lineWidth = 13
    c.stroke(route)
    c.strokeStyle = accent
    c.lineWidth = 4
    c.stroke(route)
    c.fillStyle = '#fff'
    const start = track.map(track.nodes[0])
    c.fillRect(start.x - 3, start.y - 3, 6, 6)
  })
}

/** Camera-space bodywork and a moving steering wheel.
 * Both batches share one material. The renderer owns the two mirror targets. */
export class Cockpit {
  private readonly material
  private readonly dash
  private readonly wheel
  private readonly atlas

  constructor(world: World, model: number, track: Track) {
    this.atlas = atlas(model, track)
    this.material = new ShaderMaterial({
      vertexShader,
      fragmentShader,
      side: DoubleSide,
      uniforms: {
        ...world.uniforms,
        uLeft: new Uniform<Texture | null>(null),
        uRear: new Uniform<Texture | null>(null),
        uGlyphs: new Uniform(this.atlas),
        uAspect: new Uniform(1),
        uOffset: new Uniform(0),
        uCompactNav: new Uniform(false),
        uWipe: new Uniform(world.lens.wipers),
        uMount: new Uniform(wiperMount),
        uWash: new Uniform(0),
        uDraft: new Uniform(0),
        uPedals: new Uniform(new Vector2()),
        uHead: new Uniform(new Vector4()),
        uNav: new Uniform(new Vector4()),
        uRivals: new Uniform(new Float32Array(10)),
        uGhost: new Uniform(new Vector2(-1, -1)),
        uDash: new Uniform(new Vector4()),
      },
    })
    const cabin = new Batch(),
      rim = new Batch()
    dashboard(cabin, model)
    steering(rim, model)
    this.dash = cabin.mesh(this.material)
    this.wheel = rim.mesh(this.material)
    this.wheel.position.set(0, -0.362, -0.635)
    this.wheel.rotation.x = -0.154
    for (const mesh of [this.dash, this.wheel]) {
      mesh.visible = false
      mesh.frustumCulled = false
      mesh.renderOrder = -2
      world.fx.add(mesh)
    }
  }

  setMirrors(left: Texture, rear: Texture) {
    this.material.uniforms.uLeft.value = left
    this.material.uniforms.uRear.value = rear
  }

  update(visible: boolean, race: Race, aspect: number, reduced: boolean, offset = 0, compactNav = false) {
    this.dash.visible = this.wheel.visible = visible
    if (!visible) return
    const p = race.player,
      track = race.track
    const u = this.material.uniforms
    this.wheel.rotation.z = -0.57 * p.steering
    u.uAspect.value = aspect
    u.uOffset.value = offset
    u.uCompactNav.value = compactNav
    u.uDash.value.set(p.kmh, p.gear, Math.round(p.nitro), p.rpm)
    u.uDraft.value = Number(race.draft > 0)
    u.uPedals.value.set(p.brake, p.throttle)
    u.uWash.value = reduced ? 0 : Math.cos(p.s * 0.127) * 0.4 + Number(p.powered)
    const scale = track.mapScale * zoom
    u.uNav.value.set(
      (mapX + (p.x - track.mapX) * scale) / 1152,
      1 - (mapY + (p.z - track.mapZ) * scale) / 512,
      mod(p.s, track.length) / track.length,
      p.heading
    )
    const rivals = u.uRivals.value
    let i = 0
    for (const car of race.active) {
      if (car === p || car.eliminatedAt) continue
      rivals[i++] = (mapX + (car.x - track.mapX) * scale) / 1152
      rivals[i++] = 1 - (mapY + (car.z - track.mapZ) * scale) / 512
    }
    rivals.fill(-1, i)
    if (race.ghost && race.ghostActive) {
      u.uGhost.value.set(
        (mapX + (race.ghost.x - track.mapX) * scale) / 1152,
        1 - (mapY + (race.ghost.z - track.mapZ) * scale) / 512
      )
    } else u.uGhost.value.set(-1, -1)
    // Use the filtered suspension and body roll from the fixed-rate vehicle.
    // The wheel responds even when the driver opts out of head movement.
    const lateral = reduced ? 0 : clamp(p.lean * 14, -1, 1)
    const pitch = reduced ? 0 : p.suspension
    u.uHead.value.set(-0.052 * lateral, 0.18 * pitch, -0.56 * pitch, 0.014 * lateral)
  }

  dispose() {
    this.atlas.dispose()
    this.material.dispose()
    for (const mesh of [this.dash, this.wheel]) {
      mesh.removeFromParent()
      mesh.geometry.dispose()
    }
  }
}
