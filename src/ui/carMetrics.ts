import type { cars } from '../game/catalog'
import { t } from '../i18n'

// Keep the comparison against the equipped car on the garage's rating scale.
export function carMetrics(car: (typeof cars)[number]) {
  const rating = (name: string, score: number) => ({ name, score, value: Math.round(score * 100), unit: '' })
  return [
    { name: t('极速', 'Speed'), score: car.top / 335, value: car.top, unit: ' km/h' },
    rating(t('加速', 'Accel.'), car.thrust / 14.5),
    rating(t('操控', 'Handling'), (car.grip - 0.66) * 2.17),
    rating(t('漂移', 'Drift'), car.slide * 0.79),
  ]
}
