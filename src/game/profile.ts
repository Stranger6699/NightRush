import { cars, courses, glows, paints, type EventSetup, type Mode, type PaintJob } from './catalog'
import { clamp } from './math'
import { type ChampionshipProfile, restoreSeason } from './championship'
import { ghostsLimit, type GhostData, type RaceResult } from './race'
import type { RenderGrade } from '../graphics/pipeline'

export type Settings = {
  quality: RenderGrade
  volume: number
  music: number
  sound: number
  muted: boolean
  camera: number
  shake: boolean
  blur: boolean
  bloom: boolean
  rain: boolean
  fps: boolean
  ghost: boolean
  assist: number
  steering: number
  autoGas: boolean
  minimalMotion: boolean
  song: number
}
export type Best = { value: number; time: number; medal: number; car: number; date: number }
export type Profile = ChampionshipProfile & {
  name: string
  xp: number
  car: number
  garage: PaintJob[]
  event: EventSetup
  settings: Settings
  records: Record<string, Best>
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
const key = 'nightrush.v1'
const ghostKey = (course: number) => key + '.ghost.' + course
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

export function defaultSettings(reduced = false): Settings {
  return {
    quality: 'auto',
    volume: 68,
    music: 43,
    sound: 74,
    muted: false,
    camera: 0,
    shake: !reduced,
    blur: !reduced,
    bloom: true,
    rain: true,
    fps: false,
    ghost: true,
    assist: 1,
    steering: 100,
    autoGas: false,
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
    garage: cars.map(c => ({ paint: c.paint, glow: c.glow, decals: 1, wheels: 0 })),
    settings: defaultSettings(reduced),
    records: {},
    stats: { distance: 0, starts: 0, wins: 0, drift: 0, topSpeed: 0, clean: 0, chain: 0, pads: 0 },
  }
}

export function loadProfile(reduced = false, storage?: LocalData) {
  const data = read(key, storage)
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
    p.event.course = numberIn(ev.course, 0, courses.length - 1, 0)
    p.event.mode = ['race', 'time', 'drift'].includes(ev.mode) ? ev.mode : 'race'
    p.event.laps = numberIn(ev.laps, 1, 3, 2)
    p.event.difficulty = numberIn(ev.difficulty, 0, 2, 1)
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
  for (const k of [
    'muted',
    'shake',
    'blur',
    'bloom',
    'rain',
    'fps',
    'ghost',
    'autoGas',
    'minimalMotion',
  ] as const) {
    if (typeof cfg[k] === 'boolean') s[k] = cfg[k]
  }
  for (const k of ['volume', 'music', 'sound'] as const) s[k] = numberIn(cfg[k], 0, 100, s[k])
  for (const k of ['camera', 'assist', 'song'] as const) s[k] = numberIn(cfg[k], 0, 2, s[k])
  s.steering = numberIn(cfg.steering, 60, 140, s.steering)
  for (const k of Object.keys(p.stats) as (keyof Profile['stats'])[])
    p.stats[k] = numberIn(data.stats?.[k], 0, 1e11, 0)
  if (typeof data.records === 'object' && data.records)
    for (const [id, item] of Object.entries(data.records)) {
      if (!/^[0-3]-(time|drift|race-[0-2]-[1-3])$/.test(id) || !item || typeof item !== 'object') continue
      const info = item as Best
      if (!isNum(info.value) || !isNum(info.time)) continue
      p.records[id] = {
        value: info.value,
        time: info.time,
        medal: numberIn(info.medal, 0, 3, 0),
        car: carId(info.car),
        date: isNum(info.date) ? info.date : 0,
      }
    }
  return p
}

export function saveProfile(profile: Profile, storage?: LocalData) {
  try {
    ;(storage ?? localStorage).setItem(key, JSON.stringify(profile))
    return true
  } catch {
    return false
  }
}

export function getGhost(course: number, storage?: LocalData): GhostData | undefined {
  const g = read(ghostKey(course), storage)
  if (
    !g ||
    !isNum(g.time) ||
    !Array.isArray(g.samples) ||
    g.samples.length % 5 ||
    g.samples.length > ghostsLimit ||
    g.samples.length < 10 ||
    g.samples.some((n: unknown) => !Number.isSafeInteger(n) || Math.abs(n as number) > 1e6)
  )
    return
  return { model: carId(g.model), time: g.time, samples: g.samples }
}

// A ghost is stored separately so settings can be saved without rewriting a lap.
// Keep an older or partially written lap from masquerading as the current record.
export function personalGhost(p: Profile, course: number, storage?: LocalData): GhostData | undefined {
  const best = p.records[course + '-time']
  if (!best) return
  const g = getGhost(course, storage)
  return g && g.time === best.time && g.model === best.car ? g : undefined
}

export function recordKey(event: EventSetup) {
  return event.course + '-' + event.mode + (event.mode === 'race' ? '-' + event.difficulty + '-' + event.laps : '')
}
export function bestFor(p: Profile, course: number, mode: Mode): Best | undefined {
  if (mode !== 'race') return p.records[course + '-' + mode]
  const entries = Object.entries(p.records).filter(([k]) => k.startsWith(course + '-race-'))
  entries.sort(([ka, a], [kb, b]) => a.value - b.value || kb.localeCompare(ka))
  return entries[0]?.[1]
}
export function medals(p: Profile) {
  const count = [0, 0, 0, 0]
  for (const i of courses.keys())
    for (const m of ['race', 'drift', 'time'] as const) count[bestFor(p, i, m)?.medal ?? 0]++
  return count
}
export const level = (p: Profile) => Math.floor(p.xp / 1000) + 1

export function finishEvent(p: Profile, r: RaceResult, distance: number, storage?: LocalData, bonus = 0) {
  const id = recordKey(r.setup),
    prev = p.records[id]
  const record =
    !prev ||
    (r.setup.mode === 'drift' ? r.value > prev.value : r.value < prev.value) ||
    (r.value === prev.value && r.total < prev.time)
  let saved = true
  if (record) {
    p.records[id] = { value: r.value, time: r.total, car: r.model, medal: r.medal, date: Date.now() }
    if (r.ghost) {
      try {
        ;(storage ?? localStorage).setItem(ghostKey(r.setup.course), JSON.stringify(r.ghost))
      } catch {
        saved = false
      }
    }
  }
  const s = p.stats
  s.distance += Math.round(distance)
  s.starts++
  if (r.position === 1 && r.setup.mode === 'race') s.wins++
  if (!r.hits) s.clean++
  s.pads += r.pads
  s.drift += r.driftDistance
  s.topSpeed = Math.max(s.topSpeed, r.maxSpeed)
  s.chain = Math.max(s.chain, r.peakChain)
  const xp = 110 + Math.round(distance / 100) + r.medal * 55 + (!r.hits ? 50 : 0) + (record ? 75 : 0) + bonus
  const before = level(p)
  p.xp += xp
  return { record, xp, bonus, prev, levelUp: level(p) > before, saved: saveProfile(p, storage) && saved }
}
export type Rewards = ReturnType<typeof finishEvent>
