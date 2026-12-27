import type { FrameLimit } from '../game/profile'

export const menuFrameLimit = 60
const roundingMs = 0.2

// Keep fractional refreshes. Restarting an interval from the last paint
// would turn a 60 FPS request into 48 FPS on a 144 Hz screen.
export class FramePacer {
  private deadline = 0
  private last?: number
  private limit = 0
  private sampleStart = 0
  private frames = 0
  fps = 0

  reset() {
    this.last = undefined
  }

  // A parked camera or paused replay has no animation to accumulate.
  // Leave the deadline intact so a short stop can't bypass the limit.
  idle(now: number) {
    if (this.last !== undefined) this.last = now
  }

  // Only the draw loop uses this clock. Return seconds since the last
  // paint or idle tick, including skipped refreshes, or undefined if too early.
  next(now: number, limit: FrameLimit) {
    const period = limit ? 1000 / limit : 0
    if (this.last === undefined || now < this.last || limit !== this.limit) {
      this.limit = limit
      this.deadline = now + period
      this.last = this.sampleStart = now
      this.fps = this.frames = 0
      return 0
    }
    // Allow for rounded animation timestamps. After a stall discard missed
    // deadlines instead of trying to draw several frames in quick succession.
    if (now + roundingMs < this.deadline) return
    this.deadline += period
    if (this.deadline <= now + roundingMs) this.deadline = now + period
    const elapsed = (now - this.last) / 1000
    this.last = now
    this.frames++
    const span = now - this.sampleStart
    if (span >= 550) {
      this.fps = Math.round((this.frames * 1000) / span)
      this.frames = 0
      this.sampleStart = now
    }
    return Math.min(0.12, elapsed)
  }
}
