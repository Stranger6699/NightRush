import assert from 'node:assert/strict'
import test from 'node:test'
import {
  arrange,
  defaultControl,
  layoutControls,
  loadLayouts,
  normalizedCenter,
  saveLayouts,
  type Box,
  type Layouts,
} from '../src/game/controlLayout'

const area = { x: 410, y: 240, width: 800, height: 300 }
const pedal = { x: 760, y: 340, width: 70, height: 50 }

test('only visible steering controls are editable and reserve space for other buttons', () => {
  const arrows = layoutControls('touch', 'arrows')
  const stick = layoutControls('touch', 'stick')
  assert.deepEqual(layoutControls('touch', 'swipe'), stick)
  assert.deepEqual(stick, ['steer', ...arrows.filter(id => id !== 'left' && id !== 'right')])
  assert.deepEqual(layoutControls('desktop', 'swipe'), [...arrows, 'photo'])
  const edit = { ...defaultControl, center: normalizedCenter(110, 340, area) }
  const layout = { left: edit, steer: edit, gas: edit }
  const placed = arrange(layout, { steer: { ...pedal, width: 140 }, gas: pedal }, area, [])
  assert.equal(placed.left, undefined)
  assert.equal(placed.steer!.x, 110)
  separate(placed.steer!, placed.gas!)
})

test('untouched and opacity-only controls keep their responsive CSS slots', () => {
  const bases = { gas: pedal }
  assert.deepEqual(arrange({}, bases, area, []), {})
  assert.deepEqual(arrange({ gas: { size: 100, opacity: 30 } }, bases, area, []), {})
})

test('drag centres survive reload and resize, with the scaled hit box kept inside the safe area', () => {
  const center = normalizedCenter(610, 165, area)
  assert.deepEqual(center, { x: 0.75, y: 0.25 })
  const layout = { gas: { size: 140, opacity: 50, center } }
  const bases = { gas: pedal }
  assert.deepEqual(arrange(layout, bases, area, []).gas, { x: 610, y: 165, width: 98, height: 70 })
  const narrow = { x: 160, y: 350, width: 300, height: 400 }
  assert.deepEqual(arrange(layout, bases, narrow, []).gas, { x: 235, y: 250, width: 98, height: 70 })
  layout.gas.center = normalizedCenter(-100, 900, area)
  assert.deepEqual(arrange(layout, bases, area, []).gas, { x: 59, y: 355, width: 98, height: 70 })
})

function separate(a: Box, b: Box) {
  assert.ok(Math.abs(a.x - b.x) >= (a.width + b.width) / 2 || Math.abs(a.y - b.y) >= (a.height + b.height) / 2)
}

test('buttons avoid the pause key, untouched neighbours and other edits, even on an exact drop', () => {
  const bases = { gas: pedal, brake: { ...pedal, x: 670 }, left: { ...pedal, x: 70 } }
  const edit = { ...defaultControl, center: normalizedCenter(670, 340, area) }
  const pause = { ...pedal, x: 670, y: 285 }
  const layout = { gas: edit, left: edit }
  const placed = arrange(layout, bases, area, [pause])
  separate(placed.gas!, placed.left!)
  for (const box of [placed.gas!, placed.left!]) {
    separate(box, bases.brake)
    separate(box, pause)
  }
  assert.deepEqual(arrange(layout, bases, { ...area, height: 40 }, [pause]), {})
  assert.deepEqual(arrange(layout, bases, area, [pause]), placed)
})

test('local preferences isolate both layouts and tolerate missing, corrupt and blocked storage', t => {
  const empty: Layouts = { touch: {}, desktop: {} }
  let data: string | null = null
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: () => data, setItem: (_: string, value: string) => (data = value) },
  })
  assert.deepEqual(loadLayouts(), empty)
  const layouts = {
    touch: {
      steer: defaultControl,
      left: defaultControl,
      gas: { size: 125, opacity: 40, center: { x: 0.7, y: 0.9 } },
    },
    desktop: { photo: defaultControl },
  }
  assert.equal(saveLayouts(layouts), true)
  assert.deepEqual(loadLayouts(), layouts)
  data = JSON.stringify({
    touch: {
      gas: { size: -1, opacity: 200, center: { x: 2, y: -1 } },
      left: { opacity: '50', size: 100 },
      photo: defaultControl,
      bogus: defaultControl,
    },
    desktop: { steer: defaultControl },
  })
  assert.deepEqual(loadLayouts(), {
    touch: { gas: { size: 70, opacity: 100, center: { x: 1, y: 0 } } },
    desktop: {},
  })
  data = '{'
  assert.deepEqual(loadLayouts(), empty)
  Reflect.deleteProperty(globalThis, 'localStorage')
  assert.equal(saveLayouts(layouts), false)
  assert.deepEqual(loadLayouts(), empty)
})
