import type { Button } from './controls'
import { clamp } from './math'
import type { Settings } from './profile'

export type LayoutMode = 'touch' | 'desktop'
export type ControlId = Button | 'steer' | 'camera' | 'reset' | 'photo'
export const controlIds: ControlId[] = [
  'left',
  'right',
  'steer',
  'brake',
  'gas',
  'handbrake',
  'nitro',
  'camera',
  'rear',
  'reset',
  'photo',
]
export const defaultControl = { size: 100, opacity: 100 }
export const limits = { size: [70, 160], opacity: [20, 100] } as const
type Position = { x: number; y: number }
export type Control = typeof defaultControl & { center?: Position }
export type Layout = Partial<Record<ControlId, Control>>
export type Layouts = Record<LayoutMode, Layout>
export type Box = Position & { width: number; height: number }

const storageKey = 'nightrush.controls.layout.v1'

// Keep the arrow positions when switching to the shared stick/swipe pad.
export function layoutControls(mode: LayoutMode, steering: Settings['touchSteering']) {
  const analog = mode === 'touch' && steering !== 'arrows'
  return controlIds.filter(id => {
    if (id === 'photo') return mode === 'desktop'
    if (id === 'steer') return analog
    if (id === 'left' || id === 'right') return !analog
    return true
  })
}

function readLayout(raw: unknown, mode: LayoutMode): Layout {
  const layout: Layout = {}
  if (!raw || typeof raw !== 'object') return layout
  for (const [key, item] of Object.entries(raw)) {
    const id = key as ControlId
    if (!controlIds.includes(id) || id === (mode === 'touch' ? 'photo' : 'steer') || !item) continue
    const { size, opacity, center } = item
    if (!Number.isFinite(size) || !Number.isFinite(opacity)) continue
    const control: Control = {
      size: clamp(size, ...limits.size),
      opacity: clamp(opacity, ...limits.opacity),
    }
    if (Number.isFinite(center?.x) && Number.isFinite(center?.y))
      control.center = { x: clamp(center.x), y: clamp(center.y) }
    layout[id] = control
  }
  return layout
}

export function loadLayouts(): Layouts {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    return { touch: readLayout(raw?.touch, 'touch'), desktop: readLayout(raw?.desktop, 'desktop') }
  } catch {
    return { touch: {}, desktop: {} }
  }
}

export function saveLayouts(layouts: Layouts) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(layouts))
    return true
  } catch {
    return false
  }
}

// Boxes use centre coordinates. Only the player's edits are stored, so untouched
// buttons follow the same responsive CSS slots in every driving view.
export function normalizedCenter(x: number, y: number, area: Box): Position {
  return { x: clamp(0.5 + (x - area.x) / area.width), y: clamp(0.5 + (y - area.y) / area.height) }
}

function fits(box: Box, others: Box[]) {
  return others.every(
    b => Math.abs(box.x - b.x) >= (box.width + b.width) / 2 || Math.abs(box.y - b.y) >= (box.height + b.height) / 2
  )
}

// The nearest free centre is either the requested point or on an obstacle's
// edge. Test just those coordinates, including the corners between neighbours.
function place(base: Box, edit: Control, area: Box, others: Box[]): Box | undefined {
  const width = (base.width * edit.size) / 100
  const height = (base.height * edit.size) / 100
  if (width > area.width || height > area.height) return
  const dx = (area.width - width) / 2
  const dy = (area.height - height) / 2
  const x = clamp(edit.center ? area.x + (edit.center.x - 0.5) * area.width : base.x, area.x - dx, area.x + dx)
  const y = clamp(edit.center ? area.y + (edit.center.y - 0.5) * area.height : base.y, area.y - dy, area.y + dy)
  const box = { x, y, width, height }
  if (fits(box, others)) return box
  const xs = [x],
    ys = [y]
  for (const b of others) {
    const w = (width + b.width) / 2 + 2,
      h = (height + b.height) / 2 + 2
    xs.push(b.x - w, b.x + w)
    ys.push(b.y - h, b.y + h)
  }
  let closest: Box | undefined
  let best = Infinity
  for (const cx of xs) {
    for (const cy of ys) {
      if (Math.abs(cx - area.x) > dx || Math.abs(cy - area.y) > dy) continue
      const distance = (x - cx) ** 2 + (y - cy) ** 2
      if (distance >= best) continue
      const candidate = { ...box, x: cx, y: cy }
      if (!fits(candidate, others)) continue
      best = distance
      closest = candidate
    }
  }
  return closest
}

export type Boxes = Partial<Record<ControlId, Box>>
export function arrange(layout: Layout, bases: Boxes, area: Box, reserved: Box[]): Boxes {
  const placed: Boxes = {}
  const occupied = [...reserved]
  for (const id of controlIds) {
    const base = bases[id]
    const edit = layout[id]
    if (base && !edit?.center && (!edit || edit.size === 100)) occupied.push(base)
  }
  for (const id of Object.keys(layout) as ControlId[]) {
    const base = bases[id],
      edit = layout[id]!
    if (!base || (!edit.center && edit.size === 100)) continue
    const box = place(base, edit, area, occupied)
    // An extremely small split window can run out of space. Keep the playable
    // default positions for that viewport, without erasing the saved layout.
    if (!box) return {}
    occupied.push(box)
    placed[id] = box
  }
  return placed
}
