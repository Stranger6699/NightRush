import type { Action, Button } from './controls'

// Menu navigation and replay shortcuts stay fixed when a player changes driving keys.
export const shortcuts: Record<string, Action> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  KeyW: 'up',
  KeyS: 'down',
  KeyA: 'left',
  KeyD: 'right',
  Escape: 'back',
  Enter: 'accept',
  NumpadEnter: 'accept',
  Space: 'quick',
  KeyP: 'pause',
  KeyC: 'camera',
  KeyR: 'reset',
  KeyF: 'full',
  KeyH: 'guide',
  KeyM: 'mute',
  KeyN: 'next',
  KeyV: 'photo',
  KeyX: 'shot',
  KeyU: 'toggleUi',
  Equal: 'zoomIn',
  NumpadAdd: 'zoomIn',
  Minus: 'zoomOut',
  NumpadSubtract: 'zoomOut',
}

const storageKey = 'nightrush.keyboard'
type Bindings = Record<Button, string>
const defaults: Bindings = {
  gas: 'KeyW',
  brake: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  handbrake: 'Space',
  nitro: 'ShiftLeft',
  rear: 'KeyQ',
}
const arrows: Partial<Bindings> = { gas: 'ArrowUp', brake: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }
const actions = Object.keys(defaults) as Button[]

function allowed(code: string) {
  return (
    typeof code === 'string' &&
    /^(Key[A-Z]|Digit\d|Numpad\d|ShiftLeft|Space)$/.test(code) &&
    (!shortcuts[code] || Object.values(defaults).includes(code))
  )
}

export function loadKeys(): Bindings {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (saved) {
      const codes = actions.map(action => saved[action])
      if (codes.every(allowed) && new Set(codes).size === actions.length) return saved
    }
  } catch {
    // Blocked storage or an unreadable preference must never disable driving.
  }
  return { ...defaults }
}

let bindings = loadKeys()

function save(keys: Bindings) {
  bindings = keys
  try {
    localStorage.setItem(storageKey, JSON.stringify(keys))
    return true
  } catch {
    return false
  }
}

export function resetKeys() {
  return save({ ...defaults })
}

// Both Shift keys share the binding, but Controls tracks their releases independently.
function primary(code: string) {
  return code === 'ShiftRight' ? 'ShiftLeft' : code
}

export function drivingButton(code: string) {
  const key = primary(code)
  return actions.find(action => bindings[action] === key || arrows[action] === key)
}

export function bindKey(action: Button, code: string) {
  const key = primary(code)
  if (!allowed(key)) return
  const other = drivingButton(key)
  const next = { ...bindings, [action]: key }
  if (other && other !== action) next[other] = bindings[action]
  return { saved: save(next), swapped: other === action ? undefined : other }
}

export function keyLabel(action: Button) {
  return bindings[action]
    .replace(/^(Key|Digit)/, '')
    .replace('Numpad', 'Num')
    .replace('ShiftLeft', 'Shift')
}

export function keyShortcut(action: Button) {
  const label = keyLabel(action).replace('Num', '')
  return arrows[action] ? label + ' ' + arrows[action] : label
}
