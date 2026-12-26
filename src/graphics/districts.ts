import type { Track } from '../game/track'
import { type City, billboard } from './architecture'
import { Batch, type V } from './mesh'
import { seaLevel } from './harbour'
import { feeder, ringSpan, skylineDistricts, skyTower, skywalk, towerLots, type ClearLot } from './skyline'
import { streetAtlas } from './streetlife'
import { bindSwell } from './swell'
import { waterline } from './waterline'
import { type AttachFixture, place, suspensionRings } from './trackside'
import { createMaterial } from './world'
import waterFrag from './shaders/water.frag?raw'

export function buildWater(city: City, t: Track) {
  const b = new Batch()
  const y = t.index === 1 ? seaLevel : -58
  if (t.index === 1) {
    const line = waterline(city.meshes, y, t.mapX, t.mapZ)
    city.world.water.uFoam.value = line.texture
    city.world.water.uFoamBounds.value.copy(line.bounds)
  }
  const p = (dx: number, dz: number): V => [t.mapX + dx, y, t.mapZ + dz]
  b.quad(p(-2500, 2500), p(2500, 2500), p(2500, -2500), p(-2500, -2500), 0xffffff)
  const water = b.mesh(createMaterial(city.world, waterFrag, city.world.water))
  bindSwell(water.material, t.index === 1)
  city.world.road.add(water)
  return water
}

export { buildBay } from './harbour'
export { buildPlants } from './refinery'

export function buildSky(city: City, t: Track, clear: ClearLot, attach?: AttachFixture) {
  // The roof gardens reuse the street trees. Circuit.dispose owns the atlas.
  city.world.uniforms.uCurb.value ??= streetAtlas()
  const sites = towerLots(t, clear)
  const addresses = new Map(sites.map(site => [site.id, site]))
  for (let section = 0; section < 12; section++) {
    const b = new Batch()
    feeder(b, t, section)
    for (let id = section * 8; id < (section + 1) * 8; id++) {
      const site = addresses.get(id)
      if (!site) continue
      skyTower(b, site)
      if ((id % 7 === 4 || id % 13 === 7) && id !== 11) {
        const w = site.width * 0.65
        const middle = Math.min(site.y - w - 7, t.at((id * t.length) / 96).y + (id === 67 ? 12 : 18))
        const screen = place(site, 0, middle - site.y, site.width * 0.5 + 0.38)
        billboard(b, ...screen, w, w * 2, site.yaw, id % 4 === 1 ? -4 : -1, 0.84)
      }
      // Most galleries run beside the viaduct. The three cross-street
      // links are higher than any crest, gantry or suspension hoop.
      const crossing = id === 18 || id === 52 || id === 66
      if (crossing || id % 3 === 0) {
        const other = addresses.get(crossing ? id + 1 : id - 2)
        if (other) skywalk(b, site, other)
      }
    }
    city.batch(b)
  }
  for (const block of skylineDistricts(t, sites, clear)) city.batch(block)
  // Only the rings travel with the ribbon during a wall ride.
  for (const [start, count, spacing] of suspensionRings) {
    const b = new Batch()
    ringSpan(b, t, start, count, spacing)
    const rings = city.batch(b)
    attach?.(rings)
  }
}
