import type { Input } from './vehicle'
import { drivingButton, shortcuts } from './keyBindings'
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

const drivingButtons = [2, 4, 5, 6, 7] // X, LB, RB, LT, RT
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

// Digital buttons always have full travel. Only the rate of application
// changes. The stick keeps its dead zone and both end stops at any setting.
export function steeringInput(buttons: number, axis: number, cfg: Pick<Settings, 'steering' | 'stick'>) {
  if (buttons) return { steer: buttons, steerRate: cfg.steering / 100 }
  const travel = smooth(0.09, 0.99, Math.abs(axis))
  return { steer: travel ? Math.sign(axis) * travel ** (100 / cfg.stick) : 0, steerRate: 1 }
}

export class Controls {
  private held = new Map<string, Button | undefined>()
  // A pointer owns either a button or the analogue steering axis, including its neutral position.
  private touched = new Map<number, Button | number>()
  private pad?: Gamepad
  private lastPoll = 0
  private syncPad = false
  private blockedButtons = new Set<number>()
  private blockedAxes = new Set<number>()
  private lastPadKeys = new Set<Action>()
  private repeatAfter = 0
  private active = true
  private abort = new AbortController()

  constructor(
    private command: (action: Action, source: Device, at: number) => void,
    private device: (d: Device) => void,
    private unlock: () => void,
    private sample: (time: number) => void,
    private driving: () => boolean
  ) {
    const { signal } = this.abort
    window.addEventListener('keydown', this.keyDown, { signal })
    window.addEventListener(
      'keyup',
      e => {
        if (this.held.delete(e.code)) this.sample(e.timeStamp)
      },
      { signal }
    )
    window.addEventListener(
      'pointerdown',
      e => {
        this.device(e.pointerType === 'touch' ? 'touch' : 'keys')
        this.unlock()
      },
      { signal, capture: true }
    )
    for (const evt of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      window.addEventListener(
        evt,
        e => {
          if (this.touched.delete(e.pointerId)) this.sample(e.timeStamp)
        },
        { signal, capture: true }
      )
    }
  }
  private keyDown = (e: KeyboardEvent) => {
    if (!this.active || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
    if (e.target instanceof HTMLInputElement && e.target.type === 'text') return
    if (e.code === 'Tab') {
      this.device('keys')
      return
    }
    const cmd = shortcuts[e.code]
    const button = this.driving() ? drivingButton(e.code) : undefined
    if (!cmd && !button) return
    e.preventDefault()
    if (e.repeat && (!this.held.has(e.code) || !['up', 'down', 'left', 'right', 'zoomIn', 'zoomOut'].includes(cmd)))
      return
    this.device('keys')
    if (!e.repeat) this.unlock()
    this.held.set(e.code, button)
    if (!e.repeat) this.sample(e.timeStamp)
    if (cmd) this.command(cmd, 'keys', e.timeStamp)
  }

  private readPad() {
    this.pad = navigator.getGamepads?.().find((p): p is Gamepad => !!p && p.connected)
    if (!this.pad) {
      this.lastPadKeys.clear()
      this.blockedButtons.clear()
      this.blockedAxes.clear()
      this.syncPad = false
      return
    }
    if (this.syncPad) {
      this.blockHeldPad(false)
      this.syncPad = false
    }
    for (const i of this.blockedButtons) {
      if ((this.pad.buttons[i]?.value ?? 0) <= 0.02) this.blockedButtons.delete(i)
    }
    for (const i of this.blockedAxes) {
      if (Math.abs(this.pad.axes[i] ?? 0) <= 0.09) this.blockedAxes.delete(i)
    }
  }
  poll(time: number, inRace: boolean) {
    if (!this.active) return
    const previous = this.lastPoll
    this.lastPoll = time
    this.readPad()
    if (!this.pad) return
    // Use the controller's sample time when available. Zero, stale or
    // out-of-clock timestamps fall back to the normal sample at this paint.
    const stamp = this.pad.timestamp
    const at = stamp > previous && stamp < time ? stamp : time
    if (inRace && at < time) this.sample(at)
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
    if (inRace && (Math.abs(this.axis(0)) > 0.2 || drivingButtons.some(i => this.button(i) > 0.1)))
      this.device('pad')
    for (const cmd of pressed) {
      if (this.blockedButtons.has(padKeys[cmd]!)) continue
      const repeat = this.lastPadKeys.has(cmd)
      if (repeat && (inRace || !['left', 'right', 'up', 'down'].includes(cmd) || time < this.repeatAfter)) continue
      this.repeatAfter = time + (repeat ? 162 : 346)
      this.device('pad')
      this.unlock()
      this.command(cmd, 'pad', at)
    }
    this.lastPadKeys = pressed
  }

  get holdingPointer() {
    return this.touched.size > 0
  }
  get touchAxis(): number | undefined {
    for (const value of this.touched.values()) if (typeof value === 'number') return value
  }
  touchSteer(e: PointerEvent, axis: number) {
    if (!Number.isFinite(axis)) return
    if (e.type === 'pointermove') {
      if (typeof this.touched.get(e.pointerId) !== 'number') return
    } else if (this.touchAxis !== undefined) return
    this.trackTouch(e, clamp(axis, -1, 1))
  }
  touch(e: PointerEvent, action: Button) {
    if (e.type === 'pointermove') {
      // Only hand off steering between arrows. Never recapture a released
      // finger or let a slide from another control become a steering input.
      const from = this.touched.get(e.pointerId)
      if (!((from === 'left' && action === 'right') || (from === 'right' && action === 'left'))) return
    }
    this.trackTouch(e, action)
  }
  private trackTouch(e: PointerEvent, action: Button | number) {
    if (!this.active || e.button > 0) return
    if (e.type === 'pointerdown') {
      if (this.touched.has(e.pointerId)) return
      const target = e.currentTarget as HTMLElement
      target.setPointerCapture?.(e.pointerId)
    } else if (e.type !== 'pointermove' || this.touched.get(e.pointerId) === action) return
    this.touched.set(e.pointerId, action)
    this.sample(e.timeStamp)
  }
  private on(action: Button) {
    for (const val of this.held.values()) if (val === action) return true
    for (const val of this.touched.values()) if (val === action) return true
    return false
  }
  private axis(i: number) {
    return this.blockedAxes.has(i) ? 0 : (this.pad?.axes[i] ?? 0)
  }
  private button(i: number) {
    return this.blockedButtons.has(i) ? 0 : (this.pad?.buttons[i]?.value ?? 0)
  }
  get rear() {
    return this.on('rear') || this.button(5) > 0.5
  }
  // The left stick and D-pad still navigate the garage toolbar. Keep
  // slight drift on the right stick from moving a close-up on its own.
  get cabinCamera() {
    if (!this.active || !this.pad) return
    const x = this.axis(2),
      y = this.axis(3)
    const distance = Math.hypot(x, y)
    const travel = smooth(0.16, 1, distance)
    const zoom = this.button(6) - this.button(7)
    const focus = Math.sign(zoom) * smooth(0.04, 1, Math.abs(zoom))
    if (!travel && !focus) return
    this.device('pad')
    const scale = travel ? travel / distance : 0
    return { x: x * scale, y: -y * scale, zoom: focus }
  }
  read(cfg: Settings): Input {
    const keyboard =
      Number(this.on('right') || this.button(15) > 0.5) - Number(this.on('left') || this.button(14) > 0.5)
    const brake = this.on('brake') ? 1 : this.button(6)
    const manual = this.on('gas') || this.button(0) > 0.5 ? 1 : this.button(7)
    const gas = cfg.autoGas ? 1 : manual
    return {
      manualGas: manual > 0.1,
      gas: brake > 0.02 ? 0 : gas,
      brake,
      ...steeringInput(keyboard, this.touchAxis ?? this.axis(0), cfg),
      handbrake: this.on('handbrake') || this.button(2) > 0.5,
      nitro: this.on('nitro') || this.button(4) > 0.5,
    }
  }
  clear() {
    this.held.clear()
    this.touched.clear()
  }
  private blockHeldPad(starting: boolean) {
    if (!this.pad) return
    for (const [i, button] of this.pad.buttons.entries()) {
      // Keep RT and directional steering on the grid. A selects menus too.
      if (starting && (i === 7 || i === 14 || i === 15)) continue
      if (button.value > 0.02) this.blockedButtons.add(i)
    }
    for (const i of [0, 1]) {
      if (starting && i === 0) continue
      if (Math.abs(this.pad.axes[i] ?? 0) > 0.09) this.blockedAxes.add(i)
    }
  }
  enterRace(starting: boolean) {
    // Keep deliberate acceleration and steering pressed during loading.
    // On resume, require a fresh press from every device.
    for (const [key, button] of this.held) {
      if (!starting || (button !== 'gas' && button !== 'left' && button !== 'right')) this.held.delete(key)
    }
    this.touched.clear()
    if (this.active) this.readPad()
    this.blockHeldPad(starting)
  }
  setActive(on: boolean) {
    this.active = on
    if (!on) {
      this.clear()
      this.pad = undefined
      this.syncPad = true
      this.lastPadKeys.clear()
    }
  }
  dispose() {
    this.abort.abort()
    this.clear()
  }
}

export function focusPrimary() {
  const el = document.querySelector<HTMLElement>('[data-page] [data-default]:not(:disabled)')
  // Opening a form on a phone should not bring up the keyboard before the
  // driver has chosen an input. Explicit focus and D-pad navigation still work.
  if (el?.matches('input[type="text"]') && matchMedia('(pointer: coarse)').matches) return
  el?.focus({ preventScroll: true })
}

// Native Back, Escape and the controller's B button dismiss the active
// inline prompt before leaving the page underneath.
export function cancelPrompt() {
  const cancel = document.querySelector<HTMLButtonElement>('[data-page] [data-cancel]:enabled')
  if (!cancel || !cancel.offsetWidth || cancel.closest('[inert]')) return false
  cancel.click()
  return true
}

export function acceptFocus() {
  const el = document.activeElement as HTMLElement | null
  if (el?.matches('[data-page] button, [data-page] [role=button]')) el.click()
  else document.querySelector<HTMLElement>('[data-page] [data-default]')?.click()
}

export function navigate(action: 'up' | 'down' | 'left' | 'right') {
  const xAxis = action === 'left' || action === 'right'
  const sign = action === 'left' || action === 'up' ? -1 : 1
  // Up/down normally moves focus. A long, read-only guide or a focused
  // archive also needs to be readable without a mouse or touchscreen.
  if (!xAxis) {
    const scroll = document.querySelector<HTMLElement>(
      '[data-page] [data-scroll="page"], [data-page] [data-scroll]:focus'
    )
    if (scroll) {
      const before = scroll.scrollTop
      scroll.scrollTop += sign * scroll.clientHeight * 0.65
      if (before !== scroll.scrollTop) return
    }
  }
  const all = [
    ...document.querySelectorAll<HTMLElement>(
      '[data-page] button:not(:disabled),[data-page] input:not(:disabled),[data-page] [tabindex="0"]'
    ),
  ].filter(n => n.offsetWidth && n.offsetHeight && !n.closest('[inert]'))
  const el = document.activeElement as HTMLElement
  if (!all.includes(el)) {
    const first = all.find(n => n.hasAttribute('data-default')) ?? all[0]
    first?.focus()
    return
  }
  if (el instanceof HTMLInputElement && el.type === 'range' && xAxis) {
    if (sign === 1) el.stepUp()
    else el.stepDown()
    el.dispatchEvent(new Event('input', { bubbles: true }))
    return
  }
  const menu = el.closest('[data-stack]')
  let next: HTMLElement | undefined
  // Categories can be wider than the mode buttons underneath. Keep a
  // left/right press in that strip, just like up/down in a vertical menu.
  if (menu && xAxis === (menu.getAttribute('data-stack') === 'horizontal')) {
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
      // A full-row switch sits between grids with several columns. Treat
      // every column it covers as aligned for up/down navigation.
      const side = xAxis
        ? Math.abs(y)
        : Math.max(0, Math.abs(x) - (n.hasAttribute('data-focus-row') ? r.width / 2 : 0))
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
