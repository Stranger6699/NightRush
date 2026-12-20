import type { CarId } from '../net/protocol'

// Generated from the same models and seat liveries as the live race.
export const roomCarCover = (car: CarId, seat = 1) => `./covers/car-${car}-${seat}.webp`
