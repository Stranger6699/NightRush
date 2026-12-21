import type { Group, Quaternion, Vector3, Vector4 } from 'three'
import { clamp, smooth } from '../game/math'
import type { Vehicle } from '../game/vehicle'

// The chassis points down local -Z. Undo its slip before applying the
// road pitch and bank so rain, particles and camera streaks agree.
export function travelVector(out: Vector3, driver: Vehicle, rotation: Quaternion) {
  return out
    .set(-Math.sin(driver.slip), 0, -Math.cos(driver.slip))
    .applyQuaternion(rotation)
    .multiplyScalar(driver.speed)
}

// Positive slip brings air in from the left. Free air leaves along the
// relative wind. The faster exhaust core bends only partway towards it.
export function windSlope(slip: number) {
  return Math.tan(clamp(slip, -0.75, 0.75))
}

export function jetAxis(out: Vector3, driver: Vehicle, side: number) {
  const drift = 0.21 * Math.sin(driver.slip) * clamp(driver.speed / 85)
  return out.set(side * 0.022 + drift, 0.019, 1)
}

// Road lights live in the unbanked track frame. Apply just the chassis
// motion here. Store the projected jet slope beside each nozzle's XYZ.
export function jetMount(
  out: Vector4,
  point: Vector3,
  frame: Group,
  mount: Vector4,
  driver: Vehicle,
  side: number
) {
  point
    .set(side * mount.x, mount.y, mount.z)
    .applyQuaternion(frame.quaternion)
    .add(frame.position)
  out.set(point.x, point.y, point.z, 0)
  const axis = jetAxis(point, driver, side).applyQuaternion(frame.quaternion)
  out.w = axis.x / axis.z
}

// Compress the square-law response for visibility at city speeds.
export function airGlow(speed: number) {
  return smooth(0, 24, speed) * (0.59 + 0.41 * clamp((speed / 74) ** 2))
}
