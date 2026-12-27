// Exercise the actual Vue screens, 120 Hz simulation, renderer and replay.
// Only this private dev page replaces requestAnimationFrame with a test clock.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const shots = process.argv.includes('--shots')
const english = process.argv.includes('--en')
const docs = process.argv.includes('--docs')
const course = Number(process.argv.find(arg => arg.startsWith('--course='))?.split('=')[1] ?? 0)
if (!Number.isInteger(course) || course < 0 || course > 3) throw Error('Use --course=0, 1, 2 or 3')
const model = Number(process.argv.find(arg => arg.startsWith('--car='))?.split('=')[1] ?? 0)
if (!Number.isInteger(model) || model < 0) throw Error('Use a zero-based car index')
const stills = english
  ? ['pursuit', 'replay-wall']
  : ['pursuit', 'replay-wall', 'broken', 'replay-ceiling', 'clean']
const output = '.qa/dream' + (course ? '/track-' + course : '') + (english ? '/en' : '')
const server = await createServer({
  server: { host: '127.0.0.1', port: 0, open: false, hmr: false, watch: null },
  plugins: [
    {
      name: 'dream-test',
      transformIndexHtml: { order: 'pre', handler: html => html.replace(/<script.*script>/, '') },
    },
  ],
})
const faults = []
let browser
try {
  await server.listen()
  if (shots) await mkdir(output, { recursive: true })
  if (docs) await mkdir('docs/screens', { recursive: true })
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    args: ['--enable-gpu', '--mute-audio'],
  })
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    hasTouch: true,
    locale: english ? 'en-US' : 'zh-CN',
  })
  page.on('pageerror', error => faults.push(error.message))
  page.on('console', event => {
    if (event.type() === 'error') faults.push(event.text())
  })
  page.setDefaultTimeout(20000)
  await page.goto(server.resolvedUrls.local[0])
  await page.evaluate(
    async driverPath => {
      const { Session } = await import('/session.ts')
      const { dreamDriver } = await import(driverPath)
      const { dreamMetres } = await import('/game/dream.ts')
      const { newSeason } = await import('/game/championship.ts')
      const { defaultProfile, profileKey, ghostKey } = await import('/game/profile.ts')
      const profile = defaultProfile()
      profile.event = { mode: 'race', course: 2, laps: 1, difficulty: 2 }
      profile.xp = 8305
      profile.cup = newSeason(1, 1)
      profile.records['0-time'] = { time: 44, value: 44, car: 2, medal: 2, date: 1234 }
      profile.stats.starts = 5
      profile.garage[2].paint = 8
      profile.settings.quality = 'high'
      localStorage.setItem(profileKey, JSON.stringify(profile))
      localStorage.setItem(ghostKey(0), 'unchanged')
      const mount = Session.prototype.mount
      Session.prototype.mount = async function (...args) {
        await mount.apply(this, args)
        cancelAnimationFrame(this.raf)
        window.game = this
      }
      await import('/main.ts')
      window.progress = () => {
        const { xp, cup, records, archive, garage, stats, championships, bestPoints } = JSON.parse(
          localStorage.getItem(profileKey)
        )
        return {
          xp,
          cup,
          records,
          archive,
          garage,
          stats,
          championships,
          bestPoints,
          ghost: localStorage.getItem(ghostKey(0)),
        }
      }
      window.drive = ({ lap = 3, metres = Infinity, falls = true, right = false, rescue = 0, ticks = 0 }) => {
        const g = window.game,
          r = g.race.value
        const read = g.controls.read
        const driver = dreamDriver({ falls, left: !right, sign: true })
        g.controls.read = () => driver(r)
        try {
          const next = () => {
            if (g.state.screen !== 'playing' || r.elapsed > r.length / 40)
              throw Error('Drive stalled at ' + r.player.s)
            g.simulate(g.clock.cursor + 1000 / 120)
          }
          if (ticks) for (let i = 0; i < ticks; i++) next()
          else
            while (
              !r.result &&
              (rescue ? r.dream.rescues < rescue : r.lap < lap || (r.lap === lap && dreamMetres(r) < metres))
            )
              next()
          return {
            lap: r.lap,
            s: dreamMetres(r),
            elapsed: r.elapsed,
            rescues: r.dream.rescues,
            remaining: r.dream.rescueRemaining,
          }
        } finally {
          g.controls.read = read
        }
      }
    },
    '/@fs/' + resolve('tests/driver.ts').replaceAll('\\', '/')
  )
  await page.waitForFunction(() => window.game)
  // Render the production audio graph without requesting a real output
  // device. Compare energy in the first and third note windows, including
  // the nearly silent tail where lap three leaves the phrase unfinished.
  const radioLevels = await page.evaluate(async () => {
    const { Mixer } = await import('/audio/graph.ts')
    const { Cues } = await import('/audio/cues.ts')
    const buffers = []
    const rate = 48000
    for (const stage of [1, 2, 3, 4, 0]) {
      const ctx = new OfflineAudioContext(2, rate, rate)
      const mixer = new Mixer(ctx)
      mixer.levels(100, 0, 100, !!stage, 'race')
      new Cues(mixer).event('dreamRadio', stage || 1)
      const sound = await ctx.startRendering()
      const rms = (channel, t) => {
        const clip = sound.getChannelData(channel).subarray(Math.round(t * rate), Math.round((t + 0.09) * rate))
        return Math.sqrt(clip.reduce((total, x) => total + x * x, 0) / clip.length)
      }
      buffers.push([rms(0, 0.04), rms(1, 0.04), rms(0, 0.4), rms(1, 0.4)])
      mixer.disconnect()
    }
    return buffers
  })
  const [full, glass, partial, resolveNote, silence] = radioLevels
  assert.ok(full[0] > 0.01 && full[2] > 0.01 && full[2] === full[3])
  assert.ok(glass[0] === glass[1] && glass[2] > glass[3] * 2)
  assert.ok(partial[2] < full[2] * 0.15 && resolveNote[0] > 0.01)
  assert.ok(silence.every(v => v === 0))
  console.log('PASS radio, third-note L/R amplitude ratio', (glass[2] / glass[3]).toFixed(2))
  const state = () => page.evaluate(() => window.progress())
  const original = await state()
  const click = (zh, en) => page.getByRole('button', { name: english ? en : zh, exact: true }).click()
  const drive = opts => page.evaluate(opts => window.drive(opts), opts)
  const snapshot = async (
    name,
    camera = 0,
    width = 1280,
    height = 720,
    reduced = false,
    quality = 'high',
    device = width < 1000 ? 'touch' : 'keys'
  ) => {
    await page.setViewportSize({ width, height })
    const fault = await page.evaluate(
      async ({ camera, width, height, reduced, quality, device }) => {
        const g = window.game
        Object.assign(g.profile.settings, { camera, quality, minimalMotion: reduced })
        g.state.device = device
        g.pulse.value++
        await new Promise(requestAnimationFrame)
        await document.fonts.ready
        g.renderer.resetCamera()
        g.render(0)
        // CSS transitions for entering screens and repositioning the callouts
        // are independent of the fixed simulation clock.
        await new Promise(requestAnimationFrame)
        for (const anim of document.getAnimations())
          if (Number.isFinite(anim.effect.getComputedTiming().endTime)) anim.finish()
        await new Promise(requestAnimationFrame)
        for (const name of document.querySelectorAll('.hud.dream .rankings > div:not(.self) span')) {
          if (name.clientWidth && name.scrollWidth > name.clientWidth + 1)
            return 'Clipped driver: ' + name.textContent
        }
        const boxes = [
          ...document.querySelectorAll(
            '.dream-event .track-button,.dream-event .event-car,.dream-event .start-race,.dream-event .option-buttons button,.dream-gap,.dream-turn,.dream-rescue,.dream-lap,.hud.dream .counters,.hud.dream .rankings,.turn,.drive-controls button,.hud-tr button,.dream-position,.dream-standings li,.dream-highlights button,.dream-actions button'
          ),
        ]
          .map(el => ({ id: el.className || el.textContent, r: el.getBoundingClientRect() }))
          .filter(({ r }) => r.width && r.height)
        for (const [i, { r: a, id }] of boxes.entries()) {
          if (a.x < -0.5 || a.y < -0.5 || a.right > width + 0.5 || a.bottom > height + 0.5)
            return 'Outside screen: ' + id + JSON.stringify(a)
          for (const { r: b, id: other } of boxes.slice(i + 1)) {
            const w = Math.min(a.right, b.right) - Math.max(a.left, b.left)
            const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
            if (w > 2 && h > 2) return id + ' overlaps ' + other + ' by ' + w + ' x ' + h
          }
        }
        if (
          document.documentElement.lang === 'en' &&
          /\p{Script=Han}/u.test(document.querySelector('.page,.hud')?.innerText || '')
        )
          return 'Chinese in English UI'
      },
      { camera, width, height, reduced, quality, device }
    )
    if (fault) faults.push(name + ' ' + fault)
    if (shots) await page.screenshot({ path: output + '/' + name + '.png', animations: 'disabled' })
    if (docs && stills.includes(name))
      await page.screenshot({
        path: 'docs/screens/dream-' + (course ? course + '-' : '') + name + (english ? '-en' : '') + '.jpg',
        type: 'jpeg',
        quality: 90,
        animations: 'disabled',
      })
  }
  const step = async (lap, metres, name, camera = 0) => {
    const frame = await drive({ lap, metres })
    if (shots || name) await snapshot(name || 'lap' + lap + '-' + metres, camera)
    return frame.elapsed
  }
  // Check where the underside actually points in the live view. The HUD can
  // report the correct angle even when the camera keeps the car upright.
  const checkRoll = async degrees => {
    const actual = await page.evaluate(() => {
      const m = game.renderer.camera.matrixWorldInverse.elements
      return (Math.atan2(-m[4], m[5]) * 180) / Math.PI
    })
    assert.ok(Math.abs(((actual - degrees + 540) % 360) - 180) < 7, `Driving roll ${actual}°, expected ${degrees}°`)
  }
  assert.ok(model < (await page.locator('.car-dots i').count()), 'Unknown garage slot')
  for (let i = 0; i < model; i++) await click('下一辆赛车', 'Next car')
  const selectedCar = async selector => (await page.locator(selector).innerText()).replace(/\s/g, '')
  const homeCar = await selectedCar('.quick-details')
  assert.equal(await page.evaluate(() => game.profile.car), model)
  await click('开始竞速', 'Race')
  assert.equal(await selectedCar('.event-car'), homeCar)
  const pictures = () =>
    page.evaluate(() => ({
      background: document.querySelector('.event-img').style.backgroundImage,
      thumbnails: Array.from(document.querySelectorAll('.track-button img'), img => img.getAttribute('src')),
    }))
  const circuit = await pictures()
  await click('梦境赛车', 'Dream Race')
  assert.equal(circuit.thumbnails.length, 5)
  assert.deepEqual(await pictures(), { ...circuit, thumbnails: circuit.thumbnails.slice(0, 4) })
  assert.equal(await selectedCar('.event-car'), homeCar)
  assert.equal(await page.locator('.dream-cars, .dream-stages button').count(), 0)
  assert.equal(await page.locator('.dream-stages > div').count(), 3)
  assert.equal(await page.locator('.dream-event .race-options button').count(), 3)
  const maps = page.locator('.track-button')
  assert.equal(await maps.count(), 4)
  assert.equal(await maps.nth(2).getAttribute('aria-pressed'), 'true')
  await maps.nth(course).click()
  assert.equal(await maps.nth(course).getAttribute('aria-pressed'), 'true')
  const background = await page.locator('.dream-event .event-img').evaluate(el => el.style.backgroundImage)
  assert.ok(background.includes(`/covers/track-${course}.webp`))
  assert.ok(background.includes(circuit.thumbnails[course]))
  await maps.evaluateAll(buttons => Promise.all(buttons.map(button => button.querySelector('img').decode())))
  const levels = page.locator('.dream-event .option-buttons button')
  assert.equal(await levels.count(), 3)
  assert.equal(await levels.nth(2).getAttribute('aria-pressed'), 'true')
  await levels.first().click()
  assert.equal(await levels.first().getAttribute('aria-pressed'), 'true')
  await levels.nth(1).focus()
  await page.keyboard.press('Enter')
  assert.equal(await levels.nth(1).getAttribute('aria-pressed'), 'true')
  assert.match(await page.locator('.event-stats').innerText(), /六车同场.*固定 3 圈|6 cars.*3 laps \(fixed\)/)
  await snapshot('setup-tall', 0, 390, 844)
  await snapshot('setup-wide', 0, 844, 390)
  await snapshot('setup')
  assert.equal(await selectedCar('.event-car'), homeCar)
  await click('开始比赛', 'Start Race')
  await page.locator('.hud.dream').waitFor()
  const { setup, grid, layout, length } = await page.evaluate(() => {
    const race = game.race.value
    return { setup: race.setup, grid: race.all.map(v => v.s), layout: race.dream.layout, length: race.track.length }
  })
  assert.equal(grid.length, 6)
  assert.equal(setup.difficulty, 1)
  assert.equal(setup.course, course)
  assert.equal(setup.laps, 3)
  assert.equal(await page.evaluate(() => game.race.value.player.model), model)
  await snapshot('grid')
  assert.equal(await page.locator('.hud .counters b').first().innerText(), '6')
  assert.equal(await page.locator('.hud .rankings .self i').innerText(), '06')
  assert.equal(await page.evaluate(() => game.renderer.cars.filter(c => c.root.visible).length), 6)
  assert.equal(await page.locator('.hud .track-map circle').count(), 5)
  await step(1, 52, 'pursuit')
  await snapshot('pursuit-pad', 0, 800, 360, false, 'low', 'pad')
  const racing = await page.evaluate(() => game.race.value.all.map(v => v.s))
  assert.ok(racing.every((s, i) => s > grid[i]))
  const {
    wall,
    ceiling,
    descent,
    home,
    gaps: [first, second],
  } = layout
  const inverted = course ? (ceiling.end + descent.start) / 2 : 1820
  await step(1, first.start - 11, 'reality')
  await checkRoll(0)
  if (shots)
    for (const s of [
      wall.start - 218,
      wall.start - 43,
      wall.start + 30,
      wall.end - 110,
      wall.end - 50,
      wall.end - 14,
    ])
      await step(2, s)
  const wallTime = await step(2, first.start - 11, 'wall')
  await checkRoll(90)
  await page.keyboard.down('q')
  await snapshot('wall-rear')
  await checkRoll(-90)
  await page.keyboard.up('q')
  if (shots)
    for (const s of [
      first.start + 35,
      first.end + 90,
      ceiling.start - 220,
      ceiling.start,
      ceiling.end - 120,
      ceiling.end + 100,
      descent.start - 20,
      descent.start + 70,
      descent.end - 50,
      second.start - 30,
      home.end - 20,
    ])
      await step(2, s)
  await step(3, first.warning + 1, 'keep-right')
  assert.match(await page.locator('.dream-gap').innerText(), /靠右|Keep right/)
  if (shots) for (const s of [first.warning + 100, wall.end - 98, wall.end - 35, wall.end]) await step(3, s)
  assert.equal((await drive({ rescue: 1 })).remaining, 0.6)
  const field = () => page.evaluate(() => game.race.value.rivals.map(v => v.s))
  const beforeFall = await field()
  await drive({ ticks: 32 })
  await snapshot('fall')
  assert.equal((await drive({ ticks: 40 })).remaining, 0)
  assert.ok((await field()).every((s, i) => s > beforeFall[i]))
  // The test drives physics without requestAnimationFrame. Present the
  // recovered pose before reading the HUD that belongs to that frame.
  await snapshot('recovered')
  assert.match(await page.locator('.dream-gap').innerText(), /靠右|Keep right/)
  await step(3, first.start - 16, 'gap-1')
  await snapshot('gap-pad', 0, 800, 360, false, 'low', 'pad')
  const position = () =>
    page.evaluate(() => {
      const r = game.race.value
      return [
        r.lap,
        r.elapsed,
        r.position,
        r.all.map(v => [v.s, v.offset, v.nitro]),
        r.dream.rescues,
        r.events.length,
      ]
    })
  const stopped = await position()
  await page.keyboard.press('v')
  await snapshot('photo')
  await page.keyboard.press('Escape')
  await page.locator('.pause-menu').waitFor()
  await page.evaluate(() => {
    game.profile.settings.minimalMotion = true
    game.profile.settings.quality = 'low'
  })
  await page.keyboard.press('Escape')
  await snapshot('portrait', 0, 390, 844, true, 'low')
  assert.deepEqual(await position(), stopped)
  await step(3, first.start + 12, 'broken')
  for (let camera = 0; camera < 4; camera++) {
    await snapshot('cam-' + camera, camera, 844, 390, false, 'low')
    await checkRoll(90)
  }
  if (shots)
    for (const s of [
      ceiling.start - 160,
      ceiling.start + 20,
      ceiling.start + 100,
      ceiling.end - 110,
      ceiling.end - 20,
      ceiling.end + 50,
      inverted - 75,
      inverted - 30,
    ])
      await step(3, s)
  const ceilingTime = await step(3, inverted, 'inverted')
  await checkRoll(180)
  // Hold rear view through a direction change in each input path. The
  // camera can turn, including the cockpit mirrors, the steering cannot.
  const beforeControls = await position()
  const check = async (direction, device, rear = true) => {
    const sample = await page.evaluate(() => {
      const g = window.game
      return [Math.sign(g.controls.read(g.profile.settings).steer), g.state.device, g.controls.rear]
    })
    assert.deepEqual(sample, [direction, device, rear])
  }
  await page.keyboard.down('q')
  await page.keyboard.down('a')
  await check(-1, 'keys')
  await snapshot('inverted-rear', 3)
  await checkRoll(180)
  await page.keyboard.up('a')
  await page.keyboard.down('d')
  await check(1, 'keys')
  await page.keyboard.up('q')
  await page.keyboard.up('d')
  await check(0, 'keys', false)
  await page.evaluate(() => {
    const pad = { connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0 })) }
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] })
    game.controls.poll(performance.now(), true)
  })
  for (const direction of [-1, 1, 0]) {
    await page.evaluate(direction => {
      const pad = navigator.getGamepads()[0]
      pad.axes[0] = direction * 0.85
      pad.buttons[5].value = Math.abs(direction)
      game.controls.poll(performance.now(), true)
    }, direction)
    await check(direction, 'pad', !!direction)
  }
  await page.evaluate(() => {
    delete navigator.getGamepads
    game.controls.poll(performance.now(), true)
  })
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  const point = async (name, id, x = 0.5) => {
    const b = await page.locator('.touch-controls [data-control="' + name + '"]').boundingBox()
    assert.ok(b && b.width >= 44 && b.height >= 44)
    return { x: b.x + b.width * x, y: b.y + b.height / 2, id }
  }
  for (const [w, h] of [
    [844, 390],
    [390, 844],
  ]) {
    await snapshot('inverted-' + w, 3, w, h)
    const rear = await point('rear', 1),
      left = await point('steer', 2, 0.2),
      right = await point('steer', 2, 0.8)
    await touch('touchStart', rear)
    await touch('touchStart', rear, left)
    await check(-1, 'touch')
    await touch('touchMove', rear, right)
    await check(1, 'touch')
    await touch('touchEnd')
    await check(0, 'touch', false)
  }
  await cdp.detach()
  assert.deepEqual(await position(), beforeControls)
  await step(3, second.warning + 1, 'either-side')
  assert.match(await page.locator('.dream-gap').innerText(), /走两侧|Use either side/)
  if (shots)
    for (const s of [second.warning + 90, second.warning + 180, second.start - 60, second.start - 16])
      await step(3, s)
  await drive({ rescue: 2 })
  await drive({ ticks: 72 })
  await step(3, second.start + 12, 'gap-2', 1)
  if (shots) for (const s of [second.end + 30, home.start + 50, home.end - 80, home.end - 2]) await step(3, s)
  await step(3, (home.end + length) / 2, 'awakening')
  await checkRoll(0)
  await drive({})
  await page.locator('.dream-results').waitFor()
  await snapshot('result')
  await snapshot('result-tall', 0, 390, 844, true, 'low')
  await snapshot('result-wide', 0, 844, 390)
  const end = () =>
    page.evaluate(() => {
      const r = game.race.value
      return {
        result: r.result,
        order: r.order.map(v => v.id),
        sectors: r.sectors,
        events: r.events,
        granted: game.rewards.value,
      }
    })
  const finished = await end()
  assert.equal(finished.granted, null)
  assert.equal(finished.result.model, model)
  assert.equal(finished.result.setup.laps, 3)
  assert.equal(finished.result.setup.course, course)
  assert.equal(finished.result.position, finished.order.indexOf(0) + 1)
  assert.equal(finished.result.value, finished.result.position)
  assert.equal(finished.result.medal, 0)
  assert.equal(await page.locator('.dream-standings li').count(), 6)
  assert.equal(Number(await page.locator('.dream-standings li.self b').innerText()), finished.result.position)
  assert.equal(
    (await page.locator('.dream-position').innerText()).replace(/\s/g, ''),
    finished.result.position + '/6'
  )
  assert.equal(finished.events.filter(e => e.type === 'pass').length, finished.result.overtakes)
  assert.equal(finished.sectors.length, 9)
  assert.equal(finished.result.lapTimes.length, 3)
  assert.deepEqual(finished.result.dream, { rescues: 2, resets: 2, routes: ['right', 'left'] })
  assert.deepEqual(
    finished.events.filter(e => e.type === 'dreamRadio').map(e => e.value),
    [1, 2, 3, 4]
  )
  for (let i = 0; i < 3; i++) {
    await page.locator('.dream-highlights button').nth(i).click()
    await page.waitForFunction(() => game.state.screen === 'replay')
    assert.deepEqual(await page.evaluate(() => [game.tape.view.player.model, game.tape.view.laps]), [model, 3])
    await snapshot('highlight-' + i)
    const replayRank = await page.evaluate(() => game.tape.view.position)
    assert.equal(
      await page.locator('.replay-position').innerText(),
      english ? 'P' + replayRank : '第 ' + replayRank + ' 名'
    )
    if (i === 0)
      for (const [name, time] of [
        ['wall', wallTime],
        ['ceiling', ceilingTime],
      ]) {
        await page.evaluate(t => game.seekReplay(t), time)
        await snapshot('replay-' + name)
        await snapshot('replay-wide-' + name, 0, 844, 390)
        await snapshot('replay-reduced-' + name, 0, 960, 540, true, 'low')
      }
    await page.evaluate(() => {
      const r = game.race.value
      for (const e of r.events.toReversed()) game.seekReplay(e.time)
      game.seekReplay(0)
      const view = game.tape.view
      if (view.all.length !== 6 || view.position !== 6) throw Error('Incorrect replay grid')
      game.seekReplay(game.tape.end)
      if (!view.dream.awake || view.position !== r.result.position) throw Error('Incorrect replay finish')
      if (view.order.some((v, i) => v.id !== r.order[i].id)) throw Error('Incorrect replay order')
    })
    await page.keyboard.press('Escape')
    assert.deepEqual(await end(), finished)
  }
  assert.deepEqual(await state(), original)
  await click('再跑一次', 'Retry')
  await page.locator('.hud.dream').waitFor()
  assert.deepEqual(
    await page.evaluate(() => [
      game.race.value.player.model,
      game.race.value.laps,
      game.race.value.track.index,
      game.race.value.dream.resets,
      game.race.value.elapsed,
      game.race.value.setup.difficulty,
      game.race.value.position,
      game.race.value.all.map(v => v.s),
    ]),
    [model, 3, course, 0, 0, 1, 6, grid]
  )
  await drive({ falls: false, right: true })
  await page.locator('.dream-poster.upright').waitFor()
  const clean = await end()
  assert.deepEqual(clean.result.dream, { rescues: 0, resets: 0, routes: ['right', 'right'] })
  await snapshot('clean')
  await click('再跑一次', 'Retry')
  await page.locator('.hud.dream').waitFor()
  await snapshot('steady', 0, 844, 390, true, 'low')
  await drive({ lap: 3, metres: first.start - 15 })
  await snapshot('steady-wall', 0, 844, 390, true, 'low')
  await checkRoll(0)
  await drive({ rescue: 1 })
  await drive({ ticks: 38 })
  await snapshot('steady-fall', 0, 844, 390, true, 'low')
  await drive({ lap: 3, metres: inverted })
  await snapshot('steady-ceiling', 0, 844, 390, true, 'low')
  await checkRoll(0)
  await drive({})
  assert.deepEqual(await end(), finished)
  await click('选择赛事', 'Race Setup')
  assert.equal(await maps.nth(course).getAttribute('aria-pressed'), 'true')
  await click('街头竞速', 'Circuit')
  assert.equal(await selectedCar('.event-car'), homeCar)
  assert.deepEqual(
    await page.evaluate(() => [game.profile.event.course, game.profile.event.laps, game.profile.event.difficulty]),
    [2, 1, 2]
  )
  assert.deepEqual(await state(), original)
  assert.deepEqual(faults, [])
  console.log('PASS Dream Race', english ? 'English' : '中文', {
    course,
    model,
    rescues: [finished.result.total, finished.result.position],
    clean: [clean.result.total, clean.result.position],
    overtakes: clean.result.overtakes,
  })
  await page.evaluate(() => game.dispose())
} finally {
  await browser?.close()
  await server.close()
}
