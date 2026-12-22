import { clamp } from '../game/math'
import type { Race } from '../game/race'
import { filter, gain, smoothParam, type Mixer } from './graph'

// Bring the two edges of the crossing into earshot just before the car
// reaches them. Distance drives the sweep, so braking, seeking and a
// prediction correction need no queued sound events to be cancelled.
export class RiftAudio {
  private readonly edges
  private silent = true

  constructor(private readonly mixer: Mixer) {
    const { ctx, drive, white } = mixer
    this.edges = [-1, 1].map(side => {
      const pan = ctx.createStereoPanner()
      pan.connect(drive)
      const level = gain(ctx, pan, 0)
      const band = filter(ctx, level, 'bandpass', 250, 3.2)
      const source = mixer.loop(white, band, 0.87 + side * 0.08)
      return { side, source, level: level.gain, frequency: band.frequency, pan: pan.pan }
    })
  }

  update(race: Race, reduced: boolean) {
    const { player: p, rift, wrongWay } = race
    const gate = rift?.gates[p.riftStage]
    const distance = gate ? gate.s - p.s : Infinity
    const near = wrongWay || p.finish || distance < 0 ? 0 : clamp(1 - distance / clamp(p.speed * 2, 56, 154))
    const amount = near ** 2 * clamp(p.speed / 30)
    if (!amount && this.silent) return
    this.silent = !amount
    const now = this.mixer.ctx.currentTime
    for (const edge of this.edges) {
      smoothParam(edge.level, 0.23 * amount, now, amount ? 0.052 : 0.025)
      if (!amount) continue
      smoothParam(edge.frequency, (275 + 1950 * near ** 3) * (1 + edge.side * 0.08), now, 0.042)
      smoothParam(edge.pan, edge.side * (reduced ? 0.42 : 0.27 + 0.59 * near), now)
    }
  }

  dispose() {
    for (const edge of this.edges) edge.source.stop()
  }
}
