import type { Input } from './vehicle'
import { clamp, smooth } from './math'
import type { Settings } from './profile'

export type Button = 'gas' | 'brake' | 'left' | 'right' | 'handbrake' | 'nitro' | 'rear'
export type Device = 'keys' | 'touch' | 'pad'
export type Action =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'accept'
  | 'back'
  | 'pause'
  | 'zoomIn'
  | 'zoomOut'
  | 'camera'
  | 'reset'
  | 'quick'
  | 'full'
  | 'guide'
  | 'mute'
  | 'next'
  | 'photo'
  | 'shot'
  | 'toggleUi'

const shortcuts: Record<string, Action> = {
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
const keyBindings: Record<Button, string[]> = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  gas: ['KeyW', 'ArrowUp'],
  brake: ['KeyS', 'ArrowDown'],
  handbrake: ['Space'],
  nitro: ['ShiftLeft', 'ShiftRight'],
  rear: ['KeyQ'],
}
const padKeys: Partial<Record<Action, number>> = {
  up: 12,
  down: 13,
  left: 14,
  right: 15,
  accept: 0,
  back: 1,
  pause: 9,
  camera: 3,
  reset: 8,
}

export class Controls {
  private held = new Set<string>()
  private touched = new Map<number, Button>()
  private pad?: Gamepad
  private lastPadKeys = new Set<Action>()
  private repeatAfter = 0
  private active = true
  private abort = new AbortController()

  constructor(
    private command: (action: Action, source: Device) => void,
    private device: (d: Device) => void,
    private unlock: () => void
  ) {
    const { signal } = this.abort
    window.addEventListener('keydown', this.keyDown, { signal })
    window.addEventListener('keyup', e => this.held.delete(e.code), { signal })
    window.addEventListener(
      'pointerdown',
      e => {
        this.device(e.pointerType === 'touch' ? 'touch' : 'keys')
        this.unlock()
      },
      { signal, capture: true }
    )
    for (const evt of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      window.addEventListener(evt, e => this.touched.delete(e.pointerId), { signal, capture: true })
    }
  }
  private keyDown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
    if (e.target instanceof HTMLInputElement && e.target.type === 'text') return
    if (e.code === 'Tab') {
      this.device('keys')
      return
    }
    const cmd = shortcuts[e.code]
    if (!cmd && !['KeyQ', 'ShiftLeft', 'ShiftRight'].includes(e.code)) return
    e.preventDefault()
    if (e.repeat && (!this.held.has(e.code) || !['up', 'down', 'left', 'right', 'zoomIn', 'zoomOut'].includes(cmd)))
      return
    this.device('keys')
    if (!e.repeat) this.unlock()
    this.held.add(e.code)
    if (cmd) this.command(cmd, 'keys')
  }

  poll(time: number, inRace: boolean) {
    if (!this.active) return
    this.pad = navigator.getGamepads?.().find((p): p is Gamepad => !!p && p.connected)
    if (!this.pad) {
      this.lastPadKeys.clear()
      return
    }
    const pressed = new Set<Action>()
    for (const action of Object.keys(padKeys) as Action[]) {
      if (this.button(padKeys[action]!) > 0.52) pressed.add(action)
    }
    if (!inRace) {
      if (this.axis(0) < -0.57) pressed.add('left')
      if (this.axis(0) > 0.57) pressed.add('right')
      if (this.axis(1) < -0.57) pressed.add('up')
      if (this.axis(1) > 0.57) pressed.add('down')
    }
    if (inRace && (Math.abs(this.axis(0)) > 0.2 || this.button(7) > 0.1)) this.device('pad')
    for (const cmd of pressed) {
      const repeat = this.lastPadKeys.has(cmd)
      if (repeat && (inRace || !['left', 'right', 'up', 'down'].includes(cmd) || time < this.repeatAfter)) continue
      this.repeatAfter = time + (repeat ? 162 : 346)
      this.device('pad')
      this.unlock()
      this.command(cmd, 'pad')
    }
    this.lastPadKeys = pressed
  }

  touch(e: PointerEvent, action: Button) {
    const target = e.currentTarget as HTMLElement
    if (target.setPointerCapture) target.setPointerCapture(e.pointerId)
    this.touched.set(e.pointerId, action)
    this.device('touch')
  }
  private on(action: Button) {
    if (keyBindings[action].some(key => this.held.has(key))) return true
    for (const val of this.touched.values()) if (val === action) return true
    return false
  }
  private axis(i: number) {
    return this.pad?.axes[i] ?? 0
  }
  private button(i: number) {
    return this.pad?.buttons[i]?.value ?? 0
  }
  get rear() {
    return this.on('rear') || this.button(5) > 0.5
  }
  read(cfg: Settings): Input {
    const k = this.axis(0)
    const analog = Math.sign(k) * smooth(0.09, 0.99, Math.abs(k))
    const keyboard =
      Number(this.on('right') || this.button(15) > 0.5) - Number(this.on('left') || this.button(14) > 0.5)
    const brake = this.on('brake') ? 1 : this.button(6)
    const gas = this.on('gas') || cfg.autoGas || this.button(0) > 0.5 ? 1 : this.button(7)
    return {
      gas: brake > 0.02 ? 0 : gas,
      brake,
      steer: clamp((keyboard || analog) * cfg.steering * 0.01, -1, 1),
      handbrake: this.on('handbrake') || this.button(2) > 0.5,
      nitro: this.on('nitro') || this.button(4) > 0.5,
    }
  }
  clear() {
    this.held.clear()
    this.touched.clear()
  }
  setActive(on: boolean) {
    this.active = on
    if (!on) {
      this.clear()
      this.pad = undefined
    }
  }
  dispose() {
    this.abort.abort()
    this.clear()
  }
}

export function focusPrimary() {
  const el = document.querySelector<HTMLElement>('[data-page] [data-default]:not(:disabled)')
  el?.focus({ preventScroll: true })
}

export function acceptFocus() {
  const el = document.activeElement as HTMLElement | null
  if (el?.matches('[data-page] button, [data-page] [role=button]')) el.click()
  else document.querySelector<HTMLElement>('[data-page] [data-default]')?.click()
}

export function navigate(action: 'up' | 'down' | 'left' | 'right') {
  const all = [
    ...document.querySelectorAll<HTMLElement>(
      '[data-page] button:not(:disabled),[data-page] input:not(:disabled),[data-page] [tabindex="0"]'
    ),
  ].filter(n => n.offsetWidth && n.offsetHeight && !n.closest('[inert]'))
  const el = document.activeElement as HTMLElement
  if (!all.includes(el)) {
    focusPrimary()
    return
  }
  const xAxis = action === 'left' || action === 'right'
  const sign = action === 'left' || action === 'up' ? -1 : 1
  if (el instanceof HTMLInputElement && el.type === 'range' && xAxis) {
    if (sign === 1) el.stepUp()
    else el.stepDown()
    el.dispatchEvent(new Event('input', { bubbles: true }))
    return
  }
  const menu = el.closest('[data-stack]')
  let next: HTMLElement | undefined
  if (menu && !xAxis) {
    const items = all.filter(n => n.closest('[data-stack]') === menu)
    next = items[(items.indexOf(el) + sign + items.length) % items.length]
  } else {
    const rect = el.getBoundingClientRect()
    let best = Infinity
    for (const n of all) {
      if (n === el) continue
      const r = n.getBoundingClientRect()
      const x = r.left - rect.left + (r.width - rect.width) / 2
      const y = r.top - rect.top + (r.height - rect.height) / 2
      const advance = (xAxis ? x : y) * sign
      const side = Math.abs(xAxis ? y : x)
      if (advance < 6 || (side > advance * 2.15 && side > 65)) continue
      const cost = advance + side * 2.02 + ((side * side) / (advance + 1)) * 0.46
      if (cost < best) {
        best = cost
        next = n
      }
    }
  }
  if (next) {
    next.focus({ preventScroll: true })
    next.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
}
