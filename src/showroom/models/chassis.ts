import { profiles as game } from '../../graphics/carProfile'

// Axle centres, half track, free tyre radius and static deflection in
// metres. The wheel wells, assembly, floor shadow and cameras share these
// dimensions. The driving physics and the original tyre tooling are unchanged.
const suspension = [
  [-1.385, 1.45, 0.842, 0.377, 0.008],
  [-1.442, 1.415, 0.864, 0.375, 0.007],
  [-1.391, 1.368, 0.831, 0.386, 0.01],
  [-1.307, 1.342, 0.824, 0.39, 0.011],
  [-1.468, 1.511, 0.865, 0.386, 0.009],
  [-1.466, 1.44, 0.87, 0.382, 0.007],
  [-1.277, 1.276, 0.782, 0.389, 0.011],
  [-1.414, 1.394, 0.879, 0.382, 0.008],
] as const

export const profiles = game.map((p, m) => {
  if (!suspension[m]) return { ...p, radius: 0, hubHeight: 0 }
  const [frontAxle, rearAxle, trackHalf, radius, compression] = suspension[m]
  // Keep the VX screen, scuttle and their moving wipers on the same rake.
  const roof = m === 1 ? ([-1.376, -0.365, 0.169, 1.22] as const) : p.roof
  return { ...p, roof, frontAxle, rearAxle, trackHalf, radius, hubHeight: radius - compression }
})
