// Run the Vue flow on an isolated Vite page. Supply real 120 Hz input to the
// race clock and draw selected frames, including the precise replay seeks.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const english = process.argv.includes('--en')
const shots = process.argv.includes('--shots')
const output = '.qa/storm' + (english ? '/en' : '')
const server = await createServer({
  server: { host: '127.0.0.1', port: 0, open: false, hmr: false, watch: null },
  plugins: [
    {
      name: 'storm-test',
      transformIndexHtml: { order: 'pre', handler: html => html.replace(/<script.*script>/, '') },
    },
  ],
})
const errors = []
let browser
try {
  await server.listen()
  if (shots) await mkdir(output, { recursive: true })
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    args: ['--enable-gpu', '--mute-audio'],
  })
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    hasTouch: true,
    locale: english ? 'en-US' : 'zh-CN',
  })
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', event => {
    if (event.type() === 'error') errors.push(event.text())
  })
  page.setDefaultTimeout(30000)
  await page.goto(server.resolvedUrls.local[0])
  await page.evaluate(
    async path => {
      const { Session } = await import('/session.ts')
      const { testDriver } = await import(path)
      const mount = Session.prototype.mount
      Session.prototype.mount = async function (...args) {
        await mount.apply(this, args)
        cancelAnimationFrame(this.raf)
        this.profile.settings.quality = 'high'
        window.game = this
      }
      await import('/main.ts')
      window.drive = metres => {
        const race = game.race.value
        const read = game.controls.read
        game.controls.read = () => testDriver(race)
        try {
          while (!race.result && race.player.s < metres) {
            if (game.state.screen !== 'playing' || race.elapsed > 300) throw Error('Stalled at ' + race.player.s)
            game.simulate(game.clock.cursor + 1000 / 120)
          }
        } finally {
          game.controls.read = read
        }
        return { time: race.elapsed, s: race.player.s, warning: race.hazard?.kind }
      }
    },
    '/@fs/' + resolve('tests/driver.ts').replaceAll('\\', '/')
  )
  await page.waitForFunction(() => window.game)
  const click = (zh, en) => page.getByRole('button', { name: english ? en : zh, exact: true }).click()
  const drive = s => page.evaluate(s => window.drive(s), s)
  const snapshot = async (name, width = 1280, height = 720, camera = 0, reduced = false, low = reduced) => {
    await page.setViewportSize({ width, height })
    const state = await page.evaluate(
      async ({ width, camera, reduced, low }) => {
        Object.assign(game.profile.settings, { quality: low ? 'low' : 'high', camera, minimalMotion: reduced })
        game.state.device = width < 1000 ? 'touch' : 'keys'
        game.pulse.value++
        await new Promise(requestAnimationFrame)
        await document.fonts.ready
        game.renderer.resetCamera()
        game.render(0)
        await new Promise(requestAnimationFrame)
        for (const a of document.getAnimations())
          if (Number.isFinite(a.effect.getComputedTiming().endTime)) a.finish()
        const items = [
          ...document.querySelectorAll(
            '.danger-switch,.mode-categories button,.event-mode .segment button,.race-options button,.track-button,.start-race,.hazard-call,.power-call,.hud .turn,.hud-tr button,.drive-controls button'
          ),
        ].filter(el => el.offsetWidth && el.offsetHeight)
        for (const [i, el] of items.entries()) {
          const a = el.getBoundingClientRect()
          if (el.matches('.danger-switch') && (a.height < 44 || el.scrollWidth > el.clientWidth + 1))
            throw Error('Switch clipped')
          if (a.x < -1 || a.y < -1 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1)
            throw Error('Outside viewport: ' + el.className + JSON.stringify(a))
          for (const other of items.slice(i + 1)) {
            const b = other.getBoundingClientRect()
            if (
              Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
              Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2
            )
              throw Error(el.className + ' overlaps ' + other.className)
          }
        }
        const { world, circuit } = game.renderer
        return {
          danger: world.uniforms.uDanger.value,
          storm: world.uniforms.uStorm.value,
          voltage: !!circuit?.grid?.texture.image.data.some(v => v),
          alerts: document.querySelector('.hazard-call')?.textContent,
          time: world.uniforms.uTime.value,
          text: document.body.innerText,
        }
      },
      { width, camera, reduced, low }
    )
    if (english) assert.doesNotMatch(state.text.replaceAll('中文', ''), /\p{Script=Han}/u)
    if (shots) await page.screenshot({ path: output + '/' + name + '.png', animations: 'disabled' })
    return state
  }
  // Measure the WebGL scene alone, before the HUD is composited. Use the
  // stationary chase view for both runs, with temporal lighting disabled.
  const luminance = () =>
    page.evaluate(() => {
      game.render(0)
      const canvas = document.createElement('canvas')
      canvas.width = 160
      canvas.height = 90
      const ctx = canvas.getContext('2d')
      ctx.drawImage(game.renderer.canvas, 0, 0, 160, 90)
      function median(x, y, w, h) {
        const data = ctx.getImageData(x, y, w, h).data
        const values = []
        for (let i = 0; i < data.length; i += 4)
          values.push(data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722)
        return Math.round(values.sort((a, b) => a - b)[values.length >> 1])
      }
      return { sky: median(12, 2, 136, 21), verge: median(4, 60, 24, 18), beams: median(73, 38, 14, 8) }
    })
  await click('开始竞速', 'Race')
  await click('极光山口', 'Aurora Pass')
  await click('1 圈', '1 lap')
  await page.locator('.danger-switch').tap()
  assert.equal(await page.locator('.danger-switch').getAttribute('aria-pressed'), 'true')
  assert.match(await page.locator('.event-img').getAttribute('style'), /track-4-danger.webp/)
  await snapshot('setup-small', 320, 568)
  await snapshot('setup-phone', 375, 812)
  await snapshot('setup-wide', 844, 390)
  await snapshot('setup')
  await click('开始比赛', 'Start Race')
  await page.locator('.hud.storm').waitFor()
  const start = await snapshot('grid')
  assert.ok(start.danger === 1 && start.storm > 0 && start.voltage)
  assert.ok(start.time < 0)
  await snapshot('grid-quiet', 1280, 720, 0, true, false)
  const night = await luminance()
  await page.keyboard.press('Escape')
  await click('拍照模式', 'Photo Mode')
  const photo = await snapshot('photo')
  assert.equal(photo.time, start.time)
  assert.equal(
    await page.evaluate(() => {
      game.renderer.snapshot(game.profile.settings, undefined, game.state.countdown)
      return game.renderer.world.uniforms.uTime.value
    }),
    start.time
  )
  await page.keyboard.press('Escape')
  await click('重新开始', 'Restart')
  await page.locator('.hud.storm').waitFor()
  assert.equal((await snapshot('restart')).time, start.time)
  console.log('PASS selection, responsive setup and short circuits')
  // Use the same sound bus and filters as gameplay, including the phase gate.
  const sound = await page.evaluate(async () => {
    const { Mixer } = await import('/audio/graph.ts')
    const { StormAudio } = await import('/audio/storm.ts')
    const { Race } = await import('/game/race.ts')
    const test = new Race(game.race.value.setup, 0)
    const levels = []
    for (const [s, time, phase] of [
      [0, 0, 'race'],
      [2980, 40, 'race'],
      [7650, 10, 'race'],
      [7650, 10, 'paused'],
    ]) {
      const ctx = new OfflineAudioContext(2, 24000, 48000)
      const mixer = new Mixer(ctx)
      mixer.levels(100, 0, 100, true, phase)
      test.player.place(s)
      test.elapsed = time
      const storm = new StormAudio(mixer)
      storm.update(test, 0, false)
      const buffer = await ctx.startRendering()
      const data = buffer.getChannelData(0)
      levels.push(Math.sqrt(data.reduce((v, x) => v + x * x, 0) / data.length))
      storm.dispose()
      mixer.disconnect()
    }
    return levels
  })
  assert.ok(sound[0] > 0.002 && sound[1] === 0 && sound[2] > 0.01 && sound[3] === 0, JSON.stringify(sound))
  console.log('PASS wind, sheltered tunnel, avalanche and pause levels', sound)
  await drive(35)
  await snapshot('village')
  const ice = await drive(322)
  assert.equal(ice.warning, 'ice')
  assert.match((await snapshot('ice')).alerts, /靠左|Keep left/)
  await snapshot('ice-phone', 375, 812)
  await snapshot('ice-cockpit', 844, 390, 3)
  await snapshot('ice-small', 568, 320, 3)
  const reduced = await snapshot('reduced', 960, 540, 0, true)
  assert.ok(!reduced.voltage && reduced.alerts)
  await snapshot('ice-restore')
  const rock = await drive(780)
  assert.equal(rock.warning, 'rock')
  assert.match((await snapshot('rock')).alerts, /落石|Rockfall/)
  await snapshot('rock-low', 960, 540, 0, false, true)
  await drive(812)
  await snapshot('rock-impact', 1280, 720, 3)
  await drive(1828)
  assert.match((await snapshot('ice-full')).alerts, /缓打方向|Steer gently/)
  await drive(2980)
  assert.equal((await snapshot('tunnel')).storm, 0)
  const summit = await drive(7575)
  assert.equal(summit.warning, 'avalanche')
  assert.match((await snapshot('summit')).alerts, /雪崩|Avalanche/)
  await snapshot('summit-phone', 375, 812)
  await snapshot('summit-cockpit', 1280, 720, 3)
  await drive(7620)
  await snapshot('summit-snow')
  await drive(7708)
  assert.match((await snapshot('summit-exit')).alerts, /提前减速|Slow down/)
  console.log('PASS ice, reduced motion, restored lighting, cockpit and tunnel', { rock, summit })
  const finish = await drive(12100)
  await page.locator('.results').waitFor()
  const saved = () => page.evaluate(() => JSON.stringify(game.profile.records))
  const record = await saved()
  assert.deepEqual(Object.keys(JSON.parse(record)), ['4-race-1-1-danger'])
  await snapshot('finish')
  await click('赛事回放', 'Replay')
  await page.locator('.replay').waitFor()
  await click('关键时刻', 'Highlights')
  const highlights = page.locator('.moment-list')
  assert.match(await highlights.innerText(), /落石|Rockfall/)
  assert.match(await highlights.innerText(), /全幅结冰|Ice across the road/)
  await highlights
    .locator('button')
    .filter({ hasText: /山顶雪崩|Summit avalanche/ })
    .first()
    .click()
  await snapshot('replay-highlight')
  for (const [name, frame] of [
    ['replay-summit', summit],
    ['replay-rock', rock],
    ['replay-ice', ice],
  ]) {
    await page.evaluate(t => game.seekReplay(t), frame.time)
    const state = await snapshot(name)
    assert.equal(state.time, frame.time)
    assert.equal(state.danger, 1)
    assert.ok(state.alerts)
  }
  assert.equal(await saved(), record)
  await page.keyboard.press('Escape')
  await click('主菜单', 'Main Menu')
  await click('车手档案', 'Driver Profile')
  await click('经典赛事', 'Classic')
  const dangerPB = page.locator('.pb-danger')
  await dangerPB.scrollIntoViewIfNeeded()
  await snapshot('records')
  await page.setViewportSize({ width: 375, height: 812 })
  await dangerPB.scrollIntoViewIfNeeded()
  await snapshot('records-phone', 375, 812)
  await dangerPB.click()
  assert.equal(await page.locator('.danger-switch').getAttribute('aria-pressed'), 'true')
  await page.keyboard.press('Escape')
  await page.locator('.pb-danger[data-default]').waitFor()
  await page.locator('.pb-track').last().locator('button').first().click()
  assert.equal(await page.locator('.danger-switch').getAttribute('aria-pressed'), 'false')
  await click('开始比赛', 'Start Race')
  await page.locator('.hud').waitFor()
  const clear = await snapshot('clear')
  assert.equal(clear.danger, 0)
  assert.equal(clear.storm, 0)
  assert.ok(!clear.voltage)
  await snapshot('clear-quiet', 1280, 720, 0, true, false)
  const normal = await luminance()
  console.log('Ambient / headlights, 0–255', { night, normal })
  assert.ok(night.sky < normal.sky * 0.45 && night.verge < normal.verge * 0.55)
  assert.ok(night.beams > 34 && night.beams > 3 * night.sky)
  assert.equal(await saved(), record)
  console.log('PASS finish, replay, separate record and return to clear weather', finish)
  assert.deepEqual(errors, [])
} finally {
  if (errors.length) console.error(errors)
  await browser?.close()
  await server.close()
}
