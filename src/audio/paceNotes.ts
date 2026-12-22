import { dreamMetres, dreamTurn } from '../game/dream'
import type { HazardWarning } from '../game/auroraDanger'
import type { Race } from '../game/race'
import type { Turn } from '../game/track'
import type timings from './voice/zh.json'

export type VoiceBank = typeof timings
export type Clip = keyof VoiceBank
export type Call = { cue: Clip; prefix?: Clip }

const bend = (turn: Turn) => `${turn.k < 0 ? 'left' : 'right'}${turn.grade}` as const

function avoidance({ side, kind }: HazardWarning): Clip {
  // The sign identifies the obstruction. Say which way to avoid it.
  if (kind === 'avalanche') return 'avalanche'
  if (kind === 'rock') return side < 0 ? 'rockRight' : 'rockLeft'
  return side < 0 ? 'iceRight' : side > 0 ? 'iceLeft' : 'ice'
}

// Ask only when the voice channel is free. Read the current approach again
// instead of queuing distances that will be out of date by the end of a call.
export class PaceNotes {
  private turn = -Infinity
  private stage = -1
  private interrupted = false
  private following?: Turn
  private hazard = -Infinity
  private surface = -Infinity
  private gap = -Infinity
  private finish = false
  private wrongSince?: number
  private lastWrong = -Infinity

  constructor(readonly race: Race) {}

  // A pause can cut off the distance before the driver hears the direction.
  // Re-check the current HUD on resume. Never repeat the old metre count.
  interruptTurn() {
    this.interrupted = true
  }

  next(bank: VoiceBank): Call | undefined {
    const r = this.race
    const p = r.player
    if (r.rift && p.riftStage !== this.stage) {
      // Stations are local to the current road. A shorter destination can
      // have lower metre numbers than a bend we have already announced.
      this.stage = p.riftStage
      this.turn = -Infinity
      this.following = undefined
      this.interrupted = false
    }
    if (r.result || p.finish || p.online?.dnf || p.rescueRemaining) return
    if (r.wrongWay) {
      this.wrongSince ??= r.elapsed
      if (r.elapsed - this.wrongSince >= 0.4 && this.wrongSince > this.lastWrong + 5) {
        this.lastWrong = r.elapsed
        return { cue: 'wrong' }
      }
      return
    }
    this.wrongSince = undefined
    if (p.speed < 4) return

    // Use separate absolute stations. A turn and a hazard can share an
    // approach, and prediction corrections can revisit the same sign.
    const warning = r.hazard
    if (warning && warning.distance > 0 && p.s + warning.distance > this.hazard + 0.5) {
      const { distance } = warning
      this.hazard = p.s + distance
      const cue = avoidance(warning)
      if (distance / p.speed >= bank[cue][1] / 1000) return { cue }
    }
    if (p.speed < 14) return
    const speed = Math.max(p.speed, 30)
    if (r.dream) {
      const { layout } = r.dream
      const local = dreamMetres(r)
      const origin = (r.lap - 1) * r.track.length
      const gap = r.lap === 3 && layout.gaps.find(g => local >= g.warning && local < g.start)
      if (gap && gap.start > this.gap) {
        this.gap = gap.start
        const cue = gap.left === null ? 'gapRight' : 'gapCenter'
        if ((gap.start - local) / speed > bank[cue][1] / 1000) return { cue }
      }
      const roll = dreamTurn(r.lap, local, layout)
      if (roll && origin + roll.start > this.surface) {
        this.surface = origin + roll.start
        const cue = roll.to === 0 ? 'level' : roll.to === 180 ? 'invert' : roll.from === 180 ? 'side' : 'wall'
        if ((roll.start - local) / speed > bank[cue][1] / 1000) return { cue }
      }
    }

    if (r.turn && r.turn.s <= this.endOfRoad) return this.approach(r.turn, speed, bank)
    if (r.rift?.gates[p.riftStage]) return
    const remaining = r.length - p.s
    if (!this.finish && remaining < Math.min(180, speed * 2.5) && remaining / speed > 1.2) {
      this.finish = true
      return { cue: 'finish' }
    }
  }

  private get endOfRoad() {
    const { rift, player, length } = this.race
    return rift?.gates[player.riftStage]?.s ?? length
  }

  private nextBend() {
    const { track } = this.race
    const origin = Math.floor(this.turn / track.length) * track.length
    const next = track.turns.find(t => origin + t.s > this.turn + 0.5)
    if (next && origin + next.s <= this.endOfRoad) return { ...next, s: origin + next.s }
  }

  private approach(turn: NonNullable<Race['turn']>, speed: number, bank: VoiceBank): Call | undefined {
    const r = this.race
    const same = Math.abs(turn.s - this.turn) < 0.5
    const resume = same && this.interrupted
    if (turn.s > this.turn + 0.5 || resume) {
      this.turn = turn.s
      this.interrupted = false
      this.following = undefined
      const cue = bend(turn)
      const seconds = turn.distance / speed
      const duration = bank[cue][1] / 1000
      if (seconds < duration + 0.05) return
      this.following = this.nextBend()
      // Save airtime for moving hazards and changes of surface. Otherwise
      // leave at least half a second after a full distance + direction.
      const busy = r.storm || (r.dream && r.lap > 1)
      const prefix = `m${Math.round(turn.distance / 10) * 10}` as Clip
      if (!resume && (!busy || speed < 55) && bank[prefix] && seconds > duration + bank[prefix][1] / 1000 + 0.58)
        return { prefix, cue }
      return { cue }
    }
    // Lead a close pair with "into …" while the HUD still points at the
    // first turn. The next HUD event will then be silent on this channel.
    if (same && this.following) {
      const seconds = (this.following.s - r.player.s) / speed
      const cue = `into_${bend(this.following)}` as const
      if (seconds <= 1.75 && seconds > bank[cue][1] / 1000 + 0.1) {
        this.turn = this.following.s
        this.following = this.nextBend()
        return { cue }
      }
    }
  }
}
