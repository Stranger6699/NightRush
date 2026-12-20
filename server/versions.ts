import { PROTOCOL, RULES, carIds, type CarId } from '../src/net/protocol'

export interface ClientVersion {
  readonly protocol: number
  readonly rules: string
  readonly family: string
  readonly cars: readonly CarId[]
}

// A family shares its wire format, tracks, timing and the physics of every
// common car. Only these catalog expansions have been checked against the
// original clients. New rules require an explicit compatibility decision.
const original = ['R7', 'VX', 'GT'] as const
const expanded = [...original, 'RS', 'S9', 'LM'] as const
const circuit = { protocol: 1, family: '1.2.2-online.1' } as const
const verified: readonly ClientVersion[] = [
  { ...circuit, rules: '1.2.4-online.1', cars: [...expanded, 'SP', 'XR', 'H1'] },
  { ...circuit, rules: '1.2.2-online.2', cars: expanded },
  { ...circuit, rules: '1.2.2-online.1', cars: original },
]

// A new simulation may always serve its matching client. It may only serve
// older clients after checking this family with check-online-compatibility.mjs.
export function versionsForEngine(
  protocol: number,
  rules: string,
  cars: readonly CarId[]
): readonly ClientVersion[] {
  const engine = verified.find(v => v.protocol === protocol && v.rules === rules)
  if (!engine || engine.cars.length !== cars.length || engine.cars.some((car, i) => car !== cars[i]))
    return [{ protocol, rules, family: rules, cars }]
  return verified.filter(
    v => v.protocol === protocol && v.family === engine.family && v.cars.every(car => cars.includes(car))
  )
}

export const supportedVersions = versionsForEngine(PROTOCOL, RULES, carIds)
