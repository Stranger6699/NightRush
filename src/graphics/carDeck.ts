import { mix, smooth, TAU } from '../game/math'
import { alloy, carbon, darkMetal, gap, mirror, paint, rubber, ventRim, type Vent, type Shell } from './carShell'
import type { Batch, Surface, V } from './mesh'

const perforated: Surface = [0x333845, 21]

// A low central ram-air scoop follows the GT's power bulge. The rolled
// leading edge, mouth and underside all use the same transverse curve.
function induction(b: Batch, s: Shell) {
  const scoop = (x: number, t: number, rise = 0): V => {
    const z = mix(-1.747, -0.98, t) + 0.051 * x * x
    const w = 0.263 + 0.063 * t
    const h = (0.068 + 0.015 * t) * smooth(1, 0, t) * (1 - 0.98 * x ** 8)
    return s.top(z, x * w, h + rise)
  }
  b.grid(20, 14, (u, v) => scoop(2 * u - 1, v, -0.002 * v), paint)
  const lip = (u: number, v: number, behind: number): V => {
    const p = scoop(2 * u - 1, 0)
    const y = s.top(p[2], (u * 2 - 1) * 0.263)[1]
    return [p[0], mix(y, p[1], v), p[2] + behind]
  }
  b.grid(20, 3, (u, v) => lip(u, v, 0.025), [0x333845, 13])
  for (const edge of [0, 1]) {
    b.grid(20, 2, (u, v) => lip(u, edge + (1 - 2 * edge) * v * 0.154, 0.003 * v), carbon)
    b.grid(20, 2, (u, v) => lip(u, edge + (1 - 2 * edge) * 0.154, 0.003 + 0.025 * v), rubber)
    b.grid(3, 4, (u, v) => lip(edge + (1 - 2 * edge) * 0.066 * u, v, 0.002), paint)
  }
  for (const x of [0.29, 0.5, 0.71]) b.grid(1, 2, (u, v) => lip(x + 0.011 * (u - 0.5), v, 0.006), darkMetal)
}

function extractors(b: Batch, s: Shell) {
  const vx = s.m === 1
  const inlet: Vent = (u, v, lift) => {
    const z = vx ? -1.981 + 0.318 * v + 0.093 * u : -1.837 + 0.336 * v + 0.064 * u
    const inner = vx ? 0.17 + 0.065 * v : 0.225 + 0.025 * v
    const width = vx ? 0.126 + 0.096 * v : 0.185 + 0.044 * v
    return s.top(z, inner + u * width, 0.003 + lift)
  }
  b.grid(10, 10, (u, v) => inlet(u, v, 0), perforated)
  ventRim(b, inlet)
  const n = vx ? 2 : 3
  for (let j = 0; j < n; j++) {
    const t = 0.08 + j * (vx ? 0.421 : 0.296)
    const length = vx ? 0.263 : 0.162
    const rise = (u: number, v: number) => 0.007 + 0.021 * v * (0.39 + 0.61 * Math.sin(Math.PI * u))
    const blade = (u: number, v: number, dy = 0): V => inlet(u, t + length * v, rise(u, v) + dy)
    b.grid(10, 3, blade, carbon)
    b.grid(10, 1, (u, v) => blade(u, 1, -0.005 * v), [0x909cad, 5])
    b.grid(10, 1, (u, v) => inlet(u, t + length, mix(0.002, rise(u, 1) - 0.005, v)), gap)
    for (const e of [0, 1]) b.tri(blade(e, 0), blade(e, 1), inlet(e, t + length, 0), rubber)
  }
}

// Shallow engine cover between the VX buttresses. Two intake plenums and
// their ribs are visible through the tinted, crowned panel.
function engineCover(b: Batch, windows: Batch, s: Shell) {
  const bay = (x: number, t: number, lift: number): V => {
    const z = mix(1.222 - 0.064 * x * x, 1.937 - 0.091 * x ** 6, t)
    return s.top(z, x * (0.433 + 0.071 * t), lift)
  }
  const cover = (x: number, t: number) => bay(x, t, 0.071 - 0.015 * x * x - 0.017 * (2 * t - 1) ** 2)
  b.grid(22, 14, (u, v) => bay(u * 2 - 1, v, 0.005), gap)
  windows.grid(20, 12, (u, v) => cover(1 - 2 * u, v), [0x141926, 16])
  for (const d of [-1, 1]) {
    const boundary = (outer: boolean, u: number, v: number) => {
      const x = outer ? d : 2 * u - 1,
        t = outer ? u : (1 + d) / 2
      const a = cover(x, t),
        z = bay(x * (1 + 0.069 * v), t + 0.036 * v * (2 * t - 1), 0.002)
      return [z[0], mix(a[1], z[1], v), z[2]] as V
    }
    for (const outer of [false, true]) b.grid(outer ? 12 : 20, 3, (u, v) => boundary(outer, u, v), carbon)
    const plenum = (u: number, v: number, lift = 0) => {
      const a = 2 * u - 1
      const x = 0.123 + 0.512 * u
      const top = 0.046 - 0.034 * a ** 4 - 0.009 * (v * 2 - 1) ** 6
      return bay(d * x, 0.095 + 0.755 * v + 0.063 * u, top + lift)
    }
    b.grid(10, 10, (u, v) => plenum(u, v), [0xd14729, 5])
    for (let i = 0; i < 5; i++) {
      const rib = 0.09 + 0.184 * i
      b.grid(
        8,
        2,
        (u, v) => plenum(0.119 + 0.762 * u, rib + 0.025 * v, 0.001 + 0.005 * Math.sin(Math.PI * v)),
        [0xc7cdd3, 5]
      )
    }
    for (const x of [0.053, 0.93]) {
      b.grid(1, 8, (u, v) => plenum(x + 0.03 * u, v, 0.002), darkMetal)
    }
    for (let i = 0; i < 4; i++) {
      b.grid(
        4,
        4,
        (u, v) =>
          bay(d * (0.612 + 0.192 * u), 0.194 + 0.172 * i + 0.105 * v, 0.019 + 0.011 * Math.sin(Math.PI * v)),
        darkMetal
      )
    }
    b.grid(4, 8, (u, v) => bay(d * (0.786 + 0.147 * u), 0.126 + 0.762 * v, 0.015), perforated)
    const gill: Vent = (u, v, lift) =>
      mirror(d, s.top(1.224 + 0.627 * v - 0.069 * u, 0.522 + 0.113 * u + 0.037 * v, 0.004 + lift))
    b.grid(6, 14, (u, v) => gill(u, v, 0), perforated)
    for (let i = 0; i < 5; i++) {
      const t = 0.046 + 0.188 * i
      b.grid(6, 2, (u, v) => gill(u, t + 0.093 * v, 0.004 + 0.018 * v), carbon)
      b.grid(6, 1, (u, v) => gill(u, t + 0.093, 0.022 - 0.006 * v), darkMetal)
      b.grid(6, 1, (u, v) => gill(u, t + 0.093, 0.016 * v), gap)
    }
    for (const edge of [0, 1])
      b.grid(2, 12, (u, v) => gill(edge + 0.046 * (u - 0.5), v, 0.022 * Math.sin(Math.PI * u)), carbon)
  }
  b.grid(4, 10, (u, v) => bay(0.123 * (u * 2 - 1), v, 0.022), darkMetal)
  b.grid(
    26,
    2,
    (u, v) => s.top(1.998 - 0.028 * (2 * u - 1) ** 2 + 0.048 * v, 0.485 * (2 * u - 1), 0.005),
    perforated
  )
}

// Fold the lips of the cooling slots back against the perforated tray.
// The same construction also makes the larger shutters behind the LM cab.
function shutters(b: Batch, inlet: Vent, n: number, height: number) {
  b.grid(16, 12, (u, v) => inlet(u, v, 0), perforated)
  ventRim(b, inlet)
  for (let i = 0; i < n; i++) {
    const row = (i + 0.097) / n
    const rise = (u: number, v: number) => height * (0.35 + 0.65 * Math.sin(Math.PI * u)) * (0.17 + 0.83 * v)
    const blade = (u: number, v: number, lift = rise(u, v)) => inlet(u, row + (0.614 * v) / n, lift)
    b.grid(12, 4, blade, carbon)
    b.grid(12, 1, (u, v) => blade(u, 1, rise(u, 1) - 0.004 * v), darkMetal)
    for (const edge of [0, 1]) {
      b.grid(12, 1, (u, v) => blade(u, edge, (rise(u, edge) - 0.004 * edge) * (1 - v)), gap)
      b.grid(1, 4, (u, v) => blade(edge, v, rise(edge, v) * (1 - u)), carbon)
    }
  }
}

function rallyDeck(b: Batch, s: Shell) {
  const outlet: Vent = (u, v, lift) => {
    const x = 2 * u - 1
    return s.top(-1.793 + 0.309 * v + 0.033 * x * x, x * (0.274 - 0.041 * v), 0.005 + lift)
  }
  shutters(b, outlet, 3, 0.025)
  // Quarter-turn bonnet fasteners either side of the heat outlet.
  const start = b.count
  const lock = (a: number, r: number, h: number) =>
    s.top(-1.709 + 0.058 * r * Math.sin(a * TAU), 0.434 + 0.033 * r * Math.cos(a * TAU), h)
  b.grid(20, 1, (u, v) => lock(u, 1 - 0.115 * v, 0.007 * v), rubber)
  b.grid(20, 2, (u, v) => lock(u, 0.885 - 0.685 * v, 0.007), darkMetal)
  b.tube(lock(0, 0, 0.002), lock(0, 0, 0.014), 0.013, alloy, 12)
  b.beam(lock(0.75, 0.439, 0.014), lock(0.25, 0.439, 0.014), 0.007, 0.005, alloy)
  b.mirrorX(start)
}

function touringDeck(b: Batch, s: Shell) {
  // Long reversed cowl. Let the leading edge die into the pressed bonnet
  // and expose a low breathing slot to the driver at the trailing edge.
  const cowl = (u: number, v: number, lift: number) => {
    const x = 2 * u - 1
    const z = mix(-2.097 + 0.142 * x ** 4, -1.019 - 0.036 * x * x, v)
    return s.top(z, (0.222 + 0.115 * v) * x, lift)
  }
  const rise = (u: number, v: number) =>
    (0.074 - 0.028 * v ** 3) * smooth(0, 0.574, v) * (1 - (2 * u - 1) ** 6) - 0.003
  b.grid(24, 20, (u, v) => cowl(u, v, rise(u, v)), paint)
  const lip = (u: number, v: number) => cowl(u, 1, mix(-0.005, rise(u, 1), v))
  b.grid(24, 3, (u, v) => lip(u, 0.856 * v), [0x333845, 13])
  b.grid(24, 1, (u, v) => lip(u, 0.856 + 0.144 * v), carbon)
  const start = b.count
  // Keep the outer edge inside the shoulder crease. Its coarser chord
  // on the distant shell still has to clear the grille below each blade.
  const outlet: Vent = (u, v, lift) =>
    s.top(-1.862 + 0.59 * v - 0.051 * u, 0.327 + 0.042 * v + (0.122 - 0.027 * v) * u, 0.005 + lift)
  shutters(b, outlet, 5, 0.024)
  b.mirrorX(start)
}

function enduranceDeck(b: Batch, s: Shell) {
  const start = b.count
  // A curved pair of outlets flank the pointed centre spine. The front
  // wall rises out of the bonnet into the rounded lip over the opening.
  const duct: Vent = (u, v, lift) => {
    const z = -2.002 + 0.397 * v + 0.152 * u ** 2 - 0.061 * u * v
    const x = 0.047 + 0.29 * u + 0.128 * v * (1 - 0.47 * u)
    return s.top(z, x, 0.006 + lift)
  }
  b.grid(12, 12, (u, v) => duct(u, v, 0), perforated)
  ventRim(b, duct)
  const ramp = (u: number, v: number, inset = 0) =>
    duct(u, 0.043 + 0.53 * v, 0.003 + (0.017 + 0.029 * Math.sin(Math.PI * u)) * v * v - inset)
  b.grid(12, 8, ramp, paint)
  b.grid(12, 1, (u, v) => ramp(u, 1, 0.006 * v), darkMetal)
  b.grid(
    12,
    2,
    (u, v) => {
      const [x, y, z] = ramp(u, 1, 0.006)
      return [x, mix(y, duct(u, 0.573, 0)[1], v), z]
    },
    gap
  )
  for (const edge of [0, 1]) b.grid(1, 8, (u, v) => ramp(edge, v, 0.021 * u), carbon)

  // Mid-engine service cover: two banks of swept shutters and a narrow
  // dorsal fairing taper away below the rear sightline and wing mounts.
  const bay: Vent = (u, v, lift) => {
    const z = mix(1.327 - 0.061 * u ** 2, 1.981 - 0.121 * u ** 2, v)
    return s.top(z, 0.079 + u * (0.369 + 0.042 * v), 0.005 + lift)
  }
  shutters(b, bay, 5, 0.042)
  const spine = (u: number, v: number) =>
    s.top(1.281 + 0.725 * v, u * (0.066 - 0.024 * v), 0.068 * (1 - u ** 4) * Math.sin(Math.PI * v) - 0.002)
  b.grid(8, 16, spine, paint)
  b.mirrorX(start)
}

export function decks(b: Batch, windows: Batch, s: Shell) {
  if (s.m === 0 || s.m === 1) {
    const start = b.count
    extractors(b, s)
    b.mirrorX(start)
  }
  if (s.m === 1) engineCover(b, windows, s)
  if (s.m === 2) induction(b, s)
  if (s.m === 3) rallyDeck(b, s)
  if (s.m === 4) touringDeck(b, s)
  if (s.m === 5) enduranceDeck(b, s)
}
