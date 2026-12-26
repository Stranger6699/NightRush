import type { Mesh, Vector3, WebGLRenderer } from 'three'
import { type RoadPoint, type Track } from '../game/track'
import { randomSource } from '../game/math'
import { buildingKey } from '../game/auroraPower'
import { billboard, City, dark, neon, offset, steel, tower, wall } from './architecture'
import { Batch, fromHex, type Surface, type V } from './mesh'
import { buildBay, buildSky, buildPlants, buildWater } from './districts'
import { type PlantDetail, setPlantDetail } from './refinery'
import { waterfront } from './coastline'
import { inBridgeSpan } from './harbour'
import { StreetScene } from './streets'
import { isMetroCrossing, metroBridge } from './metro'
import { streets } from './storefronts'
import { sidewalk, streetAtlas } from './streetlife'
import { boostMarkers, elevatedDeck, fence, lightPole, outsideBend, overpassFractions, place } from './trackside'
import { lampOffset, lampStride } from './roadSurface'
import { passUV } from './signs'
import { gateLightHeight, lampAt, onGantry, RouteLighting } from './routeLighting'
import { airLight } from './airLight'
import { AuroraGrid, wireLamp } from './auroraGrid'
import type { AuroraArcs } from './auroraArcs'
import { tubeSection, tubeFixtures } from './tunnel'
import { hiddenExterior } from './visibility'
import { DreamScene } from './dreamScene'

const lightRange = [625, 1120, 756, 940, 1150]

const designs = [[], [16, 8, 9, 17], [14, 10, 17, 12], [18, 9, 13, 23], [17, 13, 9, 12]]

function roadsideSign(b: Batch, p: RoadPoint, t: Track, side: number, sign: number | ReturnType<typeof passUV>) {
  const r = p.yaw + side * 0.67
  const root = place(p, side * (t.half + 3.24), 0)
  const pt = (x: number, y: number, z: number) => offset(...root, r, x, y, z)
  b.box(...place(p, side * (t.half + 2.11), -0.38), 3.13, 0.52, 1.64, steel, p.yaw)
  b.box(...pt(0, 1.83, -0.36), 0.43, 4.48, 0.44, steel, r)
  b.box(...pt(0, 3.69, -0.41), 4.14, 0.19, 0.21, wall, r)
  for (const d of [-1, 1]) b.beam(pt(0, 2.42, -0.38), pt(1.83 * d, 3.67, -0.38), 0.16, 0.17, steel)
  billboard(b, ...pt(0, 4.13, 0), 4.96, 2.48, r, sign, 1.04)
}

// The gates carry the 4 and 8 km boards. Choose the other markers' sides
// for a clear approach past the light poles and the inside of each bend.
const passBoards = [
  [360, 'start', -1],
  [1000, 1, -1],
  [2000, 2, -1],
  [2510, 'climb', -1],
  [3000, 3, 1],
  [3210, 'descent', 1],
  [5000, 5, -1],
  [6000, 6, -1],
  [6190, 'climb', -1],
  [7000, 7, 1],
  [7320, 'climb', 1],
  [7900, 'descent', 1],
  [8850, 'descent', 1],
  [9000, 9, 1],
  [10000, 10, -1],
  [11000, 11, 1],
] as const

function passMarkers(b: Batch, t: Track) {
  for (const [s, sign, side] of passBoards) {
    const p = t.at(s)
    if (t.inTunnel(s)) {
      // Bolt the distance marker to the arch, clear of the safety rail.
      const face = place(p, t.half - 0.32, 4.48)
      const yaw = p.yaw + 0.42
      for (const dy of [-0.55, 0.55])
        b.beam(offset(...face, yaw, -1.28, dy, -0.28), place(p, t.half + 1.32, 4.48 + dy), 0.12, 0.12, steel)
      billboard(b, ...face, 3.36, 1.68, yaw, passUV(sign))
    } else {
      roadsideSign(b, p, t, side, passUV(sign))
    }
  }
}

function gate(b: Batch, t: Track, s: number, id: number, accent: number, danger: boolean) {
  const p = t.at(s),
    w = t.half
  const y = 7.08
  const box = (x: number, h: number, z: number, width: number, height: number, depth: number, surface: Surface) =>
    b.box(...place(p, x, h, z), width, height, depth, surface, p.yaw)
  const isStart = id === 0
  for (const d of [-1, 1]) {
    const outer = (w + 0.59) * d
    // Flanged columns, grouted base and recessed timing lights.
    box(outer, y * 0.5, 0, 0.266, y, 0.92, steel)
    box(outer, 0.69, 0, 1.04, 1.53, 1.38, wall)
    box(outer, 1.514, 0, 0.97, 0.128, 1.26, steel)
    for (const z of [-1, 1]) {
      box(outer, y * 0.5, z * 0.479, 0.777, y, 0.079, steel)
      box(outer, 3.86, z * 0.551, 0.356, 4.17, 0.088, dark)
      for (let i = 0; i < 6; i++)
        box(outer, 2.18 + i * 0.661, z * 0.61, 0.159, 0.568, 0.051, neon(accent, z > 0 ? 1.46 : 0.83))
      for (const x of [-0.328, 0.328]) box(outer + x, 1.608, z * 0.359, 0.111, 0.118, 0.111, steel)
    }
    b.beam(place(p, outer, 4.48), place(p, outer - d * 3.34, y), 0.537, 0.418, wall)
    b.beam(place(p, outer, 4.18, 0.356), place(p, outer - d * 3.67, y, 0.356), 0.155, 0.13, neon(accent, 1.37))
    box((w - 2.28) * d, y, 0, 5.22, 1.44, 0.772, dark)
    for (let i = 0; i < 9; i++)
      b.beam(
        place(p, (w - 1.4 - i * 0.49) * d, y + 0.53, 0.44),
        place(p, (w - 1.9 - i * 0.49) * d, y - 0.57, 0.44),
        0.108,
        0.179,
        neon(accent, 1.11)
      )
  }
  box(0, y, 0, w * 2.21, 1.365, 0.677, wall)
  box(0, y + 0.776, 0, w * 2.22, 0.213, 1.036, steel)
  box(0, y + 0.777, 0.52, w * 2.15, 0.068, 0.057, neon(0xebffff, 1.54))
  box(0, y - 0.718, 0, w * 2.165, 0.114, 0.921, steel)
  box(0, y - 0.73, 0.467, w * 2.125, 0.052, 0.061, neon(accent, 1.84))
  // Cable tray and lamp housings on the reverse are visible when looking
  // back or following the car from ahead in the replay.
  box(0, y + 0.26, -0.51, w * 2.05, 0.27, 0.29, steel)
  box(0, y - 0.26, -0.505, w * 2.05, 0.088, 0.212, dark)
  billboard(b, ...place(p, 0, y, -0.74), 6.61, 1.32, p.yaw + Math.PI, 12, 1.01)
  for (const side of [-1, 1]) {
    box(side * (w - lampOffset), y - 0.807, 0, 2.29, 0.128, 0.79, dark)
    const lamp = b.count
    box(side * (w - lampOffset), gateLightHeight, 0, 2.07, 0.054, 0.37, neon(0xcbefff, 1.39))
    if (danger) wireLamp(b, lamp, isStart ? 0 : buildingKey(t, s))
    for (let j = 0; j < 4; j++) box(side * (4.11 + j * 1.15), y, -0.69, 0.096, 1.32, 0.11, steel)
  }
  if (isStart) {
    const start = t.course.id === 'aurora' ? passUV('start') : 12
    billboard(b, ...place(p, 0, y, 0.59), 8.31, 1.88, p.yaw, start, 1.13)
    for (const d of [-1, 1])
      for (let i = 0; i < 6; i++)
        for (let j = 0; j < 3; j++) {
          box(
            d * (4.44 + i * 0.46),
            y - 0.43 + 0.43 * j,
            0.575,
            0.46,
            0.43,
            0.094,
            (i + j) % 2 ? neon(0xc7dfff, 1) : dark
          )
        }
  } else {
    const label = t.course.id === 'aurora' ? passUV(id * 4) : id === 1 ? [19, 16, 14, 18][t.index] : 13
    billboard(b, ...place(p, 0, y, 0.547), 6.71, 1.498, p.yaw, label, 1.12)
  }
}

function overhead(b: Batch, t: Track, s: number, color: number, wide = false) {
  if (t.index === 0 && isMetroCrossing(t, s)) return metroBridge(b, t, s, wide)
  const p = t.at(s),
    w = t.half
  const h = 10 + (wide ? 1.3 : 0)
  const r = p.yaw + (wide ? 0.28 : -0.139)
  const pt = (x: number, y: number, z = 0) => offset(p.x, p.y, p.z, r, x, y, z)
  const edge = wide ? 5 : 2.35
  const span = w * 5.4
  const floor = t.index === 2 ? -8.9 : -0.37
  const paint: Surface = [0x51576b, 15]
  b.box(...pt(0, h), span, 1.2, edge * 2, 0x32374a, r)
  for (const d of [-1, 1]) {
    const z = d * edge
    const pier = d * (w + 4.24)
    b.box(...pt(0, h + 0.78, z), span, 0.45, 0.327, paint, r)
    b.box(...pt(0, h + 0.49, d * (edge + 0.187)), span, 0.112, 0.081, neon(color, 1.46), r)
    b.box(...pt(0, h - 0.73, d * (edge - 0.25)), span, 0.419, 0.32, steel, r)
    b.box(...pt(0, h - 0.93, d * (edge - 0.25)), span, 0.078, 0.59, paint, r)
    b.box(...pt(0, h - 0.73, d * (edge - 0.47)), span, 0.113, 0.185, neon(0xc7f1ff, 1.29), r)
    b.box(...pt(pier, (h + floor) * 0.5), 1.87, h - floor, 3.12, 0x474961, r)
    b.box(...pt(pier, 1.28), 1.98, 0.68, 3.26, [0xffb24d, 8], r)
    b.box(...pt(pier, h - 1.17), 2.27, 0.54, edge * 2 - 0.14, paint, r)
    for (const side of [-1, 1]) {
      b.beam(
        pt(pier, h - 3.94, side * 0.97),
        pt(pier + side * 3.4, h - 0.74, side * (edge - 0.6)),
        0.62,
        0.57,
        steel
      )
      b.box(...pt(pier + 0.66 * side, h * 0.49, 1.614), 0.18, h - 0.86, 0.17, paint, r)
    }
    const width = span / 22
    for (let i = 0; i < 22; i++) {
      const x = (i - 11) * width
      b.beam(pt(x, h + (i % 2 ? 2.32 : 0.96), z), pt(x + width, h + (i % 2 ? 0.96 : 2.32), z), 0.142, 0.148, paint)
      if (i % 4 === 0) b.box(...pt(x, h + 1.61, z), 0.17, 1.44, 0.206, steel, r)
    }
    b.box(...pt(0, h + 2.35, z), span, 0.128, 0.19, paint, r)
    if (t.index === 2) {
      const line = (x: number, y: number) => pt(x, y, d * 1.13)
      b.tube(line(-span / 2, h + 1.64), line(span / 2, h + 1.64), 0.71, 0x8b534b, 10, 0.71, false)
      b.tube(line((d * span) / 2, h + 1.64), line((d * span) / 2, floor), 0.71, 0x8b534b, 10)
      for (let x = 0; x < span / 2; x += 5)
        b.tube(line(x * d - 0.15, h + 1.64), line(x * d + 0.15, h + 1.64), 0.812, steel, 10, 0.812, false)
    }
  }
  for (let i = -4; i <= 4; i++) {
    b.box(...pt(i * 3.31, h - 0.73), 0.24, 0.255, edge * 2 - 0.81, paint, r)
    if (i % 2 === 0) b.box(...pt(i * 3.31, h - 0.887), 0.173, 0.077, edge * 1.34, neon(0xd5eaff, 1.19), r)
  }
  return { origin: pt(0, h + 0.6), yaw: r }
}

function clearance(t: Track, x: number, z: number, r: number) {
  const cutoff = (r + t.half + 1.5) ** 2
  for (let i = 0; i < t.count; i += 4) {
    const p = t.nodes[i]
    if ((x - p.x) ** 2 + (z - p.z) ** 2 < cutoff) return false
  }
  return true
}

function districts(city: City, t: Track, dream?: DreamScene) {
  if (t.index === 1) return waterfront(city, t)
  // The refinery and the elevated business district build their own horizons.
  if (t.index !== 0) return
  const ground = new Batch()
  const p = (x: number, z: number): V => [t.mapX + x * 1620, -0.37, t.mapZ + z * 1620]
  ground.quad(p(-1, 1), p(1, 1), p(1, -1), p(-1, -1), 0x292941)
  const base = city.batch(ground)
  if (dream) {
    dream.ground = base
    return dream.buildSkyline()
  }
  const rand = randomSource(85)
  const floor = -22
  for (let z = -880; z <= 880; z += 240) {
    const b = new Batch()
    for (let x = -880; x <= 880; x += 80)
      for (let j = 0; j < 3; j++) {
        const xx = t.mapX + x + rand() * 32,
          zz = t.mapZ + z + j * 80 + rand() * 32
        const w = 20 + rand() * 35
        if (!clearance(t, xx, zz, 50 + w * 0.82)) continue
        const h = 28 + rand() ** 1.72 * 177
        tower(
          b,
          xx,
          floor,
          zz,
          w,
          h,
          w,
          Math.PI * rand() * 0.5,
          [0x232540, 0x272748, 0x1b3044][j],
          Math.floor(rand() * 99111),
          1
        )
      }
    city.batch(b)
  }
}

export class Circuit {
  private water?: Mesh
  private rebuildPass?: (low: boolean) => void
  private moveLifts?: (time: number) => void
  private haze?: ReturnType<typeof airLight>
  private grid?: AuroraGrid
  private arcs?: AuroraArcs
  readonly lighting: RouteLighting
  private readonly sections: { mesh: Mesh; farCount: number }[] = []
  private readonly plantDetail: PlantDetail[] = []
  private exterior: Mesh[] = []
  private enclosed = false
  private structures: Mesh[] = []
  private readonly street: StreetScene
  readonly dream?: DreamScene
  constructor(
    readonly city: City,
    readonly track: Track,
    low = false,
    dreaming = false
  ) {
    if (dreaming) this.dream = new DreamScene(city, track)
    this.lighting = new RouteLighting(track, low, this.dream?.sign)
    this.street = new StreetScene(city, track, this.dream?.trackside)
  }
  async build(report: (v: number) => Promise<void>) {
    const city = this.city,
      t = this.track,
      theme = t.index
    const danger = !!city.world.uniforms.uDanger.value
    if (danger) {
      const { AuroraArcs } = await import('./auroraArcs')
      this.grid = new AuroraGrid(this.lighting)
      city.world.uniforms.uVoltage.value = this.grid.texture
      this.arcs = new AuroraArcs(city.world, this.lighting)
    }
    const rand = randomSource(1709 + t.index)
    const primary = fromHex(t.course.accent),
      secondary = fromHex(t.course.secondary)
    if (theme === 0) city.world.uniforms.uCurb.value = streetAtlas()
    const opening = new Batch()
    gate(opening, t, 0, 0, primary, danger)
    gate(opening, t, t.length / 3, 1, primary, danger)
    gate(opening, t, (t.length * 2) / 3, 2, secondary, danger)
    if (t.course.id === 'aurora') passMarkers(opening, t)
    for (const pad of t.pads) boostMarkers(opening, t, pad.s)
    const gates = city.batch(opening)
    this.dream?.trackside(gates)
    const supports = this.dream && theme !== 0 ? new Batch() : undefined
    // Separate chunks let the frustum and distance tests reject whole blocks.
    for (let j = 0; j < t.count; j += 50) {
      const b = new Batch()
      for (let i = j; i < Math.min(t.count, j + 50); i++) {
        const s = t.step * i
        const tunnel = t.inTunnel(s + t.step * 0.5)
        for (const d of [-1, 1]) {
          fence(b, t, i, d, tunnel, !this.dream, danger)
          if (!tunnel && lampAt(i, d, tunnel, s - this.lighting.sign) && !onGantry(t, s))
            lightPole(b, t.nodes[i], t, d, danger ? i : undefined)
        }
        if (tunnel) tubeSection(b, t, i, primary, secondary, danger)
        if (theme !== 0 && i % 38 === 0 && i > 0 && !tunnel && i < t.count - 8) {
          const side = i % 76 === 0 ? 1 : -1
          const lamp = side === 1 ? 0 : lampStride / 2
          const shadowed = i % lampStride === lamp || (theme === 1 && inBridgeSpan(t, s))
          const sign = this.dream && Math.abs(s - this.dream.sign) < 6
          const clear = theme !== 4 || (i % 3 === 0 && !passBoards.some(([at]) => Math.abs(s - at) < 55))
          if (clear && !shadowed && !sign && !outsideBend(t, s, side)) {
            const ads = designs[theme]
            roadsideSign(b, t.nodes[i], t, side, ads[(i / 38) % ads.length])
          }
        }
        if (theme === 0 && i % 14 === 0)
          for (const d of [-1, 1]) {
            const at = s + (d > 0 ? 8 : 0),
              id = i + (d > 0 ? 1 : 0)
            if (this.dream) this.dream.street(at, d, id, i)
            else streets(b, t, at, d, id)
          }
        if (theme !== 0) elevatedDeck(b, t, i, this.dream?.spansGap(s) ? supports : b)
      }
      // Put small fittings at the tail of the same index buffer. At a
      // distance we can omit them without a second mesh or a second draw.
      const farCount = b.indexCount
      for (let i = j; i < Math.min(t.count, j + 50); i++) {
        if (t.inTunnel((i + 0.5) * t.step)) tubeFixtures(b, t, i, danger)
        else if (theme === 0 && !this.dream) for (const d of [-1, 1]) sidewalk(b, t, i, d)
      }
      const mesh = city.batch(b)
      this.dream?.trackside(mesh)
      if (mesh) this.sections.push({ mesh, farCount })
      if (j % 200 === 0) await report(0.08 + (0.57 * j) / t.count)
    }
    if (supports) this.dream?.removableDeck(city.batch(supports))
    const firstExterior = city.meshes.length
    const special = new Batch()
    if (theme === 0 || theme === 2) {
      for (const f of overpassFractions) {
        const at = t.length * f
        if (t.inTunnel(at)) continue
        const bridge = this.dream ? new Batch() : special
        const rail = overhead(bridge, t, at, rand() < 0.5 ? primary : secondary, rand() > 0.5)
        let train
        if (theme === 0 && isMetroCrossing(t, at))
          train = this.street.train(at, rail.origin, rail.yaw, f === 0.425 ? -1 : 1)
        if (this.dream && theme === 2) this.dream.trackside(city.batch(bridge))
        else this.dream?.crossing(at, bridge, train)
      }
    }
    city.batch(special)
    await report(0.7)
    const attach = this.dream?.trackside
    if (theme === 1) buildBay(city, t, attach)
    const plant = theme === 2 ? buildPlants(city, t, clearance, attach, this.plantDetail) : undefined
    this.haze = airLight(city.world, this.lighting, plant, this.dream?.layout)
    if (theme === 3) buildSky(city, t, clearance, attach)
    await report(0.82)
    // StreetScene keeps movable meshes hidden until the first simulation frame.
    if (theme === 1 || theme === 3) this.structures = city.meshes.filter(m => m.visible)
    if (t.course.id === 'aurora') {
      const { buildAurora, prepareAurora } = await import('./aurora')
      await prepareAurora(city)
      // Trees, pylons and buildings sit on the same sampled terrain. Swap
      // them together when crossing the low-detail boundary in Settings.
      this.rebuildPass = low => {
        city.clear(firstExterior)
        this.moveLifts = buildAurora(city, t, low)
        this.exterior = city.meshes.slice(firstExterior)
      }
      this.rebuildPass(this.lighting.low)
    } else {
      districts(city, t, this.dream)
      this.exterior = city.meshes.slice(firstExterior).filter(m => m.visible)
    }
    if (theme === 1 || theme === 3) {
      this.water = buildWater(city, t)
      this.water.renderOrder = 2
    }
    if (this.dream && theme !== 0) this.dream.backdrop(this.exterior, this.water)
    await report(0.96)
  }
  // Recreate the same static scene after a quality change in mid-race.
  // The next draw restores traffic, culling and the current race clock.
  capture(renderer: WebGLRenderer, low: boolean) {
    const world = this.city.world
    if (low !== this.lighting.low) this.rebuildPass?.(low)
    this.lighting.setQuality(low)
    this.enclosed = false
    for (const m of this.exterior) m.visible = true
    setPlantDetail(this.plantDetail)
    this.dream?.pose(0, 0, false, low, false, true)
    for (const { mesh } of this.sections) {
      mesh.visible = true
      mesh.geometry.setDrawRange(0, Infinity)
    }
    if (this.water) this.water.visible = true
    this.street.hide()
    this.moveLifts?.(0)
    this.city.clock.value = world.uniforms.uWeatherTime.value = 0
    world.uniforms.uHeadlights.value.set(0, 0, 0, 0)
    world.uniforms.uMouth.value.set(0, 0, 0, 0)
    this.grid?.update(0, 0, true)
    world.sunlight.bake(renderer, this.track, world.uniforms.uSun.value, this.structures, low)
    world.captureCity(renderer, this.lighting)
  }
  updatePower() {
    const { uTime, uPowerSeed, uReduced } = this.city.world.uniforms
    this.grid?.update(uTime.value, uPowerSeed.value, !!uReduced.value)
  }
  update(eye: Vector3, progress: number, low: boolean, lap = 0, metres = 0, reduced = false) {
    const enclosed = !(lap === 3 && !reduced) && hiddenExterior(this.track, eye, progress)
    if (enclosed !== this.enclosed) {
      this.enclosed = enclosed
      for (const m of this.exterior) m.visible = !enclosed
      if (this.water) this.water.visible = !enclosed
    }
    const far = enclosed || this.grid ? 362 : lightRange[this.track.index]
    if (!enclosed && this.plantDetail.length) setPlantDetail(this.plantDetail, eye, low)
    this.dream?.pose(lap, metres, reduced, low, enclosed)
    this.street.update(progress, this.city.clock.value, low)
    this.moveLifts?.(this.grid ? 0 : this.city.clock.value)
    this.arcs?.update(eye, low, reduced)
    for (const section of this.sections) {
      const geo = section.mesh.geometry
      const distance = geo.boundingSphere!.distanceToPoint(eye)
      section.mesh.visible = distance < far
      geo.setDrawRange(0, distance < (low ? 124 : 235) ? Infinity : section.farCount)
    }
  }
  dispose() {
    this.dream?.dispose()
    this.arcs?.dispose()
    this.grid?.dispose()
    this.city.world.uniforms.uVoltage.value = null
    if (this.haze) {
      this.haze.removeFromParent()
      this.haze.geometry.dispose()
      this.haze.material.dispose()
    }
    const curb = this.city.world.uniforms.uCurb
    curb.value?.dispose()
    curb.value = null
    if (this.water) {
      this.water.removeFromParent()
      this.water.geometry.dispose()
      if (!Array.isArray(this.water.material)) this.water.material.dispose()
    }
  }
}
