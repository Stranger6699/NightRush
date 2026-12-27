import assert from 'node:assert/strict'
import { once } from 'node:events'
import { chromium, type Page } from 'playwright-core'
import { WebSocket } from 'ws'
import { startServer } from '../server/host'
import { courses, paints } from '../src/game/catalog'
import { defaultProfile, profileKey } from '../src/game/profile'
import { carIds, parseServer, RULES, type Room } from '../src/net/protocol'
import { raceSeed, Simulation } from '../src/net/simulation'

const rift = process.argv.includes('--rift')
const danger = !rift && process.argv.includes('--danger')
const aurora = !rift && (danger || process.argv.includes('--aurora'))
const server = await startServer({ host: '127.0.0.1', port: 0, webPort: 0, publicUrl: 'wss://race.example.org/ws' })
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  headless: true,
  args: ['--enable-gpu', '--mute-audio'],
})
const errors: string[] = []
let connections = 0
const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click()
const profile = (p: Page) => p.evaluate(k => localStorage.getItem(k), profileKey)
const pages: Page[] = []
const grids = new Map<Page, Room>()
// Same body color, different trim. Neither car is the initial R7.
const jobs = {
  XR: { paint: 8, glow: 4, wheels: 3, decals: 0 },
  H1: { paint: 8, glow: 1, wheels: 0, decals: 2 },
}
const capture = (p: Page, label: string) =>
  process.argv.includes('--capture')
    ? p.screenshot({ path: '.qa/online/' + label + '.png', animations: 'disabled' })
    : undefined

async function joinOlderClient(code: string, rules: string, passOnly = false) {
  const socket = new WebSocket('ws://127.0.0.1:' + server.port + '/ws')
  await once(socket, 'open')
  socket.send(JSON.stringify({ type: 'hello', protocol: 1, rules }))
  const join = { type: 'join', requestId: '1', name: 'Guest', car: 'GT', code, aurora: passOnly || undefined }
  socket.send(JSON.stringify(join))
  return () => {
    socket.send(JSON.stringify({ type: 'leave', requestId: '2' }))
    socket.close()
  }
}

async function checkCatalog(page: Page, code: string) {
  const count = page.locator('.car-count span')
  const current = page.locator('.car-profile h2 b')
  const leaveSix = await joinOlderClient(code, '1.2.2-online.2')
  await count.filter({ hasText: '/ 06' }).waitFor()
  assert.equal(await current.innerText(), 'R7')
  await page.keyboard.press('ArrowLeft')
  assert.equal(await current.innerText(), 'LM')
  const leaveThree = await joinOlderClient(code, '1.2.2-online.1')
  await count.filter({ hasText: '/ 03' }).waitFor()
  assert.equal(await current.innerText(), 'R7')
  await page.keyboard.press('ArrowLeft')
  assert.equal(await current.innerText(), 'GT')
  await capture(page, 'car-mixed')
  leaveThree()
  await count.filter({ hasText: '/ 06' }).waitFor()
  leaveSix()
  await count.filter({ hasText: '/ 09' }).waitFor()
  assert.equal(await current.innerText(), 'GT')
}
const waitDriver = async (page: Page, car: string) => {
  await page.locator('.net-member .room-spec b').filter({ hasText: car }).first().waitFor()
}
const checkFit = async (page: Page) => {
  // Chromium can report the new viewport before applying its container queries.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const clipped = await page.evaluate(() =>
    Array.from(
      document.querySelectorAll(
        '.net, .net-roomhead, .net-content, .room-actions, .room-car-picker, .net-settings, .danger-switch'
      )
    )
      .filter(el => el.scrollWidth > el.clientWidth + 2)
      .map(el => el.className)
  )
  assert.deepEqual(clipped, [])
}
async function checkDangerPreview(page: Page) {
  assert.equal(await page.locator('.danger-switch').getAttribute('aria-pressed'), 'true')
  const source = await page.locator('.setup-preview > img').evaluate(async (img: HTMLImageElement) => {
    await img.decode()
    return img.currentSrc
  })
  assert.match(source, /covers\/track-4-danger\.webp/)
  await checkFit(page)
}

function routeFor(page: Page) {
  const room = grids.get(page)!
  assert.equal(room.setup.mode, 'rift')
  return new Simulation(room.setup, 'R7', raceSeed(room.raceId!)).race.rift!
}
async function checkRifts(page: Page, english: boolean) {
  const route = routeFor(page)
  const start = route.trackAt(0).course
  const player = english ? 'guest' : 'host'
  const current = page.locator('.rift-lap strong')
  assert.equal((await current.textContent())?.toLowerCase(), (english ? start.en : start.name).toLowerCase())
  const markers = page.locator('.hud.rift .rift-marker')
  const positions = await markers.evaluateAll(els => els.map(el => parseFloat((el as HTMLElement).style.left)))
  assert.equal(positions.length, route.gates.length)
  assert.ok(route.gates.every(gate => Math.abs(positions[gate.index] - 100 * gate.progress) < 0.001))
  for (const gate of route.gates) {
    const name = (english ? gate.to.course.en : gate.to.course.name).toLowerCase()
    await page.locator('.rift-call strong').filter({ hasText: name }).waitFor({ timeout: 240000 })
    const key = 'rift-' + player + '-' + (gate.index + 1)
    if (process.argv.includes('--capture')) {
      await page.waitForFunction(() => parseInt(document.querySelector('.rift-call b')?.textContent ?? '') < 75)
      await capture(page, key + '-approach')
    }
    await page.locator('.rift-marker.crossed').nth(gate.index).waitFor({ state: 'attached' })
    const actual = await page.evaluate(() => ({
      map: document.querySelector('.hud .track-map')?.getAttribute('aria-label')?.toLowerCase(),
      track: document.querySelector('.rift-lap strong')?.textContent?.toLowerCase(),
      percent: parseInt(document.querySelector('.rift-lap b')?.textContent ?? ''),
      loading: !!document.querySelector('.load-race'),
    }))
    assert.equal(actual.track, name)
    assert.ok(actual.map?.startsWith(name))
    assert.ok(Math.abs(actual.percent - gate.progress * 100) <= 3, JSON.stringify(actual))
    assert.ok(!actual.loading)
    await capture(page, key + '-exit')
    console.log('PASS', key, gate.from.course.name, '→', gate.to.course.name, actual.percent + '%')
  }
}
async function driver(name: string, english = false) {
  const page = await browser.newPage({
    locale: english ? 'en-US' : 'zh-CN',
    viewport: { width: 1024, height: 620 },
    hasTouch: english,
  })
  pages.push(page)
  page.setDefaultTimeout(20000)
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => {
    if (m.type() === 'error' || m.text().includes('THREE.WebGLProgram'))
      errors.push(m.text() + ' ' + m.location().url)
  })
  page.on('websocket', socket => {
    connections++
    socket.on('framereceived', ({ payload }) => {
      if (grids.has(page)) return
      const message = parseServer(payload.toString())
      if (message?.type === 'room' && message.room.phase === 'loading') grids.set(page, message.room)
    })
  })
  const save = defaultProfile(!danger || english)
  save.name = name
  const car = english ? 'H1' : 'XR'
  Object.assign(save.garage[carIds.indexOf(car)], jobs[car])
  Object.assign(save.settings, { assist: 2, autoGas: true, quality: 'low', fps: true })
  await page.addInitScript(({ key, data }) => localStorage.setItem(key, data), {
    key: profileKey,
    data: JSON.stringify(save),
  })
  // The websocket and the page can work even if the LAN asset whitelist
  // rejects the worker and car changes silently fall back to the UI thread.
  const [worker] = await Promise.all([page.waitForEvent('worker'), page.goto(server.webUrl!)])
  const script = await fetch(worker.url(), { method: 'HEAD' })
  assert.ok(script.ok, worker.url())
  assert.match(script.headers.get('content-type') ?? '', /javascript/)
  await page.locator('.home').waitFor()
  return page
}
try {
  if (rift) {
    for (const index of courses.keys()) {
      const url = new URL('./art/rift-' + index + '.webp', server.webUrl!)
      const res = await fetch(url)
      assert.ok(res.ok, url.toString())
      assert.match(res.headers.get('content-type') ?? '', /^image\/webp/)
      assert.ok((await res.arrayBuffer()).byteLength > 0)
    }
    console.log('PASS all five roadside rift textures served over LAN')
  }
  const host = await driver('Lin')
  const guest = await driver('Alo', true)
  const before = await Promise.all(pages.map(profile))
  await click(host, '多人联机')
  await click(host, '非局域网联机')
  await host.getByText('服务器设置', { exact: true }).waitFor()
  await host.locator('[inputmode=url]').fill('race.example.org:8787')
  await click(host, '保存并使用')
  await host.locator('.net-code').waitFor()
  await host.keyboard.press('Escape')
  await host.keyboard.press('Escape')
  await click(host, '游戏设置')
  await host.locator('.settings-screen button').filter({ hasText: '联机' }).click()
  await host.locator('[inputmode=url]').fill('other.example.org')
  await click(host, '保存并使用')
  await host.locator('.net-saved button').filter({ hasText: 'race.example.org' }).first().click()
  await host.keyboard.press('Escape')
  await host.keyboard.press('Escape')
  await host.reload()
  await click(host, '多人联机')
  await click(host, '非局域网联机')
  await host.locator('.net-code').waitFor()
  assert.match(await host.locator('.net-saved').innerText(), /race.example.org:8787/)
  assert.equal(connections, 0)
  await host.keyboard.press('Escape')
  await click(host, '局域网联机')
  await click(host, '创建房间')

  const roomCode = (page: Page) => page.locator('.net-code-tag strong').innerText()
  const code = await roomCode(host)
  assert.match(code, /^\d{6}$/)
  await click(guest, 'Multiplayer')
  await click(guest, 'LAN')
  await guest.locator('.net-code').fill(code)
  await click(guest, 'Join room')
  await guest.locator('.net-lobby').waitFor()
  assert.equal(await roomCode(guest), code)
  await host.locator('.net-member').nth(1).waitFor()
  await capture(host, 'room')
  await click(host, '准备')
  await click(guest, 'Ready')
  await click(host, '选择座驾')
  await host.locator('.model-stage canvas').waitFor()
  for (const car of carIds) {
    assert.equal(await host.locator('.car-profile h2 b').innerText(), car)
    assert.equal(await host.locator('canvas').count(), 1)
    await host.keyboard.press('ArrowRight')
  }
  await host.keyboard.press('ArrowLeft')
  assert.equal(await host.locator('.car-profile h2 b').innerText(), 'H1')
  await checkCatalog(host, code)
  await host.keyboard.press('Escape')
  await host.getByRole('button', { name: '取消准备', exact: true }).waitFor()
  assert.equal(await host.locator('.room-car b').innerText(), 'R7')
  await click(host, '选择座驾')
  await click(host, '放大预览')
  await host.locator('.model-full canvas').waitFor()
  await host.keyboard.press('ArrowLeft')
  await host.keyboard.press('ArrowLeft')
  await host.locator('.model-full strong').filter({ hasText: 'XR' }).waitFor()
  await capture(host, 'car-full')
  await host.keyboard.press('Escape')
  await host.locator('.car-preview canvas').waitFor()
  assert.equal((await host.locator('.car-livery strong').textContent())?.trim(), paints[jobs.XR.paint].name)
  await checkFit(host)
  await capture(host, 'car')
  await click(host, '使用此车')
  await waitDriver(guest, 'XR')
  await host.getByRole('button', { name: '准备', exact: true }).waitFor()
  await guest.getByRole('button', { name: 'Unready', exact: true }).waitFor()
  await guest.setViewportSize({ width: 844, height: 390 })
  await guest.getByRole('button', { name: 'Select car' }).tap()
  await guest.getByRole('button', { name: 'Previous car' }).tap()
  await guest.locator('.car-profile h2').filter({ hasText: 'H1' }).waitFor()
  assert.equal((await guest.locator('.car-livery strong').textContent())?.trim(), 'Midnight Violet')
  await checkFit(guest)
  await capture(guest, 'car-mobile')
  await guest.getByRole('button', { name: 'Use car' }).tap()
  await waitDriver(host, 'H1')
  await guest.getByRole('button', { name: 'Ready', exact: true }).waitFor()
  await guest.setViewportSize({ width: 375, height: 667 })
  await checkFit(guest)
  await capture(guest, 'room-portrait')
  await click(guest, 'Ready')
  await click(guest, 'My suggestion')
  await click(guest, 'Ember Bay')
  await click(guest, 'Aurora Pass')
  await guest.locator('.setup-preview h2').filter({ hasText: 'Aurora Pass' }).waitFor()
  if (danger) {
    await guest.locator('.danger-switch').tap()
    await checkDangerPreview(guest)
  }
  await checkFit(guest)
  await capture(guest, 'aurora-portrait')
  await click(guest, 'Dream Race')
  assert.equal(await guest.locator('.net-tracks button').count(), 4)
  assert.equal(await guest.locator('.setup-preview h2').innerText(), 'Ember Bay')
  await click(guest, 'Circuit')
  assert.equal(await guest.locator('.setup-preview h2').innerText(), 'Aurora Pass')
  if (danger) {
    await checkDangerPreview(guest)
    // A player who has the original pass can race here, but cannot accept a storm draft.
    const leaveClear = await joinOlderClient(code, RULES, true)
    await guest.locator('.setup-preview h2').filter({ hasText: 'Neon Central' }).waitFor()
    await click(guest, 'Aurora Pass')
    await guest.locator('.danger-switch:disabled').waitFor()
    await checkFit(guest)
    await capture(guest, 'aurora-locked')
    leaveClear()
    await guest.locator('.danger-switch:enabled').waitFor()
    assert.equal(await guest.locator('.danger-switch').getAttribute('aria-pressed'), 'false')
  }
  if (rift) {
    await click(guest, 'Shattered Space')
    assert.equal(await guest.locator('.danger-switch').count(), 0)
    assert.equal(await guest.locator('.net-tracks button').count(), 0)
    assert.equal(await guest.locator('.setup-preview h2').innerText(), 'Random tracks')
    await checkFit(guest)
    await capture(guest, 'rift-portrait')
  }
  // An unmodified guest with the same physics rules has only the original tracks.
  const leaveOld = await joinOlderClient(code, RULES)
  const fifth = guest.getByRole('button', { name: 'Aurora Pass', exact: true })
  await guest.getByRole('button', { name: 'Shattered Space', exact: true, disabled: true }).waitFor()
  await fifth.waitFor({ state: 'hidden' })
  assert.equal(await guest.locator('.setup-preview h2').innerText(), 'Neon Central')
  leaveOld()
  await fifth.waitFor()
  assert.ok(await guest.getByRole('button', { name: 'Shattered Space', exact: true }).isEnabled())
  await click(guest, 'Ember Bay')
  await click(guest, 'Dream Race')
  assert.equal(await guest.getByRole('button', { name: 'Dream Race' }).getAttribute('aria-pressed'), 'true')
  await checkFit(guest)
  await capture(guest, 'map-portrait')
  await click(guest, 'Send to host')
  await guest.getByRole('button', { name: 'Unready', exact: true }).waitFor()
  await guest.setViewportSize({ width: 1024, height: 620 })
  // The label changes before the button finishes transitioning to the new track cover.
  const background = () =>
    guest.locator('.room-track').evaluate(async el => {
      for (const animation of el.getAnimations()) {
        if (animation instanceof CSSTransition && animation.transitionProperty === 'background-image')
          await animation.finished
      }
      return getComputedStyle(el).backgroundImage
    })
  const circuit = await background()
  assert.match(circuit, /covers\/track-0\.webp/)
  await host.locator('.room-note').waitFor()
  await click(host, '本场设置')
  await host.getByText(/梦境赛车.*× 1/).click()
  await host.locator('.net-lock').waitFor()
  await checkFit(host)
  await capture(host, 'map')
  assert.equal(await background(), circuit)
  await host.keyboard.press('Escape')
  await guest.getByRole('button', { name: 'Unready', exact: true }).waitFor()
  await click(host, '本场设置')
  await host.getByText(/梦境赛车.*× 1/).click()
  await click(host, '应用设置')
  await guest.locator('.room-track').filter({ hasText: 'Dream Race' }).waitFor()
  assert.match(await background(), /covers\/track-1\.webp/)
  await guest.getByRole('button', { name: 'Ready', exact: true }).waitFor()
  await click(guest, 'My suggestion')
  await click(guest, 'Withdraw')
  await host.locator('.room-note').waitFor({ state: 'hidden' })
  // Switching modes remembers laps inside the editor. Cancelling a draft must
  // leave the last confirmed circuit length intact for the next visit.
  await click(host, '本场设置')
  await click(host, '街头竞速')
  await click(host, '1 圈')
  await click(host, '梦境赛车')
  await click(host, '街头竞速')
  assert.equal(await host.getByRole('button', { name: '1 圈', exact: true }).getAttribute('aria-pressed'), 'true')
  await click(host, '梦境赛车')
  await click(host, '取消')
  await click(host, '本场设置')
  await click(host, '霓虹中环')
  await click(host, '街头竞速')
  assert.equal(await host.getByRole('button', { name: '2 圈', exact: true }).getAttribute('aria-pressed'), 'true')
  await click(host, '应用设置')
  await guest.locator('.room-track').filter({ hasText: '2 laps' }).waitFor()
  assert.equal(await background(), circuit)
  if (aurora || rift) {
    await click(host, '本场设置')
    if (aurora) await click(host, '极光山口')
    if (rift) {
      await click(host, '破碎空间')
      assert.equal(await host.locator('.setup-preview h2').innerText(), '随机赛道')
      assert.equal(await host.locator('.net-tracks button').count(), 0)
    }
    await click(host, '1 圈')
    if (danger) {
      await click(host, '危险模式')
      await checkDangerPreview(host)
    }
    await capture(host, rift ? 'rift' : 'aurora')
    await click(host, '应用设置')
    if (aurora) await guest.locator('.room-track').filter({ hasText: 'Aurora Pass' }).waitFor()
    if (rift) {
      await guest.locator('.room-track').filter({ hasText: 'Shattered Space' }).waitFor()
      assert.match(await guest.locator('.room-track').innerText(), /Random tracks/i)
      await capture(guest, 'rift-room-en')
      await capture(host, 'rift-room-zh')
    }
    if (danger) await guest.locator('.room-track').filter({ hasText: 'Danger Mode' }).waitFor()
    if (aurora) assert.match(await background(), danger ? /covers\/track-4-danger\.webp/ : /covers\/track-4\.webp/)
  }
  await click(guest, 'Ready')
  await click(host, '准备')
  await capture(host, 'ready')
  // A host can start while an already-ready guest has a temporary car preview open.
  await click(guest, 'Select car')
  await click(guest, 'Next car')
  await guest.locator('.model-stage canvas').waitFor()
  await click(host, '开始比赛')
  await Promise.all(
    pages.map(async p => {
      await p.locator('.load-race').waitFor()
      assert.equal(await p.locator('.loading :is(canvas, img), .model-stage, .toast').count(), 0)
    })
  )
  await capture(host, 'loading')
  await Promise.all(pages.map(p => p.locator('.hud').waitFor({ timeout: rift ? 95000 : 50000 })))
  for (const p of pages) {
    const size = await p.locator('canvas').evaluate(el => [el.clientWidth, el.clientHeight])
    assert.deepEqual(size, [1024, 620])
    assert.equal(await p.locator('.hud.storm').count(), Number(danger))
    const grid = grids.get(p)?.members
    assert.ok(grid)
    assert.deepEqual(Object.fromEntries(grid.map(m => [m.car, m.paintJob])), jobs)
    const self = p === host ? 'Lin' : 'Alo'
    const rival = grid.find(m => m.name !== self)
    assert.ok(rival?.paintJob)
    assert.equal(
      await p.locator('.hud .track-map g[transform] > circle').getAttribute('fill'),
      paints[rival.paintJob.paint].hex
    )
    // The cars overlap on the grid, so a correctly mounted tag can still be hidden.
    const tag = p.locator('.driver-tag')
    assert.equal(await tag.getAttribute('data-player-id'), rival.playerId)
    assert.ok((await tag.textContent())?.includes(rival.name))
    const rankings = await p.locator('.rankings').textContent()
    assert.ok(rankings?.includes(rival.name) && rankings.includes(self))
  }
  assert.equal(grids.get(host)!.raceId, grids.get(guest)!.raceId)
  const crossings =
    rift && Promise.all(pages.map(p => checkRifts(p, p === guest))).catch(error => errors.push(String(error)))
  await Promise.all(
    pages.map(p =>
      p.waitForFunction(() => Number(document.querySelector('.speed')?.textContent) > 30, null, { timeout: 20000 })
    )
  )
  assert.equal(await host.locator('.rankings>div').count(), 2)
  await guest.keyboard.press('Escape')
  await guest.getByText('Race still in progress', { exact: true }).waitFor()
  await click(guest, 'Leave room')
  await guest.getByRole('alertdialog').waitFor()
  await guest.keyboard.press('Escape')
  await click(guest, 'Resume')
  const chasing = await Promise.any(
    pages.map(async p => {
      await p.waitForFunction(() => {
        const tag = document.querySelector('.driver-tag')
        return tag && Number(getComputedStyle(tag).opacity) > 0.85 && tag.getBoundingClientRect().width > 0
      })
      return p
    })
  )
  await capture(chasing, 'rival-name')
  console.log(
    'PASS server switching, invite code, garage previews, mixed inputs, settings, ready reset, synchronized paint, rival names and local menu'
  )
  const finish = pages.map(async p => {
    await p.locator('.online-finish').waitFor({ timeout: aurora || rift ? 360000 : 195000 })
    return p
  })
  const first = await Promise.race(finish)
  assert.equal(await first.locator('.net-standing').count(), 0)
  await capture(first, 'first-finish')
  await Promise.all(finish)
  await crossings
  for (const p of pages) {
    assert.equal(await p.locator('.driver-tag').count(), 0)
    assert.equal(await p.locator('.net-standing').count(), 0)
    assert.match(await p.locator('.finish-card h1').innerText(), /P[12]/)
    assert.match(await p.locator('.finish-seat').innerText(), p === host ? /XR/ : /H1/)
  }
  await capture(host, 'finish')
  await guest.setViewportSize({ width: 375, height: 667 })
  await checkFit(guest)
  await capture(guest, 'finish-portrait')
  await click(host, '查看成绩')
  await click(guest, 'View standings')
  await host.getByText('最终成绩', { exact: true }).waitFor()
  await guest.getByText('Final results', { exact: true }).waitFor()
  if (rift) {
    const route = routeFor(host)
    const stops = [route.trackAt(0), ...route.gates.map(gate => gate.to)]
    for (const page of pages) {
      const names = await page.locator('.rift-route span').allTextContents()
      assert.deepEqual(
        names.map(name => name.trim().toLowerCase()),
        stops.map(t => (page === host ? t.course.name : t.course.en).toLowerCase())
      )
    }
  }
  await click(guest, 'Lap times')
  await checkFit(guest)
  await capture(guest, 'standings-portrait')
  await capture(host, 'standings')
  const standings = await host.locator('.net-standing').allTextContents()
  assert.deepEqual(standings, await guest.locator('.net-standing').allTextContents())
  assert.equal(standings.length, 2)
  for (const text of standings) assert.equal(text.match(/\d+:\d+\.\d{3}/g)?.length, aurora || rift ? 2 : 3)
  console.log('PASS finish camera before matching standings', standings)
  await guest.keyboard.press('Escape')
  await guest.locator('.online-finish').waitFor()
  await click(host, '返回房间')
  for (const p of pages) assert.equal(await roomCode(p), code)
  await click(guest, 'Last race')
  assert.deepEqual(standings, await guest.locator('.net-standing').allTextContents())
  if (rift) assert.equal(await guest.locator('.rift-route span').count(), routeFor(guest).gates.length + 1)
  await guest.keyboard.press('Escape')
  await click(host, '离开房间')
  await click(host, '确认离开')
  await guest.getByRole('button', { name: 'Waiting', exact: true }).waitFor()
  await click(guest, 'Leave room')
  await guest.getByRole('alertdialog').getByRole('button', { name: 'Leave room' }).click()
  await guest.locator('.net-code').waitFor()
  assert.deepEqual(await Promise.all(pages.map(profile)), before)
  assert.deepEqual(errors, [])
  console.log('PASS rematch, host transfer and solo save isolation')
} catch (error) {
  for (const page of pages) console.error((await page.locator('body').innerText()).slice(0, 900))
  console.error(errors)
  throw error
} finally {
  await browser.close()
  await server.stop()
}
