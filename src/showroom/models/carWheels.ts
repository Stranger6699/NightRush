import { clamp, mix, TAU } from '../../game/math'
import { type Batch, type Surface, type V } from '../../graphics/mesh'
import { VehicleBatch } from '../../graphics/vehicleBatch'
import { profiles } from './chassis'

// Local +X points outboard. The dimensions here are for the unmounted
// tyre. displayWheel scales the complete brake and wheel assembly together.
const designs = [
  { rim: 0.278, rotor: 0.204, inset: 0.014, discX: 0.028, hub: 0.086, caliper: 0xd92117 },
  { rim: 0.278, rotor: 0.212, inset: 0.012, discX: 0.031, hub: 0.085, caliper: 0xffbc09 },
  { rim: 0.266, rotor: 0.193, inset: 0.053, discX: -0.006, hub: 0.071, caliper: 0xd42819 },
  { rim: 0.239, rotor: 0.179, inset: 0.015, discX: 0.019, hub: 0.079, caliper: 0xb9d709 },
  { rim: 0.275, rotor: 0.21, inset: 0.015, discX: 0.022, hub: 0.077, caliper: 0xff6309 },
  { rim: 0.272, rotor: 0.208, inset: 0.012, discX: 0.032, hub: 0.09, caliper: 0x16b9cf },
  { rim: 0.246, rotor: 0.183, inset: 0.029, discX: 0.014, hub: 0.082, caliper: 0x19b3cf },
  { rim: 0.28, rotor: 0.215, inset: 0.013, discX: 0.029, hub: 0.081, caliper: 0xdc1b20 },
]

// Use the selected enamel on the crown of the blade and its rolled edge.
// The narrow diamond-cut edges on the S9 catch more light than the castings.
const finish = (face: number, edge: number): { enamel: Surface; bevel: Surface } => ({
  enamel: [0xffffff, 11, face],
  bevel: [0xffffff, 11, edge],
})
const finishes = [
  finish(0.88, 1.08),
  finish(0.86, 1.19),
  finish(0.96, 1.1),
  finish(0.95, 1.02),
  finish(0.9, 1.22),
  finish(0.93, 1.11),
  finish(0.99, 1.05),
  finish(0.96, 1.12),
]
const recess: Surface = [0xffffff, 11, 0.47]
const alloy: Surface = [0xc3cad3, 5]
const turned: Surface = [0xe0deda, 5]
const graphite: Surface = [0x454854, 5]
const shadow = 0x0d0e13
const polar = (x: number, r: number, a: number): V => [x, r * Math.cos(a), r * Math.sin(a)]

// Turn a profile on the axle with a hard edge between adjacent bands.
function band(b: Batch, x: number, r: number, end: number, radius: number, s: Surface, segments = 48) {
  b.grid(segments, 1, (u, v) => polar(mix(x, end, v), mix(r, radius, v), TAU * u), s)
}

function disc(b: Batch, [x, y, z]: V, radius: number, s: Surface, n: number, phase = -Math.PI * 0.5) {
  // Match Batch.tube on +X, or pass a zero phase to meet a turned band.
  if (b instanceof VehicleBatch) n = n >= 30 ? VehicleBatch.wheelSegments(n / 2) : Math.min(n, 6)
  const p = (a: number): V => [x, y + radius * Math.cos(a + phase), z + radius * Math.sin(a + phase)]
  const draw = () => {
    for (let i = 0; i < n; i++) b.tri([x, y, z], p((i * TAU) / n), p(((i + 1) * TAU) / n), s)
  }
  // Omit the caps of sub-pixel fasteners together with their stems.
  if (b instanceof VehicleBatch && radius < 0.01) b.nearOnly(draw)
  else draw()
}

// Four angular samples per staggered shoulder cut in DisplayBatch. Keep
// the same stations at every rubber seam through to the two bead seats.
const touring = (m: number) => m === 2 || m === 6
const segments = (m: number) => (m === 3 ? 76 : touring(m) ? 56 : 64)

function tire(b: Batch, m: number) {
  const { tireHalfWidth: w, tireRadius: r } = profiles[m]
  const { rim } = designs[m]
  const n = segments(m)
  const gravel = m === 3
  const rubber = gravel ? 0x414142 : touring(m) ? 0x333336 : 0x363638
  const tread: Surface = [rubber, 14]
  const sidewall: Surface = [gravel ? 0x38383a : 0x3e3e40, 15]
  const roll = gravel ? 0.029 : touring(m) ? 0.033 : 0.024
  const shoulderX = w - 0.008
  const flat = shoulderX - roll
  const shoulder = r - roll - 0.0015
  const bead = touring(m) || gravel ? 0.015 : 0.012

  // The centre 3/4 of the tread texture covers the curved running surface.
  // Cut real tapered channels into it, with a broad central rib on the two
  // touring tyres and wider, deeper voids on the gravel tyre.
  const channels = gravel ? [-0.21, 0.21] : touring(m) ? [-0.176, 0.176] : [-0.222, -0.074, 0.074, 0.222]
  const slot = gravel ? 0.027 : touring(m) ? 0.021 : 0.015
  const depth = gravel ? 0.007 : 0.005
  const strip = (from: number, to: number, a: number, z: number, rows = 1) =>
    b.grid(
      n,
      rows,
      (u, v) => {
        const t = mix(from, to, v) / 0.375
        return polar(flat * t, r - 0.0015 * t * t - mix(a, z, v), TAU * u)
      },
      a || z ? [rubber, 14, a === z ? 0.22 : 0.54] : tread,
      (_, u, v) => [u * n * 0.5, 0.5 + mix(from, to, v)]
    )
  const runningSurface = () => {
    let cursor = -0.375
    for (const t of channels) {
      const base = slot * 0.61
      strip(cursor, t - slot, 0, 0, cursor < 0 && t > 0 ? 2 : 1)
      strip(t - slot, t - base, 0, depth)
      strip(t - base, t + base, depth, depth)
      strip(t + base, t + slot, depth, 0)
      cursor = t + slot
    }
    strip(cursor, 0.375, 0, 0)
  }
  if (b instanceof VehicleBatch) b.tread(n, runningSurface)
  else runningSurface()

  // Carve staggered blocks along the same swept path as the sipes in
  // tyre(). Fade the cut tangentially at both ends of the quarter-circle.
  for (const sign of [-1, 1]) {
    for (const half of [0, 1])
      b.grid(
        n,
        3,
        (u, v) => {
          const t = (v + half) * 0.5
          const across = sign > 0 ? t : 1 - t
          const a = across * Math.PI * 0.5
          const pitch = u * n * 0.5 + (gravel ? 2.1 : 1.73) * (0.375 + across * 0.125) + (sign > 0 ? 0.5 : 0)
          const cut = (gravel ? 0.005 : 0.0029) * Math.sin(Math.PI * pitch) ** 6 * Math.sin(2 * a) ** 2
          return polar(sign * (flat + (roll - cut) * Math.sin(a)), shoulder + (roll - cut) * Math.cos(a), TAU * u)
        },
        tread,
        (_, u, v) => [u * n * 0.5, (sign > 0 ? 0.875 : 0) + 0.0625 * (v + half)]
      )
  }
  // The moulded ribs frame the lettering. Blend into the shoulder with
  // a vertical tangent, keeping the widest point at the sidewall centre.
  b.grid(
    n,
    gravel ? 8 : 4,
    (u, v) => {
      const distance = Math.abs(Math.abs(v - 0.5) - 0.375)
      const rib = Math.cos(Math.PI * 0.5 * Math.min(1, distance * 10)) ** 2
      // The taller RS shoulder blocks wrap just onto the sidewall.
      const block = gravel
        ? Math.cos(Math.PI * (u * n * 0.5 + 1.55)) ** 4 * Math.sin(Math.PI * Math.min(1, 4 * v)) ** 2
        : 0
      const x = mix(shoulderX, w, Math.sin(Math.PI * v) ** 2) + 0.0013 * rib + 0.002 * block
      return polar(x, mix(shoulder, rim + bead, v), TAU * u)
    },
    sidewall
  )
  // Raised rubber rim protector and a narrow shadow at the bead seat.
  b.grid(
    n,
    3,
    (u, v) => polar(shoulderX + 0.006 * Math.sin((Math.PI * v * 2) / 3) ** 2, rim + mix(bead, 0.002, v), TAU * u),
    [0x2c2c30, 3]
  )
  band(b, w - 0.0035, rim + 0.002, w - 0.002, rim, [0x14161d, 3], n)
  band(b, -shoulderX, shoulder, -w + 0.007, rim, [0x171922, 3], n)
}

// Tessellate the braking track around through-holes. The GT uses shallower
// milled slots. Adjacent sectors share their perimeter across staggered rows.
function brakingTrack(b: Batch, m: number, x: number, outer: number) {
  const slot = m === 2
  const rows = slot ? 1 : 3
  const columns = slot ? 12 : 24
  const pitch = TAU / columns
  // Keep 72 segments around the circumference. Only the slots need
  // extra points along their long radial sides.
  const arc = 72 / columns
  const radialSteps = slot ? 6 : 1
  const perimeter = 2 * (arc + radialSteps)
  const depth = slot ? 0.0028 : 0.008
  const bore = slot ? 0.0019 : 0.00265
  const steel: Surface = [m === 1 ? 0xaaa8a6 : 0xb5b2b2, 18]
  const uv = ([, y, z]: V): [number, number] => [0, (outer - Math.hypot(y, z)) / 0.068]
  if (slot) band(b, x - 0.008, outer, x - 0.008, outer - 0.068, shadow, 36)
  for (let col = 0; col < columns; col++) {
    for (let row = 0; row < rows; row++) {
      // Sweep by precisely two angular divisions over the width of the
      // track so both rims of the annulus align with the turned bands.
      const radial = (v: number) => outer - (0.068 * (row + v)) / rows
      const angle = (u: number, v: number) => pitch * (col + u) - ((TAU / 36) * (row + v)) / rows
      const border = (u: number) => {
        const t = perimeter * u
        const a = clamp(Math.min(t, perimeter - radialSteps - t) / arc)
        const v = clamp(Math.min(t - arc, perimeter - t) / radialSteps)
        return polar(x, radial(v), angle(a, v))
      }
      const hole = (u: number, h: number, d: number): V => {
        const t = 4 * u
        const v = slot ? 0.175 + 0.65 * clamp(Math.min(t - 1, 4 - t)) : 0.5
        const a = angle(0.5, v)
        const phase = slot ? Math.min(1, t) + clamp(t - 2) - 0.5 : 2 * u - 0.375
        const theta = a + Math.PI * phase
        return [x - d, radial(v) * Math.cos(a) + h * Math.cos(theta), radial(v) * Math.sin(a) + h * Math.sin(theta)]
      }
      const plate = (u: number, v: number, back: boolean): V => {
        const a = border(u),
          z = hole(u, back ? bore : bore + 0.001, 0)
        return [back ? x - 0.008 : x, mix(a[1], z[1], v), mix(a[2], z[2], v)]
      }
      b.grid(perimeter / 2, 1, (u, v) => plate(u, v, false), steel, uv)
      if (slot) {
        const floor = polar(x - depth, radial(0.5), angle(0.5, 0.5))
        const edge = (j: number) => hole(j / perimeter, bore, depth)
        for (let j = 0; j < perimeter; j++) b.tri(floor, edge(j), edge(j + 1), shadow)
      } else b.grid(perimeter / 2, 1, (u, v) => plate(u, v, true), shadow)
      b.grid(perimeter / 2, 1, (u, v) => hole(u, bore + 0.001 * (1 - v), 0.0009 * v), [0x747377, 18], uv)
      b.grid(perimeter / 2, 1, (u, v) => hole(u, bore, mix(0.0009, depth, v)), 0x111218)
    }
  }
}

function rotor(b: Batch, m: number) {
  const { rotor: r, discX: x } = designs[m]
  // Separate plates joined by cooling vanes. At a shallow viewing angle
  // the open slots can be seen between the barrel and the swept track.
  const iron: Surface = [0x6c6b70, 5]
  const casting = 0x323337
  // On a rolling disc the shader filters the rows of drilled holes and
  // slots. Preserve the swept track, outside diameter and bell profile.
  if (b instanceof VehicleBatch) {
    disc(b, [x - 0.026, 0, 0], r, casting, 72)
    band(b, x - 0.026, r, x - 0.003, r, iron, 36)
    band(b, x - 0.003, r, x, r - 0.004, iron, 36)
    band(b, x, r - 0.004, x, r - 0.072, [m === 1 ? 0xaaa8a6 : 0xb5b2b2, 18], 36)
    band(b, x, r - 0.072, x - 0.003, 0.089, graphite, 36)
    band(b, x - 0.003, 0.089, x + 0.013, 0.08, graphite, 36)
    return
  }
  disc(b, [x - 0.026, 0, 0], r - 0.002, 0x2b2b30, 72)
  band(b, x - 0.026, r - 0.002, x - 0.024, r, graphite, 36)
  band(b, x - 0.024, r, x - 0.019, r, iron, 36)
  band(b, x - 0.019, r, x - 0.019, r - 0.072, casting, 36)
  band(b, x - 0.019, r - 0.072, x - 0.008, r - 0.072, shadow, 36)
  band(b, x - 0.008, r - 0.004, x - 0.008, r, graphite, 36)
  for (let i = 0; i < 48; i++) {
    const a = (i * TAU) / 48
    const vane = (side: number, dx: number, dr: number) => polar(x - dx, r - dr, a + 0.014 * side + dr * 2)
    const p = (side: number, dr: number) => vane(side, 0.0191, dr)
    const q = (side: number, dr: number) => vane(side, 0.0079, dr)
    const lip = 0.001,
      end = 0.044
    b.quad(p(-1, lip), p(1, lip), q(1, lip), q(-1, lip), iron)
    b.quad(p(-1, end), p(1, end), q(1, end), q(-1, end), casting)
    for (const d of [-1, 1]) b.quad(p(d, lip), q(d, lip), q(d, end), p(d, end), casting)
    for (const f of [p, q]) b.quad(f(-1, lip), f(1, lip), f(1, end), f(-1, end), casting)
  }
  band(b, x - 0.008, r, x - 0.003, r, iron, 36)
  band(b, x - 0.003, r, x, r - 0.004, iron, 36)
  brakingTrack(b, m, x, r - 0.004)
  band(b, x, r - 0.072, x - 0.003, r - 0.077, graphite, 36)
  band(b, x - 0.003, r - 0.077, x - 0.003, 0.089, 0x35363a, 36)
  band(b, x - 0.003, 0.089, x + 0.013, 0.08, graphite, 36)
  if (m !== 2) {
    const pitch = (r - 0.077 + 0.089) * 0.5
    for (let i = 0; i < 10; i++) {
      const a = (i * TAU) / 10
      const post = polar(x, pitch, a),
        cap = polar(x + 0.002, pitch, a)
      const base = polar(x - 0.0035, pitch, a)
      disc(b, base, 0.006, graphite, 10)
      b.tube(base, post, 0.006, graphite, 10, 0.0058, false)
      b.tube(post, cap, 0.0058, iron, 10, 0.004, false)
      disc(b, cap, 0.004, graphite, 10)
    }
  }
}

// Each window in the wheel centre has a rounded root. Split spokes have a
// second, narrower window starting at 'fork'. Dimensions are measured in
// the plane of the wheel, including the half-gap at the outer lip.
const spokes = [
  { count: 10, waist: 0.021, tip: 0.022, root: 0.073, gap: 0, fork: 0, roll: 0.0031, bow: 0.005 },
  { count: 5, waist: 0.018, tip: 0.019, root: 0.069, gap: 0.053, fork: 0.106, roll: 0.0028, bow: 0.003 },
  { count: 5, waist: 0.066, tip: 0.069, root: 0.076, gap: 0, fork: 0, roll: 0.0054, bow: 0.004 },
  { count: 10, waist: 0.0335, tip: 0.035, root: 0.089, gap: 0, fork: 0, roll: 0.0043, bow: 0.006 },
  { count: 5, waist: 0.0185, tip: 0.021, root: 0.074, gap: 0.045, fork: 0.097, roll: 0.003, bow: 0.004 },
  { count: 6, waist: 0.019, tip: 0.021, root: 0.066, gap: 0.053, fork: 0.083, roll: 0.003, bow: 0.004 },
  { count: 8, waist: 0.044, tip: 0.045, root: 0.082, gap: 0, fork: 0, roll: 0.0051, bow: 0.006 },
  { count: 5, waist: 0.02, tip: 0.02, root: 0.069, gap: 0.029, fork: 0.088, roll: 0.003, bow: 0.004 },
]
const forged = { shoulder: 0.018, barrel: 0.029 }
const seats = [
  { shoulder: 0.018, barrel: 0.03 },
  forged,
  { shoulder: 0.026, barrel: 0.04 },
  { shoulder: 0.019, barrel: 0.024 },
  forged,
  forged,
  { shoulder: 0.022, barrel: 0.028 },
  forged,
]
const centerLock = (m: number) => m === 1 || m === 5 || m === 7
const flange = (m: number) => (centerLock(m) ? 0.044 : 0.064)
const webDepth = 0.023

// Build the web from the bolted flange all the way to the rolled rim. Work
// on half a spoke at a time. The longitudinal stations match on both sides
// even where the inner and outer windows start at different radii.
function blade(b: Batch, m: number, angle: number, arm: number) {
  const { rim, inset, hub } = designs[m]
  const { enamel, bevel } = finishes[m]
  const { count, waist, tip, root, gap, fork, roll, bow } = spokes[m]
  const face = profiles[m].tireHalfWidth - inset
  const start = flange(m)
  const end = rim - seats[m].shoulder + 0.001
  const pitch = Math.PI / count
  const lock = centerLock(m)
  const stations = gap ? [start, root, fork, end] : [start, root, end]
  // Taper the common stem before splaying the two arms of each Y.
  const axis = (r: number) => {
    if (!gap) return 0
    const base = waist * 0.5 + 0.004
    const lead = (base - start * pitch * 0.5) / (fork - start)
    const branch = (gap + tip * 0.5 - base) / (end - fork)
    const d = r - fork
    const blend = Math.abs(d) < 0.014 ? (d + 0.014) ** 2 / 0.056 : Math.max(0, d)
    return base + lead * d + (branch - lead) * blend
  }
  for (const side of [-1, 1]) {
    const inside = side === -arm
    const throat = inside ? fork : root
    const span = (r: number) => (inside ? axis(r) : pitch * r - axis(r))
    const width = (r: number) => mix(waist, tip, ((r - root) / (end - root)) ** 2)
    // A square-root opening has a circumferential tangent at the foot of
    // the window. Scale it to the intended fillet radius, then blend into
    // the straight middle section of the spoke.
    const fillet = inside ? 0.005 : m === 3 || m === 6 ? 0.017 : 0.011
    const k = Math.sqrt(2 * fillet * (end - throat)) / (span(throat) - width(throat) * 0.5 + roll)
    for (let i = 1; i < stations.length; i++) {
      const a = stations[i - 1],
        z = stations[i]
      const steps = z === end ? 6 : a === start ? 2 : Math.max(3, Math.ceil((z - a) / 0.01))
      const section = (u: number, v: number, edge: number, depth: number) => {
        const r = mix(a, z, a === start ? u : u * (0.04 + 0.96 * u))
        const t = (r - start) / (end - start)
        const d = Math.max(0, r - throat)
        const q = d / (end - throat)
        const gate = Math.sqrt((k * k * q) / (1 + (k * k - 1) * q))
        const half = span(r)
        const opening = (half - width(r) * 0.5 + roll) * gate
        // The edge rolls radially at the root and tangentially further
        // up each arm. Both halves meet before the opening, including at
        // the back of the rim, with no strip of bevel down the centre.
        const rise = Math.min(1, (r - start) / (throat - start))
        const round = edge * roll * v * rise
        const turn = d / (d + fillet * 0.5)
        const radius = r + round * (1 - turn)
        const offset = arm * axis(r) + side * v * (half - opening + round * Math.sqrt(turn))
        const crown = Math.min(1, d / 0.022)
        const sag = roll * 0.36 * v * v * (1 - depth / webDepth) * crown * crown * (3 - 2 * crown)
        // The thin centre-lock spokes rise on a shallow arc. The bolted
        // wheels roll into a nearly flat lug plate at their inner end.
        const riseToLip = lock ? t : t * t * (3 - 2 * t)
        const x = mix(hub, face - 0.003, riseToLip) + bow * 4 * t * (1 - t)
        return polar(x - sag - depth, radius, angle + offset / r)
      }
      b.grid(steps, 3, (u, v) => section(u, v, 0, 0), enamel)
      b.grid(steps, 3, (u, v) => section(u, v, 1, webDepth), graphite)
      if (a < throat) continue
      const corner = (u: number, v: number) => {
        const theta = v * Math.PI * 0.5
        return section(u, 1, Math.sin(theta), roll * (1 - Math.cos(theta)))
      }
      b.grid(steps, 3, corner, bevel)
      b.grid(steps, 1, (u, v) => section(u, 1, 1, mix(roll, webDepth, v)), recess)
      if (z === end) {
        // Close the casting inside the barrel on the same profile as its
        // crown, rolled edge and flat back.
        const mid = section(1, 0.5, 0.5, webDepth * 0.5)
        const rim: V[] = []
        for (let j = 0; j <= 3; j++) rim.push(section(1, j / 3, 0, 0))
        for (let j = 1; j <= 3; j++) rim.push(corner(1, j / 3))
        for (let j = 3; j >= 0; j--) rim.push(section(1, j / 3, 1, webDepth))
        for (let j = 0; j < rim.length; j++) b.tri(mid, rim[j], rim[(j + 1) % rim.length], recess)
      }
    }
  }
}

// Turn a stepped valve and its screw cap on one inclined axis.
function valveStem(b: Batch, face: number, barrel: number, angle: number) {
  const point = (u: number, t: number, radius: number): V => {
    const dr = Math.SQRT1_2 * radius * Math.cos(TAU * u)
    const side = radius * Math.sin(TAU * u)
    const [x, y, z] = polar(face - 0.014 + t + dr, barrel + 0.003 - t + dr, angle)
    return [x, y - side * Math.sin(angle), z + side * Math.cos(angle)]
  }
  const turn = (a: number, z: number, r0: number, r1: number, s: Surface) =>
    b.grid(6, 1, (u, v) => point(u, mix(a, z, v), mix(r0, r1, v)), s)
  turn(0, 0.009, 0.006, 0.0037, graphite)
  turn(0.009, 0.01, 0.0037, 0.0045, alloy)
  turn(0.01, 0.015, 0.0045, 0.0045, graphite)
  turn(0.015, 0.016, 0.0045, 0.0034, alloy)
  for (const [t, r] of [
    [0, 0.006],
    [0.016, 0.0034],
  ]) {
    for (let i = 0; i < 12; i++) b.tri(point(0, t, 0), point(i / 12, t, r), point((i + 1) / 12, t, r), graphite)
  }
}

function rim(b: Batch, m: number) {
  const { tireHalfWidth: w } = profiles[m]
  const { rim: lip, inset, discX } = designs[m]
  const { enamel, bevel } = finishes[m]
  const face = w - inset
  const barrel = lip - seats[m].barrel
  const seat = lip - seats[m].shoulder
  const n = segments(m)
  const turn = (x: number, r: number, end: number, radius: number, surface: Surface) =>
    band(b, x, r, end, radius, surface, n)
  const polished = m === 2 || m === 6
  const edge = polished || m === 4 ? turned : bevel
  // A turned lip on the GT and SP extends into a recessed dish. Other
  // monoblocks have only a thin machined edge on the painted flange.
  turn(w - 0.002, lip, w - 0.001, lip - 0.005, edge)
  turn(w - 0.001, lip - 0.005, w - 0.003, lip - 0.008, polished ? turned : enamel)
  turn(w - 0.003, lip - 0.008, w - 0.007, lip - 0.01, alloy)
  if (m === 2) {
    // A stepped polished outer ring and a narrow relief cut under it.
    // Curved sections catch the studio strip light even looking down the axle.
    turn(w - 0.007, lip - 0.01, w - 0.006, lip - 0.012, graphite)
    turn(w - 0.006, lip - 0.012, w - 0.002, lip - 0.015, turned)
    turn(w - 0.002, lip - 0.015, w - 0.006, lip - 0.019, turned)
    b.grid(
      n,
      4,
      (u, v) => {
        const a = v * Math.PI * 0.5
        return polar(w - 0.006 - (w - 0.006 - face) * Math.sin(a), lip - 0.019 - 0.004 * (1 - Math.cos(a)), TAU * u)
      },
      alloy
    )
    turn(face, lip - 0.023, face, seat, graphite)
    turn(face, seat, face - 0.006, barrel, turned)
  } else if (m === 3 || m === 6) {
    turn(w - 0.007, lip - 0.01, w - 0.008, lip - 0.013, polished ? graphite : alloy)
    b.grid(
      n,
      3,
      (u, v) => {
        const t = v * Math.PI * 0.5
        return polar(face + (w - 0.008 - face) * Math.cos(t), mix(lip - 0.013, seat, Math.sin(t)), TAU * u)
      },
      polished ? turned : enamel
    )
    turn(face, seat, face - 0.006, barrel, enamel)
  } else {
    turn(w - 0.007, lip - 0.01, face, seat, recess)
    turn(face, seat, face - 0.006, barrel, m === 1 || m === 0 || m === 4 ? bevel : enamel)
  }
  turn(face - 0.006, barrel, -w + 0.019, barrel, 0x1b1e28)
  // At full lock the inboard flange, dust shield and hub can be seen
  // past the bumper. Set the backing plate behind the caliper bridge.
  turn(-w + 0.019, barrel, -w + 0.007, lip, graphite)
  // Match the showroom's doubled band subdivisions at each circular cap.
  disc(b, [discX - 0.041, 0, 0], barrel, shadow, n * 2)
  turn(discX - 0.041, barrel, discX - 0.043, 0.096, shadow)
  turn(discX - 0.043, 0.096, -w + 0.01, 0.07, 0x252831)
  disc(b, [-w + 0.01, 0, 0], 0.07, shadow, 2 * n)

  const { count, gap } = spokes[m]
  // The R7 has a gap at twelve o'clock, and the XR has a fork at six.
  const phase = m === 0 || m === 7 ? Math.PI / count : 0
  // Fit the valve between the spokes, offset from the middle GT fastener.
  valveStem(b, face, barrel, phase + Math.PI / count + (m === 2 ? 0.093 : 0))
  for (let i = 0; i < count; i++) {
    const a = phase + (TAU * i) / count
    if (gap) {
      blade(b, m, a, -1)
      blade(b, m, a, 1)
    } else blade(b, m, a, 0)
    if (m === 2) {
      // Recessed fasteners on the three-piece drift rim.
      for (const t of [0.205, 0.352, 0.5, 0.648, 0.795]) {
        const bolt = a + (TAU * t) / count
        const p = polar(face - 0.006, barrel + 0.005, bolt)
        const top = polar(face + 0.002, barrel + 0.005, bolt)
        disc(b, p, 0.0044, graphite, 6)
        b.tube(p, top, 0.0044, graphite, 6, 0.004, false)
        disc(b, top, 0.004, alloy, 6)
      }
    }
  }
}

// Machine the lug pockets out of the face of the hub. Each nut occupies
// a sector. Map its perimeter to a round countersink and keep the six flats
// of the fastener below the rim of the socket.
function lugSeats(b: Batch, m: number, bore: number) {
  const { hub: x } = designs[m]
  const { enamel, bevel } = finishes[m]
  const outer = flange(m)
  const pitch = (bore + outer) * 0.5
  const height = (y: number, z: number) => x - (0.004 * (outer - Math.hypot(y, z))) / (outer - bore)
  const nuts = m === 6 ? 4 : 5
  const half = Math.PI / nuts
  const arc = m === 2 ? 6 : 12
  for (let i = 0; i < nuts; i++) {
    const axis = half * (2 * i + 1)
    // Trace the outer arc, radial side, inner arc and return.
    const loop = (u: number) => {
      const t = u * (arc * 2 + 8)
      if (t < arc) return [outer, half * ((2 * t) / arc - 1)]
      if (t < arc + 4) return [mix(outer, bore, (t - arc) / 4), half]
      if (t < arc * 2 + 4) return [bore, half * (1 - (2 * (t - arc - 4)) / arc)]
      return [mix(bore, outer, (t - 2 * arc - 4) / 4), -half]
    }
    const mouth = (u: number, depth: number, size: number): V => {
      const [r, a] = loop(u)
      const t = axis + Math.atan2(r * Math.sin(a), r * Math.cos(a) - pitch)
      const y = pitch * Math.cos(axis) + size * Math.cos(t)
      const z = pitch * Math.sin(axis) + size * Math.sin(t)
      return [height(y, z) - depth, y, z]
    }
    b.grid(
      arc + 4,
      2,
      (u, v) => {
        const [r, a] = loop(u)
        const edge = polar(x, r, axis + a)
        const hole = mouth(u, 0, 0.0155)
        const y = mix(edge[1], hole[1], v),
          z = mix(edge[2], hole[2], v)
        return [height(y, z), y, z]
      },
      enamel
    )
    b.grid(arc + 4, 2, (u, v) => mouth(u, 0.003 * v, mix(0.0155, 0.0125, v)), m === 3 || m === 6 ? bevel : alloy)
    b.grid(arc + 4, 1, (u, v) => mouth(u, mix(0.003, 0.013, v), 0.0125), recess)
    const point = (depth: number) => polar(x - depth, pitch, axis)
    const base = point(0.016),
      stem = point(0.005),
      top = point(0.003)
    const bottom = (j: number) => mouth(j / (2 * arc + 8), 0.013, 0.0125)
    for (let j = 0; j < 2 * arc + 8; j++) b.tri(base, bottom(j), bottom(j + 1), shadow)
    disc(b, base, 0.0095, graphite, 6)
    b.tube(base, stem, 0.0095, graphite, 6, 0.0095, false)
    b.tube(stem, top, 0.0095, turned, 6, 0.007, false)
    disc(b, top, 0.007, alloy, 6)
  }
}

function center(b: Batch, m: number) {
  const { hub: x, discX } = designs[m]
  const { enamel, bevel } = finishes[m]
  const lock = centerLock(m)
  const boss = flange(m)
  const capRadius = lock ? 0.017 : 0.023
  const bore = 0.03
  const n = lock ? spokes[m].count * 6 : m === 6 ? 24 : m === 2 ? 15 : 30
  // Join the 72 stations on the brake bell to the different number
  // of stations on each web, without leaving gaps or overlapping fans.
  const bell = (j: number) => polar(discX + 0.013, 0.08, (TAU * j) / 72)
  const back = (j: number) => polar(x - webDepth, boss, (TAU * j) / (2 * n))
  let i = 0,
    j = 0
  while (i < 72 || j < 2 * n) {
    if ((i + 1) * 2 * n < (j + 1) * 72) {
      b.tri(bell(i), bell(i + 1), back(j), graphite)
      i++
    } else {
      b.tri(bell(i), back(j + 1), back(j), graphite)
      j++
    }
  }
  if (lock) {
    // A recessed washer, anodised six-sided nut, then the polished edge
    // inside its bore. The cap sits below the flats of the nut.
    const nut: Surface = [m === 5 ? 0x447e92 : m === 7 ? 0xb31d1f : 0xffb512, 5, 1.72]
    band(b, x, boss, x + 0.002, 0.041, bevel, n)
    band(b, x + 0.002, 0.041, x - 0.003, 0.038, graphite, n)
    // Each flat is bounded by a circular washer and a round bore.
    for (let k = 0; k < 6; k++) {
      const hex = (u: number) => Math.cos(Math.PI / 6) / Math.cos(((u - 0.5) * Math.PI) / 3)
      const turn = (u: number, dx: number, radius: number) => polar(x + dx, radius, ((k + u - 0.5) * Math.PI) / 3)
      b.grid(n / 6, 1, (u, v) => turn(u, -0.003, mix(0.038, 0.035 * hex(u), v)), shadow)
      b.grid(n / 6, 1, (u, v) => turn(u, mix(-0.003, 0.011, v), mix(0.035, 0.034, v) * hex(u)), nut)
      b.grid(n / 6, 1, (u, v) => turn(u, mix(0.011, 0.015, v), mix(0.034, 0.031, v) * hex(u)), nut)
      b.grid(n / 6, 1, (u, v) => turn(u, 0.015, mix(0.031 * hex(u), 0.022, v)), nut)
    }
    band(b, x + 0.015, 0.022, x + 0.012, 0.019, nut, n)
    band(b, x + 0.012, 0.019, x + 0.011, capRadius, graphite, n)
  } else {
    lugSeats(b, m, bore)
    band(b, x - 0.004, bore, x + 0.001, 0.028, enamel, n)
    band(b, x + 0.001, 0.028, x + 0.003, 0.025, turned, n)
    band(b, x + 0.003, 0.025, x + 0.001, capRadius, graphite, n)
  }
  const cap = x + (lock ? 0.011 : 0.001)
  const badge: Surface = lock
    ? [m === 1 ? 0xffab18 : m === 5 ? 0x176caf : 0xd62227, 5, 1.51]
    : m === 4
      ? alloy
      : graphite
  disc(b, [cap, 0, 0], capRadius, badge, 2 * n, 0)
  for (const d of [-1, 1])
    b.oriented(
      [cap + 0.0004, 0, 0.004 * d],
      [0.001, 0, 0],
      [0, 0.018, -0.008],
      [0, 0, 0.005],
      m === 1 || m === 4 ? shadow : turned
    )
}

export function wheel(b: Batch, m: number) {
  tire(b, m)
  rotor(b, m)
  rim(b, m)
  center(b, m)
}

// A fixed caliper bridges the disc from the trailing side. It shares the
// steering rack with the rim, but does not spin with the rotor.
export function brakes(b: Batch, m: number) {
  const { rotor: r, discX, caliper } = designs[m]
  const coat: Surface = [caliper, 5, 1.59]
  const span = touring(m) ? 1.12 : m === 1 || m === 5 || m === 7 ? 1.28 : 1.21
  const shell = (u: number, v: number, x: number) => {
    const t = 2 * u - 1
    const end = t ** 6
    const center = Math.exp(-t * t * 15)
    // Two rounded piston housings flank the raised central bridge.
    const valley = Math.exp(-((Math.abs(t) - 0.415) ** 2) * 58)
    const inner = r - 0.059 + 0.022 * end + 0.006 * center + 0.005 * valley
    const outer = r + 0.024 - 0.012 * end - 0.003 * valley
    const relief = 0.017 * v * (1 - v) - 0.011 * end - 0.0036 * valley + 0.002 * center
    const depth = discX + x + relief * Math.max(0, (x - 0.005) / 0.032)
    return polar(depth, mix(inner, outer, v), Math.PI * 0.5 + span * (u - 0.5))
  }
  // Follow the section from the inside of the front pad around the
  // rounded housing and over the edge of the vented rotor to the back pad.
  const path = [
    [0.84, 0.005],
    [0, 0.005],
    [0, 0.024],
    [0.038, 0.032],
    [0.123, 0.037],
    [0.798, 0.037],
    [0.935, 0.033],
    [1, 0.022],
    [1, 0.005],
    [1, -0.029],
    [0.96, -0.035],
    [0.84, -0.035],
  ]
  for (let i = 0; i < path.length; i++) {
    const [v0, x0] = path[i],
      [v1, x1] = path[(i + 1) % path.length]
    b.grid(16, i === 4 ? 3 : 1, (u, v) => shell(u, mix(v0, v1, v), mix(x0, x1, v)), coat)
  }
  for (const end of [0, 1]) {
    const p = (i: number) => shell(end, path[i][0], path[i][1])
    const mid = shell(end, 0.49, 0.016)
    for (let i = 0; i < 8; i++) {
      if (i === 4) {
        const a = shell(end, 0.348, 0.037),
          z = shell(end, 0.573, 0.037)
        b.tri(mid, p(i), a, coat)
        b.tri(mid, a, z, coat)
        b.tri(mid, z, p(i + 1), coat)
      } else b.tri(mid, p(i), p(i + 1), coat)
    }
    b.tri(mid, p(8), p(0), coat)
    b.quad(p(8), p(9), p(10), p(11), coat)
    b.tri(p(8), p(11), p(0), coat)
    // Bridge fasteners sit in stepped sockets above the pad retaining pins.
    const u = end ? 0.884 : 0.116
    const base = shell(u, 0.49, 0.031),
      washer = shell(u, 0.49, 0.04)
    const top = shell(u, 0.49, 0.042)
    disc(b, base, 0.007, graphite, 12)
    b.tube(base, washer, 0.007, graphite, 12, 0.0067, false)
    disc(b, washer, 0.0067, shadow, 12)
    const bolt = shell(u, 0.49, 0.039)
    disc(b, bolt, 0.005, graphite, 6)
    b.tube(bolt, top, 0.005, turned, 6, 0.004, false)
    disc(b, top, 0.004, graphite, 6)
  }
  // Two narrow machined bars set into the bridge.
  for (const row of [0.389, 0.49]) {
    const line = (u: number, v: number, h: number) =>
      shell(0.383 + 0.216 * u + v * 0.016, row + 0.052 * v, mix(0.036, 0.0378, h))
    b.grid(6, 1, (u, v) => line(u, v, 1), turned)
    b.grid(6, 1, (u, v) => line(u, v, 0), graphite)
    for (const d of [0, 1]) {
      b.grid(6, 1, (u, h) => line(u, d, h), alloy)
      b.quad(line(d, 0, 0), line(d, 1, 0), line(d, 1, 1), line(d, 0, 1), alloy)
    }
  }
}
