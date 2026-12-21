import { cars, standardCourses, difficultyNames, opponents } from './catalog'
import type { Race } from './race'

export const points = [10, 7, 5, 3, 2, 1]
export type Championship = {
  difficulty: number
  model: number
  // Each row is a finish order with 0 for the player and 1–5 for rivals.
  rounds: number[][]
}
export const newSeason = (difficulty: number, model: number): Championship => ({ difficulty, model, rounds: [] })
export function restoreSeason(data: unknown): Championship | null {
  const c = data as Championship | null
  if (
    !c ||
    !Number.isInteger(c.model) ||
    !cars[c.model] ||
    !Number.isInteger(c.difficulty) ||
    !difficultyNames[c.difficulty] ||
    !Array.isArray(c.rounds) ||
    c.rounds.length > standardCourses.length
  )
    return null
  for (const order of c.rounds) {
    if (!Array.isArray(order) || order.length !== points.length || points.some((_, i) => !order.includes(i)))
      return null
  }
  return { difficulty: c.difficulty, model: c.model, rounds: c.rounds.map(r => r.slice()) }
}

export function standings(c: Championship) {
  const table = points.map((_, id) => {
    const positions = c.rounds.map(r => r.indexOf(id))
    const scores = positions.map(n => points[n])
    const total = scores.reduce((sum, n) => sum + n, 0)
    const places = points.map((_, n) => positions.filter(i => i === n).length)
    return { id, model: id === 0 ? c.model : opponents[id - 1].model, total, scores, places, positions }
  })
  // Countback: compare wins, then second places, etc. If still tied,
  // the better finish in the latest round takes precedence.
  return table.sort((a, b) => {
    if (a.total !== b.total) return b.total - a.total
    for (let i = 0; i < points.length; i++) if (b.places[i] !== a.places[i]) return b.places[i] - a.places[i]
    return (a.positions.at(-1) ?? a.id) - (b.positions.at(-1) ?? b.id)
  })
}

export type ChampionshipProfile = {
  cup: Championship | null
  championships: number[]
  bestPoints: number[]
}

// Classify the field at the player's finish. Completed rivals are ordered
// by their actual finish times. Unfinished rivals are ordered by progress.
export function completeRound(p: ChampionshipProfile, race: Race) {
  const c = p.cup,
    r = race.result
  if (
    !c ||
    !r ||
    c.rounds.length >= standardCourses.length ||
    r.setup.course !== c.rounds.length ||
    r.setup.difficulty !== c.difficulty ||
    r.model !== c.model ||
    r.setup.mode !== 'race' ||
    r.setup.laps !== 1
  )
    return 0
  const order = race.rivals
    .slice()
    .sort((a, b) =>
      a.finish && b.finish ? a.finish - b.finish : a.finish ? -1 : b.finish ? 1 : b.s - a.s || a.id - b.id
    )
    .map(r => r.id)
  order.splice(r.position - 1, 0, 0)
  c.rounds.push(order)
  if (c.rounds.length !== standardCourses.length) return 0
  const table = standings(c)
  const place = table.findIndex(d => d.id === 0)
  if (place === 0) p.championships[c.difficulty]++
  p.bestPoints[c.difficulty] = Math.max(p.bestPoints[c.difficulty], table[place].total)
  return [500, 340, 250, 165, 130, 100][place] + c.difficulty * 50
}
