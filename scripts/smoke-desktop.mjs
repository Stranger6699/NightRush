// Exercise the packaged WebView2 app without a test build or fixed debugging port.
// Usage: node scripts/smoke-desktop.mjs [--exe path/to/NightRush.exe] [--lap] [--car=4] [--aurora | --danger | --rift]
// Add --docs to --lap with a fresh profile to refresh the Windows screenshots.
// Add --legacy-fixture .qa/path/to/synthetic-APPDATA to test migration.
// Add --previous-exe path/to/V1.1/NightRush.exe to create a real isolated
// WebView2 database with a synthetic driver, then upgrade in place or import into an RC.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { lstat, mkdir, mkdtemp, readdir, readFile, realpath, rm, unlink, writeFile } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { base as root, destination, release } from './distribution.mjs'

const { values } = parseArgs({
  options: {
    exe: { type: 'string' },
    lap: { type: 'boolean' },
    aurora: { type: 'boolean' },
    danger: { type: 'boolean' },
    rift: { type: 'boolean' },
    car: { type: 'string' },
    docs: { type: 'boolean' },
    'legacy-fixture': { type: 'string' },
    'previous-exe': { type: 'string' },
  },
})
if (values.docs) {
  assert.ok(values.lap && !values['previous-exe'] && !values['legacy-fixture'], '文档截图需要 --lap 和全新测试档')
}
const exe = await realpath(resolve(values.exe ?? join(destination, 'NightRush.exe')))
assert.equal(process.platform, 'win32')
assert.match(exe, /\.exe$/i)
assert.ok(!(await lstat(join(dirname(exe), 'resources/app.asar')).catch(() => null)), '请先构建 Tauri 版')
const qa = join(root, '.qa')
await mkdir(qa, { recursive: true })
assert.equal(await realpath(qa), qa)
const out = await mkdtemp(join(qa, 'desktop-'))
const data = await mkdtemp(join(out, 'data-'))
const roaming = join(data, 'Roaming')
const local = join(data, 'Local')
const stableProfile = join(local, 'com.nightrush.game')
const profile = release === join(root, 'release') ? stableProfile : join(data, 'WebView')
await mkdir(roaming)
await mkdir(local)
console.log('Desktop executable:', exe)
console.log('Desktop screenshots:', out)

function launch(folder, program = exe) {
  return spawn(program, [], {
    cwd: dirname(program),
    stdio: 'inherit',
    env: {
      ...process.env,
      APPDATA: roaming,
      LOCALAPPDATA: local,
      WEBVIEW2_USER_DATA_FOLDER: folder,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=0 --mute-audio',
    },
  })
}

// Only use the browser UUID written to this run's own new data folder. Never
// enumerate browsers or attach to an existing port on the player's computer.
let previousEndpoint
async function connect(child, folder) {
  const portFile = join(folder, 'EBWebView/DevToolsActivePort')
  const deadline = Date.now() + 45000
  while (Date.now() < deadline) {
    assert.equal(child.exitCode, null, '游戏已关闭，请先退出其他 NightRush 实例')
    const endpoint = await readFile(portFile, 'utf8').catch(() => '')
    const match = /^(\d+)\r?\n(\/devtools\/browser\/[\da-f-]{36})$/i.exec(endpoint.trim())
    if (match && endpoint !== previousEndpoint) {
      previousEndpoint = endpoint
      return chromium.connectOverCDP('ws://127.0.0.1:' + match[1] + match[2], {
        noDefaults: true,
        artifactsDir: out,
        timeout: 15000,
      })
    }
    await delay(100)
  }
  throw new Error('WebView2 未在测试目录生成调试端口 ' + portFile)
}

const click = (page, name) => page.getByRole('button', { name, exact: true }).click()
const visible = (page, selector) => page.locator(selector).waitFor({ state: 'visible' })
const screenshot = (page, name) => page.screenshot({ path: join(out, name + '.png') })
const readSave = page => page.evaluate(() => JSON.parse(localStorage.getItem('nightrush.v1.r12')))
const readV11 = page =>
  page.evaluate(() => [localStorage.getItem('nightrush.v1'), localStorage.getItem('nightrush.v1.ghost.0')])

async function documentScreen(page, name) {
  await page.mouse.move(1, 1)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(450)
  await page.screenshot({ path: join(root, 'docs/screens', name + '.jpg'), quality: 93, animations: 'disabled' })
}

async function documentMenus(page) {
  for (const english of [true, false]) {
    await click(page, english ? 'English' : '中文')
    const suffix = english ? '-en' : ''
    await documentScreen(page, 'title' + suffix)
    for (const [zh, en, selector, name] of [
      ['我的车库', 'Garage', '.garage', 'garage'],
      ['巡回锦标赛', 'Grand Prix', '.cup', 'cup'],
      ['开始竞速', 'Race', '.event-screen', 'events'],
    ]) {
      await click(page, english ? en : zh)
      await visible(page, selector)
      await documentScreen(page, name + suffix)
      await page.keyboard.press('Escape')
      await visible(page, '.home')
    }
  }
}

// The fixture is a synthetic Electron file:// profile, never the player's
// APPDATA. Compare the copied database byte for byte after both launches.
async function stageLegacy(folder) {
  const db = 'NightRush/Local Storage/leveldb'
  const source = await realpath(resolve(folder, db))
  assert.ok(source.startsWith(qa + sep), '只接受工程 .qa 内的合成 Electron 测试档案')
  const target = join(roaming, db)
  await mkdir(target, { recursive: true })
  const contents = new Map()
  for (const entry of await readdir(source, { withFileTypes: true })) {
    assert.ok(entry.isFile())
    const bytes = await readFile(join(source, entry.name))
    await writeFile(join(target, entry.name), bytes, { flag: 'wx' })
    contents.set(entry.name, bytes)
  }
  return async () => {
    assert.equal((await readdir(target)).length, contents.size)
    for (const [name, bytes] of contents) assert.ok((await readFile(join(target, name))).equals(bytes))
    console.log('PASS legacy database remains unchanged after both launches')
  }
}

async function stageStable(program) {
  const previous = await realpath(resolve(program))
  assert.match(previous, /\.exe$/i)
  assert.notEqual(previous, exe)
  let oldKeys
  await runGame(
    async page => {
      await page.addInitScript(() => {
        localStorage.setItem(
          'nightrush.v1',
          JSON.stringify({
            name: '测试档案11',
            xp: 4217,
            car: 2,
            garage: [{ paint: 4 }],
            cup: { difficulty: 1, model: 2, rounds: [[1, 0, 3, 2, 5, 4]] },
            records: { '0-time': { time: 48.25, value: 48.25, car: 2, medal: 2, date: 123 } },
            settings: { muted: false, steering: 115 },
          })
        )
        localStorage.setItem(
          'nightrush.v1.ghost.0',
          JSON.stringify({ model: 2, time: 48.25, samples: Array.from({ length: 15000 }, (_, i) => i % 20000) })
        )
      })
      await page.reload()
      await visible(page, '.home')
      assert.match(await page.locator('.identity').innerText(), /测试档案11/)
      // Let V1.1 save the full normalized profile before taking the snapshot.
      await page.keyboard.press('m')
      oldKeys = await readV11(page)
      const previousSave = JSON.parse(oldKeys[0])
      assert.equal(previousSave.settings.muted, true)
      assert.equal(previousSave.rules, undefined)
      assert.equal(await readSave(page), null)
    },
    stableProfile,
    previous
  )
  // A stable upgrade writes new keys in the same database. Only an RC
  // should leave the entire V1.1 database byte-for-byte unchanged.
  if (profile === stableProfile) return { oldKeys }
  const db = join(stableProfile, 'EBWebView/Default/Local Storage/leveldb')
  const bytes = async () =>
    Promise.all(
      (await readdir(db))
        .sort()
        .filter(name => /^(?:CURRENT|MANIFEST-\d+|\d+\.(?:log|ldb))$/.test(name))
        .map(async name => [name, await readFile(join(db, name))])
    )
  const before = await bytes()
  assert.ok(before.length >= 3)
  async function checkDatabase() {
    assert.deepEqual(await bytes(), before)
    console.log('PASS stable WebView2 database unchanged after both launches')
  }
  return { checkDatabase }
}

async function checkLegacy(page) {
  const p = await readSave(page)
  assert.equal(p?.name, values['previous-exe'] ? '测试档案11' : '合成档案🌙')
  if (values['previous-exe']) {
    assert.deepEqual(p.cup, { difficulty: 1, model: 2, rounds: [[1, 0, 3, 2, 5, 4]] })
    assert.equal(p.settings.steering, 115)
  }
  assert.equal(p.xp, 4217)
  assert.equal(p.car, 2)
  assert.equal(p.settings.muted, true)
  assert.equal(p.garage[0].paint, 4)
  assert.equal(p.rules, '1.2')
  assert.equal(p.archive['0-time'].time, 48.25)
  assert.equal(p.records['0-time'], undefined)
  const ghosts = await page.evaluate(() => [
    JSON.parse(localStorage.getItem('nightrush.v1.ghost.0'))?.samples?.length,
    localStorage.getItem('nightrush.v1.ghost.1'),
    localStorage.getItem('nightrush.v1.ghost.4'),
  ])
  assert.deepEqual(ghosts, [15000, null, null])
  console.log('PASS migrated profile, garage, settings, record and valid ghost')
}

async function runGame(test, folder = profile, program = exe) {
  const child = launch(folder, program)
  const faults = []
  let browser, page
  try {
    await once(child, 'spawn')
    browser = await connect(child, folder)
    const [context] = browser.contexts()
    page = context.pages()[0] ?? (await context.waitForEvent('page'))
    page.setDefaultTimeout(30000)
    page.on('pageerror', e => faults.push(e.message))
    page.on('console', m => {
      if (m.type() === 'error') faults.push(m.text())
    })
    await page.waitForURL(/^https?:\/\/tauri\.localhost\/(?:index\.html)?$/)
    await page.bringToFront()
    await visible(page, '.home, .load-error')
    assert.equal(await page.locator('.load-error').count(), 0, await page.locator('body').innerText())
    await visible(page, '.home')
    if (program === exe) {
      if ((await page.locator('html').getAttribute('lang')) !== 'en') await click(page, 'English')
      await visible(page, '[aria-label="How to Play"]')
      await click(page, '中文')
      // Simulate no connection inside this test WebView only. All scripts,
      // fonts and Ogg files must remain available after a fresh navigation.
      await context.setOffline(true)
      await page.reload({ waitUntil: 'domcontentloaded' })
      assert.equal(await page.evaluate(() => navigator.onLine), false)
      await visible(page, '.home')
      assert.equal(await page.locator('html').getAttribute('lang'), 'zh-CN')
      console.log('PASS language switch and persistence')
      console.log('PASS standalone game reload with WebView network offline')
    }
    await test(page)
    await click(page, '退出游戏')
    await visible(page, '[role="alertdialog"]')
    const closed = once(child, 'exit', { signal: AbortSignal.timeout(15000) })
    const [exit] = await Promise.all([
      closed,
      click(page, '退出游戏').catch(error => {
        if (!page.isClosed()) throw error
      }),
    ])
    assert.equal(exit[0], 0)
    assert.deepEqual(faults, [])
  } catch (error) {
    if (faults.length) console.error(faults)
    if (page && !page.isClosed()) await screenshot(page, 'failure').catch(() => {})
    throw error
  } finally {
    await browser?.close().catch(() => {})
    if (child.exitCode === null && child.pid) child.kill()
  }
}

async function desktop(page) {
  const size = await page.locator('canvas.game-canvas').evaluate(canvas => {
    const gl = canvas.getContext('webgl2')
    if (!gl || gl.isContextLost()) throw new Error('WebGL 2 unavailable')
    return [gl.drawingBufferWidth, gl.drawingBufferHeight]
  })
  assert.ok(size[0] >= 320 && size[1] >= 180)
  await screenshot(page, 'home')
  const other = launch(join(data, 'Second'))
  try {
    const [code] = await once(other, 'exit', { signal: AbortSignal.timeout(15000) })
    assert.equal(code, 0)
  } finally {
    if (other.exitCode === null && other.pid) other.kill()
  }
  assert.equal(await page.evaluate(() => window.nightDesktop.isFullscreen()), false)
  const initial = await page.evaluate(() => [innerWidth, innerHeight])
  for (const key of ['f', 'F11', 'Alt+Enter']) {
    for (const full of [true, false]) {
      await page.keyboard.press(key)
      await visible(page, full ? '[aria-label="退出全屏"]' : '[aria-label="全屏"]')
      await page.waitForFunction(
        ([full, w, h]) => {
          const width = full ? screen.width : w
          const height = full ? screen.height : h
          return Math.abs(innerWidth - width) <= 2 && Math.abs(innerHeight - height) <= 2
        },
        [full, ...initial]
      )
      assert.equal(await page.evaluate(() => window.nightDesktop.isFullscreen()), full)
    }
  }
  console.log('PASS WebGL 2', size.join('×'), 'single instance, F / F11 / Alt+Enter fullscreen and restore')
}

async function radio(page) {
  // Music loading deliberately tolerates decoding errors. Observe actual
  // looping stereo buffers, so a missing Ogg file can't pass silently.
  await page.evaluate(() => {
    const start = AudioBufferSourceNode.prototype.start
    window.testSongs = []
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args)
      if (this.loop && this.buffer?.numberOfChannels === 2 && this.buffer.duration > 90) {
        window.testSongs.push(Math.round(this.buffer.duration))
        if (window.testSongs.length === 3) AudioBufferSourceNode.prototype.start = start
      }
    }
  })
  if (values['legacy-fixture'] || values['previous-exe']) await page.keyboard.press('m')
  else {
    await page.keyboard.press('h')
    await page.keyboard.press('Escape')
  }
  for (let i = 1; i <= 3; i++) {
    if (i > 1) await page.keyboard.press('n')
    await page.waitForFunction(n => window.testSongs.length >= n, i)
  }
  const songs = await page.evaluate(() => window.testSongs)
  assert.equal(new Set(songs).size, 3)
  console.log('PASS Web Audio decoded and started three local stereo loops (seconds)', songs)
}

async function capture(page) {
  await click(page, '拍照模式')
  await visible(page, '.photo-actions')
  // Observe the normal X shortcut. Send the original bytes to the real Rust
  // command and keep its exact return path. Never scan the player's album.
  await page.evaluate(() => {
    const desktop = window.nightDesktop
    window.nightDesktop = {
      ...desktop,
      async savePhoto(png) {
        window.nightDesktop = desktop
        const file = await desktop.savePhoto(png)
        window.testPhoto = { file, png }
        return file
      },
    }
  })
  const start = Date.now()
  await page.keyboard.press('x')
  await page.waitForFunction(() => !!window.testPhoto)
  const { file, png } = await page.evaluate(() => window.testPhoto)
  assert.ok(file && isAbsolute(file) && basename(dirname(file)) === 'NightRush')
  assert.match(basename(file), /^NightRush-[\dTZ-]+-[a-f\d]+\.png$/)
  assert.match(png, /^data:image\/png;base64,/)
  const info = await lstat(file)
  assert.ok(info.isFile() && info.birthtimeMs >= start - 1000)
  assert.equal(await realpath(file), file)
  const bytes = Buffer.from(png.split(',')[1], 'base64')
  assert.ok((await readFile(file)).equals(bytes), '照片必须和本次拍照生成的数据一致')
  const image = sharp(bytes)
  const { format, width, height } = await image.metadata()
  assert.ok(format === 'png' && width >= 320 && height >= 180)
  assert.ok(
    (await image.stats()).channels.slice(0, 3).some(c => c.stdev > 8),
    '拍照画面为空'
  )
  // Pictures may be on another drive. Verify the copy before removing only
  // the new, byte-matched file from this call, leaving every other file alone.
  const target = join(out, 'photo.png')
  await writeFile(target, bytes, { flag: 'wx' })
  assert.ok((await readFile(target)).equals(bytes))
  assert.equal((await lstat(file)).ino, info.ino)
  await unlink(file)
  await page.keyboard.press('Escape')
  await visible(page, '.pause-menu')
  console.log('PASS photo mode, Rust PNG export and nonblank image', width + '×' + height)
}

async function returnHome(page) {
  await click(page, '退出比赛')
  await click(page, '返回赛事选择')
  await visible(page, '.event-screen')
  await page.keyboard.press('Escape')
  await visible(page, '.home')
}

async function race(page) {
  if (values.car !== undefined) {
    const model = Number(values.car)
    await click(page, '我的车库')
    await visible(page, '.garage')
    const cars = page.locator('.car-tab')
    assert.ok(Number.isInteger(model) && model >= 0 && model < (await cars.count()), 'Unknown garage slot')
    await cars.nth(model).click()
    await click(page, '完成改装')
    await visible(page, '.home')
    assert.equal((await readSave(page)).car, model)
    console.log('PASS garage selection', await page.locator('.quick-details').innerText())
  }
  await click(page, '车手档案')
  await click(page, '编辑车手名')
  await page.getByRole('textbox').fill('极夜车手07')
  await click(page, '保存车手名')
  await page.keyboard.press('Escape')
  if (values.rift) {
    assert.ok(!values.aurora && !values.danger, 'Shattered Space draws its own tracks')
    await click(page, '游戏设置')
    await page.locator('.tab-list button').last().click()
    await click(page, '增强')
    await page.keyboard.press('Escape')
  }
  await click(page, '开始竞速')
  await click(page, '娱乐模式')
  assert.equal(await page.locator('.event-mode .segment button').count(), 3)
  await click(page, values.rift ? '破碎空间' : '街头竞速')
  await click(page, '1 圈')
  if (values.rift) {
    assert.equal(await page.locator('.rift-pool img').count(), 5)
    assert.equal(await page.locator('.track-button,.danger-switch').count(), 0)
    await screenshot(page, 'rift-setup')
  }
  if (values.aurora || values.danger) {
    await click(page, '极光山口')
    if (values.danger) await click(page, '危险模式')
    assert.match(await page.locator('.event-stats').innerText(), /12\.00 km/)
    await screenshot(page, 'aurora')
  }
  await click(page, '开始比赛')
  await visible(page, '.hud')
  if (values.aurora || values.danger) {
    assert.equal((await readSave(page)).event.course, 4)
    assert.equal(await page.locator('.hud.storm').count(), Number(!!values.danger))
    await visible(page, '.hud-map .elevation')
  }
  const digits = await page.locator('.speed').evaluate(el => ({
    value: el.textContent,
    oneLine: el.getBoundingClientRect().height < parseFloat(getComputedStyle(el).fontSize) * 1.2,
  }))
  assert.deepEqual(digits, { value: '000', oneLine: true })
  await page.keyboard.down('w')
  await page.waitForFunction(() => Number(document.querySelector('.speed')?.textContent) >= 65)
  await page.keyboard.down('Shift')
  await visible(page, '.tacho.boost')
  await screenshot(page, 'race')
  if (values.docs) await documentScreen(page, 'sprint')
  if (values.rift) {
    const track = page.locator('.rift-lap strong')
    const from = await track.innerText()
    const cue = page.locator('.rift-call strong')
    await cue.waitFor({ timeout: 180000 })
    const to = await cue.innerText()
    assert.notEqual(from, to)
    await screenshot(page, 'rift-approach')
    await page.locator('.rift-marker.crossed').first().waitFor({ state: 'attached' })
    assert.equal(await track.innerText(), to)
    await screenshot(page, 'rift-exit')
    console.log('PASS desktop crossing', from, '→', to)
  }
  for (let i = 0; i < 3; i++) await page.keyboard.press('c')
  await visible(page, '.hud.cockpit')
  await page.waitForTimeout(350)
  await screenshot(page, 'cockpit')
  await page.keyboard.down('q')
  await page.waitForTimeout(230)
  await screenshot(page, 'rear')
  await page.keyboard.up('q')
  assert.equal((await readSave(page)).settings.camera, 3)
  await page.keyboard.press('Escape')
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  await visible(page, '.pause-menu')
  const clock = page.locator('.pause-menu p span')
  const time = await clock.innerText()
  await capture(page)
  assert.equal(await clock.innerText(), time)
  await returnHome(page)
  console.log('PASS profile, start, accelerate, nitro, pause and exit race')
}

async function lap(page) {
  await click(page, '游戏设置')
  await page.locator('.tab-list button').last().click()
  await click(page, '增强')
  const autoGas = page.getByRole('switch', { name: '自动油门' })
  if (!(await autoGas.isChecked())) await autoGas.click()
  await page.keyboard.press('Escape')
  await click(page, '开始竞速')
  await click(page, '训练模式')
  assert.equal(await page.locator('.event-mode .segment button').count(), 4)
  await click(page, '计时挑战')
  await click(page, '开始比赛')
  await page.locator('.results').waitFor({ timeout: 180000 })
  const best = (await readSave(page)).records['0-time'].time
  if (values.car !== undefined) assert.equal((await readSave(page)).records['0-time'].car, Number(values.car))
  assert.ok(best > 0 && best < 120)
  await click(page, '赛事回放')
  await visible(page, '.replay')
  await page.keyboard.press('Space')
  const slider = page.getByRole('slider', { name: '回放进度' })
  const start = Number(await slider.inputValue())
  await page.keyboard.press('ArrowRight')
  assert.ok(Math.abs(Number(await slider.inputValue()) - start - 5) < 0.001)
  await page.keyboard.press('c')
  await screenshot(page, 'replay')
  if (values.docs) {
    await page.keyboard.press('c')
    await documentScreen(page, 'replay')
  }
  await page.keyboard.press('Escape')
  await visible(page, '.results')
  await page.keyboard.press('Escape')
  await visible(page, '.home')
  console.log('PASS real-time trial', best.toFixed(3) + 's, replay, seek and camera')
}

let saved
try {
  const checkDatabase = values['legacy-fixture'] && (await stageLegacy(values['legacy-fixture']))
  const previous = values['previous-exe'] && (await stageStable(values['previous-exe']))
  await runGame(async page => {
    if (checkDatabase || previous) await checkLegacy(page)
    if (previous?.oldKeys) assert.deepEqual(await readV11(page), previous.oldKeys)
    await radio(page)
    if (values.docs) await documentMenus(page)
    await desktop(page)
    await race(page)
    if (values.lap) await lap(page)
    saved = await readSave(page)
    assert.equal(saved.name, '极夜车手07')
    assert.equal(saved.stats.starts, values.lap ? 1 : 0)
  })
  await runGame(async page => {
    assert.deepEqual(await readSave(page), saved)
    if (previous?.oldKeys) {
      assert.deepEqual(await readV11(page), previous.oldKeys)
      console.log('PASS in-place upgrade preserved the V1.1 profile and ghost across restart')
    }
    // A new lap must survive restart without overwriting an imported ghost.
    const times = await page.evaluate(() =>
      ['nightrush.v1.ghost.0', 'nightrush.v1.r12.ghost.0'].map(
        key => JSON.parse(localStorage.getItem(key))?.time ?? null
      )
    )
    assert.deepEqual(times, [
      checkDatabase || previous ? 48.25 : null,
      values.lap ? saved.records['0-time'].time : null,
    ])
    assert.equal(saved.settings.camera, 3)
    assert.match(await page.locator('.identity').innerText(), /极夜车手07/)
    if (values.lap) {
      await page.keyboard.press('Space')
      await visible(page, '.time-gap')
      await page.keyboard.press('Escape')
      await returnHome(page)
    }
  })
  if (checkDatabase) await checkDatabase()
  await previous?.checkDatabase?.()
  console.log('PASS normal exit and persistence after process restart' + (values.lap ? ', ghost car' : ''))
} finally {
  if ((await realpath(data)) === data && dirname(data) === out && basename(data).startsWith('data-')) {
    await rm(data, { recursive: true, maxRetries: 8, retryDelay: 250 })
  }
}
