import type { Group } from 'three'
import type { Vehicle } from '../game/vehicle'
import { smooth } from '../game/math'

// Bank around the lift pods, not a point on the tarmac. A positive yaw
// rate is a right turn, which is negative roll around the local +Z axis.
// Deriving the whole pose from the recorded frame keeps seeking reversible.
export function poseBike(
  frame: Group,
  time: number,
  reduced: boolean,
  rider?: Pick<Vehicle, 'speed' | 'lean' | 'suspension'>
) {
  const pivot = 0.54
  const speed = Math.abs(rider?.speed ?? 0)
  const bank = -(reduced ? 0.14 : 0.47) * Math.tanh((rider?.lean ?? 0) / 0.045)
  const pitch = reduced ? 0 : 0.74 * (rider?.suspension ?? 0)
  const travel = smooth(0, 55, speed)
  const bob = reduced ? 0 : (0.029 - 0.018 * travel) * Math.sin(time * 2.8)
  const lift = 0.014 + bob + 0.048 * bank * bank
  frame.rotation.set(pitch, 0, bank)
  frame.position.set(pivot * Math.sin(bank), lift + pivot * (1 - Math.cos(bank)), 0)
}
