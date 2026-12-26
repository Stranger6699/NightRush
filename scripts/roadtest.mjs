// Exercise the actual Vue screens and WebGL renderer at repeatable points on
// a lap. Only this dev page owns a manually advanced clock and a test driver.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const english = process.argv.includes('--en')
const output = english ? '.qa/roadtest-en' : '.qa/roadtest'
const compact = process.argv.includes('--compact')
const docs = process.argv.includes('--docs')
const examples = new Map([
  ['events-1280', 'v12-events'],
  ['replay-1280', 'replay'],
  ['cockpit-1280', 'cockpit'],
  ['duel-1280', 'v12-bay'],
  ['sky-844', 'v12-sky'],
  ['tunnel-1280', 'v12-tunnel'],
  ['second-result-1280', 'v12-splits'],
  ['pair-390', 'v12-cut'],
])
const server = await createServer({
  server: { host: '127.0.0.1', open: false, hmr: false, watch: null },
  plugins: [
    {
      name: 'roadtest',
      transformIndexHtml: { order: 'pre', handler: html => html.replace(/<script.*script>/, '') },
    },
  ],
})
const faults = []
// Measure the actual projected route with WebGL. A DOM layout check alone
// cannot tell whether the drift pedal is hiding the in-car map. Only the
// private test page ever substitutes the two contrasting calibration patches.
async function checkNavigation() {
  const { layoutControls } = await import('/game/controlLayout.ts')
  const {
    renderer,
    profile: { settings },
    race,
  } = game
  const gl = renderer.output.renderer.getContext()
  const texture = renderer.cockpit.atlas
  const atlas = texture.image.getContext('2d')
  const { drawingBufferWidth: w, drawingBufferHeight: h } = gl
  // The stick and swipe modes replace the two arrows with one steering pad.
  // Require the exact active controls before testing the projected route.
  const expected = layoutControls('touch', settings.touchSteering)
  const buttons = [...document.querySelectorAll('.touch-controls button')]
  const actual = buttons.map(b => b.dataset.control)
  if (actual.length !== expected.length || expected.some(id => !actual.includes(id)))
    return 'unexpected touch controls for ' + settings.touchSteering + ': ' + actual.join(', ')
  const controls = buttons.map(b => b.getBoundingClientRect())
  if (controls.some(r => !r.width || !r.height)) return 'hidden touch controls'
  const car = race.value.player
  const previousSeat = settings.seat,
    previousLean = car.lean
  // The map covers 176 route units at 2.25 pixels each, plus marker padding.
  const region = [65, 548, 446, 444]
  const original = atlas.getImageData(...region)
  atlas.save()
  atlas.resetTransform()
  const capture = color => {
    atlas.fillStyle = color
    atlas.fillRect(...region)
    texture.needsUpdate = true
    game.render(0)
    const image = new Uint8Array(w * h * 4)
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, image)
    return image
  }
  try {
    for (const seat of [0, 1, 2]) {
      settings.seat = seat
      // Maximum passenger-side shift, including the offset on the highest seat.
      car.lean = -0.1
      const dark = capture('#000'),
        light = capture('#fff')
      let area = 0
      for (let i = 0; i < light.length; i += 4) {
        if (light[i] - dark[i] < 120 || light[i + 1] - dark[i + 1] < 120) continue
        const x = ((((i / 4) % w) + 0.5) * innerWidth) / w,
          y = (1 - (Math.floor(i / (w * 4)) + 0.5) / h) * innerHeight
        area++
        if (controls.some(r => x >= r.x && x <= r.right && y >= r.y && y <= r.bottom))
          return 'route overlaps controls at seat ' + seat + ' (' + Math.round(x) + ', ' + Math.round(y) + ')'
      }
      if (area < 0.009 * h * h) return 'route missing or clipped at seat ' + seat
    }
  } finally {
    atlas.restore()
    atlas.putImageData(original, region[0], region[1])
    texture.needsUpdate = true
    settings.seat = previousSeat
    car.lean = previousLean
    game.render(0)
  }
  return ''
}

let browser
try {
  await server.listen()
  await mkdir(output, { recursive: true })
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    args: ['--enable-gpu', '--mute-audio'],
  })
  const page = await browser.newPage({
    locale: english ? 'en-US' : 'zh-CN',
    viewport: { width: 1280, height: 720 },
    hasTouch: compact,
  })
  page.on('pageerror', e => faults.push(e.message))
  page.on('console', m => {
    if (m.type() === 'error') faults.push(m.text())
  })
  await page.goto(server.resolvedUrls.local[0])
  // Render each powertrain through the real Web Audio graph. Include the
  // shift transient, then measure the engine after the cue has decayed.
  const engines = await page.evaluate(async () => {
    const { cars, isHoverBike } = await import('/game/catalog.ts')
    const { Race } = await import('/game/race.ts')
    const { Mixer } = await import('/audio/graph.ts')
    const { Powertrain } = await import('/audio/powertrain.ts')
    const { Cues } = await import('/audio/cues.ts')
    const levels = []
    for (const [model, car] of cars.entries()) {
      const ctx = new OfflineAudioContext(2, 48000, 48000)
      const mixer = new Mixer(ctx)
      mixer.levels(100, 0, 100, true, 'race')
      const race = new Race({ mode: 'time', laps: 1, difficulty: 1, course: 0 }, model)
      Object.assign(race.player, { speed: 38, rpm: 0.7, throttle: 0.85 })
      new Powertrain(mixer).update(race, 'race', 1 / 60, false)
      if (!isHoverBike(model)) new Cues(mixer).event('shift', 2, model)
      const sound = await ctx.startRendering()
      const samples = sound.getChannelData(0)
      const steady = samples.subarray(30000)
      const rms = Math.sqrt(steady.reduce((sum, x) => sum + x * x, 0) / steady.length)
      const peak = samples.reduce((high, x) => Math.max(high, Math.abs(x)), 0)
      levels.push({ code: car.code, rms, peak })
      mixer.disconnect()
    }
    return levels
  })
  for (const { code, rms, peak } of engines) assert.ok(rms > 0.04 && peak < 1, code + ' silent or clipping')
  const rms = engines.map(engine => engine.rms)
  assert.ok(
    Math.max(...rms) < 2 * Math.min(...rms),
    'Engine levels differ by over 6 dB, RMS ' + engines.map(e => e.code + ' ' + e.rms.toFixed(3)).join(', ')
  )
  await page.evaluate(
    async drivers => {
      // Exercise every legacy table row on an isolated origin, including
      // all difficulty/lap combinations which shared a summary tile in V1.1.
      const records = {}
      for (let i = 0; i < 4; i++) {
        const best = { value: 48.25, time: 48.25, medal: 3, car: i % 3, date: 1 }
        records[i + '-time'] = best
        records[i + '-drift'] = { ...best, value: 123456 }
        for (let difficulty = 0; difficulty <= 2; difficulty++)
          for (let laps = 1; laps <= 3; laps++)
            records[[i, 'race', difficulty, laps].join('-')] = { ...best, value: 1, time: 48.25 * laps }
      }
      localStorage.setItem('nightrush.v1', JSON.stringify({ records }))
      const { Session } = await import('/session.ts')
      const { centralPursuitDriver, expertDriver, keyboardDriver } = await import(drivers)
      const mount = Session.prototype.mount
      Session.prototype.mount = async function (...args) {
        await mount.apply(this, args)
        cancelAnimationFrame(this.raf)
        window.game = this
      }
      await import('/main.ts')
      window.raceStart = async (mode, course = 0, pilot = 'expert') => {
        const g = window.game
        g.profile.settings.muted = true
        Object.assign(g.profile.event, { mode, course, rival: 3, difficulty: 1, laps: mode === 'race' ? 2 : 1 })
        await g.start()
        if (g.state.screen !== 'playing') throw Error(g.state.error || g.state.screen)
        const drive =
          pilot === 'pursuit'
            ? centralPursuitDriver
            : pilot === 'novice'
              ? keyboardDriver(32415, true)
              : expertDriver()
        g.controls.read = () =>
          g.clock.countdown > 0
            ? { gas: Number(g.clock.countdown <= 0.1), brake: 0, steer: 0, nitro: false, handbrake: false }
            : drive(g.race.value)
      }
      window.runTo = seconds => {
        const g = window.game,
          race = g.race.value
        while (!race.result && race.elapsed - g.clock.countdown < seconds - 1e-7) {
          if (g.state.screen !== 'playing') throw Error('Unexpected screen ' + g.state.screen)
          g.simulate(g.clock.cursor + 1000 / 120)
        }
        return [race.position, race.active.length, race.elapsed]
      }
    },
    '/@fs/' + resolve('tests/driver.ts').replaceAll('\\', '/')
  )
  await page.waitForFunction(() => window.game)
  assert.equal(await page.evaluate(() => game.state.screen), 'home')
  const sizes = compact
    ? [
        [320, 568],
        [360, 640],
        [568, 320],
        [640, 360],
        [736, 414],
        [1024, 768],
        [800, 800],
      ]
    : [
        [1280, 720],
        [844, 390],
        [390, 844],
      ]
  const draw = async (name, camera = 0) => {
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      await page.waitForFunction(() => game.state.landscape === innerWidth > innerHeight)
      await page.evaluate(async camera => {
        game.state.device = innerWidth === 1280 ? 'keys' : 'touch'
        const s = game.profile.settings
        s.camera = camera
        s.quality = innerWidth === 1280 ? 'high' : 'low'
        s.minimalMotion = innerWidth < 500
        game.pulse.value++
        await new Promise(requestAnimationFrame)
        game.renderer.resetCamera()
        for (let i = 0; i < 4; i++) game.render(1 / 60)
        await document.fonts.ready
      }, camera)
      const file = name + '-' + width
      await page.screenshot({ path: output + '/' + file + '.png', animations: 'disabled' })
      if (docs && !compact && examples.has(file) && (english || name !== 'replay'))
        await page.screenshot({
          path: 'docs/screens/' + examples.get(file) + (english ? '-en.jpg' : '.jpg'),
          type: 'jpeg',
          quality: 93,
          animations: 'disabled',
        })
      const checks = await page.evaluate(() => {
        const errors = []
        if (document.documentElement.lang === 'en') {
          const ui = document.querySelector('.page')?.innerText ?? ''
          if (/\p{Script=Han}/u.test(ui)) errors.push('untranslated text: ' + ui)
        }
        const visible = selector =>
          Array.from(document.querySelectorAll(selector))
            .map(e => ({
              name: e.getAttribute('aria-label') || e.className || e.innerText,
              r: e.getBoundingClientRect(),
            }))
            .filter(({ r }) => r.width && r.height)
        const boxes = visible(
          '.counters,.turn,.cut-warning,.nitro,.drive-controls button,.hud-tr button,.launch-hint,.draft-coach,.pass-call,.drift-area,.duel-gap,.skill-call,.timing,.fps'
        )
        for (let i = 0; i < boxes.length; i++) {
          const { r: a, name: x } = boxes[i]
          if (a.x < -0.5 || a.y < -0.5 || a.right > innerWidth + 0.5 || a.bottom > innerHeight + 0.5)
            errors.push(x + ' outside')
          for (const { r: b, name: y } of boxes.slice(i + 1)) {
            const w = Math.min(a.right, b.right) - Math.max(a.left, b.left),
              h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
            if (w > 1 && h > 1) errors.push(x + ' × ' + y + ' ' + Math.round(w) + '×' + Math.round(h))
          }
        }
        if (game.state.screen === 'playing') {
          for (const button of document.querySelectorAll('.hud button')) {
            const { x, y, width, height } = button.getBoundingClientRect()
            if (!width || !height) continue
            const name = button.getAttribute('aria-label')
            if (!name || !button.querySelector('svg, kbd')) errors.push('missing action name or glyph: ' + name)
            if (game.state.device === 'touch' && Math.min(width, height) < 43.9) errors.push(name + ' too small')
            if (!button.contains(document.elementFromPoint(x + width / 2, y + height / 2)))
              errors.push(name + ' cannot be tapped')
          }
          const ranks = document.querySelectorAll('.rankings > div')
          const race = game.race.value
          if (race.rivals.length && ranks.length !== Math.min(3, race.active.length)) errors.push('rank rows')
          if (game.drivingCamera === 3 && innerWidth <= innerHeight) errors.push('portrait cockpit')
        }
        return errors
      })
      for (const check of checks) faults.push(file + ' ' + check)
      if (name === 'cockpit' && width > height && width !== 1280) {
        const nav = await page.evaluate(checkNavigation)
        if (nav) faults.push(file + ' ' + nav)
      }
    }
    console.log('Checked', name)
  }
  const start = (mode, course, pilot) => page.evaluate(args => raceStart(...args), [mode, course, pilot])
  const run = time => page.evaluate(value => runTo(value), time)
  const checkFinishDrive = () =>
    page.evaluate(() => {
      const race = game.race.value
      const car = game.renderer.race.player
      const { s, spin } = car
      const now = performance.now()
      for (const at of [now, now + 100]) {
        game.tick(at)
        cancelAnimationFrame(game.raf)
      }
      if (game.state.screen !== 'result' || car.s <= s || car.spin <= spin)
        throw Error('Car stopped on the results screen')
      if (race.elapsed !== race.result.total || game.tape.end !== race.elapsed || race.player.s >= car.s)
        throw Error('Results advanced the recorded race')
      return { start: s, end: car.s }
    })
  const finish = async name => {
    const [position, , elapsed] = await run(180)
    assert.equal(await page.evaluate(() => game.state.screen), 'result')
    console.log(name, position, elapsed.toFixed(3))
    await draw(name + '-result')
  }
  await page.evaluate(() => {
    Object.assign(game.profile.event, { mode: 'duel', course: 1, rival: 3 })
    game.go('events')
  })
  await draw('events')
  await page.evaluate(() => (game.profile.event.mode = 'elimination'))
  await draw('cuts')
  await page.evaluate(() => game.go('settings'))
  await page.locator('.tab-list button').last().click()
  await draw('settings', 3)
  await start('race', 0, 'pursuit')
  await run(-0.13)
  await draw('launch', 3)
  await run(2.8)
  await draw('charge')
  await draw('cockpit', 3)
  const checkCompactRoute = async model => {
    // Short tablets use a three-pedal bottom row to clear the navigation unit.
    for (const [width, height] of [
      [480, 320],
      [568, 320],
      [640, 480],
      [720, 520],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height })
      await page.waitForFunction(() => game.state.landscape)
      await page.evaluate(async () => {
        game.state.device = 'touch'
        game.profile.settings.camera = 3
        game.profile.settings.minimalMotion = false
        await new Promise(requestAnimationFrame)
        game.renderer.resetCamera()
        game.render(1 / 60)
      })
      const nav = await page.evaluate(checkNavigation)
      if (nav) faults.push(model + ' ' + width + '×' + height + ' ' + nav)
      await page.screenshot({
        path: output + '/nav-' + model + '-' + width + '-' + height + '.png',
        animations: 'disabled',
      })
    }
    console.log('Checked ' + model + ' navigation at three seat positions in five touch layouts')
  }
  if (compact) await checkCompactRoute('R7')
  if (!compact) {
    await page.evaluate(() => (game.profile.settings.seat = 0))
    await draw('seat-wide', 3)
    await page.evaluate(() => (game.profile.settings.seat = 2))
    await draw('seat-close', 3)
    await page.evaluate(() => (game.profile.settings.seat = 1))
    // Start before the driver's first nitro input. A camera reset in the
    // middle of a boost must recover steady thrust without a new flash.
    await run(3.95)
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.waitForFunction(() => game.state.landscape)
    await page.evaluate(async () => {
      const { paints } = await import('/game/catalog.ts')
      const {
        renderer,
        profile: { settings },
      } = game
      const { wake, exhaust } = renderer.effects
      const boost = renderer.cars[0].boost
      Object.assign(settings, { camera: 0, minimalMotion: false, quality: 'high' })
      renderer.resize(settings)
      renderer.resetCamera()
      game.render(0)
      for (let frame = 1; frame <= 8; frame++) {
        runTo(3.95 + frame / 60)
        game.render(1 / 60)
      }
      const shell = wake.mesh.geometry
      if (boost.ignition <= 0 || !shell.instanceCount || !exhaust.mesh.visible || !renderer.output.streaks.visible)
        throw Error('Missing nitro surge')
      const pressure = shell.getAttribute('aPressure')
      if (!(pressure.getX(0) > pressure.getY(0) && pressure.getY(0) > pressure.getZ(0)))
        throw Error('Air barrier did not spread from nose to tail')
      const front = boost.front
      const car = renderer.cars[0]
      const job = car.paintJob
      // The nose rotates across the travel vector in a drift. Free air
      // and its reflection turn together, independently of chassis roll.
      const driver = game.race.value.player
      const { slip, lean } = driver
      const flow = shell.getAttribute('aPulse').getY(0)
      if (renderer.output.streaks.material.uniforms.uTravel.value !== boost.travel)
        throw Error('Speed streaks did not advance with the barrier')
      for (const side of [-1, 1]) {
        driver.slip = side * 0.49
        driver.lean = side * 0.09
        game.render(0)
        const slope = shell.getAttribute('aThrust').getW(0)
        const { uWind, uLeftJet, uRightJet } = renderer.road.mat.uniforms
        const drift = uLeftJet.value[0].w + uRightJet.value[0].w
        if (
          Math.abs(slope - Math.tan(driver.slip)) > 1e-6 ||
          slope !== Math.fround(uWind.value[0].z) ||
          drift * side <= 0
        )
          throw Error('Airflow and road reflection diverged in a drift')
        const frame = shell.getAttribute('aFrame').array
        if (car.root.matrixWorld.elements.some((v, i) => frame[i] !== Math.fround(v)))
          throw Error('Detached wake rolled with the suspension')
      }
      Object.assign(driver, { slip, lean })
      // Repaint a single frozen pose. Neither the barrier nor the jets
      // may reuse a tint from a previous car or the underglow selector.
      for (const paint of paints.keys()) {
        car.setPaint({ ...job, paint })
        game.render(0)
        const expected = car.boostTint.toArray().map(Math.fround)
        for (const geometry of [shell, exhaust.mesh.geometry]) {
          const tint = geometry.getAttribute('aTint')
          if (expected.some((v, i) => v !== tint.getComponent(0, i))) throw Error('Stale boost tint ' + paint)
        }
      }
      car.setPaint(job)
      if (boost.front !== front || shell.getAttribute('aPulse').getY(0) !== flow)
        throw Error('Nitro sweep advanced on a frozen frame')
      settings.minimalMotion = true
      game.render(0)
      if (shell.instanceCount || renderer.output.streaks.visible || !exhaust.mesh.visible)
        throw Error('Incorrect reduced-motion nitro')
      settings.minimalMotion = false
      renderer.resetCamera()
      game.render(0)
      if (boost.ignition || !shell.instanceCount || renderer.output.renderer.getContext().getError())
        throw Error('Invalid steady thrust after a camera reset')
    })
    await draw('nitro')
    await run(5.55)
    await draw('wipers', 3)
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.waitForFunction(() => game.state.landscape)
    assert.deepEqual(
      await page.evaluate(() => {
        const cfg = game.profile.settings
        return [
          [true, false],
          [true, true],
          [false, false],
        ].map(([rain, minimalMotion]) => {
          Object.assign(cfg, { rain, minimalMotion })
          game.render(1 / 60)
          const lens = game.renderer.world.lens
          return [lens.wipers.x > 0, lens.drops > 0, game.renderer.effects.rain.visible]
        })
      }),
      [
        [true, true, true],
        [false, true, false],
        [false, false, false],
      ]
    )
    await page.evaluate(() => (game.profile.settings.rain = true))
  }
  await run(14.1)
  await draw('drift')
  await run(14.52)
  await draw('exit', 3)
  await finish('race')
  const afterFinish = await checkFinishDrive()
  await page.evaluate(() => {
    game.openReplay(60.28)
    game.showMoments(true)
  })
  await draw('moments')
  await page.evaluate(() => game.showMoments(false))
  await draw('replay')
  await page.evaluate(() => game.back())
  assert.equal((await checkFinishDrive()).start, afterFinish.end, 'returning from replay resumes the same drive')
  await start('elimination')
  await run(26)
  // Deliberately stack long labels for rare simultaneous notifications.
  await page.evaluate(() => {
    const r = game.race.value
    r.onEvent('pad', 8)
    r.onEvent('pass', 2)
    r.onEvent('bank', 98765)
    r.turn = { s: r.player.s + 115, distance: 115, grade: 3, k: -0.66 }
  })
  await draw('warning')
  await draw('warning-seat', 3)
  await page.evaluate(() => (game.race.value.wrongWay = true))
  await draw('wrong')
  await run(108)
  await draw('pair', 3)
  await finish('elimination')
  const finalFrame = await page.evaluate(() => {
    for (let i = 0; i < 40; i++) game.render(1 / 39)
    return {
      elapsed: game.race.value.elapsed,
      visible: game.renderer.cars.map(car => car.visibility),
      particles: game.renderer.effects.particles.count,
    }
  })
  assert.deepEqual(finalFrame, { elapsed: 110, visible: [1, 0, 0, 0, 0, 0], particles: 0 })
  await page.evaluate(() => (game.profile.car = 1))
  await start('duel', 1)
  await run(3.9)
  await draw('duel', 3)
  await finish('duel')
  await page.evaluate(() => (game.profile.car = 2))
  await start('drift', 2)
  await run(12.3)
  await draw('tunnel', 3)
  await start('race', 3)
  await run(6)
  await draw('sky', 3)
  await page.evaluate(() => (game.profile.car = 0))
  await start('time')
  await finish('first')
  await start('time', 0, 'novice')
  await finish('second')
  await page.evaluate(() => {
    game.leave()
    game.go('records')
  })
  await draw('records')
  await page.locator('.score-tabs button').nth(1).click()
  await draw('versus')
  await page.locator('.score-tabs button').last().click()
  const archive = page.locator('.archive-table')
  assert.equal(await archive.locator(':scope > div').count(), 44)
  await draw('archive')
  await page.keyboard.press('ArrowDown')
  assert.equal(
    await archive.evaluate(el => el === document.activeElement),
    true,
    'can reach old records by keyboard'
  )
  await page.keyboard.press('ArrowDown')
  assert.ok(await archive.evaluate(el => el.scrollTop > 0), 'can scroll inside old records')
  for (let i = 0; i < 30; i++) await page.keyboard.press('ArrowDown')
  assert.ok(await archive.evaluate(el => el.scrollTop + el.clientHeight >= el.scrollHeight - 1), 'last record')
  await page.evaluate(() => {
    game.back()
    game.go('guide')
  })
  await draw('guide')
  const guide = page.locator('.guide-content')
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown')
  assert.ok(await guide.evaluate(el => el.scrollTop + el.clientHeight >= el.scrollHeight - 1), 'last tip')
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp')
  assert.equal(await guide.evaluate(el => el.scrollTop), 0)
  // The app has already received a genuine click. Exercise its real Web Audio
  // graph while the video device is idle. --mute-audio silences the host only.
  await page.evaluate(async () => {
    const {
      audio,
      profile: { settings },
    } = game
    const { Race } = await import('/game/race.ts')
    const race = new Race({ mode: 'time', laps: 1, course: 0, difficulty: 1 }, 0)
    const wait = async test => {
      const until = performance.now() + 12000
      while (!test()) {
        if (performance.now() > until) throw Error('Audio transition timed out')
        await new Promise(requestAnimationFrame)
      }
    }
    const active = new Set()
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.loop && this.buffer.duration > 30) {
        active.add(this)
        this.addEventListener('ended', () => active.delete(this))
      }
      return start.apply(this, args)
    }
    const update = phase => audio.update(race, phase, 1 / 60)
    audio.unlock()
    settings.song = 1
    settings.muted = false
    await wait(() => audio.ready)
    const playing = () => audio.music.current
    const current = async id => wait(() => playing()?.id === id && active.has(playing().source))
    try {
      for (const song of [1, 2, 0]) {
        settings.song = song
        race.sectors.length = 0
        update('countdown')
        await current(song)
        const original = playing()
        if (original.source.buffer.duration < 90) throw Error('Missing full arrangement')
        race.sectors.push(15, 32)
        update('race')
        await current(song + 3)
        const finale = playing()
        const beats = ((finale.start - original.start) * [126, 147, 114][song]) / 60
        if (Math.abs(beats - Math.round(beats)) > 1e-5 || finale.source.buffer.duration > 52)
          throw Error('Off-beat change')
        update('paused')
        settings.muted = true
        await wait(() => audio.mixer.master.gain.value < 0.001)
        settings.muted = false
        update('race')
        await wait(() => active.size === 1 && audio.context.currentTime > finale.start + 0.34)
        if (playing() !== finale || !active.has(finale.source)) throw Error('Pause or mute restarted the finale')
        // Observe Web Audio's actual envelope during the finale, including
        // recovery. Cue scheduling alone does not prove that music ducked.
        const score = audio.music.duck.gain
        for (const [name, strength] of [
          ['turn', -3],
          ['impact', 0.8],
        ]) {
          await wait(() => score.value > 0.96)
          audio.event(name, strength)
          await wait(() => score.value < 0.75)
          await wait(() => score.value > 0.96)
        }
        update('result')
        await current(song)
      }
      update('race')
      await current(3)
      for (const song of [1, 0, 2, 1]) {
        settings.song = song
        await new Promise(requestAnimationFrame)
      }
      await current(4)
      update('countdown')
      await current(1)
      await wait(() => active.size === 1 && audio.context.currentTime > playing().start + 0.34)
      if (!active.has(playing().source)) throw Error('Radio failed to retire the old loop')
    } finally {
      AudioBufferSourceNode.prototype.start = start
    }
  })
  console.log('Checked 3 beat-synced finales, cue ducking, pause, mute, rapid radio changes and restart')
  if (compact) {
    // The R7 ran above. Each remaining car has its own principal point
    // or display mount, including the separate route screen on the H1.
    for (const [model, { code }] of engines.entries()) {
      if (model === 0) continue
      await page.evaluate(model => (game.profile.car = model), model)
      await start('time')
      await run(2.8)
      await checkCompactRoute(code)
    }
  }
  await page.evaluate(() => game.dispose())
  if (faults.length) throw Error([...new Set(faults)].join('\n'))
} finally {
  await browser?.close()
  await server.close()
}
