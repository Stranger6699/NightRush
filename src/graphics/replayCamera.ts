import { Euler, Quaternion, Vector3, type PerspectiveCamera } from 'three'
import { icePatches, rockfalls, summitSlide } from '../game/auroraDanger'
import { dreamMetres } from '../game/dream'
import type { Vehicle } from '../game/vehicle'
import { clamp, mix, mod, smooth } from '../game/math'
import type { Race } from '../game/race'
import { cityAngle } from './dreamFrame'

export const replayCameras = ['自动运镜', '跟车', '前方跟拍', '高位俯拍', '自由环绕'] as const

// Project the body and roof in camera space. A turn, a slide or a narrow
// window changes how much of the screen a car occupies. Keep the automated
// shots above the transport bar without steering the user's free camera.
const chassis = new Quaternion()
const inverse = new Quaternion()
const angles = new Euler(0, 0, 0, 'YXZ')
const center = new Vector3()
const corner = new Vector3()
const bounds = [
  [-1.07, 0, -2.44],
  [1.07, 0, -2.44],
  [-1.07, 0, 2.44],
  [1.07, 0, 2.44],
  [-1.07, 1.02, -2.44],
  [1.07, 1.02, -2.44],
  [-1.07, 1.02, 2.44],
  [1.07, 1.02, 2.44],
  [-0.86, 1.48, -1.4],
  [0.86, 1.48, -1.4],
  [-0.86, 1.48, 1.4],
  [0.86, 1.48, 1.4],
].map(([x, y, z]) => new Vector3(x, y, z))

// Ease in the framing correction so the shot still moves smoothly when a
// projected corner first reaches the safe area. No state persists after a seek.
const excess = (v: number) => (v <= 0 ? 0 : v < 0.04 ? (v * v) / 0.08 : v - 0.02)

function frameCar(c: PerspectiveCamera, p: Vehicle, wallRide = false) {
  inverse.copy(c.quaternion).invert()
  center.set(p.x, p.y, p.z).sub(c.position).applyQuaternion(inverse)
  chassis.setFromEuler(angles.set(p.pitch, -p.yaw, 0)).premultiply(inverse)
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity
  for (const point of bounds) {
    corner.copy(point).applyQuaternion(chassis).add(center)
    const length = Math.max(0.01, -corner.z)
    const x = corner.x / length,
      y = -corner.y / length
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  }
  const width = c.aspect
  // In a very wide window the central Highlights button rises into the
  // bottom of the portrait-shaped silhouette of a car on the wall.
  const reserve = wallRide ? smooth(1.78, 2.13, width) * 0.093 : 0
  const half = Math.max(
    Math.tan((c.fov * Math.PI) / 360),
    (right - left) / (1.69 * width),
    (bottom - top) / (1.06 - 2 * reserve)
  )
  const dx = excess(right / (2 * half * width) - 0.425) - excess(-0.425 - left / (2 * half * width))
  const dy = excess(bottom / (2 * half) - 0.221 + reserve) - excess(-0.326 - top / (2 * half))
  c.fov = (Math.atan(half) * 360) / Math.PI
  if (dx || dy) c.setViewOffset(width, 1, width * dx, dy, width, 1)
}

// An overtaking car can drive straight through a low shot. Opponents
// on another dream deck or below the gap can never block this camera.
export function aboveTraffic(race: Race, at: { x: number; z: number }, rise: number) {
  for (const r of race.rivals) {
    if (
      r.track !== race.track ||
      r.rescueRemaining ||
      Math.abs(race.track.trafficDelta(race.player.s, r.s)) > race.track.length / 2
    )
      continue
    const gapSquared = (r.x - at.x) ** 2 + (r.z - at.z) ** 2
    if (gapSquared < 36) rise = Math.max(rise, 2.9 - 1.9 * smooth(4, 36, gapSquared))
  }
  return rise
}

// Hold the shot through the pass even if a rock disintegrates or a warning
// ends mid-corner. Route coordinates keep the same framing on reverse seeks.
function frameSlope(race: Race) {
  const s = mod(race.player.s, race.track.length)
  if (s >= summitSlide.start - 218 && s <= summitSlide.end + 34) return summitSlide.side
  for (const rock of rockfalls) if (s >= rock.s - 218 && s <= rock.s + 34) return rock.side
  for (const patch of icePatches) if (s >= patch.start - 218 && s <= patch.end + 32) return patch.side
}

// Position cameras in track coordinates. Every shot is a pure function of
// race time and pose, so scrubbing back lands on exactly the same framing.
export function positionReplayCamera(
  c: PerspectiveCamera,
  race: Race,
  mode: number,
  seconds: number,
  reduced = false
) {
  const p = race.player
  const track = race.track
  const cycle = seconds % 24
  let shot = mode || (cycle < 4.5 ? 2 : cycle < 9 ? 5 : cycle < 14 ? 3 : cycle < 19 ? 1 : 6)
  const slope = !mode && race.storm ? frameSlope(race) : undefined
  if (!mode && race.storm && reduced) shot = 1
  else if (slope !== undefined) shot = 8
  if (!mode && race.rift) {
    const next = race.rift.gates[p.riftStage],
      last = race.rift.gates[p.riftStage - 1]
    if (reduced || (next && next.s - p.s < 170) || (last && p.s - last.targetS < 95)) shot = 1
  }
  const s = race.dream ? dreamMetres(race) : 0
  let rollPhase = 0
  if (!mode && race.dream) {
    // Follow the landmarks, even on a slow run or a backward seek. Keep
    // left/right driver-relative from each warning through the landing.
    const { wall, ceiling, descent, gaps } = race.dream.layout
    const [first, second] = gaps
    const start = race.lap === 2 ? wall.start - 350 : ceiling.start - 210
    const end = race.lap === 2 ? first.end + 210 : Math.min(descent.start, second.warning)
    if (reduced || race.dream.awake) shot = 1
    else if (race.lap >= 2 && s >= start && s < end) {
      shot = 7
      rollPhase = smooth(start, end, s)
    } else if (race.lap === 3) {
      if ((s >= first.warning - 105 && s < first.end + 85) || (s >= second.warning - 30 && s < second.end + 50))
        shot = 3
      else if (s >= second.end + 50) shot = 1
    }
  }
  const phase = seconds * 0.52
  const motion = mode === 0 ? 1 : 0.32
  const tall = 1 - smooth(0.5, 1.46, c.aspect)
  const width = track.half - 0.9
  const speed = smooth(0, 85, p.speed)
  let distance = -8.3,
    offset = p.offset * 0.92,
    rise = 2.74,
    aim = 4.45
  let fov = 53 + speed * 4,
    bank = 0,
    aimY = 0.59
  if (shot === 8) {
    // Look past the car on the exposed side, with room for the boulder
    // or snow front in the headlight beams and the open lane beside it.
    distance = -9.1
    rise = 4.16
    offset = p.offset * 0.72 + (slope ?? 0) * (2.62 - 1.93 * tall)
    aim = 6.4
    aimY = 0.66
    fov = 52
  } else if (shot === 7) {
    distance = -8.95 + rollPhase * 1.68
    offset = p.offset * 0.96 + (race.lap === 2 ? -2.5 : 2.65) * Math.cos(rollPhase * Math.PI)
    aim = 1.19
    rise = 1.95 + 0.6 * Math.cos(rollPhase * Math.PI)
    aimY = 0.92
    fov = 45.5
    bank = -cityAngle(race.lap, s, false, race.dream!.layout)
  } else if (shot === 2) {
    distance = 9.25 + motion * (2.24 + Math.sin(phase) * 2.06)
    offset =
      p.offset * 0.48 + (2.84 + motion * 1.53 * Math.sin(phase * 0.78)) * (Math.floor(seconds / 24) % 2 ? -1 : 1)
    aim = -0.29
    rise = 1.32 + motion * (0.5 + 0.5 * Math.cos(phase))
    aimY = 0.78
    fov = 35
  } else if (shot === 3) {
    // Stay below the horizontal gantries, including inside tunnels.
    distance = -7.8
    offset = clamp(p.offset * 0.44 + 4.32 * Math.sin(phase * 0.65), -width, width)
    rise = 5.98
    aim = 1.53
    fov = 57
    bank = 0.026 * motion * Math.sin(phase)
  } else if (shot === 5) {
    distance = -7.42 + Math.sin(phase) * 0.71
    offset = p.offset * 0.72 + 3.1 - 0.63 * Math.cos(phase)
    rise = 1.49 + 0.42 * Math.cos(phase)
    aim = 1.55
    fov = 48
    bank = -0.025
  } else if (shot === 6) {
    const progress = smooth(19, 24, cycle)
    offset = clamp(p.offset * 0.62 + (Math.floor(seconds / 24) % 2 ? 6.52 : -6.52), -width, width)
    // Travel alongside the player when there's room. If the car is up
    // against the rail, keep the lens in front instead of passing through it.
    const clearance = Math.abs(offset - p.offset)
    distance = mix(7.78 - 0.86 * progress, mix(4.9, -5.38, progress), smooth(0.64, 6.22, clearance))
    rise = 1.35 + 0.62 * progress + 2.35 * (1 - smooth(3.4, 6.27, Math.hypot(clearance, distance)))
    aim = 0.43
    aimY = 0.78
    fov = 53
  }
  distance *= 1 + 0.34 * tall
  if (shot === 6) distance *= 1 + 0.17 * tall
  const at = track.at(p.s + distance, clamp(offset, -width, width))
  c.clearViewOffset()
  c.position.set(at.x, at.y + aboveTraffic(race, at, rise), at.z)
  const target = track.at(p.s + aim, p.offset * 0.92)
  c.lookAt(mix(p.x, target.x, 0.94), target.y + aimY, mix(p.z, target.z, 0.94))
  c.rotateZ(race.dream && reduced ? 0 : bank)
  c.fov = fov + (shot === 6 ? 35 : 17) * tall
  frameCar(c, p, shot === 7)
}
