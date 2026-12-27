// Run against the production bundle, with no game-only hooks in the renderer.
// Each scenario uses a private browser context. All saves are discarded on close.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { preview } from 'vite'

const server = await preview({ preview: { port: 0, host: '127.0.0.1', open: false } })
let browser
const faults = []
async function setup(size, hasTouch = false, previous, locale = 'zh-CN') {
  const page = await browser.newPage({ locale, viewport: { width: size[0], height: size[1] }, hasTouch })
  page.setDefaultTimeout(8000)
  page.on('pageerror', e => faults.push(e.message))
  page.on('console', m => {
    if (m.type() === 'error') faults.push(m.text())
  })
  if (previous)
    await page.addInitScript(save => {
      if (!localStorage.getItem('nightrush.v1')) localStorage.setItem('nightrush.v1', save)
    }, previous)
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('.home', { timeout: 25000 })
  const click = name => page.getByRole('button', { name, exact: true }).click()
  const key = k => page.keyboard.press(k)
  const text = selector => page.locator(selector).first().innerText()
  const visible = selector => page.waitForSelector(selector, { timeout: 20000 })
  const profile = () => page.evaluate(() => JSON.parse(localStorage.getItem('nightrush.v1.r12')))
  const running = () =>
    page.waitForFunction(() => !document.querySelector('.ready') && !!document.querySelector('.race-clock'))
  return { page, key, visible, click, text, profile, running }
}

// Both categories stay accessible. Only the active category's races should
// exist in the tab order, with one pressed button in each group.
async function checkEventModes(page, selected) {
  const categories =
    (await page.locator('html').getAttribute('lang')) === 'en'
      ? {
          Arcade: ['Circuit', 'Dream Race', 'Shattered Space'],
          Training: ['Time Attack', 'Drift', 'Duel', 'Knockout'],
        }
      : {
          娱乐模式: ['街头竞速', '梦境赛车', '破碎空间'],
          训练模式: ['计时挑战', '漂移挑战', '宿敌对决', '末位淘汰赛'],
        }
  const active = Object.keys(categories).find(category => categories[category].includes(selected))
  assert.ok(active, selected)
  for (const [selector, names, pressed] of [
    ['.mode-categories', Object.keys(categories), active],
    ['.event-mode .segment', categories[active], selected],
  ]) {
    const group = page.locator(selector)
    assert.equal(await group.locator('button').count(), names.length, selector)
    for (const name of names) {
      const button = group.getByRole('button', { name, exact: true })
      assert.ok(await button.isVisible(), name)
      assert.equal(await button.getAttribute('aria-pressed'), String(name === pressed), name)
    }
  }
}

// Count slices of the decoded voice bank, excluding UI clicks and looping music.
function watchVoice(page) {
  return page.evaluateHandle(() => {
    const proto = AudioBufferSourceNode.prototype
    const probe = { count: 0, start: proto.start }
    proto.start = function (...args) {
      probe.start.apply(this, args)
      const seconds = this.buffer?.duration
      if (!this.loop && seconds >= 25 && seconds <= 55 && args.length === 3) probe.count++
    }
    return probe
  })
}

async function checkVoicePreview(page) {
  const slider = page.getByRole('slider', { name: 'Co-driver voice' })
  const preview = page.getByRole('button', { name: 'Preview call' })
  const before = await slider.inputValue()
  const probe = await watchVoice(page)
  try {
    await preview.click()
    await page.waitForFunction(p => p.count === 2, probe)
  } finally {
    await probe.evaluate(p => {
      AudioBufferSourceNode.prototype.start = p.start
    })
    await probe.dispose()
  }
  await slider.press('Home')
  assert.equal(await slider.inputValue(), '0')
  assert.ok(await preview.isDisabled())
  await page.getByRole('button', { name: 'Reset tab' }).click()
  assert.equal(await slider.inputValue(), before)
  assert.ok(await preview.isEnabled())
}

async function languages() {
  const { page, click, visible, key, text, profile } = await setup([1280, 720], false, undefined, 'en-US')
  const language = () => page.locator('html').getAttribute('lang')
  const checkEnglish = async () => {
    // Include names for assistive technologies and mouse tooltips. The language
    // switch deliberately offers Chinese in its own script.
    const ui = await page.evaluate(() => [
      document.body.innerText.replaceAll('中文', ''),
      ...Array.from(document.querySelectorAll('[aria-label],[title]'), el =>
        [el.getAttribute('aria-label'), el.getAttribute('title')].join(' ')
      ),
    ])
    assert.doesNotMatch(ui.join('\n'), /\p{Script=Han}/u)
  }
  assert.equal(await language(), 'en')
  assert.equal(await page.title(), 'NightRush')
  assert.match(await text('.identity'), /Night Rider/)
  await checkEnglish()
  await click('中文')
  assert.equal(await language(), 'zh-CN')
  await click('游戏设置')
  await click('English')
  assert.equal(await language(), 'en')
  await checkEnglish()
  const limit = page.getByRole('group', { name: 'Race FPS limit' })
  assert.deepEqual(await limit.getByRole('button').allInnerTexts(), ['30', '60', '90', '120', 'Uncapped'])
  assert.equal(await limit.getByRole('button', { pressed: true }).innerText(), '60')
  assert.equal(await text('#frame-limit-hint'), 'Applies to races, replays, photos and results.')
  await click('Uncapped')
  assert.equal((await profile()).settings.frameLimit, 0)
  await click('90 FPS')
  await click('Reset tab')
  assert.equal((await profile()).settings.frameLimit, 60)
  await click('Undo reset')
  assert.equal((await profile()).settings.frameLimit, 90)
  for (const tab of ['Audio', 'Controls', 'Driving', 'Display']) {
    await click(tab)
    await checkEnglish()
    if (tab === 'Audio') await checkVoicePreview(page)
    if (tab === 'Controls') {
      await click('Desktop layout')
      await checkEnglish()
      await key('Escape')
    }
  }
  await key('Escape')
  await click('Next car')
  const save = await profile()
  await click('中文')
  await page.reload()
  await visible('.home')
  assert.equal(await language(), 'zh-CN')
  await click('English')
  await page.reload()
  await visible('.home')
  assert.equal(await language(), 'en')
  assert.deepEqual(await profile(), save)
  for (const menu of ['Garage', 'Driver Profile', 'Grand Prix', 'How to Play']) {
    await click(menu)
    if (menu === 'Garage') {
      for (const name of ['KAZE RS', 'ASTRA S9', 'LUMEN LM', 'MIRA SP', 'CINDER XR', 'PULSE H1', 'VELORA VX']) {
        await click(name)
        assert.equal(await text('.garage-panel h2'), name)
        assert.equal(await page.getByText('Thrusters', { exact: true }).count(), Number(name === 'PULSE H1'))
        await checkEnglish()
      }
    }
    await checkEnglish()
    await key('Escape')
  }
  await click('Race')
  await checkEventModes(page, 'Circuit')
  for (const mode of ['Circuit', 'Dream Race', 'Shattered Space']) {
    await click(mode)
    await checkEventModes(page, mode)
    await checkEnglish()
  }
  await click('Training')
  await checkEventModes(page, 'Time Attack')
  for (const mode of ['Time Attack', 'Drift', 'Knockout', 'Duel']) {
    await click(mode)
    await checkEventModes(page, mode)
    await checkEnglish()
  }
  await click('Arcade')
  await checkEventModes(page, 'Shattered Space')
  await click('Training')
  await checkEventModes(page, 'Duel')
  await click('REI')
  await Promise.all([
    page.waitForFunction(() =>
      document.querySelector('.loading [role="status"]')?.textContent.includes('Neon Central')
    ),
    click('Start Race'),
  ])
  await visible('.hud')
  await checkEnglish()
  await key('Escape')
  await visible('.pause-menu')
  await checkEnglish()
  await click('Photo Mode')
  await checkEnglish()
  await key('Escape')
  await click('Settings')
  await click('中文')
  await key('Escape')
  await click('继续比赛')
  await visible('.hud [aria-label="暂停"]')
  assert.equal((await profile()).event.rival, 2)
  await page.close()
  console.log('PASS English UI, co-driver preview and mute, both switches, reload and language change mid-race')
}

async function upgrade() {
  const old = JSON.stringify({
    name: '同源旧档',
    xp: 3210,
    car: 1,
    records: { '0-time': { time: 41, value: 41, car: 1, medal: 2, date: 123 } },
  })
  const { page, click, profile, visible, text, key } = await setup([1280, 720], false, old)
  assert.match(await text('.identity'), /同源旧档/)
  await click('车手档案')
  await click('旧版纪录')
  assert.match(await text('.archive-table'), /00:41\.000/)
  await click('编辑车手名')
  await page.getByRole('textbox').fill('新规则车手')
  await key('Enter')
  const latest = await profile()
  assert.equal(latest.archive['0-time'].time, 41)
  assert.deepEqual(latest.records, {})
  assert.equal(await page.evaluate(() => localStorage.getItem('nightrush.v1')), old)
  // Simulate pagehide from an older browser tab at the same origin.
  await page.evaluate(() => localStorage.setItem('nightrush.v1', JSON.stringify({ name: '旧窗口', xp: 8 })))
  await page.reload()
  await visible('.home')
  assert.match(await text('.identity'), /新规则车手/)
  assert.deepEqual(await profile(), latest)
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('nightrush.v1')).xp), 8)
  await page.close()
  console.log('PASS same-origin upgrade, archive and old-tab writes remain isolated')
}

function drivingControls(page) {
  return page.locator('.drive-controls button, .hud-tr button').evaluateAll(buttons =>
    buttons.map(button => {
      const { x, y, width, height } = button.getBoundingClientRect()
      return {
        id: button.dataset.control || button.className,
        shortcut: button.getAttribute('aria-keyshortcuts'),
        label: button.querySelector('kbd')?.innerText,
        box: [x, y, width, height],
      }
    })
  )
}

async function checkSpeedReadout(page) {
  const digits = await page.locator('.speed').evaluate(el => ({
    value: el.textContent,
    oneLine: el.getBoundingClientRect().height < parseFloat(getComputedStyle(el).fontSize) * 1.2,
  }))
  assert.equal(digits.value, '000')
  assert.equal(digits.oneLine, true, 'All digits should share the same baseline at rest')
}

// The HUD stays in cockpit layout during a rear check. Compare the actual
// dashboard before, during and after Q, while the car waits on the grid.
async function checkRearView(page) {
  async function dashboard() {
    // At 30 FPS on a 144 Hz display, two refreshes can still show the
    // previous camera. Allow two game frames before comparing the pixels.
    await page.evaluate(async () => {
      const start = performance.now()
      while (performance.now() - start < 2000 / 30) await new Promise(requestAnimationFrame)
    })
    const image = await page.screenshot({ clip: { x: 435, y: 536, width: 410, height: 168 } })
    return sharp(image).removeAlpha().raw().toBuffer()
  }
  const front = await dashboard()
  const difference = image => image.reduce((sum, v, i) => sum + Math.abs(v - front[i]), 0) / image.length
  await page.keyboard.down('q')
  const rear = difference(await dashboard())
  await page.keyboard.up('q')
  const returned = difference(await dashboard())
  assert.ok(rear > 3 && returned < rear * 0.65, 'Rear view and cockpit differences: ' + rear + ', ' + returned)
}

// Compare a detail-rich area of the car, leaving room for the slight
// camera sway on the home screen and easing in the garage.
async function checkViewReset(page, drag, reset) {
  const { width, height } = page.viewportSize()
  const clip = { x: width * 0.5, y: height * 0.4, width: width * 0.4, height: height * 0.3 }
  async function car() {
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
    const image = await page.screenshot({ clip })
    return sharp(image).resize(96, 48).removeAlpha().raw().toBuffer()
  }
  const original = await car()
  const difference = image => image.reduce((sum, v, i) => sum + Math.abs(v - original[i]), 0) / image.length
  await drag()
  const turned = difference(await car())
  await reset()
  const restored = difference(await car())
  assert.ok(turned > 10 && restored < turned * 0.5, 'Car camera movement and reset: ' + turned + ', ' + restored)
}

async function keyboard() {
  const { page, key, visible, click, text, profile, running } = await setup([1280, 720])
  await checkViewReset(
    page,
    async () => {
      await page.mouse.move(740, 410)
      await page.mouse.down()
      await page.mouse.move(1040, 410, { steps: 4 })
      await page.mouse.up()
    },
    () => page.mouse.dblclick(850, 410)
  )
  await key('ArrowDown')
  await key('ArrowDown')
  await key('Enter')
  await visible('.garage')
  await click('查看内饰')
  await visible('[data-cabin-view="driver"][aria-pressed="true"]')
  await key('c')
  await visible('[data-cabin-view="console"][aria-pressed="true"]')
  await click('座椅')
  await click('上一辆')
  await visible('[data-cabin-view="seats"][aria-pressed="true"]')
  assert.match(await text('[data-cabin-viewer] h1'), /H1/)
  assert.equal(await text('[data-cabin-view="seats"]'), '鞍座')
  await click('手套')
  await key('r')
  await click('下一辆')
  await visible('[data-cabin-view="door"][aria-pressed="true"]')
  assert.equal(await text('[data-cabin-view="door"]'), '车门')
  await key('Escape')
  await visible('[data-cabin-open]:focus')
  assert.equal(await page.locator('[data-cabin-viewer]').count(), 0)
  console.log('PASS parked cabin camera cycle, bike controls, car switch and garage focus')
  await click('下一辆')
  await click('幻夜紫')
  await click('底盘灯 青柠黄')
  await click('轮圈 银白')
  await click('双条纹')
  await click('完成改装')
  await click('车手档案')
  await click('编辑车手名')
  await page.getByRole('textbox').fill('档案测试-07')
  await key('Enter')
  await key('Escape')
  await key('m')
  await page.reload()
  await visible('.home')
  assert.match(await text('.identity'), /档案测试-07/)
  const saved = await profile()
  assert.equal(saved.car, 1)
  assert.deepEqual(saved.garage[1], { paint: 8, glow: 4, decals: 2, wheels: 1 })
  assert.equal(saved.settings.muted, true)
  await key('Enter')
  await visible('.event-screen')
  await click('1 圈')
  await click('专家')
  await click('开始比赛')
  await visible('.hud')
  await checkSpeedReadout(page)
  await page.keyboard.down('w')
  await visible('.desktop-controls .accelerate.held')
  await running()
  await page.waitForFunction(() => +document.querySelector('.speed').textContent >= 65)
  await page.keyboard.down('Shift')
  await visible('.tacho.boost')
  await key('Escape')
  await visible('.pause-menu')
  const time = await text('.pause-menu p span')
  await page.waitForTimeout(380)
  assert.equal(await page.evaluate(() => document.activeElement.innerText.trim()), '继续比赛')
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  await click('游戏设置')
  await click('30 FPS')
  assert.equal((await profile()).settings.frameLimit, 30)
  assert.equal((await profile()).settings.quality, saved.settings.quality)
  const reduced = page.getByRole('switch', { name: '减少动态效果' })
  const rain = page.getByRole('switch', { name: '雨线、雨滴与雨刷' })
  if (!saved.settings.minimalMotion) await reduced.click()
  assert.equal(await rain.isEnabled(), true)
  assert.equal(await page.getByRole('switch', { name: '速度模糊' }).isEnabled(), false)
  await rain.click()
  assert.equal(await rain.isChecked(), !saved.settings.rain)
  await rain.click()
  assert.equal(await rain.isChecked(), saved.settings.rain)
  if (!saved.settings.minimalMotion) await reduced.click()
  await page.locator('.tab-list button').last().click()
  await click('驾驶舱')
  for (const [label, seat] of [
    ['开阔', 0],
    ['沉浸', 2],
    ['均衡', 1],
  ]) {
    await click(label)
    assert.equal((await profile()).settings.seat, seat)
  }
  await click('远景')
  await key('Escape')
  await click('拍照模式')
  await key('u')
  await visible('.photo-reveal')
  await page.mouse.move(730, 420)
  await page.mouse.down()
  await page.mouse.move(791, 390, { steps: 5 })
  await page.mouse.up()
  await visible('.photo-reveal')
  await page.mouse.click(554, 370)
  await visible('.photo-actions')
  await key('=')
  await key('-')
  await key('u')
  await visible('.photo-reveal')
  await key('Enter')
  await visible('.photo-actions')
  const download = page.waitForEvent('download')
  await key('x')
  assert.match((await download).suggestedFilename(), /NightRush-\d+.png/)
  await key('Escape')
  assert.equal(time, await text('.pause-menu p span'))
  await click('继续比赛')
  await click('切换镜头')
  assert.equal((await profile()).settings.camera, 2)
  const controls = await drivingControls(page)
  await key('c')
  await visible('.hud.cockpit')
  assert.equal((await profile()).settings.camera, 3)
  assert.deepEqual(await drivingControls(page), controls)
  await key('r')
  await visible('.notice')
  await key('p')
  await click('重新开始')
  await visible('.hud-ready')
  assert.equal(await text('.race-clock'), '00:00.000')
  await visible('.hud-ready.cockpit')
  await checkRearView(page)
  assert.equal((await profile()).settings.camera, 3)
  await click('收起驾驶按键')
  const pedal = page.getByRole('button', { name: '油门', exact: true })
  assert.equal(await pedal.isVisible(), false)
  await click('展开驾驶按键')
  await pedal.hover()
  await page.mouse.down()
  await page.mouse.move(640, 400)
  await page.keyboard.down('a')
  await visible('.desktop-controls .accelerate.held')
  await visible('.desktop-controls [aria-label="左转"].held')
  await page.mouse.up()
  await page.keyboard.up('a')
  assert.equal(await page.locator('.drive-controls .held').count(), 0)
  await page.getByRole('button', { name: '暂停', exact: true }).focus()
  await key('Enter')
  await visible('.pause-menu')
  await click('退出比赛')
  await click('取消')
  await click('退出比赛')
  await click('返回赛事选择')
  await visible('.event-screen')
  assert.equal((await profile()).stats.starts, 0)
  const tracks = page.locator('.track-button')
  await checkEventModes(page, '街头竞速')
  await page.getByRole('button', { name: '训练模式', exact: true }).press('Enter')
  await checkEventModes(page, '计时挑战')
  for (const [i, label] of ['计时挑战', '漂移挑战', '街头竞速'].entries()) {
    if (label === '街头竞速') {
      // Leave Skyline selected for Training and check that switching
      // back restores the original Circuit before choosing the same track.
      await tracks.nth(3).click()
      await page.getByRole('button', { name: '娱乐模式', exact: true }).press('Enter')
      await checkEventModes(page, '街头竞速')
      assert.equal(await tracks.nth(0).getAttribute('aria-pressed'), 'true')
    }
    await tracks.nth(i + 1).click()
    await click(label)
    await click('开始比赛')
    await visible('.hud')
    assert.equal((await profile()).event.course, i + 1)
    await key('Escape')
    await click('退出比赛')
    await click('返回赛事选择')
  }
  assert.equal(await tracks.count(), 5)
  await tracks.nth(3).focus()
  await key('ArrowRight')
  await key('Enter')
  await visible('.course-map .elevation')
  assert.match(await text('.course-title'), /极光山口[\s\S]*12\.00 km/)
  const storm = page.getByRole('button', { name: '危险模式', exact: true })
  assert.equal(await storm.getAttribute('aria-pressed'), 'false')
  await storm.focus()
  await key('Enter')
  assert.equal(await storm.getAttribute('aria-pressed'), 'true')
  assert.match(await text('.event-stats'), /暴雪/)
  await click('梦境赛车')
  assert.equal(await storm.count(), 0)
  await click('街头竞速')
  assert.equal(await storm.getAttribute('aria-pressed'), 'true')
  await storm.click()
  await click('3 圈')
  assert.match(await text('.start-race'), /36\.00 km/)
  for (const mode of ['梦境赛车', '计时挑战', '漂移挑战', '末位淘汰赛', '宿敌对决']) {
    if (mode !== '梦境赛车') await click('训练模式')
    await click(mode)
    await checkEventModes(page, mode)
    assert.equal(await tracks.count(), 4)
    assert.equal(await page.locator('.track-button.chosen').getAttribute('aria-label'), '天穹之巅')
    if (mode !== '梦境赛车') await click('娱乐模式')
    await click('街头竞速')
    assert.equal(await tracks.nth(4).getAttribute('aria-pressed'), 'true')
    assert.match(await text('.start-race'), /36\.00 km/)
  }
  await click('1 圈')
  await click('开始比赛')
  await visible('.hud')
  assert.equal((await profile()).event.course, 4)
  const circuit = (await profile()).event
  await key('Escape')
  await click('退出比赛')
  await click('返回赛事选择')
  await visible('.event-screen')
  console.log('PASS Aurora Pass via keyboard, race distance and mode restrictions')
  await key('Escape')
  await click('巡回锦标赛')
  await click('轻松')
  await click('首站发车')
  await visible('.hud')
  await key('Escape')
  await click('退出比赛')
  await click('返回锦标赛')
  await visible('.cup')
  assert.deepEqual((await profile()).cup, { model: 1, difficulty: 0, rounds: [] })
  await page.reload()
  await visible('.home')
  assert.equal((await profile()).settings.camera, 3)
  await page.locator('.stack-item').nth(1).click()
  await click('重置赛季')
  await key('Escape')
  assert.equal((await profile()).cup.difficulty, 0)
  await click('重置赛季')
  await click('确认重置')
  await visible('.cup')
  assert.equal((await profile()).cup, null)
  assert.deepEqual((await profile()).event, circuit)
  await page.close()
  console.log('PASS championship save/resume and reset isolation')
  console.log('PASS keyboard, profile, 5 circuits, cockpit, rear view, restart, pause, capture and exit')
}

async function menuTouch() {
  const { page, key, visible, profile } = await setup([800, 360], true)
  const tap = name => page.getByRole('button', { name, exact: true }).tap()
  const cdp = await page.context().newCDPSession(page)
  const insets = { top: 0, left: 34, bottom: 12, right: 0 }
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets })

  async function checkTargets(selector) {
    const targets = page.locator(selector)
    assert.ok(await targets.count(), selector)
    const missed = await targets.evaluateAll(
      (buttons, safe) =>
        buttons
          .filter(button => {
            const box = button.getBoundingClientRect()
            return (
              box.width < 43.9 ||
              box.height < 43.9 ||
              box.left < safe.left - 0.5 ||
              box.right > innerWidth - safe.right + 0.5 ||
              box.top < safe.top - 0.5 ||
              box.bottom > innerHeight - safe.bottom + 0.5 ||
              !button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
            )
          })
          .map(button => button.ariaLabel || button.textContent.trim()),
      insets
    )
    assert.deepEqual(missed, [], 'Small, clipped or covered controls at ' + JSON.stringify(page.viewportSize()))
  }

  const widths = []
  for (const [width, height] of [
    [568, 320],
    [844, 390],
    [800, 360],
  ]) {
    await page.setViewportSize({ width, height })
    assert.equal(await page.locator('.home .stack-item').count(), 6)
    await checkTargets('.home .stack-item, .home .icon-button, .home-quick, .car-step')
    const logo = await page.locator('.wordmark .nightrush').evaluate(svg => {
      const { width, height, bottom } = svg.getBoundingClientRect()
      const aspect = svg.viewBox.baseVal.width / svg.viewBox.baseVal.height
      return { width: Math.min(width, height * aspect), bottom }
    })
    const menu = await page.locator('.home .menu-list').boundingBox()
    assert.ok(logo.width >= Math.max(140, menu.width * 0.5) && logo.bottom < menu.y, 'Logo size or overlap')
    widths.push(logo.width)
  }
  assert.ok(widths[0] < widths[2] && widths[2] < widths[1], 'Logo should scale with available space')
  await checkViewReset(
    page,
    async () => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 450, y: 200 }] })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 750, y: 200 }] })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    },
    () => key('r')
  )
  await tap('开始竞速')
  await visible('.event-screen')
  const modeButtons = '.mode-categories button, .event-mode .segment button'
  await checkEventModes(page, '街头竞速')
  await checkTargets(modeButtons + ', .event-car, .track-button, .option-buttons button, .start-race')
  await tap('破碎空间')
  await checkEventModes(page, '破碎空间')
  assert.equal(await page.locator('.track-button, .danger-switch').count(), 0)
  await checkTargets(modeButtons + ', .option-buttons button, .start-race')
  await tap('训练模式')
  await checkEventModes(page, '计时挑战')
  await checkTargets(modeButtons)
  await tap('漂移挑战')
  await tap('娱乐模式')
  await checkEventModes(page, '破碎空间')
  await tap('训练模式')
  await checkEventModes(page, '漂移挑战')
  await tap('娱乐模式')
  await tap('街头竞速')
  await tap('极光山口')
  assert.match(await page.locator('.course-title').innerText(), /12\.00 km/)
  await checkTargets('.danger-switch')
  await tap('危险模式')
  assert.equal((await profile()).event.danger, true)
  await tap('霓虹中环')
  assert.equal((await profile()).event.danger, undefined)
  assert.equal(await page.locator('.danger-switch').count(), 0)
  await key('Escape')
  await tap('我的车库')
  await checkTargets(
    '.paint-grid button, .garage-decals button, .car-tab, .garage-bottom .action, .viewer-controls button, [data-cabin-open]'
  )
  await tap('幻夜紫')
  await tap('恢复原厂')
  await tap('查看内饰')
  await checkTargets('[data-cabin-viewer] button')
  await tap('全景')
  await visible('[data-cabin-view="overview"][aria-pressed="true"]')
  await tap('重置视角')
  await tap('返回')
  await tap('撤销恢复')
  await tap('切换视角')
  await tap('完成改装')
  assert.equal((await profile()).garage[0].paint, 8)

  await tap('车手档案')
  await tap('经典赛事')
  const mountain = page.locator('.pb-track').last()
  assert.match(await mountain.innerText(), /极光山口[\s\S]*仅记录街头竞速/)
  assert.equal(await mountain.locator('button').count(), 1)
  await mountain.locator('button').tap()
  await visible('.event-screen')
  await checkEventModes(page, '街头竞速')
  assert.equal(await page.locator('.track-button.chosen').getAttribute('aria-label'), '极光山口')
  await key('Escape')
  await visible('.pb-table')
  await tap('对抗赛事')
  assert.equal(await page.locator('.pb-track').count(), 4)
  const record = page.locator('.pb-track button').last()
  await record.tap()
  await page.locator('.event-car').tap()
  await tap('完成改装')
  await visible('.event-screen')
  await checkEventModes(page, '宿敌对决')
  await key('Escape')
  await visible('.pb-table.versus')
  assert.ok(await record.evaluate(el => el === document.activeElement))
  await checkTargets('.pb-track:last-child button')
  await page.locator('.show-titles').tap()
  await visible('.cup')
  await key('Escape')
  await visible('.pb-table.versus')
  assert.ok(await page.locator('.show-titles').evaluate(el => el === document.activeElement))
  await key('Escape')

  // Swiping up on an audio slider scrolls the list without changing the mix.
  await tap('游戏设置')
  await tap('声音与电台')
  const mute = page.getByRole('switch', { name: '静音' })
  await mute.tap()
  const music = page.getByRole('slider', { name: '音乐音量' })
  const before = await music.inputValue()
  const box = await music.boundingBox()
  const x = box.x + box.width * 0.8
  for (let step = 0; step <= 8; step++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: step ? 'touchMove' : 'touchStart',
      touchPoints: [{ x, y: box.y + box.height / 2 - step * 12 }],
    })
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForFunction(() => document.querySelector('.pref-box').scrollTop > 0)
  assert.equal(await music.inputValue(), before)
  assert.ok(await mute.isChecked())
  await key('Escape')
  await visible('.home')
  await page.close()
  console.log('PASS landscape touch targets, adaptive logo, record navigation, paint reset and audio scrolling')
}

async function touch() {
  const { page, running, visible, text, profile } = await setup([390, 844], true)
  const tap = name => page.getByRole('button', { name, exact: true }).tap()
  // This scenario slides between arrows while holding the throttle and drift.
  await tap('游戏设置')
  await tap('按键设置')
  await tap('方向按键')
  await tap('返回')
  await tap('我的车库')
  assert.equal(await page.locator('.car-tab').count(), 9)
  await tap('PULSE H1')
  for (const [width, height] of [
    [568, 320],
    [1024, 768],
    [320, 568],
    [320, 640],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    await page.locator('.car-tab').last().waitFor()
    assert.ok(
      await page.locator('.car-tab, .garage-bottom .action').evaluateAll(buttons =>
        buttons.every(button => {
          const r = button.getBoundingClientRect()
          return (
            r.left >= 0 &&
            r.right <= innerWidth + 0.5 &&
            r.bottom <= innerHeight + 0.5 &&
            r.width >= 24 &&
            button.scrollWidth <= button.clientWidth + 1
          )
        })
      ),
      'Garage controls outside ' + width + ' × ' + height
    )
    const segment = page.getByRole('group', { name: '赛车贴花' })
    assert.ok(
      await segment.evaluate(el => {
        const box = el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
      }),
      'Decal controls clipped at ' + width + ' × ' + height
    )
  }
  await tap('LUMEN LM')
  await tap('轮圈 银白')
  await tap('恢复原厂')
  await tap('MIRA SP')
  await tap('轮圈 曜黑')
  await tap('CINDER XR')
  await tap('底盘灯 青柠黄')
  await tap('PULSE H1')
  assert.equal(await page.getByText('轮圈', { exact: true }).count(), 0)
  await tap('推进器 银白')
  await tap('双条纹')
  await tap('KAZE RS')
  await tap('双条纹')
  await tap('完成改装')
  const save = await profile()
  assert.equal(save.car, 3)
  assert.deepEqual(save.garage[3], { paint: 6, glow: 4, wheels: 1, decals: 2 })
  assert.deepEqual(save.garage[5], { paint: 8, glow: 5, wheels: 2, decals: 1 })
  assert.deepEqual(save.garage[6], { paint: 7, glow: 1, wheels: 3, decals: 1 })
  assert.deepEqual(save.garage[7], { paint: 1, glow: 4, wheels: 2, decals: 1 })
  assert.deepEqual(save.garage[8], { paint: 4, glow: 5, wheels: 1, decals: 2 })
  await tap('开始竞速')
  await tap('开始比赛')
  await visible('.touch-controls .accelerate')
  await checkSpeedReadout(page)
  for (const camera of [1, 2, 0, 1, 2]) {
    await tap('切换镜头')
    assert.equal((await profile()).settings.camera, camera)
  }
  await page.setViewportSize({ width: 844, height: 390 })
  await tap('切换镜头')
  await visible('.hud.cockpit')
  await page.setViewportSize({ width: 390, height: 844 })
  await visible('.hud:not(.cockpit)')
  assert.equal((await profile()).settings.camera, 3)
  await page.setViewportSize({ width: 844, height: 390 })
  await visible('.hud.cockpit')
  await running()
  const cdp = await page.context().newCDPSession(page)
  const points = []
  async function hold(id, name) {
    const button = page.getByRole('button', { name, exact: true })
    const b = await button.boundingBox()
    assert.ok(b && b.width >= 44 && b.height >= 44)
    points.push({ x: b.x + b.width / 2, y: b.y + b.height / 2, id })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points })
  }
  async function tapWhileHeld(id, name) {
    await hold(id, name)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [points.pop()] })
  }
  await hold(1, '油门')
  await page.keyboard.press('m')
  await visible('.touch-controls .accelerate.held')
  const controls = await drivingControls(page)
  for (const camera of [0, 1, 2, 3]) {
    await tapWhileHeld(10 + camera, '切换镜头')
    assert.equal((await profile()).settings.camera, camera)
    assert.deepEqual(await drivingControls(page), controls)
    await visible('.touch-controls .accelerate.held')
  }
  await page.waitForFunction(() => +document.querySelector('.speed').textContent > 60)
  await hold(2, '左转')
  await visible('.touch-controls [aria-label="左转"].held')
  const right = await page.getByRole('button', { name: '右转' }).boundingBox()
  points[1].x = right.x + right.width / 2
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points })
  await visible('.touch-controls [aria-label="右转"].held')
  await hold(3, '漂移')
  await visible('.drifting')
  assert.equal(await page.locator('.touch-controls .held').count(), 3)
  assert.ok((await text('.drifting')).includes('+'))
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  points.length = 0
  await hold(4, '氮气')
  await visible('.boost')
  await hold(5, '向后看')
  await page.waitForTimeout(320)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
  points.length = 0
  assert.equal(await page.locator('.touch-controls .held').count(), 0)
  await hold(6, '油门')
  const resetAt = seconds(await text('.race-clock'))
  await tapWhileHeld(8, '复位')
  await page.locator('.notice').filter({ hasText: '已复位' }).waitFor()
  assert.ok(seconds(await text('.race-clock')) - resetAt < 1, 'Reset must displace the previous drift call')
  await visible('.touch-controls .accelerate.held')
  await tapWhileHeld(7, '暂停')
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await tap('拍照模式')
  await tap('放大')
  await tap('隐藏界面')
  const pinch = async (type, w) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: [-1, 1].map((d, i) => ({ x: 422 + d * w, y: 201, id: i + 31 })),
    })
  await pinch('touchStart', 60)
  await pinch('touchMove', 81)
  await pinch('touchMove', 127)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await visible('.photo-reveal')
  await page.touchscreen.tap(422, 201)
  await visible('.photo-actions')
  await tap('返回')
  await visible('.pause-menu')
  await tap('重新开始')
  await visible('.hud-ready.cockpit')
  assert.equal(await text('.race-clock'), '00:00.000')
  assert.equal((await profile()).stats.starts, 0)
  await page.close()
  console.log(
    'PASS portrait fallback, cockpit restore, mixed input, multi-touch camera, drift, boost, cancel and pause'
  )
}

async function customControls() {
  const { page, click, key, visible, text, profile } = await setup([844, 390], true)
  const tap = name => page.getByRole('button', { name, exact: true }).tap()
  const openControls = async () => {
    await click('游戏设置')
    await page.locator('.tab-list button').nth(2).click()
  }
  const readItem = id =>
    page.locator('.hud [data-control="' + id + '"]').evaluate(el => {
      const { x, y, width, height } = el.getBoundingClientRect()
      return { x: x + width / 2, y: y + height / 2, width, height, opacity: +getComputedStyle(el).opacity }
    })
  const checkItem = async (id, expected) => {
    const current = await readItem(id)
    assert.ok(
      Math.hypot(current.x - expected.x, current.y - expected.y) < 2,
      id + ' position mismatch ' + JSON.stringify({ expected, current })
    )
    assert.ok(Math.abs(current.width - expected.width) < 1)
    assert.equal(current.opacity, expected.opacity)
  }
  const cdp = await page.context().newCDPSession(page)
  const finger = (type, ...points) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(({ x, y }, id) => ({ x, y, id })) })
  const steer = '.touch-controls [data-control="steer"]'

  await openControls()
  assert.equal(await page.getByRole('button', { name: '虚拟摇杆' }).getAttribute('aria-pressed'), 'true')
  await page.locator('[data-binding="gas"]').click()
  await key('i')
  assert.equal(await text('[data-binding="gas"] kbd'), 'I')
  const sliders = page.locator('.layout-editor input[type=range]')
  await tap('联机触屏布局')
  const roster = page.locator('[data-control="roster"]')
  await roster.tap()
  assert.equal(await sliders.first().inputValue(), '70')
  const team = await readItem('roster')
  const rank = await readItem('rank')
  const route = await readItem('map')
  assert.ok(Math.abs(team.x - team.width / 2 - (rank.x - rank.width / 2)) < 1)
  assert.ok(Math.abs(route.y - route.height / 2 - (rank.y - rank.height / 2)) < 1)
  assert.ok(team.x + team.width / 2 < route.x - route.width / 2)
  await sliders.first().fill('100')
  assert.ok(Math.abs((await readItem('roster')).width * 0.7 - team.width) < 1)
  await tap('还原此项')
  await checkItem('roster', team)
  await tap('取消')
  await tap('触屏布局')
  await visible(steer + '[data-mode="stick"]')
  assert.equal(await page.locator('.touch-controls :is([data-control="left"], [data-control="right"])').count(), 0)
  const initialMap = await readItem('map')
  await checkItem('map', route)
  const camera = await readItem('camera')
  assert.ok(initialMap.y + initialMap.height / 2 < camera.y - camera.height / 2 - 44)
  await finger('touchStart', initialMap)
  await finger('touchMove', { x: 125, y: 150 })
  await finger('touchEnd')
  await sliders.nth(0).fill('125')
  await sliders.nth(1).fill('65')
  const map = await readItem('map')
  assert.ok(Math.hypot(map.x - 125, map.y - 150) < 2)
  assert.ok(Math.abs(map.width / initialMap.width - 1.25) < 0.01)
  assert.equal(map.opacity, 0.65)
  await tap('选择界面元素')
  await tap('仪表盘')
  await tap('微调位置')
  await sliders.nth(0).fill('84')
  await sliders.nth(1).fill('34')
  await tap('调整大小和透明度')
  await sliders.nth(0).fill('110')
  const instrument = await readItem('instrument')
  assert.ok(Math.abs(instrument.x - (5 + 834 * 0.84)) < 2 && Math.abs(instrument.y - (5 + 380 * 0.34)) < 2)
  const initial = await readItem('gas')
  await finger('touchStart', initial)
  await finger('touchMove', { x: 560, y: 270 })
  await finger('touchEnd')
  await sliders.nth(0).fill('120')
  await sliders.nth(1).fill('55')
  const preview = await readItem('gas')
  assert.ok(preview.x < initial.x - 100 && preview.y < initial.y - 40)
  assert.ok(Math.abs(preview.width / initial.width - 1.2) < 0.01)
  assert.equal(preview.opacity, 0.55)
  await tap('保存布局')
  await visible('.settings-screen .layout-choices')
  assert.match(await text('.layout-choices button'), /已自定义/)
  await page.reload()
  await visible('.home')
  assert.equal((await profile()).settings.touchSteering, 'stick')
  await tap('开始竞速')
  await tap('开始比赛')
  await visible('.hud .touch-controls .accelerate')
  await checkItem('map', map)
  await checkItem('instrument', instrument)
  await checkItem('gas', preview)
  for (const camera of [1, 2, 3]) {
    await tap('切换镜头')
    assert.equal((await profile()).settings.camera, camera)
    await checkItem('gas', preview)
    if (camera !== 3) await checkItem('map', map)
    else assert.equal(await page.locator('.hud-map').count(), 0)
  }
  await finger('touchStart', preview)
  await visible('.touch-controls .accelerate.held')
  const stick = await page.locator(steer).boundingBox()
  const thumb = { x: stick.x + stick.width * 0.35, y: stick.y + stick.height / 2 }
  await finger('touchStart', preview, thumb)
  await visible(steer + '.held')
  const axis = Number(await page.locator(steer).getAttribute('data-axis'))
  assert.ok(axis > -1 && axis < 0)
  await finger('touchMove', preview, { ...thumb, x: thumb.x + stick.width })
  await visible(steer + '[data-axis="1"]')
  await visible('.touch-controls .accelerate.held')
  await finger('touchEnd')
  await visible(steer + ':not(.held)[data-axis="0"]')
  await page.keyboard.down('w')
  assert.equal(await page.locator('.accelerate.held').count(), 0)
  await page.keyboard.up('w')
  await page.keyboard.down('i')
  await visible('.desktop-controls .accelerate.held')
  await key('c')
  assert.equal((await profile()).settings.camera, 0)
  await visible('.desktop-controls .accelerate.held')
  assert.equal(await text('.desktop-controls .accelerate kbd'), 'I')
  await page.keyboard.up('i')
  await key('Escape')
  await openControls()
  await tap('滑动转向')
  await tap('触屏布局')
  await tap('恢复默认')
  await tap('取消')
  await tap('触屏布局')
  await checkItem('gas', preview)
  await checkItem('map', map)
  await tap('还原此项')
  await checkItem('map', initialMap)
  await checkItem('gas', preview)
  await tap('恢复默认')
  await tap('保存布局')
  await click('恢复键盘默认')
  await key('Escape')
  await tap('继续比赛')
  await visible('.hud .touch-controls .accelerate')
  await checkItem('gas', initial)
  await checkItem('map', initialMap)
  await finger('touchStart', { x: 255, y: 270 })
  await visible(steer + '[data-mode="swipe"].held[data-axis="0"]')
  await finger('touchMove', { x: 155, y: 270 })
  await visible(steer + '[data-axis="-1"]')
  await finger('touchCancel')
  await visible(steer + ':not(.held)[data-axis="0"]')
  await page.keyboard.down('w')
  await visible('.desktop-controls .accelerate.held')
  await page.close()
  console.log('PASS HUD and button layout, fine-tuning, size, opacity, reload, touch steering, cancel and defaults')
}

async function controller() {
  const { page, visible, running, profile, text, click } = await setup([1060, 640])
  await page.evaluate(() => {
    const pad = { connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0 })) }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad, null, null, null] })
  })
  async function press(index, ms) {
    await page.evaluate(i => {
      navigator.getGamepads()[0].buttons[i].value = 1
    }, index)
    await page.waitForTimeout(ms)
    await page.evaluate(i => {
      navigator.getGamepads()[0].buttons[i].value = 0
    }, index)
    await page.waitForTimeout(130)
  }
  await click('我的车库')
  await click('查看内饰')
  await visible('[data-cabin-view="driver"]:focus')
  // A focused camera button can precede the first parked frame on a cold GPU.
  await page.locator('.car-loading').waitFor({ state: 'detached', timeout: 20000 })
  await checkViewReset(
    page,
    async () => {
      await page.evaluate(async () => {
        const pad = navigator.getGamepads()[0]
        pad.axes[2] = 0.8
        pad.buttons[7].value = 0.85
        await new Promise(resolve => setTimeout(resolve, 650))
        pad.axes[2] = pad.buttons[7].value = 0
      })
    },
    () => press(8, 280)
  )
  await press(3, 220)
  await visible('[data-cabin-view="console"][aria-pressed="true"]')
  await press(1, 200)
  await visible('[data-cabin-open]:focus')
  await press(1, 200)
  await visible('.home')
  console.log('PASS right stick, trigger zoom, reset and Y view cycle in the garage')
  await press(0, 650)
  await visible('.event-screen')
  // Navigate to the last Arcade item, then switch categories without
  // letting a horizontal press slip into the row underneath.
  for (const i of [14, 12, 12, 0]) await press(i, 150)
  await checkEventModes(page, '破碎空间')
  for (const i of [12, 0]) await press(i, 150)
  await checkEventModes(page, '计时挑战')
  for (const i of [14, 0]) await press(i, 150)
  await checkEventModes(page, '破碎空间')
  for (const i of [13, 0, 1, 0]) await press(i, 150)
  await checkEventModes(page, '街头竞速')
  await press(14, 150)
  await press(0, 150)
  await visible('.danger-switch')
  for (const direction of [14, 14, 12, 12, 12]) await press(direction, 150)
  assert.equal(await page.locator('.danger-switch:focus').count(), 1)
  await press(0, 150)
  assert.equal((await profile()).event.danger, true)
  await press(9, 430)
  await visible('.hud.storm')
  await running()
  await press(7, 850)
  assert.equal(await text('.desktop-controls .accelerate kbd'), 'RT')
  await page.waitForFunction(() => +document.querySelector('.speed').textContent > 18)
  const controls = await drivingControls(page)
  for (const camera of [1, 2, 3]) {
    await press(3, 240)
    assert.equal((await profile()).settings.camera, camera)
    assert.deepEqual(await drivingControls(page), controls)
  }
  await visible('.hud.cockpit')
  await press(9, 760)
  await visible('.pause-menu')
  await press(13, 180)
  assert.equal(await page.evaluate(() => document.activeElement.innerText.trim()), '重新开始')
  await press(0, 300)
  await visible('.hud-ready.cockpit')
  assert.equal((await profile()).stats.starts, 0)
  await press(9, 360)
  await visible('.pause-menu')
  await press(0, 510)
  await visible('.hud')
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await visible('.pause-menu')
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await page.getByRole('button', { name: '重新开始' }).evaluate(button => {
    button.click()
    window.dispatchEvent(new Event('blur'))
  })
  await visible('.pause-menu')
  assert.match(await page.locator('.pause-menu').innerText(), /00:00\.000/)
  await page.close()
  console.log('PASS simulated gamepad, accelerator trigger, Y cockpit, long press, retry and blur')
}

function seconds(value) {
  const [, minutes, remainder] = value.match(/(\d+):(\d+\.\d+)/)
  return 60 * Number(minutes) + Number(remainder)
}

async function checkReplayJump(page, at) {
  await page.waitForSelector('.replay')
  await page.keyboard.press('Space')
  const time = Number(await page.getByRole('slider', { name: '回放进度' }).inputValue())
  const start = Math.max(0, at - 3)
  assert.ok(time >= start - 0.005 && time < start + 1.5, 'Expected replay near ' + start + ', got ' + time)
  await page.getByRole('button', { name: '播放回放', exact: true }).waitFor()
}

// Opt-in real-time lap, using the same steering assistance and automatic throttle
// available to players. No control over the simulation clock or saved profile.
async function timeTrial() {
  const { page, click, key, visible, profile } = await setup([1280, 720])
  const model = Number(process.argv.find(arg => arg.startsWith('--car='))?.split('=')[1] ?? 0)
  assert.ok(Number.isInteger(model) && model >= 0 && model < (await page.locator('.car-dots i').count()))
  for (let i = 0; i < model; i++) await click('下一辆赛车')
  await click('游戏设置')
  await page.locator('.tab-list button').last().click()
  await click('增强')
  assert.ok(await page.getByRole('switch', { name: '自动油门' }).isChecked())
  await key('Escape')
  await click('开始竞速')
  await click('训练模式')
  await click('计时挑战')
  const voice = await watchVoice(page)
  await click('开始比赛')
  await visible('.hud')
  if (model === 8) assert.equal(await page.locator('.gear').innerText(), 'D')
  await page.waitForSelector('.results', { timeout: 160000 })
  const calls = await voice.evaluate(p => p.count)
  assert.ok(calls >= 14, 'Expected live co-driver calls on Neon Central')
  const saved = await profile()
  assert.equal(saved.stats.starts, 1)
  assert.equal(await page.locator('.sector-times button:disabled').count(), 3)
  const best = saved.records['0-time'].time
  assert.equal(saved.records['0-time'].car, model)
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('nightrush.v1.r12.ghost.0')).model), model)
  assert.ok(best > 0 && best < 120)
  await click('赛事回放')
  await visible('.replay')
  await key('Space')
  const cursor = page.getByRole('slider', { name: '回放进度' })
  const start = Number(await cursor.inputValue())
  await key('ArrowRight')
  assert.ok(Math.abs(Number(await cursor.inputValue()) - start - 5) < 0.001)
  for (let i = 0; i < 4; i++) await key('c')
  await page.getByText('自由环绕', { exact: true }).waitFor()
  await key('v')
  await visible('.photo-actions')
  await key('Escape')
  await visible('.replay')
  await key('Escape')
  await visible('.results')
  assert.equal(await voice.evaluate(p => p.count), calls, 'Speech during replay')
  assert.deepEqual(await profile(), saved)
  await page.reload()
  await visible('.home')
  await key('Space')
  await visible('.time-gap')
  assert.deepEqual(await profile(), saved)
  // Deliberately lose time in sector two against the stored personal ghost.
  await page.waitForFunction(
    () => parseInt(document.querySelector('.solo-figure b').textContent) >= 40,
    undefined,
    { timeout: 80000 }
  )
  await page.keyboard.down('s')
  await page.waitForTimeout(1350)
  await page.keyboard.up('s')
  await page.waitForSelector('.results', { timeout: 160000 })
  const second = await profile()
  assert.equal(second.stats.starts, 2)
  assert.deepEqual(second.records, saved.records)
  const sectors = page.locator('.sector-times button')
  assert.equal(await sectors.locator('small').count(), 3)
  const lost = page.locator('.sector-times .lost')
  assert.match(await lost.innerText(), /S2[\s\S]*\+/)
  const first = seconds(await sectors.first().innerText())
  await lost.click()
  await checkReplayJump(page, first)
  await key('Escape')
  await visible('.results')
  assert.deepEqual(await profile(), second)
  await page.close()
  console.log(
    'PASS timed lap ' + best.toFixed(3) + 's, replay controls, photo mode, ghost and second-lap sector review'
  )
}

// Both new events deliberately share one clean profile, to catch collisions
// between their records. Event selection and retry go through the real menus.
async function formats() {
  const { page, key, visible, click, text, profile } = await setup([1280, 720])
  async function review(selector, at, label, saved) {
    await page.locator(selector).click()
    await checkReplayJump(page, at)
    await click('关键时刻')
    const moment = page.locator('.moment-sheet [data-stack] button').filter({ hasText: label }).last()
    assert.ok(Math.abs(seconds(await moment.innerText()) - at) < 0.002)
    await moment.click()
    const cursor = page.getByRole('slider', { name: '回放进度' })
    assert.ok(Math.abs(Number(await cursor.inputValue()) - at) < 0.002)
    await key('Escape')
    await visible('.results')
    assert.deepEqual(await profile(), saved)
    await click('再跑一次')
    await visible('.hud-ready')
    assert.equal(await text('.race-clock'), '00:00.000')
    assert.deepEqual(await profile(), saved)
    await key('Escape')
    await click('退出比赛')
    await click('返回赛事选择')
    await visible('.event-screen')
    assert.deepEqual(await profile(), saved)
  }

  // Keep the car stationary on the grid and allow lifting off in the duel.
  await click('游戏设置')
  await click('驾驶辅助')
  await page.getByRole('switch', { name: '自动油门' }).click()
  await key('Escape')
  await click('开始竞速')
  await click('训练模式')
  await click('末位淘汰赛')
  assert.match(await text('.cut-rules'), /30 · 50 · 70 · 90 · 110/)
  await click('开始比赛')
  await visible('.hud.knockout')
  assert.deepEqual(await page.locator('.rankings i').allTextContents(), ['04', '05', '06'])
  // Wait on the grid, so the first warning and P6 cut are deterministic.
  await page.waitForSelector('.cut-warning.danger', { timeout: 80000 })
  assert.match(await text('.cut-warning'), /你 末位[\s\S]*距安全位 \d+ m/)
  assert.match(await text('.cut-timer.urgent b'), /^0[1-5]$/)
  await visible('.results')
  assert.match(await text('.pb-status'), /第 1 轮出局/)
  const knockout = await profile()
  assert.equal(knockout.stats.starts, 1)
  assert.deepEqual(Object.keys(knockout.records), ['0-elimination-1'])
  const cut = knockout.records['0-elimination-1']
  assert.equal(cut.value, 6)
  assert.equal(cut.time, 30)
  await review('.cut-list button', 30, /你 淘汰 · P6/, knockout)
  console.log('PASS elimination warning, P6 cut, replay marker, retry and single reward')

  await page.locator('.track-button').nth(1).click()
  await click('宿敌对决')
  for (const name of ['KIRA', '零介', '阿焰', 'VEX', 'SORA']) {
    await click(name)
    assert.equal(await text('.rival-picker strong'), name)
  }
  assert.match(await text('.rival-picker p'), /末段桥面/)
  await page.locator('.track-button').nth(2).click()
  assert.doesNotMatch(await text('.rival-picker p'), /末段桥面/)
  await click('零介')
  assert.match(await text('.rival-picker p'), /隧道连续变向/)
  await page.locator('.track-button').nth(1).click()
  await click('SORA')
  await click('1 圈')
  await click('开始比赛')
  await visible('.duel-gap')
  assert.match(await text('.duel-gap'), /SORA[\s\S]*并排/)
  assert.deepEqual(await page.locator('.rankings i').allTextContents(), ['01', '02'])
  // Take the lead under boost, then lift so SORA has to pass on the road.
  await page.keyboard.down('w')
  await page.keyboard.down('Shift')
  await page.waitForFunction(() => +document.querySelector('.speed').textContent > 140, undefined, {
    timeout: 25000,
  })
  assert.match(await text('.duel-gap'), /领先 SORA/)
  await page.keyboard.up('Shift')
  await page.keyboard.up('w')
  await page.locator('.duel-gap').filter({ hasText: '落后 SORA' }).waitFor({ timeout: 25000 })
  await page.waitForSelector('.results', { timeout: 160000 })
  assert.match(await text('.result-caption'), /赤霞湾[\s\S]*宿敌对决[\s\S]*SORA/)
  assert.equal(await text('.duel-title'), '惜败')
  const decision = await text('.duel-decision button')
  assert.match(decision, /被反超/)
  const duel = await profile()
  assert.equal(duel.stats.starts, 2)
  assert.ok(duel.xp > knockout.xp)
  assert.equal(duel.records['1-duel-1-1-3'].value, 2)
  assert.equal(Object.keys(duel.records).length, 2)
  assert.deepEqual(duel.records['0-elimination-1'], cut)
  assert.equal(duel.cup, null)
  await review('.duel-decision button', seconds(decision), /SORA 反超/, duel)
  await page.reload()
  await visible('.home')
  assert.deepEqual(await profile(), duel)
  await click('车手档案')
  assert.equal(await page.locator('.pb-track .has-score').count(), 0)
  await click('对抗赛事')
  assert.equal(await page.locator('.pb-track .has-score').count(), 2)
  const entry = page.getByRole('button', { name: '赤霞湾 · 宿敌对决 · 惜败', exact: true })
  assert.match(await entry.innerText(), /SORA · 标准 · 1 圈/)
  await click('霓虹中环 · 末位淘汰赛 · 第 6 名')
  await visible('.event-screen')
  await checkEventModes(page, '末位淘汰赛')
  assert.equal((await profile()).event.mode, 'elimination')
  assert.equal((await profile()).event.course, 0)
  assert.deepEqual((await profile()).records, duel.records)
  await page.close()
  console.log('PASS five opponents, SORA lead change, replay marker, separate records and retry')
}

try {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    headless: true,
    args: ['--enable-gpu', '--mute-audio'],
  })
  const lap = process.argv.includes('--lap')
  const onlyFormats = process.argv.includes('--formats') && !lap
  if (!onlyFormats) {
    await languages()
    await upgrade()
    await keyboard()
    await menuTouch()
    await touch()
    await customControls()
    await controller()
  }
  if (lap) await timeTrial()
  if (lap || onlyFormats) await formats()
  assert.deepEqual(faults, [])
} finally {
  if (faults.length) console.error(faults)
  await browser?.close()
  await server.close()
}
