import type { Theme } from './catalog'
import { clamp, mix, smooth } from './math'
import type { Race } from './race'
import type { Track } from './track'
import type { Vehicle } from './vehicle'

export type DreamGap = {
  id: 1 | 2
  warning: number
  start: number
  end: number
  left: number | null
  right: number
  respawn: number
}
export type DreamRoute = 'left' | 'right'
export const dreamRescueSeconds = 0.6
export const dreamRescueOffset = 4

type Span = [start: number, end: number]
type Pad = { index: number; s?: number; offset?: number }

function gap(id: 1 | 2, warning: number, start: number, end: number, respawn: number): DreamGap {
  return { id, warning, start, end, left: id === 1 ? null : -3, right: 1.5, respawn }
}

function layout(plan: {
  wall: Span
  ceiling: Span
  descent: Span
  home: Span
  gaps: readonly [DreamGap, DreamGap]
  sign: Pad
  split: Pad
}) {
  const turn = ([start, end]: Span, from: number, to: number) => ({ start, end, from, to })
  const wall = turn(plan.wall, 0, 90)
  const ceiling = turn(plan.ceiling, 90, 180)
  const descent = turn(plan.descent, 180, 90)
  const home = turn(plan.home, 90, 0)
  return {
    wall,
    ceiling,
    descent,
    home,
    surfaces: [[], [wall, turn(plan.descent, 90, 0)], [wall, ceiling, descent, home]],
    gaps: plan.gaps,
    radio: plan.gaps[0].start - 75,
    signPad: plan.sign.index,
    splitPad: plan.split.index,
    pads: [plan.sign, plan.split],
  }
}
export type DreamLayout = ReturnType<typeof layout>

// All stations are metres along the actual 3D centre line. Choose the
// openings on readable stretches clear of portals, gantries and sharp turns.
// The two marked pads occupy the same positions on all three laps.
const layouts: Partial<Record<Theme, DreamLayout>> = {
  night: layout({
    wall: [450, 650],
    ceiling: [1370, 1640],
    descent: [1950, 2160],
    home: [2510, 2720],
    gaps: [gap(1, 320, 675, 740, 570), gap(2, 1980, 2320, 2390, 2220)],
    sign: { index: 1 },
    split: { index: 4 },
  }),
  // Cross the high bridge upside down. Split after the S-bend on the way back.
  sunset: layout({
    wall: [480, 710],
    ceiling: [1590, 1880],
    descent: [2360, 2620],
    home: [3400, 3680],
    gaps: [gap(1, 380, 760, 840, 650), gap(2, 2570, 2970, 3050, 2860)],
    sign: { index: 1, offset: -4.8 },
    split: { index: 4, s: 3010, offset: -4.8 },
  }),
  // Both openings are outside. Invert on approach to the third tunnel.
  underground: layout({
    wall: [500, 720],
    ceiling: [1280, 1550],
    descent: [2020, 2240],
    home: [2890, 3150],
    gaps: [gap(1, 355, 745, 815, 635), gap(2, 1995, 2335, 2400, 2225)],
    sign: { index: 1, s: 772, offset: -4.7 },
    split: { index: 4, s: 2370, offset: -4.5 },
  }),
  // Leave room for the first crest and the illuminated hoops. The fork
  // belongs on the high viaduct, before the tight downhill sequence.
  sky: layout({
    wall: [515, 760],
    ceiling: [1310, 1600],
    descent: [2090, 2380],
    home: [4200, 4520],
    gaps: [gap(1, 430, 810, 875, 705), gap(2, 2950, 3350, 3435, 3240)],
    sign: { index: 1, s: 836, offset: -4.6 },
    split: { index: 5, s: 3388, offset: -4.4 },
  }),
}

export function dreamLayout(track: Track) {
  const plan = layouts[track.course.id]
  if (!plan) throw new RangeError(`No Dream Race layout for ${track.course.id}`)
  return plan
}

export type DreamResult = {
  rescues: number
  resets: number
  routes: (DreamRoute | null)[]
}

export class DreamState implements DreamResult {
  constructor(
    readonly layout: DreamLayout,
    private readonly player: Vehicle
  ) {}

  rescues = 0
  resets = 0
  routes: (DreamRoute | null)[] = [null, null]
  // The HUD and camera follow the player. The pack shares the same timer
  // on each vehicle, including in the seekable replay.
  get rescueRemaining() {
    return this.player.rescueRemaining
  }
  set rescueRemaining(seconds: number) {
    this.player.rescueRemaining = seconds
  }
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
export function dreamMetres(
  race: Pick<Race, 'track' | 'player' | 'lap'>,
  position = race.player.s,
  lap = race.lap
) {
  const metres = clamp(position - (lap - 1) * race.track.length, 0, race.track.length)
  // Adding a lap origin and subtracting it can move an exact station by a
  // few picometres. Keep closed gap boundaries and 5 m HUD steps in sync.
  const station = Math.round(metres)
  return Math.abs(metres - station) < 1e-8 ? station : metres
}

/** The UI shows the destination in degrees during the approach and roll. */
export function dreamTurn(lap: number, metres: number, layout: DreamLayout) {
  // Allow a little margin for the next display frame at maximum speed.
  return layout.surfaces[lap - 1]?.find(turn => metres >= turn.start - 240 && metres <= turn.end)
}

/** Angle in radians. Pure distance sampling also works in photos and on seek. */
export function dreamRoll(lap: number, metres: number, layout: DreamLayout) {
  let degrees = 0
  for (const turn of layout.surfaces[lap - 1] ?? []) {
    if (metres < turn.start) break
    degrees = mix(turn.from, turn.to, smooth(turn.start, turn.end, metres))
  }
  return (degrees * Math.PI) / 180
}

export function dreamGapAt(metres: number, layout: DreamLayout) {
  return layout.gaps.find(gap => metres >= gap.start && metres <= gap.end)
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
