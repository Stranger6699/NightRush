import { TextureLoader, type Texture } from 'three'
import type { Track } from '../game/track'

// A window can show a course that isn't on today's route. Use a small
// in-engine landmark shot instead of building the unused circuit in memory.
export async function loadRiftVistas(missing: readonly Track[]): Promise<Map<Track, Texture[]>> {
  const loader = new TextureLoader()
  const shots = await Promise.allSettled(missing.map(track => loader.loadAsync(`./art/rift-${track.index}.webp`)))
  const images = new Map<Track, Texture[]>()
  for (const [i, result] of shots.entries()) {
    // On a partial installation, keep using the live circuit captures.
    if (result.status === 'rejected') continue
    // The custom road shaders already work in display RGB, just like the
    // captured WebP pixels. Keep Three's default raw texture sampling.
    images.set(missing[i], [result.value])
  }
  return images
}
