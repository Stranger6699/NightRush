import { clamp, mix, mod, randomSource, smooth } from './math'
import type { Emit, Vehicle } from './vehicle'

type Side = -1 | 1
export type HazardWarning = {
  kind: 'ice' | 'rock' | 'avalanche'
  distance: number
  side: Side | 0 // obstructed side, or zero for a full-width ice sheet
  intensity: number
}

// Local metres along Aurora Pass. The same map feeds grip, route markers,
// shaders and the rival planner. Leave the tunnels and boost strips clear.
export const icePatches: readonly { start: number; end: number; side: Side | 0 }[] = [
  { start: 350, end: 478, side: 1 },
  { start: 1190, end: 1330, side: -1 },
  { start: 1790, end: 1900, side: 0 },
  { start: 3270, end: 3375, side: 1 },
  { start: 4210, end: 4364, side: 0 },
  { start: 4920, end: 5074, side: -1 },
  { start: 6125, end: 6250, side: 1 },
  { start: 6850, end: 7060, side: -1 },
  { start: 7860, end: 7990, side: 0 },
  { start: 8930, end: 9032, side: 1 },
  { start: 10145, end: 10295, side: -1 },
  { start: 11120, end: 11260, side: 1 },
]

export function iceAt(s: number, offset: number) {
  for (const patch of icePatches) {
    if (s < patch.start) break
    if (s <= patch.end) {
      const edge = Math.min(s - patch.start, patch.end - s)
      return smooth(0, 15, edge) * (patch.side ? smooth(-2, 1, offset * patch.side) : 1)
    }
  }
  return 0
}

// The high bank switches sides at the saddles. The 20 m contour is
// farther back than 51 m on four shallower slopes.
export type Rockfall = { s: number; side: Side; period: number; phase: number; bank?: number }
export const rockfalls: readonly Rockfall[] = [
  { s: 812, side: 1, period: 11, phase: 7.3 },
  { s: 1576, side: -1, period: 9.6, phase: 3.2 },
  { s: 2378, side: 1, period: 11.7, phase: 5.1 },
  { s: 3652, side: -1, period: 9.1, phase: 0.7, bank: 53 },
  { s: 4604, side: 1, period: 10.4, phase: 4.1, bank: 55 },
  { s: 5658, side: -1, period: 12.3, phase: 1.5 },
  { s: 6460, side: 1, period: 9.4, phase: 6.3, bank: 57 },
  { s: 7340, side: -1, period: 10.6, phase: 1.9 },
  { s: 8640, side: 1, period: 10.2, phase: 0.3 },
  { s: 9935, side: -1, period: 11.5, phase: 8.1, bank: 67 },
  { s: 10618, side: 1, period: 10.5, phase: 4.2 },
]
// Seconds since release, shared with the impact sounds and dust effects.
export const rockBounces = [2, 3, 3.55, 3.85] as const
export const rockBreakup = 5.6
const rockLife = rockBreakup + 0.9
const crumble = (age: number) => smooth(rockLife, rockBreakup, age)

// Derive each release from its site and cycle, independent of frame cadence.
// Replay seeks and network corrections reconstruct exactly the same fall.
export function rockAt(site: Rockfall, time: number) {
  const cycle = Math.floor((time - site.phase) / site.period)
  const rand = randomSource(site.s + cycle * 19937)
  const age = time - site.phase - cycle * site.period - rand() * 1.5
  if (age < 0 || age >= rockLife) return
  const radius = 1.15 + rand() * 0.62
  const landing = rockBounces[0]
  const roll = age - landing
  // A two-second ballistic drop, a large loss of momentum on landing,
  // then three shorter arcs. The opposite lane always stays passable.
  const reach =
    roll < 0 ? mix(site.bank ?? 51, 8, age / landing) : mix(8, 0.15 + rand() * 3.4, 1 - Math.exp(-0.94 * roll))
  let lift = landing * landing - age * age
  if (roll >= 0) {
    lift = 0
    for (let i = 1; i < rockBounces.length; i++) {
      if (rockBounces[i] <= age) continue
      lift = (age - rockBounces[i - 1]) * (rockBounces[i] - age)
      break
    }
  }
  return {
    s: site.s,
    offset: reach * site.side,
    height: radius + 4.905 * lift,
    radius,
    age,
    opacity: smooth(0, 0.2, age) * crumble(age),
  }
}

// The last steep snowfield on the left before the observatory. A brief
// surge runs across the centre line, leaving a clear lane on the right.
export const summitSlide = { start: 7604, end: 7706, side: -1 } as const
const slideLife = 11
const slideReach = (age: number) => mix(-100, 3.5, clamp(age / 3.6) ** 1.65)

export function avalancheAt(time: number) {
  const cycle = Math.floor(time / 31)
  const age = time - cycle * 31 - 4 - randomSource(194 + cycle)() * 4
  if (age < 0 || age >= slideLife) return
  const retreat = smooth(8, slideLife, age)
  return {
    age,
    front: slideReach(age) - retreat * 12,
    strength: smooth(0, 1, age) * (1 - retreat),
  }
}

function snowAt(s: number, offset: number, slide: ReturnType<typeof avalancheAt>) {
  if (!slide) return 0
  const edge = Math.min(s - summitSlide.start, summitSlide.end - s)
  return slide.strength * smooth(0, 14, edge) * smooth(-1, 3, slide.front - offset)
}

// Bound the arrival of a car that boosts immediately. Allow 40 m/s² of
// acceleration and 130 m/s of route progress on the inside of a bend.
function earliestArrival(gap: number, speed: number) {
  if (gap <= 0) return 0
  const v = Math.max(0, speed)
  return Math.max(gap / 130, (2 * gap) / (v + Math.sqrt(v * v + 2 * 40 * gap)))
}

// Leave a margin for lifting off the throttle before reaching the far edge.
const projectedExit = (gap: number, speed: number) => gap / Math.max(8, speed) + 0.35

export function hazardAhead(car: Vehicle, time: number): HazardWarning | undefined {
  const s = mod(car.s, car.track.length)
  // Fixed approach distances prevent repeated alerts when the driver
  // brakes, takes a boost or gets nudged near a warning board.
  const look = 210
  const gapToSlide = summitSlide.start - s
  if (s <= summitSlide.end && gapToSlide <= look) {
    const slide = avalancheAt(time)
    // A release still high on the slope must not displace the warning
    // for the full-width ice sheet immediately beyond the snowfield.
    if (
      slide &&
      slideReach(slide.age + projectedExit(summitSlide.end - s, car.speed)) >= -car.track.half &&
      slide.age + earliestArrival(gapToSlide, car.speed) < slideLife
    )
      return {
        kind: 'avalanche',
        side: summitSlide.side,
        distance: Math.max(0, gapToSlide),
        intensity: snowAt(s, car.offset, slide),
      }
  }
  for (const site of rockfalls) {
    const gap = site.s - s
    if (gap < -4 || gap > look) continue
    // Ignore falls still above the car at its expected arrival and those
    // that will crumble before even a boosted car can reach them.
    const rock = rockAt(site, time)
    if (
      rock &&
      rock.age + projectedExit(gap + 4, car.speed) > rockBounces[0] &&
      crumble(rock.age + earliestArrival(gap - 4, car.speed)) > 0.3
    )
      return { kind: 'rock', side: site.side, distance: Math.max(0, gap), intensity: smooth(60, 0, gap) }
  }
  for (const patch of icePatches) {
    if (patch.start - s > look) break
    if (patch.end >= s)
      return {
        kind: 'ice',
        side: patch.side,
        distance: Math.max(0, patch.start - s),
        intensity: iceAt(s, car.offset),
      }
  }
}

// The same oriented box drives contact and the visible breakup. Rotate
// into the driver's frame to count roof clearance on slopes and hit the
// correct panel even when sliding sideways or driving back up the road.
export function rockClearance(
  car: Vehicle,
  s: number,
  offset: number,
  rock: NonNullable<ReturnType<typeof rockAt>>
) {
  const p = car.track.at(s, offset)
  const q = car.track.at(rock.s, rock.offset)
  const dx = q.x - p.x,
    dy = q.y + rock.height - p.y,
    dz = q.z - p.z
  const c = Math.cos(car.yaw),
    k = Math.sin(car.yaw)
  const cp = Math.cos(p.pitch),
    sp = Math.sin(p.pitch)
  const right = dx * c + dz * k
  const along = dx * k - dz * c
  const forward = along * cp + dy * sp
  const height = dy * cp - along * sp
  const x = Math.max(0, Math.abs(right) - car.halfWidth)
  const y = Math.max(0, -height, height - 1.36)
  const z = Math.max(0, Math.abs(forward) - car.halfLength)
  return { right, forward, height, distance: Math.sqrt(x * x + y * y + z * z) }
}

function contactSide(car: Vehicle, s: number, offset: number, rock: ReturnType<typeof rockAt>) {
  if (!rock || rock.opacity <= 0.3) return 0
  const { right, distance } = rockClearance(car, s, offset, rock)
  return distance < rock.radius ? Math.sign(right) || Math.sign(rock.offset) : 0
}

export function slopeHazards(
  car: Vehicle,
  beforeS: number,
  beforeOffset: number,
  time: number,
  dt: number,
  emit: Emit
) {
  if (car.immunity) return
  const s = mod(car.s, car.track.length)
  if (s >= summitSlide.start && s <= summitSlide.end) {
    const flow = snowAt(s, car.offset, avalancheAt(time))
    if (flow) {
      // Deep powder steals momentum and pushes towards the clear lane.
      // Ease the pressure at low speed so a stopped car can pull away.
      const road = car.track.node(s)
      const push = -summitSlide.side * 4 * flow * dt * smooth(0, 14, Math.abs(car.speed))
      car.speed *= Math.exp(-0.69 * flow * dt)
      car.bump(road.rx * push, road.rz * push, 1)
    }
    return
  }
  for (const site of rockfalls) {
    if (Math.abs(site.s - s) > 6) continue
    // Count only the entering edge, even for a parked car under a fall.
    const side = contactSide(car, s, car.offset, rockAt(site, time))
    if (!side || contactSide(car, beforeS, beforeOffset, rockAt(site, time - dt))) return
    const force = 0.34 + 0.48 * smooth(0, 90, Math.abs(car.speed))
    car.speed *= 1 - force * 0.48
    car.bump(-Math.cos(car.yaw) * side * force * 3, -Math.sin(car.yaw) * side * force * 3)
    car.impact(force, side, emit)
    return
  }
}
