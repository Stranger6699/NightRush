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
const stills = english ? ['replay-wall'] : ['replay-wall', 'broken', 'replay-ceiling', 'clean']
const output = '.qa/dream' + (english ? '/en' : '')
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
      const { testDriver } = await import(driverPath)
      const { dreamMetres, dreamGaps } = await import('/game/dream.ts')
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
        g.controls.read = () => {
          const local = dreamMetres(r)
          const gap = r.lap === 3 && dreamGaps.find(a => local >= a.warning && local < a.end + 30)
          let lane = local > 370 && local < 775 && r.lap < 3 ? -4.9 : 0
          if (gap) {
            const fail = falls && r.dream.rescues < gap.id
            lane = fail ? (gap.id === 1 ? -6 : 0) : gap.id === 2 && !right ? -5.5 : 6
          }
          return testDriver(r, false, true, lane)
        }
        try {
          const next = () => {
            if (g.state.screen !== 'playing' || r.elapsed > 180) throw Error('Drive stalled at ' + r.player.s)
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
  const levels = await page.evaluate(async () => {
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
  const [full, glass, partial, resolveNote, silence] = levels
  assert.ok(full[0] > 0.01 && full[2] > 0.01 && full[2] === full[3])
  assert.ok(glass[0] === glass[1] && glass[2] > glass[3] * 2)
  assert.ok(partial[2] < full[2] * 0.15 && resolveNote[0] > 0.01)
  assert.ok(silence.every(v => v === 0))
  console.log('PASS radio, third-note L/R amplitude ratio', (glass[2] / glass[3]).toFixed(2))
  const state = () => page.evaluate(() => window.progress())
  const original = await state()
  const click = (zh, en) => page.getByRole('button', { name: english ? en : zh, exact: true }).click()
  const drive = opts => page.evaluate(opts => window.drive(opts), opts)
  const snapshot = async (name, camera = 0, width = 1280, height = 720, reduced = false, quality = 'high') => {
    await page.setViewportSize({ width, height })
    const fault = await page.evaluate(
      async ({ camera, width, height, reduced, quality }) => {
        const g = window.game
        Object.assign(g.profile.settings, { camera, quality, minimalMotion: reduced })
        g.state.device = width < 1000 ? 'touch' : 'keys'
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
        const boxes = [
          ...document.querySelectorAll(
            '.dream-gap,.dream-turn,.dream-rescue,.dream-lap,.turn,.drive-controls button,.hud-tr button,.dream-highlights button,.dream-actions button'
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
      { camera, width, height, reduced, quality }
    )
    if (fault) faults.push(name + ' ' + fault)
    if (shots) await page.screenshot({ path: output + '/' + name + '.png', animations: 'disabled' })
    if (docs && stills.includes(name))
      await page.screenshot({
        path: 'docs/screens/dream-' + name + (english ? '-en' : '') + '.jpg',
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
  await click('开始竞速', 'Race')
  await click('梦境赛车', 'Dream Race')
  await snapshot('setup')
  assert.equal(await page.locator('.dream-cars button').count(), 3)
  await page.locator('.dream-cars button').first().click()
  await click('开始比赛', 'Start Race')
  await page.locator('.hud.dream').waitFor()
  assert.equal(await page.evaluate(() => game.race.value.all.length), 1)
  await step(1, 664, 'reality')
  if (shots) for (const s of [232, 407, 480, 540, 600, 636]) await step(2, s)
  const wallTime = await step(2, 664, 'wall')
  if (shots) for (const s of [710, 830, 1110, 1350, 1520, 1740, 1930, 2020, 2110, 2290, 2700]) await step(2, s)
  await step(3, 321, 'keep-right')
  assert.match(await page.locator('.dream-gap').innerText(), /靠右|Keep right/)
  if (shots) for (const s of [420, 552, 615, 650]) await step(3, s)
  assert.equal((await drive({ rescue: 1 })).remaining, 0.6)
  await drive({ ticks: 32 })
  await snapshot('fall')
  assert.equal((await drive({ ticks: 40 })).remaining, 0)
  assert.match(await page.locator('.dream-gap').innerText(), /靠右|Keep right/)
  await step(3, 659, 'gap-1')
  const position = () =>
    page.evaluate(() => {
      const r = game.race.value
      return [r.lap, r.elapsed, r.player.s, r.player.offset, r.dream.rescues, r.events.length]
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
  await step(3, 687, 'broken')
  for (let camera = 0; camera < 4; camera++) await snapshot('cam-' + camera, camera, 844, 390, false, 'low')
  if (shots) for (const s of [1210, 1390, 1470, 1530, 1620, 1690, 1745, 1790]) await step(3, s)
  const ceilingTime = await step(3, 1820, 'inverted')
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
  const point = async (name, id) => {
    const b = await page.locator('.touch-controls [data-control="' + name + '"]').boundingBox()
    assert.ok(b && b.width >= 44 && b.height >= 44)
    return { x: b.x + b.width / 2, y: b.y + b.height / 2, id }
  }
  for (const [w, h] of [
    [844, 390],
    [390, 844],
  ]) {
    await snapshot('inverted-' + w, 3, w, h)
    const rear = await point('rear', 1),
      left = await point('left', 2),
      right = await point('right', 2)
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
  await step(3, 1981, 'either-side')
  assert.match(await page.locator('.dream-gap').innerText(), /走两侧|Use either side/)
  if (shots) for (const s of [2070, 2160, 2260, 2304]) await step(3, s)
  await drive({ rescue: 2 })
  await drive({ ticks: 72 })
  await step(3, 2332, 'gap-2', 1)
  if (shots) for (const s of [2420, 2560, 2640, 2718]) await step(3, s)
  await step(3, 2735, 'awakening')
  await drive({})
  await page.locator('.dream-results').waitFor()
  await snapshot('result')
  await snapshot('result-tall', 0, 390, 844, true, 'low')
  await snapshot('result-wide', 0, 844, 390)
  const end = () =>
    page.evaluate(() => {
      const r = game.race.value
      return { result: r.result, sectors: r.sectors, events: r.events, granted: game.rewards.value }
    })
  const finished = await end()
  assert.equal(finished.granted, null)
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
    await snapshot('highlight-' + i)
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
      game.seekReplay(game.tape.end)
      if (!game.tape.view.dream.awake) throw Error('Incorrect replay finish')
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
      game.race.value.dream.resets,
      game.race.value.elapsed,
    ]),
    [0, 0, 0]
  )
  await drive({ falls: false, right: true })
  await page.locator('.dream-poster.upright').waitFor()
  const clean = await end()
  assert.deepEqual(clean.result.dream, { rescues: 0, resets: 0, routes: ['right', 'right'] })
  await snapshot('clean')
  await click('再跑一次', 'Retry')
  await page.locator('.hud.dream').waitFor()
  await snapshot('steady', 0, 844, 390, true, 'low')
  await drive({ lap: 3, metres: 660 })
  await snapshot('steady-wall', 0, 844, 390, true, 'low')
  await drive({ rescue: 1 })
  await drive({ ticks: 38 })
  await snapshot('steady-fall', 0, 844, 390, true, 'low')
  await drive({ lap: 3, metres: 1789 })
  await snapshot('steady-ceiling', 0, 844, 390, true, 'low')
  await drive({})
  assert.deepEqual(await end(), finished)
  await click('选择赛事', 'Race Setup')
  await click('街头竞速', 'Circuit')
  assert.deepEqual(await page.evaluate(() => [game.profile.event.course, game.profile.event.laps]), [2, 1])
  assert.deepEqual(await state(), original)
  assert.deepEqual(faults, [])
  console.log('PASS Dream Race', english ? 'English' : '中文', finished.result.lapTimes, clean.result.total)
  await page.evaluate(() => game.dispose())
} finally {
  await browser?.close()
  await server.close()
}
