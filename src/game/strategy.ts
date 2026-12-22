import { clamp, mix, smooth } from './math'
import { opponents } from './catalog'
import type { DreamLayout } from './dream'
import type { Vehicle } from './vehicle'

// Ratings follow stable driver identities even when the grid changes.
const styles = {
  KIRA: { pace: 1, duel: 1, launchDelay: 0, cooldown: 5.3, pursuit: 0.05 },
  零介: { pace: 0.978, duel: 1.015, launchDelay: 0.29, cooldown: 3.2, pursuit: 0.095 },
  SORA: { pace: 0.956, duel: 0.96, launchDelay: 0.58, cooldown: 6.3, pursuit: 0.25 },
  阿焰: { pace: 0.934, duel: 1, launchDelay: 0.87, cooldown: 6.8, pursuit: 0.03 },
  VEX: { pace: 0.912, duel: 0.95, launchDelay: 1.16, cooldown: 7.3, pursuit: 0.12 },
}

export const strategies = opponents.map(o => ({ ...styles[o.name], name: o.name }))
type Driver = (typeof strategies)[number]['name']

// Set the preferred line before accounting for traffic. A short look ahead
// and a glance back distinguish the entry, apex and exit of the same bend.
export function racingLine(name: Driver, car: Vehicle, home: number, k: number, difficulty: number) {
  const { track, s, speed } = car
  const limit = track.half - 2.56
  let target = home + k * 141
  let padWeight = 0.78
  switch (name) {
    case 'KIRA': {
      const next = track.node(s + speed * 0.84).curvature
      target = 2.25 + clamp((k + next) * 53, -1.2, 1.2)
      padWeight = 0.28
      break
    }
    case '零介':
      if (track.course.id === 'underground') {
        target = clamp(k * 420, -4.7, 4.7)
        padWeight = 0.24
      } else target = home * 0.58 + k * 216
      break
    case '阿焰': {
      const last = track.node(s - speed * 0.27).curvature
      const exit = smooth(0.006, 0.011, Math.abs(last)) * (1 - smooth(0.003, 0.007, Math.abs(k)))
      target = mix(clamp(k * 680, -6.6, 6.6), -Math.sign(last) * 5.5, exit)
      padWeight = 0.36
      break
    }
  }
  if (difficulty > 0) {
    for (const pad of track.pads) {
      const gap = track.delta(s, pad.s)
      if (gap > -2 && gap < Math.max(24, speed * 1.34) && Math.abs(target - pad.offset) < 2.8 + difficulty) {
        target = mix(target, pad.offset, padWeight)
      }
    }
  }
  return clamp(target, -limit, limit)
}

// Use the driver's own progress. Someone a lap down still has the intact
// road, even when the race leader is already at the broken sign.
export function dreamLines(name: Driver, car: Vehicle, layout: DreamLayout, line: number) {
  const { track } = car
  const metres = car.s - 2 * track.length
  if (metres < layout.gaps[0].warning) return
  const gap = layout.gaps.find(g => metres >= g.warning && metres <= g.end + car.halfLength)
  if (!gap) return

  // Prefer two lines on the wide side. Include both shoulders so a stopped
  // car in the middle still leaves a passing line on the narrowest track.
  const rail = track.half - 1.55
  const inner = gap.right + 1.6
  const outer = inner + 3.7
  const right = clamp(line, inner, outer)
  const lanes = [right, inner, outer, gap.right + 0.5, rail]
  if (gap.left === null) return { apex: right, lanes }

  // Aim through the pad even on Neon Central, where its centre is right by
  // the broken edge. Commit to the nearer side with about 1.7 seconds
  // left at top speed. A late tow must not drag us across the missing road.
  const left = Math.min(gap.left - 1.5, track.pads[layout.splitPad].offset)
  const narrow = [left, gap.left - 0.5, -rail]
  if (metres >= gap.start - 190) {
    return car.offset < (gap.left + gap.right) / 2 ? { apex: left, lanes: narrow } : { apex: right, lanes }
  }
  lanes.push(...narrow)
  const attack = name === '零介' || name === '阿焰' || (name === 'VEX' && line < gap.left)
  return { apex: attack ? left : right, lanes }
}

// Return the requested seconds of boost. A zero keeps the tank in reserve.
export function burstDuration(name: Driver, car: Vehicle, speedFraction: number, cooldown: number) {
  const phase = (car.s / car.track.length) % 1
  const fuel = car.nitro / 29
  if (name === 'SORA' && car.track.course.id === 'sunset') {
    // The last cable bridge starts at 88.8%. Commit just before its
    // first pylon so the 94% pad can take over as the shot runs out.
    if (phase >= 0.88 && phase < 0.92) return Math.min(2.25, fuel)
    return phase < 0.58 && speedFraction >= 0.95 && car.nitro >= 46 ? Math.min(1.7, (car.nitro - 28) / 29) : 0
  }
  if (name === 'VEX') {
    if (phase >= 0.83) return speedFraction > 0.88 ? Math.min(2.6, fuel) : 0
    if (phase >= 0.58 || car.nitro < 57) return 0
  }
  if (name === '零介') {
    const exit =
      car.track.course.id === 'underground' &&
      Math.abs(car.track.node(car.s - car.speed * 0.34).curvature) > 0.009 &&
      Math.abs(car.track.node(car.s + car.speed * 0.42).curvature) < 0.007
    if (exit && speedFraction >= 0.82) return Math.min(1.15, fuel)
    if (cooldown < 6) return 0
  }
  return speedFraction >= 0.95 ? Math.min(1.98, fuel) : 0
}

export function leadsForward(car: Vehicle) {
  return (
    !car.finish &&
    !car.eliminatedAt &&
    !car.rescueRemaining &&
    car.speed > 20 &&
    Math.cos(car.heading - car.track.node(car.s).yaw) > 0
  )
}

// A car on another lap cannot provide charge through the start line.
export function wakeStrength(follower: Vehicle, leader: Vehicle) {
  if (follower.track !== leader.track) return 0
  const gap = leader.s - follower.s
  if (gap <= 4 || gap >= 42 || follower.speed <= 20 || !leadsForward(leader)) return 0
  return (1 - smooth(0.95, 3.15, Math.abs(follower.offset - leader.offset))) * (1 - smooth(14, 42, gap))
}

// VEX follows a tow only when there is still room to pull out. At high
// closing speeds the normal overtaking planner takes precedence.
export function draftLine(car: Vehicle, drivers: Vehicle[]) {
  if (
    car.speed <= 20 ||
    car.boosting ||
    car.padBoost > 0 ||
    car.nitro >= 95 ||
    (car.s / car.track.length) % 1 >= 0.83
  )
    return
  let nearest = 42,
    lane: number | undefined
  for (const other of drivers) {
    if (other.track !== car.track) continue
    const gap = other.s - car.s
    if (gap < 13 + Math.max(0, car.speed - other.speed) || gap >= nearest || !leadsForward(other)) continue
    nearest = gap
    lane = other.offset
  }
  return lane
}
