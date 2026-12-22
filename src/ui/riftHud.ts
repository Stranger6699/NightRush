import { clamp } from '../game/math'
import type { Race } from '../game/race'

// A lap can be stored in metres on any of the five tracks. Compensate
// for floating-point roundoff at exact percentage boundaries.
export const lapPercent = (fraction: number) => Math.floor(clamp(fraction) * 100 + 1e-7)

// Derive both the live HUD and replay from the displayed pose. This also
// works immediately after a seek, a reconnect or a prediction correction.
export function riftReadout(race: Race) {
  const route = race.rift
  if (!route) return
  const p = race.player
  const stage = p.riftStage
  const gate = route.gates[stage]
  const fraction = p.s / p.track.length - (race.lap - 1)
  const distance = gate ? gate.s - p.s : Infinity
  const range = clamp(p.speed * 3.4, 105, 260)
  return {
    percent: lapPercent(fraction),
    approach:
      gate && !race.wrongWay && distance >= 0 && distance <= range && !p.finish
        ? { target: gate.to.course.name, metres: Math.ceil(distance), proximity: 1 - distance / range }
        : undefined,
  }
}

export type RiftApproach = NonNullable<NonNullable<ReturnType<typeof riftReadout>>['approach']>
