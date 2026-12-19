import { Mesh, type ShaderMaterial, TextureLoader, Uniform, Vector2, Vector4 } from 'three'
import { dreamLayout, dreamRoll } from '../game/dream'
import type { Track } from '../game/track'
import { buildDreamRoad, dreamSignPose } from './dreamRoad'
import { createMaterial, type World } from './world'
import dreamSign from './dreamSign.svg'
import dreamFrag from './shaders/dreamRoad.frag?raw'

export { dreamColumns, dreamCameraCeiling } from './dreamRoad'
export { default as dreamSurface } from './shaders/dreamSurface.glsl?raw'

// Build the broken deck and all its lights once, including when restarting
// on the same circuit. Ordinary races pay neither the draw nor shader cost.
export async function buildDeck(world: World, track: Track, surface: ShaderMaterial, intact: Mesh) {
  const layout = dreamLayout(track)
  const { gaps, ceiling } = layout
  const image = new TextureLoader().loadAsync(dreamSign)
  const { pieces, deck } = buildDreamRoad(track)
  const art = await image
  if (!intact.parent) {
    // A cancelled loading screen may already have switched to the garage.
    deck.dispose()
    art.dispose()
    return
  }
  const broken = new Mesh(deck, surface)
  broken.onBeforeRender = intact.onBeforeRender
  broken.renderOrder = intact.renderOrder
  broken.frustumCulled = false
  world.road.add(broken)
  art.anisotropy = 4
  const { centre, height, road } = dreamSignPose(track)
  const state = new Vector4()
  const shared = { uDreamDeck: new Uniform(state), uDreamArt: new Uniform(art) }
  Object.assign(surface.uniforms, shared, {
    uDreamSign: new Uniform(new Vector4(centre[0], centre[2], road.rx, road.rz)),
    uDreamSize: new Uniform(new Vector2(centre[1], height)),
    uDreamGaps: new Uniform(gaps.map(g => new Vector4(g.start, g.end, g.left ?? -track.half, g.right))),
    uDreamWarning: new Uniform(new Vector2(gaps[0].warning, gaps[1].warning)),
    uDreamCeiling: new Uniform(new Vector2(ceiling.start, ceiling.end)),
    uDreamPads: new Uniform(new Vector2(layout.signPad, layout.splitPad)),
  })
  surface.defines.DREAM_ROAD = 1
  surface.needsUpdate = true
  const material = createMaterial(world, dreamFrag, shared)
  material.uniforms.uRoadRain = surface.uniforms.uRoadRain
  const parts = pieces.map(({ batch, underground, ...part }) => {
    const mesh = batch.mesh(material)
    // Mirrors can draw the sign before the road. Sample rain at the same
    // instant so toggling the setting while paused also clears the sign.
    mesh.onBeforeRender = intact.onBeforeRender
    // Only objects above the deck belong in the planar reflection pass.
    const parent = underground ? world.road : world.city
    parent.add(mesh)
    return { ...part, mesh }
  })
  return {
    pose(lap: number, metres: number, reduce: boolean, low: boolean, elapsed: number) {
      const angle = reduce ? 0 : dreamRoll(lap, metres, layout)
      state.set(lap, -Math.sin(angle), -Math.cos(angle), reduce ? 0 : elapsed)
      intact.visible = lap !== 3
      broken.visible = lap === 3
      const distance = low ? 170 : 270
      for (const part of parts) {
        part.mesh.visible =
          lap >= part.lap &&
          lap <= (part.lastLap ?? 3) &&
          metres >= part.from - distance &&
          metres <= part.to + distance
        if (part.lowCount) part.mesh.geometry.setDrawRange(0, low ? part.lowCount : Infinity)
      }
    },
    dispose() {
      broken.removeFromParent()
      broken.geometry.dispose()
      art.dispose()
      material.dispose()
      for (const part of parts) {
        part.mesh.removeFromParent()
        part.mesh.geometry.dispose()
      }
    },
  }
}
