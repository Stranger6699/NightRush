import { DataTexture } from 'three'
import { lampPower } from '../game/auroraPower'
import { lampStride, tunnelStride } from '../game/roadLighting'
import type { Batch } from './mesh'
import type { RouteLighting } from './routeLighting'

// The untextured fittings can carry a constant circuit address in their UVs.
// A negative V distinguishes them from always-on or unpowered trim.
export function wireLamp(b: Batch, start: number, key: number) {
  b.setUVFrom(start, key, -1, 2)
}

// A single, narrow RGBA texture keeps hundreds of lights in the existing
// batches, without a uniform array or a separate draw per pole. The same
// voltages feed the route's four paint reflections before cars are posed.
export class AuroraGrid {
  readonly texture: DataTexture
  private readonly values: Uint8Array
  private time = NaN
  private seed = 0

  constructor(private readonly route: RouteLighting) {
    const width = Math.ceil(route.track.count / Math.min(lampStride / 2, tunnelStride))
    this.values = new Uint8Array(width * 4)
    this.texture = new DataTexture(this.values, width, 1)
    this.texture.needsUpdate = true
  }

  update(time: number, seed: number, reduced: boolean) {
    // Bake the probes with no transients. Reduced motion leaves the backup
    // circuit alone, with no static arcs suspended in the air.
    if (reduced) time = -Infinity
    if (time === this.time && seed === this.seed) return
    this.time = time
    this.seed = seed
    for (const bank of this.route.lamps) {
      for (const lamp of bank) {
        const voltage = reduced ? 0 : Math.round(255 * lampPower(lamp.key, time, seed))
        this.values[lamp.key] = voltage
        lamp.power = voltage / 255
        if (lamp.sign > 0) {
          // A chalet can trip independently. When the local transformer
          // attempts a restart, nearby windows catch the same weak pulse.
          const feeder = lamp.key + 3
          this.values[feeder] = reduced
            ? 0
            : Math.round(Math.max(0.59 * voltage, 255 * lampPower(feeder, time, seed)))
        }
      }
    }
    this.texture.needsUpdate = true
  }

  dispose() {
    this.texture.dispose()
  }
}
