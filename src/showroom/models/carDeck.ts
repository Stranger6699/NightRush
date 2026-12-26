import { mix, smooth, TAU } from '../../game/math'
import {
  alloy,
  carbon,
  darkMetal,
  gap,
  mirror,
  longRows,
  rearRows,
  slotRows,
  outletColumns,
  outletRows,
  paint,
  roadsterTub,
  rubber,
  type Vent,
  type Shell,
} from './carShell'
import type { Batch, Surface, V } from '../../graphics/mesh'

const perforated: Surface = [0x333845, 21]

// A forward intake on the GT and a reversed extractor on the S9.
// Press the whole roof of the passage out of the hood. The mouth curls
// back into a closed liner, terminating in a grille set well behind the lip.
function induction(b: Batch, s: Shell, outline: NonNullable<Shell['scoop']>) {
  const reversed = s.m === 4,
    direction = reversed ? -1 : 1,
    at = reversed ? 1 : 0
  const columns = reversed ? outletColumns : outletColumns * 2
  const roof = (x: number, t: number, k = 1): V => {
    const [u, z] = outline(Math.abs(x), t)
    const v = reversed ? t : 1 - t
    const depth = reversed ? 0.056 + 0.041 * (1 - v) : 0.073 + 0.019 * (1 - v)
    const crown = (1 - 0.06 * x * x - 0.071 * x ** 8) * smooth(1, reversed ? 0.645 : 0.712, Math.abs(x))
    return s.top(z, Math.sign(x) * u, depth * crown * smooth(0, 0.831, v) * k)
  }
  b.grid(columns, longRows, (u, v) => roof(2 * u - 1, v), paint)
  // Rolled painted skin, elastomer seal and the return into the duct.
  // Both halves of the loop meet at one point at each tip, without a
  // degenerate strip bridging the closing edge.
  const section = [
    [0, 0],
    [0.123, 0.002],
    [0.281, 0.0042],
    [0.58, 0.0075],
    [0.815, 0.0106],
    [1, 0.015],
    [1, 0.046],
  ]
  const throat = (x: number, upper: number, k: number, z: number): V => {
    const y = mix(upper, mix(0.126 + 0.723 * upper, 0.5, x ** 10), k)
    const p = roof(x * (1 - k * 0.189), at, y)
    p[2] += z * direction
    return p
  }
  for (const edge of [0, 1]) {
    for (let i = 1; i < section.length; i++) {
      const [a, h] = section[i - 1],
        [c, j] = section[i]
      b.grid(
        columns,
        i < 6 ? 2 : 1,
        (u, v) => throat(2 * u - 1, edge, mix(a, c, v), mix(h, j, v)),
        i <= 3 ? paint : i === 4 ? darkMetal : i === 5 ? rubber : carbon
      )
    }
    const back = (x: number, e: number) => throat(x, e, 1, 0.046)
    const center = back(0, 0.5)
    for (let i = 0; i < columns * 2; i++) {
      const a = i / columns - 1,
        c = (i + 1) / columns - 1
      b.tri(center, back(a, edge), back(c, edge), [0x3a3d42, 13])
    }
  }
  for (const x of [-0.55, 0, 0.55]) {
    const rail = (v: number, z: number) => throat(x, v, 1, z)
    b.beam(rail(-0.027, 0.029), rail(1.027, 0.029), 0.007, 0.013, darkMetal)
  }
}

// Close all six faces of a formed part using the same subdivision on
// the four mating edges. Depth is measured from the visible face in.
function pressing(
  b: Batch,
  nx: number,
  ny: number,
  at: Vent,
  top: Surface,
  wall: Surface = carbon,
  back: Surface = rubber
) {
  b.grid(nx, ny, (u, v) => at(u, v, 0), top)
  b.grid(nx, ny, (u, v) => at(u, v, 1), back)
  for (const edge of [0, 1]) {
    b.grid(nx, 1, (u, v) => at(u, edge, v), wall)
    b.grid(ny, 1, (u, v) => at(edge, u, v), wall)
  }
}

// Return the paint into the cut, then fold a graphite liner down to the
// heat shield. The grille and blade roots sit inside the stamped bonnet.
function extractors(b: Batch, s: Shell, opening: NonNullable<Shell['outlet']>) {
  const depth = s.m === 5 ? 0.078 : 0.049
  const inlet: Vent = (u, v, height) => {
    const [x, z] = opening(u, v)
    return s.top(z, x, height)
  }
  for (const edge of [0, 1])
    for (const side of [true, false]) {
      const wall = (t: number, inset: number, drop: number) => {
        const u = mix(side ? edge : t, 0.5, 0.124 * inset)
        const v = mix(side ? t : edge, 0.5, 0.065 * inset)
        return inlet(u, v, -drop)
      }
      const n = side ? (s.longOutlet ? longRows : outletRows) : outletColumns
      b.grid(n, 2, (u, v) => wall(u, v * 0.43, 0.006 * v * v), paint)
      b.grid(n, 1, (u, v) => wall(u, 0.43 + 0.42 * v, 0.006 + 0.002 * v), darkMetal)
      b.grid(n, 1, (u, v) => wall(u, 0.85 + 0.15 * v, mix(0.008, depth, v)), carbon)
    }
  b.grid(
    outletColumns,
    s.longOutlet ? longRows : outletRows,
    (u, v) => inlet(0.062 + 0.876 * u, 0.0325 + 0.935 * v, -depth),
    perforated
  )
  if (s.m === 5) {
    // A longer return guides air across the central spine of the prototype.
    // A single enclosed duct floor with a steep return, plus two
    // stiffening webs. All three terminate on the recessed mesh flange.
    pressing(
      b,
      12,
      10,
      (u, v, t) => inlet(0.054 + 0.892 * u, 0.027 + 0.509 * v, mix(-0.006 - 0.048 * (1 - v) ** 2, -0.077, t)),
      carbon,
      darkMetal
    )
    for (const x of [0.33, 0.66])
      pressing(
        b,
        2,
        9,
        (u, v, t) =>
          inlet(x + 0.021 * u, 0.522 + 0.45 * v, mix(-0.016 - 0.014 * v - 0.003 * (2 * u - 1) ** 2, -0.077, t)),
        darkMetal
      )
    return
  }
  const n = s.m === 7 ? 4 : s.m === 1 ? 3 : 4
  for (let i = 0; i < n; i++) {
    // A rolled steel nose and a closed carbon underside section. The
    // end caps are set just inside the duct walls, clear of the paint.
    const section = [
      [0, -0.001],
      [0.029, 0.0004],
      [0.855, 0],
      [0.965, 0.0008],
      [1, 0],
      [0.997, -0.0035],
      [0.914, -0.0053],
      [0.083, -0.0063],
      [0.018, -0.004],
    ]
    const blade = (u: number, k: number) => {
      const [v, h] = section[k]
      const t = (0.117 + i + 0.659 * v + (s.m === 7 ? 0.109 * u : 0)) / n
      const rise = 0.034 * v * (1.136 - 0.229 * (u * 2 - 1) ** 2)
      return inlet(0.052 + 0.896 * u, t, rise - 0.04 + h)
    }
    for (let j = 0; j < section.length; j++) {
      const next = (j + 1) % section.length
      const face = (u: number, v: number): V => {
        const p = blade(u, j),
          q = blade(u, next)
        return [mix(p[0], q[0], v), mix(p[1], q[1], v), mix(p[2], q[2], v)]
      }
      b.grid(
        10,
        1,
        face,
        j === 1 ? [0x303847, 4] : j === 2 || j === 3 ? [0x646d78, 5] : j === 4 ? darkMetal : rubber
      )
      for (const e of [0, 1]) {
        const p = blade(e, 1),
          q = blade(e, 5)
        b.tri(face(e, 0), face(e, 1), [mix(p[0], q[0], 0.5), mix(p[1], q[1], 0.5), mix(p[2], q[2], 0.5)], carbon)
      }
    }
  }
}

// Shallow engine cover between the VX buttresses. Two intake plenums and
// their ribs are visible through the tinted, crowned panel.
function engineCover(b: Batch, windows: Batch, s: Shell) {
  const outline = s.deckOpening!
  const point = (x: number, t: number, h: number) => {
    const [w, z] = outline(Math.abs(x), t)
    return s.top(z, w * Math.sign(x), h)
  }
  // Lay the engine bed below the painted deck. The actual panel of
  // glass sits on its gasket with a shallow crown and no exposed step.
  const bay = (x: number, t: number, h: number) => point(x, t, h - 0.073)
  const cover = (x: number, t: number) =>
    point(0.967 * x, 0.023 + 0.954 * t, 0.0013 + 0.014 * (1 - x * x) * (1 - (2 * t - 1) ** 2))
  const cols = 16
  b.grid(cols, rearRows, (u, v) => bay(u * 2 - 1, v, 0.005), perforated)
  windows.grid(cols, rearRows, (u, v) => cover(1 - 2 * u, v), [0x141926, 30])
  for (const d of [-1, 1]) {
    for (const outer of [false, true]) {
      const n = outer ? rearRows : cols
      const at = (u: number, inset: number, h: number) => {
        const x = outer ? d : 2 * u - 1
        const t = outer ? u : (1 + d) / 2
        return point(x * (1 - 0.033 * inset), mix(t, 0.5, 0.046 * inset), h)
      }
      b.grid(n, 3, (u, v) => at(u, v, 0.0013 * v + 0.0034 * Math.sin(Math.PI * v)), rubber)
      b.grid(n, 1, (u, v) => at(u, 0, -0.068 * v), carbon)
      b.grid(n, 2, (u, v) => at(u, 1, -0.006 * v + 0.0013), darkMetal)
    }
    // The red castings have rolled shoulders. Each stainless strap
    // passes over the casting and is held at both ends by a socket bolt.
    const bolt = (x: number, t: number, h: number) => {
      const a = bay(x, t, h)
      const b1 = bay(x, t, h + 0.004)
      b.tube(a, b1, 0.009, alloy, 10, 0.008)
      b.tube(b1, bay(x, t, h + 0.0046), 0.0041, gap, 6)
    }
    const plenum = (u: number, v: number, lift = 0, layer = 0) => {
      const a = 2 * u - 1
      const c = 2 * v - 1
      const x = 0.135 + 0.479 * u
      const top = 0.013 + 0.031 * (1 - a ** 4) * (0.9 + 0.1 * Math.cos(2 * Math.PI * v)) * (1 - 0.71 * c ** 8)
      return bay(d * x, 0.107 + 0.739 * v + 0.052 * u + 0.02 * c * (1 - a * a), mix(top + lift, 0.003, layer))
    }
    pressing(b, 18, 24, (u, v, t) => plenum(u, v, 0, t), [0xed2021, 31], [0x650c14, 31])
    for (const e of [0, 1]) {
      b.grid(
        4,
        16,
        (u, v) =>
          bay(
            d * (0.11 + 0.483 * e + 0.052 * u),
            0.115 + 0.76 * v + 0.037 * e,
            0.015 + 0.006 * Math.sin(Math.PI * u)
          ),
        darkMetal
      )
    }
    for (let i = 0; i < 5; i++) {
      const t = 0.096 + 0.197 * i
      b.grid(14, 4, (u, v) => plenum(u, t + 0.047 * (v - 0.5), 0.0018 + 0.003 * Math.sin(Math.PI * v)), rubber)
      b.grid(
        14,
        6,
        (u, v) => plenum(u, t + 0.029 * (v - 0.5), 0.0044 + 0.0039 * Math.sin(Math.PI * v)),
        [0xe6e5e1, 5]
      )
      for (const e of [0, 1]) bolt(d * (0.14 + 0.478 * e), 0.107 + 0.739 * t + 0.053 * e, 0.02)
      // Rounded intake runners sweep down into the screened side gallery.
      const runner = (u: number, v: number, offset = 0) => {
        const a = v * TAU
        const arc = Math.sin(u * Math.PI)
        const r = 0.017 + 0.004 * arc + offset
        return bay(
          d * (0.57 + 0.286 * u),
          0.16 + t * 0.739 - 0.072 * u * u + Math.cos(a) * r * 1.49,
          0.013 + 0.018 * arc + r * Math.sin(a)
        )
      }
      b.grid(10, 12, (u, v) => runner(u, v), [0x747578, 5])
      for (const joint of [0.282, 0.709]) b.grid(2, 12, (u, v) => runner(joint + 0.061 * u, v, 0.0028), darkMetal)
    }
    for (const k of [0.826, 0.869])
      b.grid(
        6,
        16,
        (u, v) => bay(d * (k + 0.019 * Math.cos(u * TAU)), 0.095 + 0.786 * v, 0.018 + 0.01 * Math.sin(u * TAU)),
        k > 0.85 ? darkMetal : rubber
      )
    pressing(b, 6, 18, (u, v, t) => bay(d * (0.891 + 0.081 * u), 0.069 + 0.853 * v, 0.024 - 0.021 * t), perforated)
    b.grid(
      4,
      16,
      (u, v) => bay(d * (0.083 + 0.025 * u), 0.05 + 0.904 * v, 0.032 + 0.005 * Math.sin(Math.PI * u)),
      alloy
    )
    for (const t of [0.091, 0.904]) bolt(d * 0.058, t, 0.036)
    const gill: Vent = (u, v, h) => {
      const [x, z] = s.sideGallery!(u, v)
      return mirror(d, s.top(z, x, h))
    }
    bank(b, gill, rearRows, 5, false, 4)
  }
  pressing(b, 8, 16, (u, v, t) => bay(0.123 * (u * 2 - 1), v, 0.022 - 0.019 * t), darkMetal)
  pressing(b, 8, 12, (u, v, t) => bay(0.084 * (u * 2 - 1), 0.04 + 0.92 * v, 0.035 - 0.014 * t), carbon)
  b.grid(18, 4, (u, v) => bay(0.156 * (v - 0.5), 0.209 + 0.593 * u, 0.037), [0xffffff, 10])
  const slot: Vent = (u, v, h) => {
    const [x, z] = s.rearSlot!(u, v)
    return s.top(z, x, h)
  }
  const start = b.count
  bank(b, slot, slotRows, 1, true)
  b.mirrorX(start)
}

// The inlet is the exact aperture used to cut the sheet metal, with
// zero lift on its rim. Stamp a short rolled lip, a graphite throat and
// a recessed grille. Each blade is a complete wedge buried into its rails.
function bank(b: Batch, inlet: Vent, rows: number, count: number, central = false, columns = outletColumns) {
  const narrow = count === 1
  const depth = narrow ? 0.031 : 0.056
  const ih = narrow ? 0.027 : 0.029,
    iv = narrow ? 0.107 : 0.021
  const entry = (u: number, v: number, t: number, h: number) =>
    inlet(central ? u * (1 - ih * t) : mix(ih * t, 1 - ih * t, u), mix(iv * t, 1 - iv * t, v), h)
  const profile = [
    [0, 0],
    [0.214, -0.0008],
    [0.476, -0.0029],
    [0.635, -0.0057],
    [1, -depth],
  ]
  for (const side of [false, true]) {
    for (const e of [0, 1]) {
      if (central && side && e === 0) continue
      for (let k = 1; k < profile.length; k++) {
        const [t0, h0] = profile[k - 1],
          [t1, h1] = profile[k]
        b.grid(
          side ? rows : columns,
          1,
          (u, v) => entry(side ? e : u, side ? u : e, mix(t0, t1, v), mix(h0, h1, v)),
          k < 3 ? paint : k === 3 ? darkMetal : carbon
        )
      }
    }
  }
  b.grid(columns, rows, (u, v) => entry(u, v, 1, -depth), perforated)
  for (let i = 0; i < count; i++) {
    const peak = narrow ? -0.004 : -0.001
    const low = narrow ? -0.023 : -0.028
    const section = [
      [0.068, low],
      [0.104, low + 0.004],
      [0.717, peak - 0.001],
      [0.803, peak],
      [0.803, peak - 0.0037],
      [0.099, low - 0.003],
    ]
    const blade = (u: number, j: number) => {
      const [t, h] = section[j]
      const bow = central ? u * u : (u * 2 - 1) ** 2
      return entry(u, (i + t) / count, 0.328, h - 0.003 * bow)
    }
    for (let j = 0; j < section.length; j++) {
      const k = (j + 1) % section.length
      b.grid(
        columns,
        1,
        (u, v) => {
          const p = blade(u, j),
            q = blade(u, k)
          return [mix(p[0], q[0], v), mix(p[1], q[1], v), mix(p[2], q[2], v)]
        },
        j === 2 ? darkMetal : j === 1 ? carbon : rubber
      )
    }
    for (const e of [0, 1]) {
      if (central && !e) continue
      const p = blade(e, 0),
        q = blade(e, 3)
      const mid: V = [(p[0] + q[0]) * 0.5, (p[1] + q[1]) * 0.5, (p[2] + q[2]) * 0.5]
      for (let j = 0; j < section.length; j++) b.tri(mid, blade(e, j), blade(e, (j + 1) % section.length), carbon)
    }
  }
}

function intakeBanks(b: Batch, s: Shell, outline: NonNullable<Shell['outlet']>) {
  const duct: Vent = (u, v, lift) => {
    const [x, z] = outline(u, v)
    return s.top(z, x, lift)
  }
  if (s.m !== 6) {
    bank(b, duct, s.longOutlet ? longRows : outletRows, 5, s.m === 3)
    return
  }
  // Three independent ports on each side of the SP. The bridges
  // between them are actual painted pressing, not a black transfer.
  const slot = (j: number, u: number, v: number, h: number) => {
    const radius = 0.018 - 0.0094 * (2 * u - 1) ** 12
    return s.top(
      -1.457 + 0.086 * j + 0.057 * u + radius * (2 * v - 1),
      0.2694 + 0.17 * u + 0.016 * j + 0.0032 * v,
      h
    )
  }
  for (let j = 0; j < 3; j++) {
    bank(b, (u, v, h) => slot(j, u, v, h), 4, 1)
    if (j === 2) continue
    b.grid(
      outletColumns,
      16,
      (u, v) => {
        const a = slot(j, u, 1, 0),
          z = slot(j + 1, u, 0, 0)
        return s.top(mix(a[2], z[2], v), 0.2726 + 0.17 * u + 0.016 * j + 0.0128 * v)
      },
      paint
    )
  }
}

function rallyDeck(b: Batch, s: Shell) {
  // Quarter-turn bonnet fasteners either side of the heat outlet.
  const start = b.count
  const lock = (a: number, r: number, h: number) =>
    s.top(-1.709 + 0.058 * r * Math.sin(a * TAU), 0.434 + 0.033 * r * Math.cos(a * TAU), h)
  b.grid(20, 1, (u, v) => lock(u, 1 - 0.115 * v, 0.007 * v), rubber)
  b.grid(20, 2, (u, v) => lock(u, 0.885 - 0.685 * v, 0.007), darkMetal)
  b.tube(lock(0, 0, 0.002), lock(0, 0, 0.014), 0.013, alloy, 12)
  b.beam(lock(0.75, 0.439, 0.014), lock(0.25, 0.439, 0.014), 0.007, 0.005, alloy)
  b.grid(
    16,
    6,
    (u, v) => {
      const r = 0.618 + 0.058 * Math.cos(TAU * v)
      return lock(u, r, 0.012 + 0.0024 * Math.sin(TAU * v))
    },
    alloy
  )
  for (const t of [0.25, 0.75]) b.tube(lock(t, 0.786, 0.005), lock(t, 0.786, 0.011), 0.005, rubber, 8)
  b.mirrorX(start)
}

function enduranceDeck(b: Batch, s: Shell) {
  const start = b.count

  // Mid-engine service cover: two banks of swept shutters and a narrow
  // dorsal fairing taper away below the rear sightline and wing mounts.
  const bay: Vent = (u, v, h) => {
    const [x, z] = s.deckOpening!(u, v)
    return s.top(z, x, h)
  }
  bank(b, bay, rearRows, 5)
  b.mirrorX(start)
}

// The closeout behind each pair of seats continues down into the tub.
// Its top surface is also the mounting plate for the two rollover hoops
// or, on the XR, the base of the two full-length aero fairings.
function tonneau(b: Batch, s: Shell) {
  const classic = s.m === 6
  const { back, edge } = roadsterTub(s)
  const trim = classic ? rubber : carbon
  const lip = (u: number, v: number, lift = 0) => {
    const z = mix((classic ? 0.558 : 0.439) + (classic ? 0.063 : 0.111) * u ** 6, back + 0.022, v)
    const y = (classic ? 0.034 : 0.017) * (1 - u ** 10) - (classic ? 0.038 : 0.024) * v ** 6
    return s.top(z, u * edge(z), y + lift)
  }
  b.grid(12, 8, lip, trim)
  b.grid(12, 1, (u, v) => lip(u, 0, -0.381 * v), trim)
  b.grid(2, 8, (u, v) => lip(1, v, -0.095 * u), rubber)
  b.grid(12, 4, (u, v) => lip(u, 0.062 + 0.043 * v, 0.004 * Math.sin(Math.PI * v)), classic ? darkMetal : rubber)
}

function roadsterDeck(b: Batch, windows: Batch, s: Shell) {
  const start = b.count
  tonneau(b, s)
  // A continuous polished arch, with separate shoes and compression
  // collars. The two tangents meet the legs on the same circular section.
  const cx = 0.35,
    cz = 0.686,
    radius = 0.18,
    tube = 0.0235
  const chrome: Surface = [0xeae5de, 5]
  const y = 1.069
  const hoop = (a: number, t: number, r = tube): V => [
    cx + (radius + r * Math.cos(t)) * Math.cos(a),
    y + (radius + r * Math.cos(t)) * Math.sin(a),
    cz + r * Math.sin(t),
  ]
  b.grid(24, 16, (u, v) => hoop(Math.PI * u, v * TAU), chrome)
  for (const e of [0, 1]) {
    const x = cx + (1 - 2 * e) * radius
    const foot = s.top(cz, x / (1.125 * s.width(cz)), 0.035)[1]
    b.grid(
      1,
      16,
      (u, v) => {
        const [px, , pz] = hoop(e * Math.PI, v * TAU)
        return [px, mix(foot, y, u), pz]
      },
      chrome
    )
    const mount = (h: number): V => [x, foot + h, cz]
    b.tube(mount(-0.021), mount(0.008), 0.058, rubber, 16, 0.052)
    b.tube(mount(0.008), mount(0.015), 0.05, chrome, 16, 0.046)
    b.tube(mount(0.015), mount(0.024), 0.034, darkMetal, 16, 0.026)
    for (const d of [-1, 1]) {
      const bolt = x + 0.041 * d
      b.tube([bolt, foot + 0.014, cz], [bolt, foot + 0.018, cz], 0.004, darkMetal, 6)
    }
  }
  // Turn the tonneau piping up at its outer edge and run a row of snaps
  // along the folded soft-top cover, clear of the boot shut line.
  const boot = (u: number, v: number, lift = 0) => {
    const end = 1.082 - 0.151 * u ** 4
    const rise = 0.037 * (1 - u ** 12) * smooth(1, 0.72, v)
    return s.top(mix(0.714, end, v), 0.676 * u, rise + lift - 0.003)
  }
  b.grid(16, 12, boot, rubber)
  b.grid(16, 4, (u, v) => boot(u, 0.793 + v * 0.046, 0.002 + 0.005 * Math.sin(v * Math.PI)), darkMetal)
  for (const x of [0.087, 0.294, 0.506, 0.703, 0.878])
    b.tube(boot(x, 0.743, -0.006), boot(x, 0.743, 0.005), 0.01, chrome, 8, 0.008)
  // The third brake light sits on a shallow pressed ramp. One continuous
  // rim turns across the top, back and both rounded ends, so neither
  // the seal nor the red core projects beyond the cover in side view.
  const glassStart = windows.count
  // Match the tangent through the corner of both outlines. The outer
  // stamping sweeps around a wider radius than the lens itself.
  const end = (u: number, v: number, n: number) => {
    const q = 2 * v - 1
    const r = 0.995 * (u * q) ** n
    return [u * (1 - r / (1 + 4.5 * n)), q * (1 - r / (1 + (9 * n) / 7))]
  }
  const base = (u: number, v: number) => {
    const [a, t] = end(u, v, 2)
    return s.top(1.768 + 0.06 * t - 0.004 * a * a, 0.227 * a, -0.00022)
  }
  const at = (u: number, v: number, inset: number, h: number) => {
    const [a, q] = end(u, v, 8)
    const x = (0.191 - 0.008 * inset) * a
    const t = (1 - 0.43 * inset) * q
    const z = 1.782 + 0.014 * t - 0.004 * x * x + 0.46 * h
    return s.top(z, x, 0.0116 - 0.0071 * t + 0.89 * h)
  }
  const band = (rows: number, p: (u: number, v: number, t: number) => V, finish: Surface) => {
    for (const e of [0, 1]) b.grid(20, rows, (u, t) => p(u, e, t), finish)
    b.grid(6, rows, (v, t) => p(1, v, t), finish)
  }
  b.grid(20, 6, base, rubber)
  band(
    7,
    (u, v, t) => {
      const a = base(u, v)
      const c = at(u, v, 0, 0)
      return [mix(a[0], c[0], t), mix(a[1], c[1], smooth(0, 1, t) ** 1.37), mix(a[2], c[2], t)]
    },
    paint
  )
  band(1, (u, v, t) => at(u, v, 0.28 * t, -0.0006 * t), rubber)
  band(1, (u, v, t) => at(u, v, 0.28 + 0.19 * t, -0.0006 + 0.002 * t), [0x35111d, 5])
  band(1, (u, v, t) => at(u, v, 0.47 + 0.16 * t, 0.0014 - 0.004 * t), [0x410410, 5])
  band(1, (u, v, t) => at(u, v, 0.63 + 0.37 * t, -0.0026 + 0.0018 * t), [0xb90815, 7])
  b.grid(20, 6, (u, v) => at(u, v, 1, -0.0008), [0xf7171c, 7, 1.44])
  windows.grid(
    20,
    6,
    (u, v) => at(u, v, 0.47, 0.0014 + 0.0021 * (1 - u ** 10) * (1 - (2 * v - 1) ** 2)),
    [0x581319, 19]
  )
  windows.mirrorX(glassStart)
  b.mirrorX(start)
}

function spyderDeck(b: Batch, s: Shell) {
  const start = b.count
  tonneau(b, s)
  // Each head fairing has a steep leading edge, a rounded crown above
  // the helmet and a long tail narrowing into the engine cover.
  const hump = (u: number, v: number, lift = 0) => {
    const t = 2 * u - 1
    const z = mix(0.563 + 0.068 * t * t, 1.866 - 0.029 * t * t, v)
    const x = 0.375 + (0.253 - 0.182 * v * v) * t + 0.056 * v * v
    // A flat land at the inlet runs out into a round section near the
    // tail. This leaves a seat for the rails on each side of the vent.
    const side = Math.max(0, (Math.abs(t) - 0.396) / 0.604)
    const land = (1 - 0.12 * t * t) * (1 - side * side * (1.43 - 0.43 * side))
    const across = mix(land, (1 - t ** 4) * (1 - (0.253 + 0.235 * v) * t * t), smooth(0.17, 0.73, v))
    const fall = (1 - v) ** 1.73 * (1 + 1.31 * v)
    const height = (0.298 + 0.142 * smooth(-0.053, 0.114, v)) * fall * across
    return s.top(z, x / (1.125 * s.width(z)), height - 0.005 + lift)
  }
  // Eight stamped patches share the rim of the slot in the fairing.
  // Its rails follow the narrowing sides back towards the engine.
  const zone = [0, 0.078, 0.378, 1],
    rows = [6, 12, 16],
    columns = [6, 10, 6]
  const frontSteps = columns[0] + columns[1] + columns[2]
  const edge = (v: number) => (0.5 * columns[1]) / frontSteps - 0.052 * v
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 3; i++) {
      if (j === 1 && i === 1) continue
      b.grid(
        columns[i],
        rows[j],
        (u, v) => {
          const t = mix(zone[j], zone[j + 1], v)
          const span = edge(t)
          const x = i === 0 ? u * (0.5 - span) : i === 1 ? 0.5 + span * (2 * u - 1) : mix(0.5 + span, 1, u)
          return hump(x, t)
        },
        paint
      )
    }
  }
  // The crown vents stand just proud of the fairing. Roll the carbon
  // surround out of the cut edge, then turn it back to the inlet mesh.
  const socket = (u: number, v: number, d: number, h: number) => {
    const x = 2 * u - 1,
      a = 2 * v - 1
    const corner = x ** 6 * a ** 12
    const t = mix(zone[1], zone[2], 0.5 + 0.5 * a * (1 - d * (0.046 + 0.017 * corner)))
    return hump(0.5 + edge(t) * x * (1 - d * (0.084 + 0.031 * corner)), t, h * (1 - 0.28 * v) * (1 - 0.38 * x * x))
  }
  const band = [
    [0, 0],
    [0.17, 0.002],
    [0.34, 0.008],
    [0.57, 0.013],
    [0.82, 0.015],
    [0.96, 0.014],
    [1, 0.012],
    [1, -0.045],
  ]
  for (let j = 1; j < band.length; j++) {
    const [d0, h0] = band[j - 1],
      [d1, h1] = band[j]
    const lip = (u: number, v: number, t: number) => socket(u, v, mix(d0, d1, t), mix(h0, h1, t))
    const surface = j === 1 ? rubber : j === 5 ? darkMetal : carbon
    for (const e of [0, 1]) {
      b.grid(columns[1], 1, (u, v) => lip(u, e, v), surface)
      b.grid(rows[1], 1, (u, v) => lip(e, u, v), surface)
    }
  }
  b.grid(columns[1], rows[1], (u, v) => socket(u, v, 1, -0.045), perforated)
  // Each vane has a rounded trailing edge. Tuck both ends into the
  // side rails while its arched middle projects above their crest.
  for (let i = 0; i < 4; i++) {
    const vane = (u: number, v: number, k: number) => {
      const h = 0.026 - 0.035 * (1 - v) ** 2 * (1 + 0.44 * v) - 0.0145 * (2 * u - 1) ** 4 - 0.007 * k
      return socket(u, (i + 0.057 + 0.785 * v) / 4, 0.951, h)
    }
    const lip = (e: number, v: number) => e + (2 * e - 1) * 0.039 * Math.sin(v * Math.PI)
    const depth = (v: number) => 0.5 - 0.5 * Math.cos(v * Math.PI)
    for (const e of [0, 1]) {
      b.grid(columns[1], 7, (u, v) => vane(u, v, e), e ? rubber : carbon)
      b.grid(7, 7, (u, v) => vane(e, mix(lip(0, v), lip(1, v), u), depth(v)), carbon)
      b.grid(columns[1], 7, (u, v) => vane(u, lip(e, v), depth(v)), e ? darkMetal : carbon)
    }
  }
  const bulkhead = (u: number, v: number): V => {
    const [x, y, z] = hump(u, 0)
    const next = hump(u, 0.001)
    const fillet = 0.061 * Math.cos(Math.PI * v * 0.5)
    const slope = (next[1] - y) / (next[2] - z)
    const rise = mix(0.711 + 0.028 * (2 * u - 1) ** 2, y, Math.sin(Math.PI * v * 0.5))
    return [x, rise - slope * fillet * smooth(0.59, 1, v), z - fillet]
  }
  for (const [lo, hi, n] of [
    [0, 0.807, 7],
    [0.807, 0.943, 4],
    [0.943, 1, 2],
  ]) {
    const trim = lo === 0.807
    b.grid(
      frontSteps,
      n,
      (u, v) => {
        const p = bulkhead(u, mix(lo, hi, v))
        if (trim) p[2] -= 0.0034 * Math.sin(v * Math.PI) * smooth(0, 0.056, Math.min(u, 1 - u))
        return p
      },
      trim ? darkMetal : carbon
    )
    for (const e of [0, 1])
      b.grid(
        3,
        n,
        (u, v) => {
          const [x, y, z] = bulkhead(e, mix(lo, hi, v))
          return [x + (1 - 2 * e) * 0.028 * u, y - 0.061 * u, z + 0.064 * u]
        },
        carbon
      )
  }
  // The split grille opens out towards the narrow tips of the fairings.
  // Its ridge hides the joint between both banks of folded blades.
  const centre: Vent = (u, v, h) => {
    const [x, z] = s.deckOpening!(u, v)
    return s.top(z, x, h)
  }
  bank(b, centre, rearRows, 8)
  const spine = (u: number, v: number, lift = 0) =>
    s.top(0.946 + 1.029 * v, 0.018 * u, 0.008 + 0.006 * Math.sin(v * Math.PI) - 0.004 * u * u + lift)
  b.grid(4, 16, spine, darkMetal)
  b.grid(1, 16, (u, v) => spine(1, v, -0.045 * u), carbon)
  for (const e of [0, 1]) b.grid(4, 1, (u, v) => spine(u, e, -0.036 * v), carbon)
  b.mirrorX(start)
}

export function decks(b: Batch, windows: Batch, s: Shell) {
  if (s.outlet) {
    const start = b.count
    if (s.m === 3 || s.m === 4 || s.m === 6) intakeBanks(b, s, s.outlet)
    else extractors(b, s, s.outlet)
    b.mirrorX(start)
  }
  if (s.m === 1) engineCover(b, windows, s)
  if (s.scoop) induction(b, s, s.scoop)
  if (s.m === 3) rallyDeck(b, s)
  if (s.m === 5) enduranceDeck(b, s)
  if (s.m === 6) roadsterDeck(b, windows, s)
  if (s.m === 7) spyderDeck(b, s)
}
