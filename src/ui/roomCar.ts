import { cars, paints } from '../game/catalog'
import { carIds, type Member } from '../net/protocol'

// Older players send only a model, so show its stock paint.
export function roomPaint(driver: Pick<Member, 'car' | 'paintJob'>) {
  return paints[driver.paintJob?.paint ?? cars[carIds.indexOf(driver.car)].paint]
}
