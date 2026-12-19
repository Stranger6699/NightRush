import type { Race } from '../src/game/race'
import { dreamMetres } from '../src/game/dream'
import { angleDiff, clamp, mix, randomSource, smooth } from '../src/game/math'
import { idleInput } from '../src/game/vehicle'

// A deterministic driver for end-to-end simulation runs. No direct changes to
// the world or the car. It only steers, uses the pedals and activates boost.
export function testDriver(r: Race, drift = false, boost = true, lane = 0) {
  const p = r.player,
    t = r.track,
    v = p.speed
  const input = idleInput()
  const d = Math.max(12, v * 0.45)
  const a = t.at(p.s + d, lane)
  const k = t.node(p.s + d * 0.55).curvature
  const correction = angleDiff(p.heading, Math.atan2(a.x - p.x, p.z - a.z))
  const angularLimit = Math.min(1.39, (58 + v * 0.13) / Math.max(v, 1)) * p.spec.grip
  input.steer = clamp((2.75 * correction + k * v * 0.24) / angularLimit, -1, 1)
  let cap = Infinity
  for (let i = 2; i < 115; i += 8) {
    cap = Math.min(cap, Math.sqrt(58 / Math.max(0.0001, Math.abs(t.node(p.s + i).curvature)) + 46 * i))
  }
  input.gas = v < cap + 0.5 ? 1 : 0
  input.brake = v > cap + 2 ? 1 : 0
  input.handbrake = drift && Math.abs(k) > 0.004 && v > 23
  if (input.handbrake)
    input.steer = Math.abs(input.steer) > 0.38 ? input.steer : Math.sin(r.elapsed * 3.3) > 0 ? 0.7 : -0.7
  input.nitro = boost && cap > 87 && v > 20
  return input
}

// Share the same steering targets across the rule tests, browser and balance runs.
// Only the first attempt at a cut deliberately aims into the void.
export function dreamDriver({ falls = false, left = false, sign = false, expert = false } = {}) {
  const chase = expert && expertDriver()
  return (race: Race) => {
    const { layout, rescues } = race.dream!
    const [first] = layout.gaps
    const s = dreamMetres(race)
    let lane = 0
    if (sign && race.lap < 3 && s > first.warning + 50 && s < first.end + 35)
      lane = race.track.pads[layout.signPad].offset
    const gap = race.lap === 3 && layout.gaps.find(g => s >= g.warning && s < g.end + 30)
    if (chase && !gap) return chase(race)
    if (gap) {
      if (falls && rescues < gap.id) lane = gap.id === 1 ? -6 : 0
      else lane = gap.id === 2 && left ? -5.5 : 6
    }
    return testDriver(race, false, true, lane)
  }
}

// A keyboard player can only tap, hold and release. Sample the road about
// seven times per second and apply each decision after a short reaction delay.
export function keyboardDriver(seed: number, novice = false) {
  const random = randomSource(seed)
  let frame = 0,
    next = 0
  let held = idleInput()
  const pending: { frame: number; input: typeof held }[] = []
  return (race: Race) => {
    if (frame >= next) {
      const t = race.track,
        p = race.player,
        v = Math.max(5, p.speed)
      const input = idleInput()
      const d = Math.max(22, v * (novice ? 0.63 : 0.58))
      const point = t.at(p.s + d)
      const k = t.node(p.s + d * 0.5).curvature
      const error = (random() - 0.5) * 2 * (novice ? 0.031 : 0.018)
      const angle = angleDiff(p.heading, Math.atan2(point.x - p.x, p.z - point.z)) + error
      const steer = (2.46 * angle + 0.17 * k * v) / Math.min(1.37, 68 / v)
      input.steer = Math.abs(steer) > (novice ? 0.36 : 0.34) ? Math.sign(steer) : 0
      input.gas = 1
      if (!novice) {
        input.nitro = race.elapsed > 4 && Math.abs(angle) < 0.16 && Math.abs(k) < 0.007
        const turn = t.nextTurn(p.s, v * 1.42)
        if (turn && Math.abs(turn.k) > 0.89 && v > 76) {
          input.brake = 1
          input.gas = 0
          input.nitro = false
        }
      }
      const delay = Math.round((novice ? 19 : 13) * (0.8 + random() * 0.4))
      pending.push({ frame: frame + delay, input })
      next = frame + Math.round((novice ? 24 : 17) * (0.78 + random() * 0.44))
    }
    while (pending.length && pending[0].frame <= frame) held = pending.shift()!.input
    frame++
    return held
  }
}

// Expert reference line. Aim for the apex and boost strips using an analog
// stick with held inputs, applying the handbrake only on tight turns.
export function expertDriver() {
  let held = idleInput(),
    frame = 0
  return (race: Race) => {
    if (frame++ % 9) return held
    const t = race.track,
      p = race.player,
      v = p.speed
    const distance = Math.max(23, v * 0.48)
    const ahead = p.s + distance
    let lane = clamp(t.node(ahead).curvature * 260, -4.5, 4.5)
    for (const pad of t.pads) {
      const gap = t.delta(ahead, pad.s)
      if (gap > -65 && gap < 90) {
        const weight = smooth(-65, -14, gap) * (1 - smooth(10, 90, gap))
        lane = mix(lane, pad.offset, weight)
      }
    }
    const goal = t.at(ahead, lane)
    const error = angleDiff(p.heading, Math.atan2(goal.x - p.x, p.z - goal.z))
    const limit = Math.min(1.39, (58 + 0.13 * v) / Math.max(v, 1)) * p.spec.grip
    const k = t.node(p.s + 0.5 * distance).curvature
    const steer = (2.75 * error + 0.24 * k * v) / limit
    let cap = Infinity
    for (let i = 5; i <= 150; i += 8) {
      const curve = Math.max(0.0001, Math.abs(t.node(p.s + i).curvature))
      cap = Math.min(cap, Math.sqrt((92 * p.spec.grip) / curve + 54 * i))
    }
    held = {
      steer: clamp(steer, -1, 1),
      gas: v < cap + 1 ? 1 : 0,
      brake: v > cap + 3 ? 1 : 0,
      handbrake: Math.abs(steer) > 0.77 && v > 40,
      nitro: v < cap - 4 && p.nitro > 0 && v < (1.21 * p.spec.top) / 3.6,
    }
    return held
  }
}

// Neon Central, R7, standard two-lap grid. Press gas 100 ms before green,
// draft before boosting, then use the handbrake in the first lap's left bend.
export function centralPursuitDriver(race: Race) {
  const s = race.player.s
  return testDriver(race, s >= 850 && s < 1050, race.elapsed >= 4)
}
