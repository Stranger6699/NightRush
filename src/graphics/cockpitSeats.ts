import { isRoadster } from '../game/catalog'
import { clamp, mix, smooth } from '../game/math'
import { canopy, seatProfile, sideWindow } from '../showroom/models/carCabin'
import { cabinMounts, floorHeight } from './carProfile'
import { roadsterTub, shell } from '../showroom/models/carShell'
import { black, embroideredCap, finish, panelWrap, steel } from './interior'
import { cross, sub, unit, type Batch, type Surface, type V } from './mesh'

const upholstery = [
  { side: 0x212d44, pad: 0x29364e, welt: 0x2b537a, thread: 0x8de1ed, back: 0x151b26, neck: 0.68, ribs: 3 },
  { side: 0x29222a, pad: 0x54222b, welt: 0xd12e23, thread: 0xe64933, back: 0x242429, neck: 0.701, ribs: 0 },
  { side: 0x462e27, pad: 0x50352c, welt: 0x77493a, thread: 0xe9af60, back: 0x302021, neck: 0.716, ribs: 0 },
  { side: 0x1f3033, pad: 0x1b292c, welt: 0x132124, thread: 0x72e7bc, back: 0x121c22, neck: 0.748, ribs: 2 },
  { side: 0x573127, pad: 0x6b3b2d, welt: 0xbc5827, thread: 0xffca90, back: 0x3e2621, neck: 0.74, ribs: 5 },
  { side: 0x332940, pad: 0x392e4b, welt: 0x9453bd, thread: 0xd4baf8, back: 0x1d1927, neck: 0.742, ribs: 3 },
  { side: 0x823e28, pad: 0x90482e, welt: 0xf6d7a9, thread: 0xf5d0aa, back: 0x773522, neck: 0.696, ribs: 5 },
  { side: 0x23252e, pad: 0x25272d, welt: 0xe0ff08, thread: 0xf5442c, back: 0x171922, neck: 0.699, ribs: 3 },
]

export function embroideryColor(model: number): number {
  return model === 4 ? 0x321b14 : model < 6 ? upholstery[model].thread : 0
}

type Point = (u: number, v: number) => V
const leather = 15
const perforated = 24
const opening: Surface = [0x13141c, finish.cavity]
const sleeveRows = 10
const panRows = 10
const panelUV =
  (centre: number) =>
  (p: V): [number, number] => [p[0] - centre, p[1] + p[2] * 0.32]
const sleeveV = (v: number) => v * (1.38 - 0.38 * v)

// The two rally / spyder guides and the LM's single wide guide cut through
// both skins. Each edge uses the same samples from the pressed lip all the
// way to the back, so even a grazing view sees the inside of the sleeve.
function harness(
  b: Batch,
  model: number,
  from: number,
  to: number,
  front: Point,
  rear: Point,
  insert: Surface,
  shell: Surface
) {
  const single = model === 5
  const centre = front(0, from)[0]
  const uv = panelUV(centre)
  const cols = single ? 18 : 9
  // Keep a complete strip outside either sleeve. Its inner edge is the
  // exact path followed by the inner row of topstitching.
  for (const d of [-1, 1]) {
    for (const at of [front, rear])
      b.grid(
        at === front ? 2 : 1,
        sleeveRows,
        (u, v) => at(d * (0.9 + u * 0.1), mix(from, to, sleeveV(v))),
        at === front ? insert : shell,
        uv
      )
  }
  const trim: Surface = [single ? 0x978e89 : 0xa3a6ac, 1]
  const border = (steps: number, at: (u: number, v: number, t: number) => V, mat: Surface) => {
    for (const k of [0, 1]) {
      b.grid(cols, steps, (u, t) => at(u, k, t), mat, uv)
      b.grid(sleeveRows, steps, (v, t) => at(k, v, t), mat, uv)
    }
  }
  for (const d of single ? [1] : [-1, 1]) {
    const slot = (u: number, v: number, t: number, depth: number, back: boolean) => {
      const a = 2 * u - 1,
        h = 2 * v - 1
      const x = a * (1 - 0.087 * h ** 6)
      const y = h * (1 - 0.135 * a ** 6)
      const up = (single ? 0.018 * x * x : 0.024 * x) + y * ((model === 7 ? 0.05 : 0.072) - 0.016 * t)
      const height = (model === 7 ? 0.566 : 0.59) + up
      // Raise the twin guides at the outer edge, with a narrower band
      // on the RS. The LM's wider opening tapers toward the headrest.
      const across = single
        ? x * (0.71 - 0.038 * y - 0.078 * t)
        : 0.438 + 0.037 * y + x * ((model === 3 ? 0.231 : 0.307) + 0.056 * y - 0.059 * t)
      const p = (back ? rear : front)(
        d * mix(0.9 * (single ? a : u), across, depth),
        mix(mix(from, to, sleeveV(v)), height, depth)
      )
      p[2] += (back ? 0.002 : -0.004) * Math.sin(Math.PI * t)
      return p
    }
    for (const back of [false, true]) {
      border(3, (u, v, t) => slot(u, v, 0, t, back), back ? shell : insert)
      border(1, (u, v, t) => slot(u, v, t * 0.17, 1, back), opening)
      border(3, (u, v, t) => slot(u, v, 0.17 + 0.83 * t, 1, back), back ? shell : trim)
    }
    border(
      1,
      (u, v, t) => {
        const a = slot(u, v, 1, 1, false),
          z = slot(u, v, 1, 1, true)
        return [mix(a[0], z[0], t), mix(a[1], z[1], t), mix(a[2], z[2], t)]
      },
      opening
    )
  }
}

// Seat curvature changes quickly between the shoulder and neck. Follow
// the actual mesh edges so that every stitch touches the pad at both ends.
// Distance along the seam, rather than angle on the mould, sets the pitch.
function topstitch(b: Batch, stations: number[], at: Point, q: number, d: number, color: number) {
  let length = 0
  let last: V | undefined
  const line = stations.map(v => {
    const p = at(q, v)
    const across = unit(sub(at(q + 0.001, v), at(q - 0.001, v)))
    if (last) length += Math.hypot(...sub(p, last))
    last = p
    return { p, across, length }
  })
  let step = 1
  for (let i = 0.004; i < length - 0.008; i += 0.0056) {
    while (step + 1 < line.length && line[step].length < i + 0.0019) step++
    const start = line[step - 1],
      end = line[step]
    const delta = sub(end.p, start.p)
    const normal = unit(cross(delta, end.across))
    const thread: Surface = [color, finish.suede]
    const stitch = (u: number, v: number) => {
      const t = (i + 0.00385 * v - start.length) / (end.length - start.length)
      const width = (u - 0.5 + (v - 0.5) * 0.28) * 0.00085
      const lift = d * (0.00041 + 0.00037 * Math.sin(Math.PI * v))
      const p: V = [0, 0, 0]
      for (let k = 0; k < 3; k++)
        p[k] = start.p[k] + delta[k] * t + width * mix(start.across[k], end.across[k], t) + normal[k] * lift
      return p
    }
    // Preserve a raised loop in the close shoulder check. A single
    // ribbon suffices for the individual stitches below eye level.
    if (start.p[1] > -0.164) b.grid(1, 2, stitch, thread)
    else b.quad(stitch(0, 0), stitch(1, 0), stitch(1, 1), stitch(0, 1), thread)
  }
}

// The cushion has a fluted insert and two separate bolsters. Carry each
// profile around the front radius and down to the rail, including the
// narrow ends of the flutes, so the view from the door sees a closed edge.
function seatPan(
  b: Batch,
  model: number,
  x: number,
  floor: number,
  base: number,
  outboard: (dx: number) => boolean,
  insert: Surface,
  side: Surface,
  shell: Surface
) {
  const hide = upholstery[model]
  const strips = [3, 3, 4, 1, 5, 4, 7, 3][model]
  const rows = panRows
  const columns = strips === 1 ? 8 : 4
  const stations = Array.from({ length: rows + 1 }, (_, i) => i / rows)
  const width = (v: number) => 0.126 + 0.017 * smooth(0.03, 0.72, v) - 0.008 * v ** 6
  const centre = (u: number, v: number): V => {
    const flute = Math.abs(Math.sin(Math.PI * strips * (u + 1) * 0.5))
    const roll = Math.sin(Math.PI * v)
    const rise = mix(0.009, 0.036, v) - 0.032 * v ** 12 + 0.014 * u * u
    const fill = (model === 1 ? 0.005 : 0.012) * flute * (0.36 + 0.64 * roll)
    const z = 0.084 - 0.509 * v + u * u * (0.038 * v - 0.022)
    return [x + width(v) * u, base + rise + fill, z]
  }
  const skirt = (p: V, v: number): V => {
    const t = v * (0.48 + 0.52 * v)
    return [mix(p[0], x, 0.027 * t), mix(p[1], floor + 0.079, t), p[2] - 0.011 * Math.sin(Math.PI * v)]
  }
  const close = (cols: number, fn: Point, mat: Surface) => {
    for (const e of [0, 1]) b.grid(cols, e || cols === 8 ? 3 : 1, (u, v) => skirt(fn(u, e), v), mat)
  }
  const trim: Surface = model === 2 ? [hide.pad, panelWrap + perforated] : insert
  for (let i = 0; i < strips; i++) {
    const channel = (u: number, v: number) => centre((2 * (i + u)) / strips - 1, v)
    b.grid(columns, rows, channel, trim, p => [p[0] - x, p[2]])
    close(columns, channel, side)
  }
  for (const d of [-1, 1]) {
    const bolster = (u: number, v: number): V => {
      const p = centre(d, v)
      const half = (outboard(d) ? 0.205 : 0.223) - 0.018 * v ** 6
      const crest = Math.sin(Math.PI * 0.846 * u)
      const relief =
        (model === 6 ? 0.06 : model === 7 || model === 3 ? 0.097 : 0.084) * (0.54 + 0.55 * Math.sin(Math.PI * v))
      p[0] = mix(p[0], x + d * half, u)
      p[1] += crest * relief
      p[2] += 0.016 * u ** 3 * v ** 2
      return p
    }
    b.grid(8, rows, bolster, side)
    close(8, bolster, side)
    b.grid(rows, 3, (u, v) => skirt(bolster(1, u), v), shell)
    b.grid(
      2,
      rows,
      (u, v) => {
        const p = bolster(0.598 + 0.054 * u, v)
        p[1] += 0.0008 + 0.00145 * Math.sin(Math.PI * u)
        return p
      },
      [hide.welt, leather]
    )
    topstitch(b, stations, bolster, 0.5, -d, hide.thread)
    if (model === 2 || model === 4) topstitch(b, stations, bolster, 0.75, -d, hide.thread)
    b.box(x + d * 0.141, floor + 0.049, -0.095, 0.038, 0.098, 0.493, black)
  }
  return centre
}

// All cover panels share the exterior seat mould. Run the seam up the
// bolster, then turn it in at the neck and again under the headrest crown.
function bucket(b: Batch, model: number, seat: ReturnType<typeof seatProfile>, eye: V) {
  const hide = upholstery[model]
  const { neck, ribs } = hide
  const lumbarRibs = [2, 0, 2, 2, 5, 3, 5, 3][model]
  const low = model === 1 || model === 5 || model === 7
  const guide = model === 3 || model === 5 || model === 7
  const quilt = model === 1 || model === 2
  const shell: Surface = [hide.back, low ? 2 : leather]
  const side: Surface = [hide.side, model === 3 || model === 7 ? finish.suede : leather]
  const wrapped: Surface = [side[0], panelWrap + side[1]]
  const insert: Surface = [
    hide.pad,
    quilt ? finish.quilt : panelWrap + (model === 3 ? finish.suede : model === 6 ? leather : perforated),
  ]
  const crown = sub(seat.crown, eye)
  const floor = floorHeight - eye[1]
  const base = floor + (low ? 0.133 : 0.183)
  const x = seat.x - eye[0]
  const roadster = model === 6
  // The SP's shallow door bin leaves just over 205 mm for the outboard
  // bolster. Broaden at shoulder height, keeping the original head mould.
  const outboard = (dx: number) => roadster && seat.x * dx > 0
  const point = (u: number, v: number, lift = 0): V => {
    const p = sub(seat.point(u, v, lift), eye)
    const dx = p[0] - x
    const scale = outboard(dx) ? 0.884 : 0.977
    p[0] = x + dx * mix(scale, 1, smooth(0.18, 0.48, v))
    // The back of the cushion follows the rigid shell. Recess its front
    // centre into the foam for a gentler recline below the shoulder blades.
    const lean = smooth(0.71, 0, v) * (roadster ? 0.066 : 0.052)
    const shoulder = smooth(0, 0.54, v) * (1 - smooth(0.54, 0.815, v))
    const ease = Math.sin(Math.PI * Math.min(1, v / 0.47)) ** 2
    const flank = Math.abs(Math.cos(2 * Math.PI * u))
    p[2] +=
      lean * (1 - 0.54 * Math.max(0, Math.sin(2 * Math.PI * u))) + shoulder * (0.021 + 0.011 * flank) + 0.009 * ease
    return p
  }
  const edge = (v: number) => {
    const shoulder = smooth(0.49, 0.774, v)
    const tuck = smooth(0.895, 1, v)
    const cut = model === 5 ? 0.026 * Math.sin(Math.PI * shoulder) : 0
    const waist = mix(low ? 0.108 : 0.114, low ? 0.128 : 0.135, smooth(0.06, 0.48, v))
    return mix(waist, roadster ? 0.158 : low ? 0.176 : 0.163, shoulder) - cut - 0.017 * tuck
  }
  // Width is angular on the mould. Widen at the restraint to keep the
  // pipe roughly four millimetres wide as the circumference decreases.
  const width = (v: number) => (0.00195 + 0.00285 * smooth(0.52, 0.8, v)) * (model === 2 ? 0.74 : 1)
  const padEnd = (v: number) => edge(v) - width(v)
  const bottom = guide ? 0.433 : neck
  const lowerRows = ribs ? ribs * Math.max(4, Math.ceil((guide ? 10 : 17) / ribs)) : 18
  const lumbarRows = lumbarRibs ? Math.max(4, Math.ceil(8 / lumbarRibs)) * lumbarRibs : 8
  const waistRows = lumbarRibs >= 3 ? lumbarRows / 2 : lumbarRows
  const upperRows = 13
  const upperV = (v: number) => mix(neck, 1, v * (1.39 - 0.39 * v))
  const lowerV = (v: number) => bottom * (ribs ? v : v * (1.49 - 0.49 * v))
  const neckRoll = lowerV((lowerRows - 4) / lowerRows)
  const stations = Array.from({ length: waistRows }, (_, i) => i / waistRows - 1)
  for (let i = 0; i <= lowerRows; i++) stations.push(lowerV(i / lowerRows))
  if (guide) for (let i = 1; i <= sleeveRows; i++) stations.push(mix(bottom, neck, sleeveV(i / sleeveRows)))
  for (let i = 1; i <= upperRows; i++) stations.push(upperV(i / upperRows))
  const flute = (t: number) => Math.abs(Math.sin(Math.PI * t))
  const bolster = (v: number) => mix(low ? 0.052 : roadster ? 0.041 : 0.043, 0, smooth(0.43, 0.727, v))
  const front = (u: number, v: number): V => {
    const p = point(0.75 + padEnd(v) * u * (1.26 - 0.26 * u * u), v)
    const a = Math.abs(u)
    const rib = quilt && v > neckRoll ? flute((v - neckRoll) / (neck - neckRoll)) : flute((ribs * v) / bottom)
    const tuck = 1 - smooth(0.94, 1, v)
    const centre = 1 - smooth(0.72, 0.916, a)
    const depth = v < neck ? 0.004 + (roadster || quilt ? 0.009 : 0.015) * (v < bottom ? rib : 0) : 0.0048
    const fold = smooth(0, 0.033, Math.abs(v - neck))
    const roll = bolster(v) * smooth(0.875, 1, a)
    p[2] -=
      tuck * (0.001 + roll + depth * centre * fold + 0.0013 * Math.sin(Math.PI * a) - 0.006 * (1 - fold) * centre)
    return p
  }
  const rear = (u: number, v: number) => point(0.25 - padEnd(v) * u, v)
  const wing = (d: number, u: number, v: number): V => {
    const a = edge(v) + width(v)
    const p = point(0.75 + d * mix(a, 0.25, u), v)
    const curve = Math.sin(Math.PI * u)
    const depth = mix(low ? 0.079 : roadster ? 0.054 : 0.065, 0.007, smooth(0.465, 0.752, v))
    const arc = 0.79 + 0.16 * smooth(0, 0.39, v)
    p[2] -= (depth * curve * arc + (0.001 + bolster(v)) * (1 - u)) * (1 - smooth(0.94, 1, v))
    return p
  }
  const welt = (d: number, u: number, v: number) => {
    const lift = 1 - smooth(0.94, 1, v)
    const p = point(0.75 + d * (edge(v) + width(v) * (2 * u - 1)), v, lift * 0.0023 * Math.sin(Math.PI * u))
    p[2] -= lift * (0.001 + bolster(v))
    return p
  }
  // Interpolate between the side rings so the densely fluted centre
  // always terminates on their edges, even with fewer rows at the back.
  const setback = roadster ? 0.111 : 0.097
  // Continue the mould's 114 mm of recline per 412 mm of rise at the join.
  const tangent = (point(0.75, 0)[1] - base + 0.012) * (0.114 / 0.412)
  const rings = Array.from({ length: waistRows + 1 }, (_, i) => {
    const v = i / waistRows,
      bow = Math.sin(Math.PI * v)
    return {
      taper: 0.054 * v * v + 0.052 * bow * Math.sin(2 * Math.PI * v),
      depth: setback * v + ((tangent - setback) * bow) / Math.PI,
    }
  })
  const lumbar = (at: Point, u: number, v: number): V => {
    const p = at(u, 0)
    const centre = at === front ? 1 - smooth(0.72, 0.9, Math.abs(u)) : 0
    const rib = (roadster ? 0.012 : 0.017) * flute(lumbarRibs * v) * centre
    const i = Math.min(waistRows - 1, Math.floor(v * waistRows))
    const t = v * waistRows - i
    const outside = outboard(p[0] - x)
    const taper = outside
      ? mix(Math.max(0, rings[i].taper), Math.max(0, rings[i + 1].taper), t)
      : mix(rings[i].taper, rings[i + 1].taper, t)
    const z = p[2] - mix(rings[i].depth, rings[i + 1].depth, t) - rib
    return [mix(p[0], x, taper), mix(p[1], base - 0.012, v), z]
  }
  // The front panel is allowed to move towards the occupant, while its
  // return meets the rigid back at exactly the exterior's silhouette.
  const cover = (n: number, at: Point, mat: Surface, middle = false) => {
    const embroidered = at === front && model < 6
    const cap: Surface = embroidered ? [side[0], embroideredCap + side[1]] : at === front ? wrapped : mat
    const sample = (u: number) => (middle ? 2 * u - 1 : u)
    // Develop each shoulder strip along its width. Using a flat XY
    // projection here would pull the grain into streaks at the return.
    const uv =
      mat === wrapped
        ? (p: V, u: number): [number, number] => [
            u * (0.034 + 0.109 * smooth(0.103, 0.209, crown[1] - p[1])),
            p[1] + p[2] * 0.32,
          ]
        : panelUV(x)
    // Split at the bottom of each pressed channel so the two halves
    // have independent tangents. The turn at the edge is smooth hide.
    const panel = (fn: Point, rows: number, count: number, lower: boolean) => {
      const edgeRows = lower ? waistRows : rows
      if (at !== front) return b.grid(n, edgeRows, fn, mat, uv)
      const fill = (start: number, end: number, s: Surface) =>
        b.grid(18, end - start, (u, v) => fn(0.05 + 0.9 * u, mix(start, end, v) / rows), s, uv)
      const cushion: Surface = [hide.pad, panelWrap + perforated]
      if (quilt && !lower) {
        fill(0, rows - 4, mat)
        fill(rows - 4, rows, model === 2 ? cushion : wrapped)
      } else {
        const steps = rows / Math.max(1, count)
        for (let i = 0; i < rows; i += steps) fill(i, i + steps, model === 2 ? cushion : mat)
      }
      for (const a of [0, 0.95]) b.grid(2, edgeRows, (u, v) => fn(a + u * 0.05, v), side)
    }
    panel((u, v) => lumbar(at, sample(u), v), lumbarRows, lumbarRibs, true)
    panel((u, v) => at(sample(u), lowerV(v)), lowerRows, ribs, false)
    if (guide && !middle) b.grid(n, sleeveRows, (u, v) => at(u, mix(bottom, neck, sleeveV(v))), mat, uv)
    // Continue the chest's 18 full columns and two half columns per
    // edge across the front of the restraint without leaving open seams.
    const columns = at === front ? n + 2 : n
    const head = (u: number) => {
      if (at !== front) return sample(u)
      const t = (u - 0.5) * 2.2
      return (t + clamp(t, -0.9, 0.9)) * 0.5
    }
    // The headrest itself carries the embroidery coordinates. Facing +Z
    // from the cabin, the viewer sees negative X on the right.
    b.grid(
      columns,
      upperRows,
      (u, v) => at(head(u), upperV(v)),
      cap,
      embroidered ? (_, u, v) => [0.5 - head(u) / 0.395, (upperV(v) - 0.809) / 0.071] : uv
    )
    const top = (u: number, v: number): V => {
      const p = at(head(u), 1),
        r = 1 - v * (0.27 + 0.62 * v)
      // Carry the steep tangent of the last headrest row around the
      // corner and flatten it smoothly into the central crown.
      return [mix(crown[0], p[0], r), mix(crown[1], p[1], r ** 7), mix(crown[2], p[2], r)]
    }
    b.grid(columns, 4, top, side)
    for (let i = 0; i < columns; i++) b.tri(top(i / columns, 1), top((i + 1) / columns, 1), crown, side)
  }
  cover(20, front, insert, true)
  cover(guide ? 20 : 10, rear, shell, true)
  if (guide) harness(b, model, bottom, neck, front, rear, insert, shell)
  for (const d of [-1, 1]) {
    cover(3, (u, v) => point(0.25 - d * mix(padEnd(v), 0.25, u), v), shell)
    cover(8, (u, v) => wing(d, u, v), wrapped)
    cover(model === 2 ? 4 : 3, (u, v) => welt(d, u, v), [hide.welt, leather])
    const outerWing = (u: number, v: number) => wing(d, u, v)
    const outer = (u: number, v: number) => (v < 0 ? lumbar(outerWing, u, -v) : outerWing(u, v))
    const inner = (u: number, v: number) => (v < 0 ? lumbar(front, d * u, -v) : front(d * u, v))
    // A tucked joint separates the upper side bolster from its lumbar
    // return. Use the actual row as a guide for the binding and thread.
    b.grid(
      8,
      1,
      (u, v) => {
        const p = outer(u, 0)
        const normal = unit(
          cross(sub(outer(u, 0.001), outer(u, -0.001)), sub(outer(u + 0.001, 0), outer(u - 0.001, 0)))
        )
        for (let k = 0; k < 3; k++) p[k] += normal[k] * d * 0.00031
        p[1] += 0.0013 * (v - 0.5)
        return p
      },
      [hide.back, finish.rubber]
    )
    topstitch(b, stations, outer, 0.125, d, hide.thread)
    if (model === 2 || model === 4 || model === 7) topstitch(b, stations, outer, 0.25, d, hide.thread)
    // The outside row is visible from the opposite door. At the neck
    // the stitching returns to the inset side of the piping.
    const neckRow = stations.length - upperRows - 1
    topstitch(b, stations.slice(0, neckRow + 1), outer, 0.625, d, hide.thread)
    if (!roadster && model !== 7) topstitch(b, stations.slice(neckRow), inner, 0.9, d, hide.thread)
  }
  const cushion = seatPan(b, model, x, floor, base, outboard, insert, side, shell)
  if (model === 3) {
    for (const d of [-1, 1]) {
      const stripe: Surface = [0x73ccad, finish.webbing]
      const path = (u: number) => d * (0.006 + 0.012 * u)
      b.grid(
        2,
        lumbarRows,
        (u, v) => {
          const p = lumbar(front, path(u) / 0.24, v)
          p[2] -= 0.001
          return p
        },
        stripe,
        p => [p[0] - x, p[1]]
      )
      b.grid(
        2,
        lowerRows,
        (u, v) => {
          const p = front(path(u) / 0.24, bottom * v)
          p[2] -= 0.0015
          return p
        },
        stripe,
        p => [p[0] - x, p[1]]
      )
      b.grid(
        2,
        panRows,
        (u, v) => {
          const p = cushion(path(u) / 0.137, v)
          p[1] += 0.001
          return p
        },
        stripe,
        p => [p[0] - x, p[2]]
      )
    }
  }
}

// A three-point belt runs through the guide on the actual B-pillar. The
// driver's belt crosses the shoulder and lap, the passenger's is retracted.
function seatBelt(b: Batch, model: number, d: number, anchor: V, eye: V, occupied: boolean) {
  const x = d * 0.35 - eye[0]
  const floor = floorHeight - eye[1]
  const webbing: Surface = [
    [0x1d2330, 0x80251c, 0x302423, 0x147461, 0x47251a, 0x70439a, 0x45251e, 0xb7261a][model],
    finish.webbing,
  ]
  const strap = (from: V, to: V, start: V, end: V) => {
    const point = (u: number, v: number): V => {
      const w = unit([mix(start[0], end[0], v), mix(start[1], end[1], v), mix(start[2], end[2], v)])
      const s = 0.047 * (u - 0.5)
      return [
        mix(from[0], to[0], v) + s * w[0],
        mix(from[1], to[1], v) + s * w[1],
        mix(from[2], to[2], v) + s * w[2],
      ]
    }
    b.grid(3, 6, (u, v) => point(0.046 + u * 0.908, v), webbing, [0, 0, 0.0427, Math.hypot(...sub(to, from))])
    for (const offset of [0, 0.954]) b.grid(1, 6, (u, v) => point(offset + u * 0.046, v), black)
  }
  const top: V = [anchor[0] - d * 0.018, anchor[1] - 0.016, anchor[2]]
  b.box(...anchor, 0.018, 0.054, 0.039, black)
  const pivot = (offset: number): V => [anchor[0] - d * offset, anchor[1], anchor[2]]
  b.tube(pivot(0.009), pivot(0.017), 0.015, [0x30313a, finish.rubber], 12, 0.012)
  b.tube(pivot(0.017), pivot(0.021), 0.008, steel, 8, 0.006)
  b.tube(pivot(0.021), pivot(0.022), 0.003, opening, 6)
  const clevis = (u: number): V => [top[0], top[1], top[2] + 0.029 * u]
  b.tube(clevis(-1), clevis(1), 0.0042, steel, 8)
  for (const e of [-1, 1]) b.beam(pivot(0.016), clevis(e), 0.006, 0.005, steel)
  const foot: V = [x + d * (model === 6 ? 0.223 : 0.253), floor + 0.078, 0.033]
  const latch: V = [x - d * 0.228, floor + (model === 1 || model === 5 || model === 7 ? 0.256 : 0.306), -0.09]
  b.box(...foot, 0.018, 0.037, 0.061, black)
  b.beam([x - d * 0.184, floor + 0.098, 0.02], latch, 0.017, 0.031, black)
  // A shallow bezel surrounds the tongue slot. The release sits proud
  // of the case, separated from the slot by a fine metal bridge.
  const corner = (n: number) => Math.sign(n) * Math.abs(n) ** 0.48
  const socket = (u: number, h: number, k: number): V => [
    latch[0] + 0.014 * k * corner(Math.cos(Math.PI * 2 * u)),
    latch[1] + h,
    latch[2] + 0.027 * k * corner(Math.sin(Math.PI * 2 * u)),
  ]
  b.grid(16, 2, (u, v) => socket(u, -0.029 + 0.054 * v, 0.91 + 0.09 * v + 0.045 * Math.sin(Math.PI * v)), [
    0x282832,
    finish.rubber,
  ])
  b.grid(16, 1, (u, v) => socket(u, 0.025 + 0.002 * v, 1 - 0.107 * v), [0x37373f, 15])
  b.grid(16, 1, (u, v) => socket(u, 0.027, 0.893 - 0.882 * v), [0x272630, finish.rubber])
  b.box(latch[0], latch[1] + 0.027, latch[2] - 0.012, 0.019, 0.0045, 0.016, 0xd4261f)
  b.box(latch[0], latch[1] + 0.027, latch[2] + 0.008, 0.0044, 0.0009, 0.018, opening)
  b.box(latch[0], latch[1] + 0.027, latch[2] - 0.002, 0.019, 0.001, 0.001, steel)
  const guide: V = [0, 0, 1]
  if (!occupied) {
    strap(top, foot, guide, guide)
    const tongue: V = [mix(top[0], foot[0], 0.37), mix(top[1], foot[1], 0.37), mix(top[2], foot[2], 0.37)]
    b.box(...tongue, 0.009, 0.019, 0.056, black)
    b.box(tongue[0] - d * 0.015, tongue[1] - 0.009, tongue[2], 0.029, 0.004, 0.023, steel)
  } else {
    const shoulder: V = [x - 0.152, -0.14, -0.008]
    const chest: V = [x - 0.057, -0.239, -0.128]
    const lap: V = [x, latch[1] - 0.012, -0.177]
    const flat: V = [-0.91, -0.18, 0.34]
    const diagonal: V = [-0.767, -0.642, 0]
    const low: V = [0, -1, 0]
    strap(top, shoulder, guide, flat)
    strap(shoulder, chest, flat, diagonal)
    strap(chest, latch, diagonal, low)
    strap(latch, lap, low, low)
    strap(lap, foot, low, guide)
  }
}

// Extend the footwell carpet under the runners, then turn it up behind
// the seats. The sill follows the door cut. Open cars have a longer tub
// behind the shoulder than the wheel housings under a closed parcel shelf.
function rearCarpet(
  b: Batch,
  model: number,
  glass: ReturnType<typeof canopy>,
  tub: ReturnType<typeof roadsterTub> | null,
  eye: V
) {
  const floor = floorHeight - eye[1] + 0.001
  const end = tub ? tub.back - eye[2] - 0.029 : 0.426
  const carpet: Surface = [upholstery[model].back, finish.suede, 0.62]
  const sill = (z: number) => {
    const t = eye[2] + z
    return tub ? tub.rim(t) : glass.base(glass.station(t), 1)
  }
  const pan = (u: number, v: number): V => {
    const z = mix(-0.2, end, v)
    const width = sill(z)[0] - 0.048
    return [width * (2 * u - 1) - eye[0], floor + 0.054 * smooth(0.21, end, z), z]
  }
  const rise = (u: number, v: number): V => {
    const p = pan(u, 1)
    const top = sill(end)[1] - eye[1] - (tub ? 0.16 : 0.054)
    p[1] = mix(p[1], top, v)
    p[2] += 0.021 * Math.sin(Math.PI * v) * (1 - (2 * u - 1) ** 4)
    return p
  }
  b.grid(6, 8, pan, carpet)
  b.grid(6, 4, rise, carpet)
  for (const e of [0, 1]) {
    b.grid(
      8,
      4,
      (u, v) => {
        const p = pan(e, u)
        const top = sill(p[2])[1] - eye[1] - mix(0.06, tub ? 0.16 : 0.054, smooth(0.7, 1, u))
        p[1] = mix(p[1], top, v)
        return p
      },
      carpet
    )
  }
}

export function bucketSeats(b: Batch, model: number, driver = true) {
  const body = shell(model)
  const glass = canopy(body)
  const { eye } = cabinMounts[model]
  const tub = isRoadster(model) ? roadsterTub(body) : null
  rearCarpet(b, model, glass, tub, eye)
  for (const d of [-1, 1]) {
    bucket(b, model, seatProfile(body, glass, d), eye)
    if (tub) {
      // No B-pillar. Mount the reel to the rear bulkhead instead.
      const [x, y, z] = tub.rim(tub.back)
      seatBelt(b, model, d, sub([d * (x - 0.037), y - 0.028, z - 0.041], eye), eye, driver && d < 0)
      continue
    }
    const { frame, split } = sideWindow(body, glass, d)
    seatBelt(b, model, d, sub(frame(split + 0.018, 0.61, -0.034), eye), eye, driver && d < 0)
  }
}
