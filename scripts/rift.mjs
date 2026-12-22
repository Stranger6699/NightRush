// Exercise a complete race with a deterministic driver. Only this private
// Vite page controls the clock and the initial random draw.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const args = process.argv.slice(2)
const arg = (key, fallback) => Number(args.find(s => s.startsWith('--' + key + '='))?.split('=')[1] ?? fallback)
const docs = args.includes('--docs')
const seed = arg('seed', docs ? 0 : 4)
const laps = arg('laps', docs ? 1 : 3)
const model = arg('car', docs ? 8 : 0)
assert.ok(Number.isInteger(seed) && seed >= 0 && seed <= 65535, 'Use --seed=0 to 65535')
assert.ok([1, 2, 3].includes(laps), 'Use --laps=1, 2 or 3')
assert.ok(Number.isInteger(model) && model >= 0, 'Use a zero-based car index')
const english = args.includes('--en')
const low = args.includes('--low')
const output = '.qa/rift/' + [seed, laps, english ? 'en' : 'zh', low ? 'low' : 'high'].join('-')
const server = await createServer({
  server: { host: '127.0.0.1', port: 0, open: false, hmr: false, watch: null },
  plugins: [
    {
      name: 'rift-test',
      transformIndexHtml: { order: 'pre', handler: html => html.replace(/<script.*script>/, '') },
    },
  ],
})
const errors = []
let browser
try {
  await server.listen()
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    args: ['--enable-gpu', '--mute-audio'],
  })
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    hasTouch: true,
    locale: english ? 'en-US' : 'zh-CN',
  })
  page.setDefaultTimeout(90000)
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', e => {
    if (e.type() === 'error' || /WebGL: (INVALID|CONTEXT_LOST)|THREE\.WebGLProgram:/.test(e.text()))
      errors.push(e.text())
  })
  await page.goto(server.resolvedUrls.local[0])
  await page.evaluate(
    async ({ path, low, model }) => {
      const { Session } = await import('/session.ts')
      const { defaultProfile, profileKey, ghostKey } = await import('/game/profile.ts')
      const { testDriver } = await import(path)
      const profile = defaultProfile()
      if (!profile.garage[model]) throw Error('Unknown garage slot')
      profile.car = model
      profile.event = { mode: 'race', course: 4, laps: 2, difficulty: 1, danger: true }
      profile.xp = 4800
      profile.stats.starts = 3
      profile.settings.quality = low ? 'low' : 'high'
      profile.settings.minimalMotion = low
      localStorage.setItem(profileKey, JSON.stringify(profile))
      localStorage.setItem(ghostKey(0), 'unchanged')
      window.progress = () => {
        const { xp, cup, records, archive, stats, championships, garage } = JSON.parse(
          localStorage.getItem(profileKey)
        )
        return { xp, cup, records, archive, stats, championships, garage, ghost: localStorage.getItem(ghostKey(0)) }
      }
      const mount = Session.prototype.mount
      Session.prototype.mount = async function (...args) {
        await mount.apply(this, args)
        cancelAnimationFrame(this.raf)
        window.game = this
      }
      await import('/main.ts')
      window.drive = goal => {
        const r = game.race.value,
          car = r.player
        const read = game.controls.read
        game.controls.read = () => testDriver(r)
        try {
          while (!r.result && r.distance() < goal) {
            if (game.state.screen !== 'playing' || r.elapsed > r.rift.length / 20)
              throw Error('Stalled on ' + r.track.course.name + ' at ' + car.s)
            game.simulate(game.clock.cursor + 1000 / 120)
          }
        } finally {
          game.controls.read = read
        }
        return { stage: car.riftStage, track: r.track.index, progress: car.s / r.track.length, speed: car.speed }
      }
    },
    { path: '/@fs/' + resolve('tests/driver.ts').replaceAll('\\', '/'), low, model }
  )
  await page.waitForFunction(() => window.game)
  // Render the production Web Audio graph with no physical audio output.
  const levels = await page.evaluate(async () => {
    const { Mixer } = await import('/audio/graph.ts')
    const { RiftAudio } = await import('/audio/rift.ts')
    const { Cues } = await import('/audio/cues.ts')
    const measure = async (speed, muted = false, crossed = false) => {
      const rate = 48000
      const ctx = new OfflineAudioContext(2, rate, rate)
      const mixer = new Mixer(ctx)
      mixer.levels(100, 0, muted ? 0 : 100, true, 'race')
      const edges = new RiftAudio(mixer)
      if (crossed) new Cues(mixer).event('rift', 0)
      else edges.update({ rift: { gates: [{ s: 200 }] }, player: { riftStage: 0, s: 188, speed } }, false)
      const buffer = await ctx.startRendering()
      edges.dispose()
      mixer.disconnect()
      const rms = (channel, at) => {
        const samples = buffer.getChannelData(channel).subarray(rate * at, rate * (at + 0.1))
        return Math.sqrt(samples.reduce((total, x) => total + x * x, 0) / samples.length)
      }
      return [rms(0, 0.09), rms(1, 0.09), rms(0, 0.85)]
    }
    return [await measure(74), await measure(0), await measure(74, true), await measure(74, false, true)]
  })
  const [approach, parked, muted, crossing] = levels
  assert.ok(approach.every(level => level > 0.001))
  assert.ok([...parked, ...muted].every(level => level < 0.00001))
  assert.ok(crossing[0] > 0.005 && crossing[1] > 0.005 && crossing[2] < 0.001)
  console.log('PASS stereo approach, stationary, muted and rift cue', levels)
  const click = (zh, en) => page.getByRole('button', { name: english ? en : zh, exact: true }).click()
  const progress = () => page.evaluate(() => window.progress())
  const before = await progress()
  const frame = async (name, width = 1280, height = 720, camera = 0) => {
    await page.setViewportSize({ width, height })
    const issue = await page.evaluate(
      async ({ camera, width, height }) => {
        game.state.device = width < 1000 ? 'touch' : 'keys'
        game.profile.settings.camera = camera
        game.pulse.value++
        await new Promise(requestAnimationFrame)
        await document.fonts.ready
        game.renderer.resetCamera()
        game.render(1 / 60)
        await new Promise(requestAnimationFrame)
        for (const animation of document.getAnimations())
          if (Number.isFinite(animation.effect.getComputedTiming().endTime)) animation.finish()
        const elements = document.querySelectorAll(
          '.rift-call,.rift-lap,.hud .rankings,.hud .counters,.hud-tr button,.drive-controls button,.rift-recap button,.finish-actions button,.replay-link'
        )
        const boxes = Array.from(elements, el => ({
          name: el.className || el.innerText,
          r: el.getBoundingClientRect(),
        })).filter(({ r }) => r.width && r.height)
        for (const [i, { name, r: a }] of boxes.entries()) {
          if (a.x < -1 || a.y < -1 || a.right > width + 1 || a.bottom > height + 1)
            return name + ' outside viewport ' + JSON.stringify(a)
          for (const { name: other, r: b } of boxes.slice(i + 1)) {
            if (
              Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
              Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2
            )
              return name + ' overlaps ' + other
          }
        }
        if (
          document.documentElement.lang === 'en' &&
          /\p{Script=Han}/u.test(document.querySelector('.page,.hud')?.innerText || '')
        )
          return 'Chinese in English UI'
      },
      { camera, width, height }
    )
    if (args.includes('--shots') || issue)
      await page.screenshot({ path: output + '/' + name + '.jpg', quality: 94, animations: 'disabled' })
    assert.ok(!issue, name + ' ' + issue)
    const shot = { picker: 'setup', roadside: 'roadside', 'approach-0': 'space', 'exit-0': 'burst' }[name]
    if (docs && shot)
      await page.screenshot({
        path: 'docs/screens/shattered-' + shot + (english ? '-en' : '') + '.jpg',
        quality: 94,
        animations: 'disabled',
      })
  }
  const launch = async (selector, draw) => {
    const start = performance.now()
    await page.evaluate(
      ({ selector, draw }) => {
        const random = Math.random
        Math.random = () => draw / 65536
        try {
          document.querySelector(selector).click()
        } finally {
          Math.random = random
        }
      },
      { selector, draw }
    )
    await page.locator('.hud.rift').waitFor()
    console.log('Loaded in', Math.round(performance.now() - start), 'ms')
    assert.deepEqual(await page.evaluate(() => [game.race.value.powerSeed, game.race.value.player.model]), [
      draw,
      model,
    ])
  }
  await click('开始竞速', 'Race')
  await page.locator('.rift-mode').tap()
  await page
    .getByRole('group', { name: english ? 'Laps' : '比赛圈数', exact: true })
    .getByRole('button')
    .nth(laps - 1)
    .click()
  await click('训练模式', 'Training')
  assert.equal(await page.locator('.race-modes button').count(), 4)
  await click('娱乐模式', 'Arcade')
  assert.equal(await page.locator('.rift-mode[aria-pressed=true]').count(), 1)
  assert.equal(await page.locator('.track-button,.danger-switch,.course-map').count(), 0)
  assert.equal(await page.locator('.rift-pool img').count(), 5)
  await frame('picker')
  await launch('.start-race', seed)
  const route = () =>
    page.evaluate(() =>
      game.race.value.rift.gates.map(g => ({
        from: g.from.index,
        to: g.to.index,
        distance: g.distance,
        progress: g.progress,
      }))
    )
  const gates = await route()
  assert.equal(gates.length, laps * 2)
  const drive = metres => page.evaluate(goal => window.drive(goal), metres)
  const burstVisible = () => page.evaluate(() => game.renderer.output.splinters.visible)
  await drive(25)
  await frame('roadside')
  assert.equal(await burstVisible(), false)
  await page.keyboard.press('Escape')
  await click('重新开始', 'Restart')
  await page.locator('.hud.rift').waitFor()
  assert.deepEqual(await route(), gates)
  for (const [i, gate] of gates.entries()) {
    const approaching = await drive(gate.distance - 26)
    assert.equal(approaching.stage, i)
    assert.equal(approaching.track, gate.from)
    if (!i) {
      await frame('portrait', 390, 844)
      await frame('landscape', 844, 390, 3)
      await frame('small', 568, 320, 2)
    }
    await frame('approach-' + i)
    assert.equal(await burstVisible(), false)
    const to = await page.locator('.hud .rift-call strong').innerText({ timeout: 2000 })
    assert.equal(await page.locator('.map-portal').count(), 1)
    const prior = await drive(gate.distance - 1)
    if (!i) {
      await frame('threshold', 1280, 720, 3)
      assert.equal(await burstVisible(), !low)
    }
    const after = await drive(gate.distance + 1)
    assert.equal(after.stage, i + 1)
    assert.equal(after.track, gate.to)
    assert.ok(
      prior.progress < gate.progress && after.progress >= gate.progress && after.progress - prior.progress < 0.002
    )
    assert.ok(after.speed > prior.speed * 0.9)
    await frame('exit-' + i)
    assert.equal(await burstVisible(), !low)
    assert.equal(await page.locator('.rift-lap strong').innerText(), to)
    assert.ok((await page.locator('.hud .track-map').getAttribute('aria-label')).startsWith(to))
    assert.equal(await page.locator('.rift-marker.crossed').count(), i + 1)
    assert.equal(await page.locator('.hud .rift-call').count(), 0)
    console.log('PASS', gate.from, '→', gate.to, to, ((gate.progress * 100) % 100).toFixed(2) + '%')
  }
  await drive(Infinity)
  await page.locator('.rift-recap').waitFor()
  assert.equal(await page.locator('.rift-recap button:enabled').count(), gates.length)
  assert.equal(await page.locator('.xp-summary').count(), 0)
  await frame('result-tall', 390, 844)
  await frame('result-wide', 844, 390)
  await frame('result-small', 568, 320)
  await frame('result-portrait', 320, 568)
  await frame('result')
  await page.locator('.rift-recap button').last().click()
  await page.locator('.replay').waitFor()
  const times = await page.evaluate(() => game.race.value.events.filter(e => e.type === 'rift').map(e => e.time))
  assert.equal(times.length, gates.length)
  for (let i = times.length - 1; i >= 0; i--) {
    for (const sign of [1, -1]) {
      const track = await page.evaluate(
        time => {
          game.seekReplay(time)
          game.render(1 / 60)
          return game.tape.view.track.index
        },
        times[i] + sign * 0.08
      )
      assert.equal(track, sign > 0 ? gates[i].to : gates[i].from)
    }
  }
  await frame('replay')
  await page.keyboard.press('Escape')
  await page.locator('.rift-recap').waitFor()
  await launch('.finish-actions .primary', (seed + 1) % 65536)
  assert.notDeepEqual(await route(), gates)
  await page.evaluate(() => game.leave('events'))
  await click('街头竞速', 'Circuit')
  assert.equal(await page.locator('.event-screen.danger-event').count(), 1)
  assert.deepEqual(await progress(), before)
  assert.deepEqual(errors, [])
  console.log(
    'PASS Shattered Space',
    { seed, laps, english, low, model },
    'setup, restart, HUD, results, replay, rematch and save isolation'
  )
} finally {
  await browser?.close()
  await server.close()
}
