import test from 'node:test'
import assert from 'node:assert/strict'
import { Controls, type Action, type Button, type Device } from '../src/game/controls'
import { bindKey, keyLabel, keyShortcut, loadKeys, resetKeys } from '../src/game/keyBindings'
import { RaceClock } from '../src/game/clock'
import { defaultSettings } from '../src/game/profile'
import { Race } from '../src/game/race'
import { Miss } from '../src/game/techniques'

// Drive the same DOM events, Gamepad polling and fixed steps used by Session.
function driver() {
  const pad = {
    connected: true,
    timestamp: 0,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ value: 0 })),
  }
  const bus = new EventTarget()
  const prefs = new Map<string, string>()
  const context = { driving: true }
  const globals = {
    window: bus,
    navigator: { getGamepads: () => [pad] },
    HTMLInputElement: class {},
    localStorage: { getItem: prefs.get.bind(prefs), setItem: prefs.set.bind(prefs) },
  }
  const restore = Object.entries(globals).map(([key, value]) => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    return () => {
      if (previous) Object.defineProperty(globalThis, key, previous)
      else Reflect.deleteProperty(globalThis, key)
    }
  })
  const race = new Race({ mode: 'time', course: 0, laps: 1, difficulty: 1 }, 0)
  const clock = new RaceClock(race)
  const settings = defaultSettings()
  const actions: Action[] = []
  const devices: Device[] = []
  const sample = (at: number): void => clock.input(at, controls.read(settings))
  const controls = new Controls(
    (action, _, at) => {
      actions.push(action)
      if (action === 'reset') clock.input(at, 'reset')
    },
    d => devices.push(d),
    () => {},
    sample,
    () => context.driving
  )
  function key(code: string, timeStamp: number, repeat = false) {
    const e = new Event('keydown', { cancelable: true })
    Object.defineProperties(e, {
      code: { value: code },
      timeStamp: { value: timeStamp },
      repeat: { value: repeat },
    })
    bus.dispatchEvent(e)
  }
  function release(code: string) {
    bus.dispatchEvent(Object.assign(new Event('keyup'), { code }))
  }
  function button(i: number, value: number, at: number) {
    pad.buttons[i].value = value
    pad.timestamp = at
  }
  function touch(
    type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel' | 'lostpointercapture',
    timeStamp: number,
    pointerId = 1,
    button = 0,
    action: Button | number = 'gas'
  ) {
    const e = new Event(type)
    Object.defineProperties(e, {
      pointerId: { value: pointerId },
      button: { value: button },
      timeStamp: { value: timeStamp },
      currentTarget: { value: bus },
    })
    if (type !== 'pointerdown' && type !== 'pointermove') bus.dispatchEvent(e)
    else if (typeof action === 'number') controls.touchSteer(e as PointerEvent, action)
    else controls.touch(e as PointerEvent, action)
  }
  function resume(at = 0, starting = true) {
    controls.enterRace(starting)
    clock.resume(at)
    sample(at)
  }
  function draw(at: number) {
    controls.poll(at, true)
    sample(at)
    clock.advance(at, 1)
  }
  return {
    pad,
    controls,
    settings,
    key,
    release,
    prefs,
    context,
    button,
    touch,
    draw,
    resume,
    clock,
    race,
    actions,
    devices,
    dispose() {
      controls.dispose()
      resetKeys()
      for (const reset of restore) reset()
    },
  }
}

function simulate<T>(run: (d: ReturnType<typeof driver>) => T) {
  const d = driver()
  try {
    return run(d)
  } finally {
    d.dispose()
  }
}

test('remapped keys work during loading and driving while menu shortcuts and backup arrows stay fixed', () => {
  simulate(({ key, release, controls, context, settings, actions, resume }) => {
    const input = () => controls.read(settings)
    bindKey('gas', 'KeyI')
    context.driving = false
    key('KeyI', 1)
    key('KeyW', 2)
    assert.deepEqual(actions, ['up'])
    assert.equal(input().manualGas, false)

    context.driving = true
    key('KeyI', 3)
    resume(5)
    assert.equal(input().manualGas, true)
    release('KeyI')
    key('KeyW', 6)
    assert.equal(input().manualGas, false)
    key('ArrowUp', 7)
    assert.equal(input().manualGas, true)
    resume(8, false)
    assert.equal(input().manualGas, false)

    assert.equal(bindKey('rear', 'ShiftRight')?.swapped, 'nitro')
    assert.equal(keyLabel('nitro'), 'Q')
    key('ShiftLeft', 9)
    key('ShiftRight', 10)
    release('ShiftLeft')
    assert.equal(controls.rear, true)
    release('ShiftRight')
    assert.equal(controls.rear, false)
    key('KeyQ', 11)
    assert.equal(input().nitro, true)
  })
})

test('cycling the camera keeps remapped driving inputs held on keyboard and gamepad', () => {
  simulate(({ resume, key, release, button, controls, settings, actions }) => {
    bindKey('gas', 'KeyI')
    resume()
    key('KeyI', 1)
    key('ArrowLeft', 2)
    button(4, 1, 3)
    controls.poll(3, true)
    const held = controls.read(settings)
    assert.equal(held.manualGas, true)
    assert.equal(held.steer, -1)
    assert.equal(held.nitro, true)
    for (let i = 0; i < 2; i++) {
      const at = 10 + i * 10
      key('KeyC', at)
      release('KeyC')
      assert.deepEqual(controls.read(settings), held)
      button(3, 1, at + 1)
      controls.poll(at + 1, true)
      assert.deepEqual(controls.read(settings), held)
      button(3, 0, at + 2)
      controls.poll(at + 2, true)
    }
    assert.deepEqual(actions, ['left', 'camera', 'camera', 'camera', 'camera'])
  })
})

test('keyboard preferences reject reserved and corrupt bindings, reset, and survive blocked writes in memory', () => {
  simulate(({ prefs }) => {
    const defaults = loadKeys()
    for (const code of ['KeyP', 'KeyR', 'KeyC', 'KeyF', 'KeyV', 'Enter', 'Escape', 'ArrowLeft'])
      assert.equal(bindKey('gas', code), undefined)
    assert.equal(prefs.size, 0)
    assert.equal(bindKey('gas', 'KeyI')?.saved, true)
    assert.equal(keyShortcut('gas'), 'I ArrowUp')
    assert.deepEqual(loadKeys(), { ...defaults, gas: 'KeyI' })
    for (const raw of ['{', '{}', ...['KeyS', 'KeyM', 5].map(gas => JSON.stringify({ ...defaults, gas }))]) {
      prefs.set('nightrush.keyboard', raw)
      assert.deepEqual(loadKeys(), defaults)
    }
    assert.equal(resetKeys(), true)
    assert.equal(keyLabel('gas'), 'W')
    localStorage.setItem = () => {
      throw new Error('Storage full')
    }
    assert.equal(bindKey('gas', 'Numpad8')?.saved, false)
    assert.equal(keyLabel('gas'), 'Num8')
    assert.deepEqual(loadKeys(), defaults)
  })
})

test('default auto throttle yields to the brake and resumes without a manual press', () => {
  simulate(({ controls, settings, resume, touch }) => {
    resume()
    const input = () => controls.read(settings)
    assert.equal(input().gas, 1)
    assert.equal(input().manualGas, false)
    touch('pointerdown', 1, 1, 0, 'brake')
    assert.equal(input().gas, 0)
    touch('pointerup', 2)
    assert.equal(input().gas, 1)
    settings.autoGas = false
    assert.equal(input().gas, 0)
  })
})

test('RT launch uses the gamepad timestamp across render rates even with automatic gas', () => {
  for (const hz of [30, 60, 120])
    for (const press of [2780, 2799, 2800, 2970, 2990, 3000, Infinity]) {
      simulate(({ settings, button, draw, resume, race }) => {
        settings.autoGas = true
        resume()
        for (let i = 1; i <= 3 * hz; i++) {
          const at = (i * 1000) / hz
          if (at >= press) button(7, 1, press)
          draw(at)
        }
        const miss = press < 2800 ? Miss.Early : press >= 3000 ? Miss.Late : Miss.None
        assert.deepEqual(
          race.events.map(e => [e.type, e.value]),
          [[miss ? 'miss' : 'launch', miss]],
          `${hz} Hz, press at ${press} ms`
        )
      })
    }
})

test('missing, stale and out-of-clock pad timestamps fall back to the current paint', () => {
  for (const stamp of [0, Number.NaN, 2300, 1e12]) {
    simulate(({ button, draw, resume, race }) => {
      resume()
      for (let ms = 100; ms <= 2900; ms += 100) draw(ms)
      button(7, 1, stamp)
      draw(2950)
      draw(3000)
      assert.deepEqual(
        race.events.map(e => e.type),
        ['launch']
      )
    })
  }
})

test('a cancelled touch cannot be retried on the keyboard between two paints', () => {
  simulate(({ settings, touch, key, draw, resume, race }) => {
    settings.autoGas = true
    resume()
    for (let ms = 100; ms <= 2900; ms += 100) draw(ms)
    touch('pointerdown', 2902)
    touch('pointercancel', 2904)
    key('KeyW', 2906)
    draw(2920)
    draw(3000)
    assert.deepEqual(
      race.events.map(e => [e.type, e.value]),
      [['miss', Miss.Released]]
    )
  })
})

test('driving buttons release each pointer independently and ignore secondary mouse buttons', () => {
  simulate(({ settings, controls, touch, resume }) => {
    const held = () => controls.read(settings).manualGas
    resume()
    touch('pointerdown', 1, 1, 2)
    assert.equal(held(), false)
    touch('pointerdown', 2, 1)
    touch('pointerdown', 3, 2)
    touch('pointerup', 4, 1)
    assert.equal(held(), true)
    touch('lostpointercapture', 5, 2)
    assert.equal(held(), false)
    touch('pointerdown', 6)
    controls.setActive(false)
    touch('pointerdown', 7)
    assert.equal(held(), false)
  })
})

test('a steering slide switches arrows without taking another finger or reviving a cancelled touch', () => {
  simulate(({ controls, settings, touch, resume }) => {
    resume()
    touch('pointerdown', 1)
    touch('pointerdown', 2, 2, 0, 'left')
    assert.equal(controls.read(settings).steer, -1)
    touch('pointermove', 3, 2, -1, 'right')
    touch('pointermove', 4, 1, -1, 'left')
    assert.equal(controls.read(settings).steer, 1)
    assert.equal(controls.read(settings).manualGas, true)
    touch('pointercancel', 5, 2)
    touch('pointermove', 6, 2, -1, 'right')
    assert.equal(controls.read(settings).steer, 0)
    assert.equal(controls.holdingPointer, true)
    touch('pointerup', 7)
    assert.equal(controls.holdingPointer, false)
  })
})

test('analogue touch uses stick sensitivity and takes priority over the pad axis until released', () => {
  simulate(({ controls, settings, touch, resume, pad, key, release }) => {
    const input = () => controls.read(settings)
    settings.stick = 140
    settings.steering = 60
    pad.axes[0] = 0.5
    resume()
    const partial = input().steer
    assert.ok(partial > 0 && partial < 1)
    touch('pointerdown', 1, 1, 0, 0)
    assert.equal(controls.holdingPointer, true)
    assert.equal(controls.touchAxis, 0)
    assert.equal(input().steer, 0)
    touch('pointermove', 2, 1, -1, 0.08)
    assert.equal(input().steer, 0)
    touch('pointermove', 3, 1, -1, -0.5)
    assert.equal(input().steer, -partial)
    assert.equal(input().steerRate, 1)
    key('ArrowRight', 4)
    assert.equal(input().steer, 1)
    assert.equal(input().steerRate, 0.6)
    release('ArrowRight')
    assert.equal(input().steer, -partial)
    touch('pointermove', 5, 1, -1, 1.5)
    assert.equal(controls.touchAxis, 1)
    assert.equal(input().steer, 1)
    touch('pointerup', 6)
    assert.equal(input().steer, partial)
    assert.equal(controls.holdingPointer, false)
  })
})

test('only the first steering finger controls the axis and releasing it leaves other pedals held', () => {
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    simulate(({ controls, settings, touch, resume }) => {
      resume()
      touch('pointerdown', 1)
      touch('pointerdown', 2, 2, 0, -0.5)
      touch('pointerdown', 3, 3, 0, 1)
      touch('pointermove', 4, 1, -1, 1)
      touch('pointermove', 5, 3, -1, 1)
      assert.equal(controls.touchAxis, -0.5)
      touch(end, 6, 2)
      touch('pointermove', 7, 2, -1, -1)
      touch('pointermove', 8, 3, -1, 1)
      assert.equal(controls.touchAxis, undefined)
      assert.equal(controls.read(settings).steer, 0)
      assert.equal(controls.read(settings).manualGas, true)
      touch('pointerup', 9)
      assert.equal(controls.holdingPointer, false)
    })
  }
})

test('resuming and regaining focus require a fresh steering touch', () => {
  simulate(({ controls, touch, resume }) => {
    resume()
    touch('pointerdown', 1, 1, 0, 1)
    resume(2, false)
    touch('pointermove', 3, 1, -1, 1)
    assert.equal(controls.touchAxis, undefined)
    touch('pointerdown', 4, 2, 0, -1)
    assert.equal(controls.touchAxis, -1)
    controls.setActive(false)
    touch('pointerdown', 5, 3, 0, 1)
    controls.setActive(true)
    touch('pointermove', 6, 2, -1, -1)
    assert.equal(controls.holdingPointer, false)
  })
})

test('each analogue trigger and held driving button can bring up controller prompts', () => {
  simulate(({ controls, devices, button, resume }) => {
    resume()
    for (const id of [2, 4, 5, 6, 7]) {
      button(id, 1, id * 10)
      controls.poll(id * 10, true)
      assert.equal(devices.pop(), 'pad')
      button(id, 0, id * 10 + 1)
    }
  })
})

test('keyboard and gamepad reset apply once at the same tick, with the pedal still held', () => {
  const outcomes = []
  for (const hz of [30, 60, 120])
    for (const device of ['keys', 'pad']) {
      outcomes.push(
        simulate(({ race, draw, resume, key, button, clock }) => {
          const resets: number[] = []
          race.onEvent = e => {
            if (e === 'reset') resets.push(race.elapsed)
          }
          key('KeyW', 0)
          resume()
          for (let i = 1; i <= 6 * hz; i++) {
            const at = (i * 1000) / hz
            if (i === hz) clock.input(at, 'reset') // still on the grid
            if (at >= 5018) {
              if (device === 'pad') button(8, 1, 5018)
              else key('KeyR', 5018, ((i - 1) * 1000) / hz >= 5018)
            }
            draw(at)
          }
          assert.deepEqual(resets, [242 / 120])
          assert.ok(race.player.speed > 13)
          clock.input(6001, 'reset')
          clock.pause()
          resume(6100, false)
          draw(6125)
          assert.equal(resets.length, 1)
          return [race.player.s, race.player.speed]
        })
      )
    }
  for (const o of outcomes) assert.deepEqual(o, outcomes[0])
})

test('focus restoration ignores menu buttons and steering held while away until released', () => {
  simulate(({ controls, settings, actions, key, pad, button, resume }) => {
    settings.autoGas = false
    controls.poll(10, false)
    controls.setActive(false)
    key('Escape', 20)
    button(9, 1, 20)
    button(0, 1, 20)
    button(7, 1, 20)
    pad.axes[0] = 1
    controls.setActive(true)
    controls.poll(30, false)
    controls.poll(600, false)
    assert.deepEqual(actions, [])
    assert.equal(controls.read(settings).steer, 0)
    assert.equal(controls.read(settings).manualGas, false)
    for (const i of [0, 7, 9]) button(i, 0, 610)
    pad.axes[0] = 0
    controls.poll(620, false)
    button(9, 1, 630)
    button(7, 1, 630)
    key('KeyW', 630)
    controls.poll(640, false)
    assert.deepEqual(actions, ['up', 'pause'])
    resume(650, false)
    key('KeyW', 655, true)
    controls.poll(660, true)
    assert.equal(controls.read(settings).manualGas, false)
    button(7, 0, 670)
    controls.poll(680, true)
    button(7, 0.85, 690)
    controls.poll(700, true)
    assert.equal(controls.read(settings).gas, 0.85)
    assert.deepEqual(actions, ['up', 'pause'])
  })
})

test('the grid preserves driving inputs from loading and isolates menu activation', () => {
  simulate(({ controls, settings, key, draw, resume, clock }) => {
    key('Enter', 2)
    key('Space', 3)
    key('KeyW', 4)
    key('ArrowRight', 5)
    resume(10)
    draw(35)
    const input = controls.read(settings)
    assert.equal(input.steer, 1)
    assert.equal(input.gas, 1)
    assert.equal(input.handbrake, false)
    assert.equal(clock.signal, 'normal') // early manual gas
  })
  simulate(({ controls, settings, key, button, pad, draw, resume, clock }) => {
    settings.autoGas = false
    key('Space', 2)
    key('Enter', 3)
    button(0, 1, 4)
    button(2, 1, 5)
    pad.axes[0] = -1
    resume(10)
    draw(35)
    const input = controls.read(settings)
    assert.equal(input.steer, -1)
    assert.equal(input.manualGas, false)
    assert.equal(input.handbrake, false)
    assert.equal(clock.signal, 'wait')
    button(7, 0.75, 36)
    draw(60)
    assert.equal(controls.read(settings).gas, 0.75)
  })
  simulate(({ controls, settings, button, resume }) => {
    settings.autoGas = false
    button(0, 1, 4)
    button(7, 0.8, 5)
    button(15, 1, 6)
    resume(10)
    assert.equal(controls.read(settings).gas, 0.8)
    assert.equal(controls.read(settings).steer, 1)
  })
})
