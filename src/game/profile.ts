import {
  cars,
  competitive,
  coursesFor,
  dreamSetup,
  glows,
  isDanger,
  modes,
  opponents,
  paints,
  ranked,
  rankedModes,
  standardCourses,
  stockPaint,
  supportsMode,
  type EventSetup,
  type Mode,
  type PaintJob,
} from './catalog'
import { clamp } from './math'
import { type ChampionshipProfile, restoreSeason } from './championship'
import { FIELDS, SAMPLE_RATE, ghostsLimit, type GhostData, type RaceResult } from './race'
import { trackFor } from './track'
import type { RenderGrade } from '../graphics/pipeline'

// Zero lets the display refresh rate set the pace.
export const frameLimits = [30, 60, 90, 120, 0] as const
export type FrameLimit = (typeof frameLimits)[number]

export type Settings = {
  quality: RenderGrade
  frameLimit: FrameLimit
  volume: number
  music: number
  sound: number
  voice: number
  muted: boolean
  camera: number
  seat: number
  shake: boolean
  blur: boolean
  bloom: boolean
  rain: boolean
  fps: boolean
  ghost: boolean
  assist: number
  touchSteering: 'arrows' | 'stick' | 'swipe'
  steering: number
  stick: number
  coach: boolean
  autoGas: boolean
  minimalMotion: boolean
  song: number
}
export type Best = { value: number; time: number; medal: number; car: number; date: number; distance?: number }
export type Profile = ChampionshipProfile & {
  name: string
  xp: number
  car: number
  garage: PaintJob[]
  event: EventSetup
  settings: Settings
  rules: '1.2'
  records: Record<string, Best>
  archive: Record<string, Best>
  stats: {
    distance: number
    starts: number
    wins: number
    drift: number
    topSpeed: number
    clean: number
    chain: number
    pads: number
  }
}

export type LocalData = Pick<Storage, 'getItem' | 'setItem'>
// The previous web build also saves on pagehide. Keep separate keys even
// if both versions are opened from the same origin during an upgrade.
export const legacyKey = 'nightrush.v1'
export const profileKey = legacyKey + '.r12'
export const ghostKey = (course: number, archived = false) =>
  (archived ? legacyKey : profileKey) + '.ghost.' + course
const numberIn = (v: unknown, lo: number, hi: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(Math.round(v), lo, hi) : fallback
const carId = (v: unknown) => numberIn(v, 0, cars.length - 1, 0)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0
const read = (id: string, storage?: LocalData) => {
  try {
    return JSON.parse((storage ?? localStorage).getItem(id) ?? 'null')
  } catch {
    return null
  }
}

// The cockpit needs horizontal room for the dashboard. Orientation changes
// are transient and must never erase the driver's preferred camera.
export function drivingCamera(camera: number, landscape: boolean) {
  return camera === 3 && !landscape ? 0 : camera
}

export function defaultSettings(reduced = false): Settings {
  return {
    quality: 'auto',
    frameLimit: 60,
    volume: 68,
    music: 43,
    sound: 74,
    voice: 85,
    muted: false,
    camera: 0,
    seat: 1,
    shake: !reduced,
    blur: !reduced,
    bloom: true,
    rain: true,
    fps: false,
    ghost: true,
    assist: 1,
    touchSteering: 'stick',
    steering: 100,
    stick: 100,
    coach: true,
    autoGas: true,
    minimalMotion: reduced,
    song: 0,
  }
}
export function defaultProfile(reduced = false): Profile {
  return {
    name: '夜行者',
    xp: 0,
    car: 0,
    event: { course: 0, mode: 'race', difficulty: 1, laps: 2 },
    cup: null,
    championships: [0, 0, 0],
    bestPoints: [0, 0, 0],
    garage: cars.map(stockPaint),
    settings: defaultSettings(reduced),
    rules: '1.2',
    records: {},
    archive: {},
    stats: { distance: 0, starts: 0, wins: 0, drift: 0, topSpeed: 0, clean: 0, chain: 0, pads: 0 },
  }
}

export function loadProfile(reduced = false, storage?: LocalData) {
  const data = read(profileKey, storage) ?? read(legacyKey, storage)
  const p = defaultProfile(reduced)
  if (!data || typeof data !== 'object') return p
  if (typeof data.name === 'string' && data.name.trim()) p.name = data.name.trim().slice(0, 12)
  p.xp = numberIn(data.xp, 0, 1e9, 0)
  p.car = carId(data.car)
  p.cup = restoreSeason(data.cup)
  for (let i = 0; i < 3; i++) {
    p.championships[i] = numberIn(data.championships?.[i], 0, 1e8, 0)
    p.bestPoints[i] = numberIn(data.bestPoints?.[i], 0, 40, 0)
  }
  const ev = data.event
  if (ev) {
    p.event.mode = modes.some(m => m.id === ev.mode) ? ev.mode : 'race'
    p.event.course = supportsMode(ev.course, p.event.mode) ? ev.course : 0
    if (isDanger({ ...p.event, danger: ev.danger })) p.event.danger = true
    p.event.laps = numberIn(ev.laps, 1, p.event.mode === 'duel' ? 2 : 3, 2)
    if (ev.rival !== undefined || p.event.mode === 'duel')
      p.event.rival = numberIn(ev.rival, 1, opponents.length, 3)
    p.event.difficulty = numberIn(ev.difficulty, 0, 2, 1)
    if (p.event.mode === 'dream') Object.assign(p.event, dreamSetup(p.event.difficulty, p.event.course))
  }
  for (const [i, job] of p.garage.entries()) {
    const val = data.garage?.[i]
    if (!val) continue
    job.paint = numberIn(val.paint, 0, paints.length - 1, job.paint)
    job.glow = numberIn(val.glow, 0, glows.length - 1, job.glow)
    job.decals = numberIn(val.decals, 0, 2, job.decals)
    job.wheels = numberIn(val.wheels, 0, 3, job.wheels)
  }
  const s = p.settings
  const cfg = data.settings ?? {}
  if (['auto', 'low', 'medium', 'high', 'ultra'].includes(cfg.quality)) s.quality = cfg.quality
  if (frameLimits.includes(cfg.frameLimit)) s.frameLimit = cfg.frameLimit
  if (['arrows', 'stick', 'swipe'].includes(cfg.touchSteering)) s.touchSteering = cfg.touchSteering
  for (const k of [
    'muted',
    'shake',
    'blur',
    'bloom',
    'rain',
    'fps',
    'ghost',
    'coach',
    'autoGas',
    'minimalMotion',
  ] as const) {
    if (typeof cfg[k] === 'boolean') s[k] = cfg[k]
  }
  for (const k of ['volume', 'music', 'sound', 'voice'] as const) s[k] = numberIn(cfg[k], 0, 100, s[k])
  s.camera = numberIn(cfg.camera, 0, 3, 0)
  for (const k of ['assist', 'song', 'seat'] as const) s[k] = numberIn(cfg[k], 0, 2, s[k])
  s.steering = numberIn(cfg.steering, 60, 140, s.steering)
  s.stick = numberIn(cfg.stick, 60, 140, s.steering)
  for (const k of Object.keys(p.stats) as (keyof Profile['stats'])[])
    p.stats[k] = numberIn(data.stats?.[k], 0, 1e11, 0)
  const current = data.rules === p.rules
  p.archive = restoreRecords(current ? data.archive : data.records, true)
  if (current) p.records = restoreRecords(data.records, false)
  return p
}

function restoreRecords(data: unknown, archived: boolean) {
  const records: Record<string, Best> = {}
  if (!data || typeof data !== 'object') return records
  for (const [id, item] of Object.entries(data)) {
    const match =
      /^(0|[1-9]\d*)-(time|drift|race-[0-2]-[1-3](-danger)?|elimination-[0-2]|duel-[0-2]-[12]-[1-5])$/.exec(id)
    if (!match) continue
    const course = Number(match[1])
    const mode = match[2].split('-')[0] as Mode
    if (!supportsMode(course, mode)) continue
    if (match[3] && !isDanger({ course, mode, danger: true })) continue
    if (archived && (!standardCourses[course] || mode === 'elimination' || mode === 'duel')) continue
    if (!item || typeof item !== 'object') continue
    const info = item as Best
    if (!isNum(info.value) || !isNum(info.time)) continue
    records[id] = {
      value: info.value,
      time: info.time,
      medal: numberIn(info.medal, 0, 3, 0),
      car: carId(info.car),
      date: isNum(info.date) ? info.date : 0,
      ...(isNum(info.distance) ? { distance: info.distance } : {}),
    }
  }
  return records
}

export function saveProfile(profile: Profile, storage?: LocalData) {
  try {
    ;(storage ?? localStorage).setItem(profileKey, JSON.stringify(profile))
    return true
  } catch {
    return false
  }
}

// V1.2 records the grid, each 15 Hz sample, and the exact finish. A truncated
// lap would otherwise report the full lap time for every missing split.
function completeLap(course: number, { time, model, samples }: GhostData) {
  if (carId(model) !== model || !time) return false
  const intervals = samples.length / FIELDS - 1
  const ticks = time * SAMPLE_RATE
  if (ticks > intervals + 1e-6 || ticks < intervals - 1 - 1e-6) return false
  const track = trackFor(course)
  const finish = Math.round(track.length * 100)
  if (samples[0] !== 0 || Math.abs(samples.at(-FIELDS)! - finish) > 1) return false
  // Reversing, stopping and resetting are legal. None can skip an entire
  // sector in one sample, even on the shortest course.
  for (let i = 0; i < samples.length; i += FIELDS) {
    if (Math.abs(samples[i]) > finish + 1 || Math.abs(samples[i + 1]) > track.half * 100) return false
    if (i && Math.abs(samples[i] - samples[i - FIELDS]) > finish / 3) return false
    if (samples[i + 4] !== 0 && samples[i + 4] !== 1) return false
  }
  return true
}

export function getGhost(course: number, storage?: LocalData, archived = false): GhostData | undefined {
  if (!supportsMode(course, 'time')) return
  const g = read(ghostKey(course, archived), storage)
  if (
    !g ||
    !isNum(g.time) ||
    !Array.isArray(g.samples) ||
    g.samples.length % FIELDS ||
    g.samples.length > ghostsLimit ||
    g.samples.length < FIELDS * 2 ||
    g.samples.some((n: unknown) => !Number.isSafeInteger(n) || Math.abs(n as number) > 1e6) ||
    (!archived && !completeLap(course, g))
  )
    return
  const splits = g.splits
  const valid =
    Array.isArray(splits) &&
    splits.length === 3 &&
    splits.every(isNum) &&
    splits[0] > 0 &&
    splits[0] < splits[1] &&
    splits[1] < splits[2] &&
    splits[2] === g.time
  return { model: carId(g.model), time: g.time, samples: g.samples, ...(valid ? { splits } : {}) }
}

// A ghost is stored separately so settings can be saved without rewriting a lap.
// Keep an older or partially written lap from masquerading as the current record.
export function personalGhost(
  p: Profile,
  course: number,
  storage?: LocalData,
  archived = false
): GhostData | undefined {
  const best = (archived ? p.archive : p.records)[course + '-time']
  if (!best) return
  const g = getGhost(course, storage, archived)
  return g && g.time === best.time && g.model === best.car ? g : undefined
}

export function recordKey(event: EventSetup) {
  const prefix = event.course + '-' + event.mode
  if (!competitive(event.mode)) return prefix
  const difficulty = prefix + '-' + event.difficulty
  if (event.mode === 'elimination') return difficulty
  if (event.mode === 'duel') return difficulty + '-' + Math.min(2, event.laps) + '-' + (event.rival ?? 3)
  // Keep a PB per weather variant while counting one Circuit medal per track.
  return difficulty + '-' + event.laps + (isDanger(event) ? '-danger' : '')
}
// The record browser needs the winning setup as well as the time. A medal
// still uses the best finish across both weather variants of a circuit.
export function bestEntry(
  p: Profile,
  course: number,
  mode: Mode,
  { archived = false, danger }: { archived?: boolean; danger?: boolean } = {}
): [string, Best] | undefined {
  if (!ranked(mode) || !supportsMode(course, mode)) return
  const table = archived ? p.archive : p.records
  const key = course + '-' + mode
  if (!competitive(mode)) return table[key] && [key, table[key]]
  const entries = Object.entries(table).filter(
    ([k]) => k.startsWith(key + '-') && (danger === undefined || k.endsWith('-danger') === danger)
  )
  entries.sort(([ka, a], [kb, b]) => a.value - b.value || kb.localeCompare(ka))
  return entries[0]
}
export function bestFor(p: Profile, course: number, mode: Mode, archived = false): Best | undefined {
  return bestEntry(p, course, mode, { archived })?.[1]
}
export function medals(p: Profile, archived = false) {
  const count = [0, 0, 0, 0]
  const events = archived ? rankedModes.slice(0, 3) : rankedModes
  for (const m of events) {
    const tracks = archived ? standardCourses : coursesFor(m.id)
    for (const i of tracks.keys()) count[bestFor(p, i, m.id, archived)?.medal ?? 0]++
  }
  return count
}
export const level = (p: Profile) => Math.floor(p.xp / 1000) + 1

export function finishEvent(p: Profile, r: RaceResult, distance: number, storage?: LocalData, bonus = 0) {
  // Unranked runs live entirely on the results screen and its tape. Guard this
  // boundary as well as the session so a future caller cannot award XP.
  if (!ranked(r.setup.mode) || !supportsMode(r.setup.course, r.setup.mode))
    return { record: false, xp: 0, bonus: 0, prev: undefined, levelUp: false, saved: true }
  // In a lost duel the clock belongs to the winner. Reward a closer finish,
  // not a quicker opponent. An actual win still ranks above every loss.
  const byDistance = r.setup.mode === 'elimination' || (r.setup.mode === 'duel' && r.position !== 1)
  if (byDistance || r.setup.mode === 'duel') distance = r.distance
  const id = recordKey(r.setup),
    prev = p.records[id]
  const record =
    !prev ||
    (r.setup.mode === 'drift' ? r.value > prev.value : r.value < prev.value) ||
    (r.value === prev.value && (byDistance ? r.distance > (prev.distance ?? 0) : r.total < prev.time))
  if (record) {
    p.records[id] = {
      value: r.value,
      time: r.total,
      car: r.model,
      medal: r.medal,
      date: Date.now(),
      ...(byDistance ? { distance: r.distance } : {}),
    }
  }
  const s = p.stats
  s.distance += Math.round(distance)
  s.starts++
  if (r.position === 1 && competitive(r.setup.mode)) s.wins++
  if (!r.hits) s.clean++
  s.pads += r.pads
  s.drift += r.driftDistance
  s.topSpeed = Math.max(s.topSpeed, r.maxSpeed)
  s.chain = Math.max(s.chain, r.peakChain)
  const xp = 110 + Math.round(distance / 100) + r.medal * 55 + (!r.hits ? 50 : 0) + (record ? 75 : 0) + bonus
  const before = level(p)
  p.xp += xp
  // The profile is authoritative. If it cannot be written, leave its
  // matching ghost intact. A failed second write is filtered by personalGhost.
  let saved = saveProfile(p, storage)
  if (saved && record && r.ghost) {
    try {
      ;(storage ?? localStorage).setItem(ghostKey(r.setup.course), JSON.stringify(r.ghost))
    } catch {
      saved = false
    }
  }
  return { record, xp, bonus, prev, levelUp: level(p) > before, saved }
}
export type Rewards = ReturnType<typeof finishEvent>
