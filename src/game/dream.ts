import { clamp, mix, smooth } from './math'
import type { Race } from './race'

export const dreamGaps = [
  { id: 1, warning: 320, start: 675, end: 740, left: null, right: 1.5, respawn: 570 },
  { id: 2, warning: 1980, start: 2320, end: 2390, left: -3, right: 1.5, respawn: 2220 },
] as const
export type DreamGap = (typeof dreamGaps)[number]
export type DreamRoute = 'left' | 'right'
export const dreamRescueSeconds = 0.6
export const dreamRescueOffset = 4
export const dreamWall = { start: 450, end: 650, from: 0, to: 90 }
export type DreamResult = {
  rescues: number
  resets: number
  routes: (DreamRoute | null)[]
}

export class DreamState implements DreamResult {
  rescues = 0
  resets = 0
  routes: (DreamRoute | null)[] = [null, null]
  rescueRemaining = 0
  lastRescueAt = -Infinity
  awake = false

  result(): DreamResult {
    return { rescues: this.rescues, resets: this.resets, routes: [...this.routes] }
  }

  restore(result: DreamResult & { lastRescueAt: number }) {
    this.rescues = result.rescues
    this.resets = result.resets
    this.lastRescueAt = result.lastRescueAt
    this.routes[0] = result.routes[0]
    this.routes[1] = result.routes[1]
  }
}

// The completed laps are authoritative. Backing over a line must never
// show the end of the next stage, or rewind the player to a previous one.
export function dreamMetres(race: Pick<Race, 'track' | 'player' | 'lap'>) {
  return clamp(race.player.s - (race.lap - 1) * race.track.length, 0, race.track.length)
}

const surfaces = [
  [],
  [dreamWall, { start: 1950, end: 2160, from: 90, to: 0 }],
  [
    dreamWall,
    { start: 1370, end: 1640, from: 90, to: 180 },
    { start: 1950, end: 2160, from: 180, to: 90 },
    { start: 2510, end: 2720, from: 90, to: 0 },
  ],
]

/** The UI shows the destination in degrees during the approach and roll. */
export function dreamTurn(lap: number, metres: number) {
  // Allow a little margin for the next display frame at maximum speed.
  return surfaces[lap - 1]?.find(turn => metres >= turn.start - 240 && metres <= turn.end)
}

/** Angle in radians. Pure distance sampling also works in photos and on seek. */
export function dreamRoll(lap: number, metres: number) {
  let degrees = 0
  for (const turn of surfaces[lap - 1] ?? []) {
    if (metres < turn.start) break
    degrees = mix(turn.from, turn.to, smooth(turn.start, turn.end, metres))
  }
  return (degrees * Math.PI) / 180
}

export function dreamGapAt(metres: number) {
  return dreamGaps.find(gap => metres >= gap.start && metres <= gap.end)
}

export function dreamSide(gap: DreamGap, offset: number): DreamRoute | null {
  if (offset >= gap.right) return 'right'
  if (gap.left !== null && offset <= gap.left) return 'left'
  return null
}

/** Clip the whole movement to the closed gap interval, in either direction.
 * A legal crossing stays on one side at both clipped endpoints. A sideways
 * move through the missing strip is unsafe even with two legal endpoints. */
export function sweepDreamGap(
  gap: DreamGap,
  s0: number,
  x0: number,
  s1: number,
  x1: number
): DreamRoute | 'fall' | undefined {
  if (Math.max(s0, s1) < gap.start || Math.min(s0, s1) > gap.end) return
  if (s1 !== s0) {
    const a = (clamp(s0, gap.start, gap.end) - s0) / (s1 - s0)
    const b = (clamp(s1, gap.start, gap.end) - s0) / (s1 - s0)
    const dx = x1 - x0
    if (b !== 1) x1 = x0 + b * dx
    x0 += a * dx
  }
  const side = dreamSide(gap, x0)
  return side && side === dreamSide(gap, x1) ? side : 'fall'
}
