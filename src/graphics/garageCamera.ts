import { isHoverBike } from '../game/catalog'
import { carGeometry } from './body'
import { profiles } from '../showroom/models/chassis'

export const showroomFov = 33
export const orbitElevation = 0.18
export type GarageArea = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>

// Fit the actual car into the space between the controls. A vertex describes
// a horizontal circle when the camera orbits it. Fit the entire circle so the
// distance stays constant during a turn, even for a long nose or a tall rider.
// Run on model and layout changes only. All meshes come from the geometry cache.
export function garageCamera(
  model: number,
  area: GarageArea,
  width: number,
  height: number,
  base?: { radius: number; depth: number }
) {
  const pad = Math.min(area.width, area.height) * 0.035
  const focal = height / Math.tan((showroomFov * Math.PI) / 360)
  const x = focal / Math.max(1, area.width - 2 * pad)
  const y = focal / Math.max(1, area.height - 2 * pad)
  const sin = Math.sin(orbitElevation)
  const cos = Math.cos(orbitElevation)
  const horizontal = Math.hypot(x, cos)
  const high = Math.abs(cos - y * sin)
  const low = cos + y * sin
  let top = -Infinity,
    bottom = -Infinity,
    side = -Infinity
  // The lowest and widest rim must fit in a room preview, including when
  // a narrow phone is rotated. The solo garage has no turntable.
  if (base) {
    side = base.radius * horizontal
    bottom = base.radius * low + base.depth * (y * cos - sin)
    top = base.radius * high
  }
  const { body, glass, wheel } = carGeometry(model)
  const p = profiles[model]
  // Include the full hover excursion from poseBike, even when motion is reduced.
  const lift = isHoverBike(model) ? 0.044 : 0
  const drop = isHoverBike(model) ? 0.016 : 0
  for (const mesh of [body, glass, wheel]) {
    if (!mesh) continue
    const positions = mesh.getAttribute('position')
    for (let i = 0; i < positions.count; i++) {
      let dx = positions.getX(i),
        dy = positions.getY(i),
        dz = positions.getZ(i)
      if (mesh === wheel) {
        dx += p.trackHalf
        dy = Math.max(0, dy + p.hubHeight)
        dz = Math.max(Math.abs(dz + p.frontAxle), Math.abs(dz + p.rearAxle))
      }
      const radius = Math.sqrt(dx * dx + dz * dz)
      // Each edge of the perspective frustum puts a lower bound on distance.
      side = Math.max(side, radius * horizontal + (dy + lift) * sin)
      top = Math.max(top, radius * high + (dy + lift) * (sin + y * cos))
      bottom = Math.max(bottom, radius * low + (dy - drop) * (sin - y * cos))
    }
  }
  // Aim at the height that leaves equal clearance above and below the car.
  const aim = (top - bottom) / (2 * y * cos)
  return {
    aim,
    distance: Math.max(side, (top + bottom) / 2) - aim * sin,
    shiftX: (area.left + area.width / 2) / width - 0.5,
    shiftY: 0.5 - (area.top + area.height / 2) / height,
  }
}
