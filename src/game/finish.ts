import { angleDiff, clamp, damp, smooth } from './math'
import { isHoverBike } from './catalog'
import { Race, STEP } from './race'
import type { Vehicle } from './vehicle'

/** A moving backdrop for the results. Keep both the official finish poses
 * and the seekable replay independent of the time spent on this screen. */
export class FinishDrive {
  readonly view: Race
  private pending = 0

  constructor(race: Race) {
    // Online opponents are still controlled by the server. Keep them out
    // of the local finish camera, and never spawn a replacement AI grid.
    const view = (this.view = new Race({ ...race.setup }, race.player.model, undefined, {
      online: race.online,
      powerSeed: race.powerSeed,
    }))
    view.elapsed = race.elapsed
    view.lap = race.lap
    if (race.player.online) {
      view.player.online = { ...race.player.online }
      view.player.name = race.player.name
      view.position = race.position
    }
    if (race.dream && view.dream) {
      view.dream.restore(race.dream)
      view.dream.awake = true
    }
    for (const [i, car] of view.all.entries()) {
      const source = race.all[i]
      view.rift?.restore(car, source.riftStage)
      car.place(source.s, source.offset)
      car.speed = Math.max(0, source.speed)
      car.heading = source.heading
      car.slip = source.slip
      car.steering = source.steering
      car.lean = source.lean
      car.suspension = source.suspension
      car.spin = source.spin
      car.damageLeft = source.damageLeft
      car.damageRight = source.damageRight
    }
  }

  advance(dt: number) {
    this.pending += dt
    while (this.pending + 1e-9 >= STEP) {
      this.pending -= STEP
      this.view.elapsed += STEP
      for (const car of this.view.all) this.drive(car)
    }
  }

  private drive(car: Vehicle) {
    const track = car.track
    // Coast down to cruising speed. Hold separate lanes when side by side
    // and leave room for a slower car ahead, even across the start line.
    let speed = car.speed + clamp((22 - car.speed) * 0.55, -14, 6) * STEP
    let lane = 0
    for (const other of this.view.all) {
      if (other === car || other.track !== track) continue
      const gap = track.trafficDelta(car.s, other.s)
      if (Math.abs(gap) < 10) lane = car.offset
      if (gap > 0 && Math.abs(other.offset - car.offset) < 2.6)
        speed = Math.min(speed, Math.max(0, other.speed + gap - 7))
    }
    car.speed = speed
    const lateral = clamp((lane - car.offset) * 0.6, -2.5, 2.5) * smooth(0, 14, speed)
    const forward = Math.sqrt(Math.max(0, speed * speed - lateral * lateral))
    const road = track.at(car.s)
    car.s += (forward * STEP) / (1 - road.curvature * car.offset)
    car.offset += lateral * STEP
    const next = track.at(car.s, car.offset)
    car.x = next.x
    car.y = next.y
    car.z = next.z
    car.pitch = next.pitch
    const turn = angleDiff(road.yaw, next.yaw)
    const aim = road.yaw + Math.atan2(lateral, Math.max(1, forward))
    car.heading += turn + damp(0, angleDiff(car.heading, aim), 7, STEP)
    car.slip = damp(car.slip, 0, 6, STEP)
    car.steering = damp(car.steering, next.curvature * 9, 8, STEP)
    car.lean = damp(car.lean, (turn / STEP) * speed * 0.0009, 8, STEP)
    car.suspension = damp(car.suspension, 0, 6, STEP)
    if (!isHoverBike(car.model)) car.spin += (speed * STEP) / 0.352
  }
}
