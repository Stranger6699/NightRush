import { type PerspectiveCamera, Vector3 } from 'three'
import { clamp, smooth } from '../game/math'
import type { Race } from '../game/race'
import { profiles } from './carProfile'
import type { CarModel } from './world'

const centre = new Vector3()

// Anchor each name to its own roof, even when several labels overlap.
export function projectDriverTags(
  race: Race,
  cars: Pick<CarModel, 'root' | 'visibility'>[],
  camera: PerspectiveCamera,
  width: number,
  height: number
) {
  const tags = []
  const view = camera.matrixWorldInverse
  const upX = view.elements[4]
  const upY = view.elements[5]
  const font = clamp(height * 0.019, 12, 16)
  const line = Math.ceil(font * 1.65) + 3
  const maxWidth = clamp(width * 0.2, 96, 168)
  for (const [i, driver] of race.all.entries()) {
    if (driver === race.player || !driver.online) continue
    const { playerId, seat } = driver.online
    const tag = { playerId, seat, name: driver.name, x: 0, y: 0, opacity: 0 }
    tags.push(tag)
    const { root, visibility } = cars[i]
    if (!root.visible || !visibility || driver.rescueRemaining) continue
    centre
      .set(0, profiles[driver.model].height + 0.25, 0)
      .applyMatrix4(root.matrixWorld)
      .applyMatrix4(view)
    const depth = -centre.z
    if (depth <= camera.near || depth >= 140) continue
    centre.applyMatrix4(camera.projectionMatrix)
    if (Math.abs(centre.x) > 1 || Math.abs(centre.y) > 1) continue
    // Keep the text upright as the camera rolls in Dream Race.
    // The HUD caps the name at 6em, plus the seat number and padding.
    const span = Math.min(maxWidth, (3.6 + Math.min(6, driver.name.length)) * font)
    tag.x = Math.round((centre.x + 1) * width * 0.5 + upX * (span / 2 + 5))
    tag.y = Math.round((1 - centre.y) * height * 0.5 - upY * (line / 2 + 5))
    tag.opacity = visibility * (1 - smooth(85, 140, depth))
  }
  return tags
}
