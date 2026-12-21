import { rockClearance, type rockAt } from '../game/auroraDanger'
import { smooth } from '../game/math'
import type { Vehicle } from '../game/vehicle'

type Rock = NonNullable<ReturnType<typeof rockAt>>

// Use poses, not a timer started by the renderer. Parked cars can stay in
// contact after the impact decays, and a replay can start mid-collision.
export function rockContact(drivers: readonly Vehicle[], rock: Rock) {
  let contact: { car: Vehicle; right: number; radius: number; loss: number } | undefined
  let nearest = rock.radius
  for (const car of drivers) {
    if (car.eliminatedAt || Math.abs(car.track.delta(car.s, rock.s)) > 13) continue
    const { right, forward, distance } = rockClearance(car, car.s, car.offset, rock)
    // Keep a broken rock in pieces until the trailing camera clears it.
    // Only extend the local driver's wake. Following racers still see an
    // intact obstacle as soon as the lead car is physically clear.
    let clearance = distance
    const damaged = car.collision > 0 || (right < 0 ? car.damageLeft : car.damageRight) > 0
    if (car === drivers[0] && damaged && car.speed >= 0 && forward < -car.halfLength) {
      const behind = -forward - car.halfLength
      const beyondCamera = Math.max(0, -forward - 9.6)
      clearance = Math.sqrt(Math.max(0, distance ** 2 - behind ** 2 + beyondCamera ** 2))
    }
    if (clearance >= nearest) continue
    nearest = clearance
    // Retain the solid core at the falling rock's true position. Leave a
    // little room for its jagged corners once the outer shell cracks off.
    const radius = clearance * (1 - 0.17 * smooth(0, 0.23, rock.radius - clearance))
    contact = { car, right, radius, loss: 1 - radius / rock.radius }
  }
  return contact
}
