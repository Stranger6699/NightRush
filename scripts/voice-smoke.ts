import assert from 'node:assert/strict'
import { chromium, devices, type Frame } from 'playwright-core'
import { startServer } from '../server/host'
import { defaultProfile, profileKey } from '../src/game/profile'
import { parseServer } from '../src/net/protocol'

declare global {
  interface Window {
    probe: {
      tracks: MediaStreamTrack[]
      calls: number
      peak: number
      frames: number
      socket?: WebSocket
    }
  }
}

const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  headless: true,
  // Use Chromium's synthetic microphone. No access to a physical input or speaker.
  args: ['--enable-gpu', '--mute-audio', '--use-fake-device-for-media-stream'],
})
const server = await startServer({ host: '127.0.0.1', port: 0, webPort: 0, publicUrl: 'wss://race.example.org/ws' })
const errors: string[] = []
const pages: Frame[] = []
const roster = { size: 95, opacity: 85, center: { x: 0.2, y: 0.5 } }
const voice = (p: Frame, key: string) => p.locator('[data-voice="' + key + '"]')
const click = (p: Frame, name: string) => p.getByRole('button', { name, exact: true }).click()
const capture = async (p: Frame, label: string) => {
  if (process.argv.includes('--capture'))
    await p.page().screenshot({ path: '.qa/online/voice-' + label + '.png', animations: 'disabled' })
}
async function driver(guest: boolean, mobile = false) {
  const p = await browser.newPage({
    viewport: mobile ? { width: 844, height: 390 } : { width: 1280, height: 720 },
    locale: guest ? 'en-US' : 'zh-CN',
    hasTouch: true,
    isMobile: mobile,
    userAgent: mobile ? devices['Pixel 5'].userAgent : undefined,
    permissions: guest ? [] : ['microphone'],
  })
  p.setDefaultTimeout(18000)
  p.on('pageerror', e => errors.push(e.message))
  p.on('console', m => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const packets = { received: 0, sent: 0, voiceListen: false, mic: false, listening: false }
  p.on('websocket', socket => {
    socket.on('framereceived', ({ payload }) => {
      const message = parseServer(payload.toString())
      if (message?.type === 'hello') packets.voiceListen = !!message.voiceListen
      if (message?.type === 'voice') packets.received++
    })
    socket.on('framesent', ({ payload }) => {
      const message = JSON.parse(payload.toString())
      if (message.type === 'voice') packets.sent++
      if (message.type === 'voiceState') {
        packets.mic = message.enabled
        packets.listening = message.listening ?? message.enabled
      }
    })
  })
  const save = defaultProfile(guest)
  save.name = guest ? 'Alo' : '小林'
  // Only the host has a custom touch layout. Keep the guest's phone on defaults.
  if (!guest && !mobile)
    await p.addInitScript(edit => {
      localStorage.setItem(
        'nightrush.controls.layout.v1',
        JSON.stringify({ desktop: {}, touch: {}, online: { touch: { roster: edit } } })
      )
    }, roster)
  // Silence all game buses so an analyser at the master output only measures chat.
  Object.assign(save.settings, { music: 0, sound: 0, voice: 0, quality: 'low', assist: 2, frameLimit: 30 })
  await p.addInitScript(
    ({ key, data }) => {
      localStorage.setItem(key, data)
      window.probe = { tracks: [], calls: 0, peak: 0, frames: 0 }
      const probe = window.probe
      const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
      navigator.mediaDevices.getUserMedia = async constraints => {
        probe.calls++
        const stream = await get(constraints)
        probe.tracks.push(...stream.getTracks())
        return stream
      }
      window.WebSocket = new Proxy(WebSocket, {
        construct(target, args) {
          return (probe.socket = Reflect.construct(target, args))
        },
      })
      AudioNode.prototype.connect = new Proxy(AudioNode.prototype.connect, {
        apply(connect, node: AudioNode, args) {
          if (args[0] === node.context.destination) {
            const meter = node.context.createAnalyser()
            const samples = new Float32Array(meter.fftSize)
            Reflect.apply(connect, node, [meter])
            setInterval(() => {
              meter.getFloatTimeDomainData(samples)
              for (const sample of samples) probe.peak = Math.max(probe.peak, Math.abs(sample))
            }, 20)
          }
          return Reflect.apply(connect, node, args)
        },
      })
      AudioBufferSourceNode.prototype.start = new Proxy(AudioBufferSourceNode.prototype.start, {
        apply(start, source: AudioBufferSourceNode, args) {
          if (source.buffer?.sampleRate === 16000 && source.buffer.length === 640) probe.frames++
          return Reflect.apply(start, source, args)
        },
      })
    },
    { key: profileKey, data: JSON.stringify(save) }
  )
  await p.goto(server.webUrl!)
  if (mobile) await p.frameLocator('iframe[data-night-landscape]').locator('.home').waitFor()
  const game = mobile ? p.mainFrame().childFrames()[0] : p.mainFrame()
  pages.push(game)
  if (!mobile) assert.equal(p.frames().length, 1)
  await click(game, guest ? 'Multiplayer' : '多人联机')
  await click(game, guest ? 'LAN' : '局域网联机')
  return { p, game, packets }
}

async function pressed(p: Frame, key: string, on: boolean) {
  await p.locator('[data-voice="' + key + '"][aria-pressed="' + on + '"]').waitFor()
}
async function switched(p: Frame, on: boolean, key = 'quick') {
  await pressed(p, key, on)
  await p.waitForFunction(
    enabled => window.probe.tracks.filter(t => t.readyState === 'live').length === Number(enabled),
    on
  )
}
async function resetMeter(p: Frame) {
  await p.evaluate(() => {
    window.probe.peak = window.probe.frames = 0
  })
}
async function audible(p: Frame) {
  await resetMeter(p)
  await p.waitForFunction(() => window.probe.peak > 0.002 && window.probe.frames >= 3)
}
async function oneWay(
  from: Awaited<ReturnType<typeof driver>>,
  to: Frame,
  reason: 'speaker' | 'personal' | 'microphone'
) {
  // Let the analyser drain its previous samples, then require new sound at
  // just one master output across at least one synthetic microphone pulse.
  await from.game.waitForTimeout(250)
  const { received, sent } = from.packets
  await resetMeter(from.game)
  await Promise.all([audible(to), from.game.waitForTimeout(1100)])
  assert.ok(from.packets.sent > sent, reason + ' must leave the other direction live')
  assert.deepEqual(await from.game.evaluate(() => [window.probe.frames, window.probe.peak < 0.0001]), [0, true])
  // A personal mute is private. Only the speaker switch unsubscribes from
  // room audio, and turning off the remote microphone stops it at the source.
  assert.equal(from.packets.received > received, reason === 'personal', reason + ' reverse traffic')
  assert.equal(from.packets.listening, reason !== 'speaker')
  assert.ok(from.packets.mic)
}
async function layout(p: Frame, width: number, height: number, label: string) {
  await p.page().setViewportSize({ width, height })
  await p.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [width, height])
  await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const problems = await p.evaluate(() => {
    const active = document.querySelector('[data-page]')!
    const flag = active.querySelector('.race-line > svg')?.getBoundingClientRect()
    const clock = active.querySelector('.race-clock')?.getBoundingClientRect()
    if (
      flag?.width &&
      clock?.width &&
      flag.right > clock.left &&
      flag.bottom > clock.top &&
      flag.top < clock.bottom
    )
      return ['finish flag overlaps race clock']
    const elements = [
      ...active.querySelectorAll<HTMLElement>(
        '.net-roomhead, .voice-body, .room-line, .voice-panel, .room-actions, [data-voice]'
      ),
    ]
    return elements.flatMap(el => {
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height) return []
      if (el.dataset.voice === 'quick' || el.dataset.voice === 'race') {
        const css = getComputedStyle(el)
        if (
          css.color === css.backgroundColor ||
          css.transitionProperty
            .split(', ')
            .some(p => ['all', 'color', 'background', 'background-color'].includes(p))
        )
          return ['microphone loses contrast as speech starts or stops']
      }
      if (el.classList.contains('voice-mute')) {
        const css = getComputedStyle(el)
        if (
          css.backgroundColor !== 'rgba(0, 0, 0, 0)' ||
          css.backgroundImage !== 'none' ||
          css.boxShadow !== 'none'
        )
          return ['teammate icon has a background']
        if (el.dataset.voice === 'roster-mute' || el.dataset.voice === 'rank-mute') {
          const row = el.parentElement!
          const style = getComputedStyle(row)
          if (style.backgroundColor === 'rgba(0, 0, 0, 0)' && style.backgroundImage === 'none')
            return ['missing shared driver row background']
          if (
            el.dataset.voice === 'roster-mute' &&
            (style.borderBottomWidth === '0px' || r.height < row.clientHeight - 1)
          )
            return ['microphone sits outside the driver row']
        }
      }
      if (r.left < -1 || r.right > innerWidth + 1 || el.scrollWidth > el.clientWidth + 2)
        return [el.className + ' overflow ' + [r.left, r.right, el.clientWidth, el.scrollWidth].join('/')]
      if (
        !['quick', 'speaker', 'open', 'mic', 'panel-speaker', 'race', 'race-speaker', 'rank-mute'].includes(
          el.dataset.voice ?? ''
        )
      )
        return []
      if (r.top < -1 || r.bottom > innerHeight + 1) return [el.dataset.voice + ' outside viewport']
      if (!el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)))
        return [el.dataset.voice + ' cannot be tapped']
      return [...active.querySelectorAll('button, .race-clock, .race-line, .hud-map, .volume, .net-code-tag')]
        .filter(other => {
          const b = other.getBoundingClientRect()
          return (
            !el.contains(other) &&
            !other.contains(el) &&
            b.width > 0 &&
            b.height > 0 &&
            b.bottom > r.top &&
            b.right > r.left &&
            b.left < r.right &&
            b.top < r.bottom
          )
        })
        .map(
          other =>
            el.dataset.voice +
            ' overlaps ' +
            (other.getAttribute('data-voice') || other.className) +
            ' ' +
            JSON.stringify([r, other.getBoundingClientRect()])
        )
    })
  })
  await capture(p, label)
  assert.deepEqual(problems, [], label + ': ' + problems.join(', '))
}

try {
  const a = await driver(false)
  const host = a.game
  await click(host, '创建房间')
  const code = await host.locator('.net-code-tag strong').innerText()
  await switched(host, false)
  await pressed(host, 'speaker', true)
  assert.equal(await host.evaluate(() => window.probe.calls), 0)
  await voice(host, 'quick').click()
  await switched(host, true)
  const b = await driver(true, true)
  const guest = b.game
  assert.equal(a.packets.sent, 0, 'no audio sent without a listener')
  await guest.locator('.net-code').fill(code)
  await click(guest, 'Join room')
  await switched(guest, false)
  await pressed(guest, 'speaker', true)
  await audible(guest)
  await voice(guest, 'roster-mute').locator('svg.lucide-mic.speaking-mic').waitFor()
  assert.ok(b.packets.voiceListen && b.packets.listening && !b.packets.mic && b.packets.received > 0)
  assert.equal(await guest.evaluate(() => window.probe.calls), 0)
  assert.equal(b.packets.sent, 0)
  await layout(guest, 844, 390, 'listen-only')
  await voice(guest, 'quick').tap()
  await guest.getByText(/Allow microphone access/).waitFor()
  await switched(guest, false, 'mic')
  await pressed(guest, 'panel-speaker', true)
  await audible(guest)
  assert.equal(await guest.evaluate(() => window.probe.calls), 1)
  assert.equal(b.packets.sent, 0)
  console.log('PASS automatic listen-only join and continued playback after permission denial')
  await layout(guest, 844, 390, 'denied')
  await b.p.context().grantPermissions(['microphone'])
  await voice(guest, 'mic').tap()
  await switched(guest, true, 'mic')
  await Promise.all(pages.map(audible))
  console.log(
    'PASS one-click lobby voice, explicit permission, denial and retry, two-way audio at the master output'
  )
  await layout(host, 1280, 720, 'room')
  await layout(guest, 844, 390, 'panel-en')
  await voice(guest, 'panel-speaker').tap()
  await pressed(guest, 'panel-speaker', false)
  await switched(guest, true, 'mic')
  await oneWay(b, host, 'speaker')
  await voice(guest, 'panel-speaker').tap()
  await pressed(guest, 'panel-speaker', true)
  await Promise.all(pages.map(audible))
  assert.equal(await guest.evaluate(() => window.probe.calls), 2, 'speaker did not reopen the microphone')
  await voice(guest, 'mute').locator('svg.lucide-mic.speaking-mic').waitFor()
  await voice(guest, 'mute').tap()
  await voice(guest, 'mute').locator('svg.lucide-mic-off').waitFor()
  assert.equal(await voice(guest, 'mute').getAttribute('aria-pressed'), 'true')
  await oneWay(b, host, 'personal')
  // A third driver deliberately uses the same name as the muted host.
  const { p: phone, game: third } = await driver(false, true)
  await third.locator('.net-code').fill(code)
  await click(third, '加入房间')
  await voice(third, 'quick').tap()
  await switched(third, true)
  await Promise.all(pages.map(audible))
  // Physical rotation never replaces the game or its microphone. Exercise
  // a tap in physical screen coordinates when browser rotation is locked.
  await phone.setViewportSize({ width: 390, height: 844 })
  await phone.waitForFunction(() => document.querySelector('iframe')?.getBoundingClientRect().height === 844)
  assert.deepEqual(await third.evaluate(() => [innerWidth, innerHeight, window.probe.calls]), [844, 390, 1])
  const icon = voice(third, 'roster-mute').first()
  const point = await icon.evaluate(el => {
    const r = el.getBoundingClientRect()
    return [innerHeight - r.top - r.height / 2, r.left + r.width / 2]
  })
  await phone.touchscreen.tap(point[0], point[1])
  assert.equal(await icon.getAttribute('aria-pressed'), 'true')
  await phone.setViewportSize({ width: 844, height: 390 })
  await phone.waitForFunction(() => document.querySelector('iframe')?.getBoundingClientRect().width === 844)
  await icon.tap()
  assert.equal(await icon.getAttribute('aria-pressed'), 'false')
  await switched(third, true)
  await audible(third)
  console.log('PASS forced mobile landscape, rotated touch coordinates and uninterrupted voice')
  assert.deepEqual(
    await voice(guest, 'mute').evaluateAll(buttons => buttons.map(btn => btn.getAttribute('aria-pressed'))),
    ['true', 'false']
  )
  await capture(guest, 'three-drivers')
  await click(third, '离开房间')
  await click(third, '确认离开')
  await third.locator('.net-code').waitFor()
  await guest.locator('.voice-panel .driver').nth(2).waitFor({ state: 'detached' })
  pages.pop()
  await phone.close()
  console.log('PASS muting one teammate leaves another audible even with the same nickname')
  await layout(guest, 844, 390, 'muted-landscape')
  await b.p.keyboard.press('Escape')
  await layout(guest, 640, 360, 'lobby-small')
  for (const listening of [false, true]) {
    await voice(guest, 'speaker').tap()
    await pressed(guest, 'speaker', listening)
    await switched(guest, true)
    await pressed(guest, 'roster-mute', true)
    await oneWay(b, host, listening ? 'personal' : 'speaker')
  }
  await voice(guest, 'roster-mute').tap()
  await audible(guest)
  console.log('PASS speaker controls preserve microphone capture and individual mutes')
  await voice(host, 'open').click()
  await layout(host, 1280, 720, 'panel-zh')
  await voice(host, 'volume').focus()
  await a.p.keyboard.press('ArrowLeft')
  assert.equal(await voice(host, 'volume').inputValue(), '80')
  await a.p.keyboard.press('Escape')
  assert.ok(await voice(host, 'open').evaluate(el => el === document.activeElement))
  console.log('PASS local mute and immediate playout stop, volume, keyboard focus and touch layouts')
  await b.p.setViewportSize({ width: 1024, height: 620 })
  await guest.getByRole('button', { name: 'Ready', exact: true }).tap()
  await click(host, '准备')
  await click(host, '开始比赛')
  await Promise.all(pages.map(p => p.locator('.hud').waitFor({ timeout: 50000 })))
  await Promise.all(pages.map(p => switched(p, true, 'race')))
  await Promise.all(pages.map(p => pressed(p, 'race-speaker', true)))
  await Promise.all(pages.map(audible))
  for (const p of pages) {
    assert.equal(await p.locator('.rankings .self button').count(), 0)
    assert.equal(await p.locator('.rankings [data-voice="rank-mute"]').count(), 1)
    await p.locator('.rankings .talking .rank-mute svg.lucide-mic.speaking-mic').waitFor()
  }
  await layout(host, 1280, 720, 'race')
  await guest.locator('.hud.touch').waitFor()
  await layout(guest, 900, 565, 'race-clock')
  await layout(guest, 800, 360, 'race-android')
  await layout(guest, 844, 390, 'race-landscape')
  await layout(guest, 568, 320, 'race-compact')
  await layout(guest, 640, 360, 'race-small')
  await voice(guest, 'race-speaker').tap()
  await pressed(guest, 'race-speaker', false)
  await switched(guest, true, 'race')
  await oneWay(b, host, 'speaker')
  await layout(guest, 640, 360, 'race-speaker-off')
  await voice(guest, 'race-speaker').tap()
  await pressed(guest, 'race-speaker', true)
  await Promise.all(pages.map(audible))
  const teammate = voice(guest, 'rank-mute')
  assert.match((await teammate.getAttribute('aria-label'))!, /Mute 01 小林/)
  await teammate.tap()
  assert.equal(await teammate.getAttribute('aria-pressed'), 'true')
  await teammate.locator('svg.lucide-mic-off').waitFor()
  await layout(guest, 640, 360, 'race-muted')
  await oneWay(b, host, 'personal')
  await teammate.tap()
  assert.equal(await teammate.getAttribute('aria-pressed'), 'false')
  await audible(guest)
  await teammate.locator('svg.lucide-mic.speaking-mic').waitFor()
  await voice(host, 'rank-mute').click()
  assert.equal(await voice(host, 'rank-mute').getAttribute('aria-pressed'), 'true')
  await voice(host, 'rank-mute').click()
  await audible(host)
  console.log('PASS in-race ranking icons mute and restore the selected driver with mouse and touch')
  const board = host.locator('.rankings.voice-ranks[data-control="roster"]')
  assert.equal(await board.evaluate(el => getComputedStyle(el).opacity), '1')
  await a.p.touchscreen.tap(640, 360)
  await host.locator('.hud.touch').waitFor()
  await layout(host, 844, 390, 'race-custom-roster')
  const geometry = await board.evaluate(el => {
    const area = document.querySelector('.hud-area')!.getBoundingClientRect()
    const box = el.getBoundingClientRect()
    const mic = el.querySelector<HTMLElement>('[data-voice="rank-mute"]')!
    return {
      x: (box.left + box.width / 2 - area.left) / area.width,
      y: (box.top + box.height / 2 - area.top) / area.height,
      opacity: Number(getComputedStyle(el).opacity),
      boardScale: box.width / (el as HTMLElement).offsetWidth,
      micScale: mic.getBoundingClientRect().width / mic.offsetWidth,
      grouped: mic.closest('[data-control]') === el,
    }
  })
  assert.ok(Math.hypot(geometry.x - roster.center.x, geometry.y - roster.center.y) < 0.005)
  assert.equal(geometry.opacity, roster.opacity / 100)
  assert.ok(geometry.grouped)
  for (const scale of [geometry.boardScale, geometry.micScale])
    assert.ok(Math.abs(scale - roster.size / 100) < 0.01)
  await voice(host, 'rank-mute').tap()
  assert.equal(await voice(host, 'rank-mute').getAttribute('aria-pressed'), 'true')
  await voice(host, 'rank-mute').tap()
  await a.p.mouse.click(422, 195)
  await a.p.setViewportSize({ width: 1280, height: 720 })
  assert.equal(await board.evaluate(el => getComputedStyle(el).opacity), '1')
  console.log('PASS online touch layout moves and scales the standings and teammate microphones together')
  // Losing a seat during the countdown intentionally cancels the start.
  await guest.waitForFunction(() => Number(document.querySelector('.speed')?.textContent) > 30)
  await voice(guest, 'race').tap()
  await switched(guest, false, 'race')
  await pressed(guest, 'race-speaker', true)
  await voice(host, 'rank-mute').locator('svg.lucide-mic:not(.speaking-mic)').waitFor()
  const stopped = b.packets.sent
  await oneWay(a, guest, 'microphone')
  assert.equal(b.packets.sent, stopped)
  assert.ok(b.packets.listening && !b.packets.mic)
  await teammate.locator('svg.lucide-mic.speaking-mic').waitFor()
  console.log('PASS stopping the microphone ends capture and transmission while teammate audio continues')
  await b.p.keyboard.press('Escape')
  await guest.getByRole('button', { name: 'Edit layout', exact: true }).tap()
  const previewTeam = guest.locator('.layout-editor [data-control="roster"]')
  await previewTeam.waitFor()
  assert.equal(await previewTeam.locator('.rank-mute').count(), 1)
  await previewTeam.tap()
  assert.equal(await previewTeam.getAttribute('aria-pressed'), 'true')
  const previewCalls = await guest.evaluate(() => window.probe.calls)
  for (const id of ['voice', 'speaker']) {
    const control = guest.locator('.layout-editor [data-control="' + id + '"]')
    await control.focus()
    await b.p.keyboard.press('Enter')
    await guest.locator('.layout-editor [data-control="' + id + '"][aria-pressed="true"]').waitFor()
  }
  await guest.getByRole('button', { name: 'Cancel', exact: true }).tap()
  await switched(guest, false)
  await pressed(guest, 'speaker', true)
  assert.equal(await guest.evaluate(() => window.probe.calls), previewCalls)
  await voice(guest, 'standing-mute').tap()
  assert.equal(await voice(guest, 'standing-mute').getAttribute('aria-pressed'), 'true')
  await voice(guest, 'standing-mute').tap()
  await voice(guest, 'open').tap()
  await voice(guest, 'mic').tap()
  await switched(guest, true, 'mic')
  await audible(guest)
  await voice(guest, 'mute').tap()
  await voice(guest, 'close').tap()
  const calls = await guest.evaluate(() => window.probe.calls)
  await guest.evaluate(() => window.probe.socket!.close())
  await guest.getByText('Connection lost. Reconnecting…').waitFor()
  await switched(guest, false)
  await pressed(guest, 'speaker', true)
  await voice(guest, 'open').tap()
  await pressed(guest, 'panel-speaker', true)
  assert.equal(await voice(guest, 'mute').getAttribute('aria-pressed'), 'true')
  await voice(guest, 'mute').tap()
  await audible(guest)
  assert.ok(b.packets.listening && !b.packets.mic)
  assert.equal(await guest.evaluate(() => window.probe.calls), calls)
  console.log('PASS reconnect restores listening and personal mutes without reacquiring the microphone')
  await voice(guest, 'close').tap()
  await voice(guest, 'quick').tap()
  await switched(guest, true)
  await guest.evaluate(() => dispatchEvent(new Event('blur')))
  await switched(guest, false)
  await guest.evaluate(() => dispatchEvent(new Event('focus')))
  await voice(guest, 'quick').tap()
  await switched(guest, true)
  if (process.argv.includes('--lap')) {
    await guest.getByRole('button', { name: 'Resume', exact: true }).tap()
    await b.p.setViewportSize({ width: 844, height: 390 })
    await Promise.all(pages.map(p => p.locator('.online-finish').waitFor({ timeout: 240000 })))
    await Promise.all(pages.map(audible))
    await capture(host, 'finish')
    await click(host, '查看成绩')
    await click(guest, 'View standings')
    await Promise.all(pages.map(p => switched(p, true)))
    await voice(guest, 'standing-mute').tap()
    await voice(guest, 'standing-mute').locator('svg.lucide-mic-off').waitFor()
    await voice(guest, 'standing-mute').tap()
    await audible(guest)
    await capture(guest, 'standings')
    await click(host, '返回房间')
    await Promise.all(pages.map(p => p.locator('.net-lobby').waitFor()))
    await Promise.all(pages.map(audible))
    console.log('PASS audio through finish, standings and rematch')
  }
  await click(guest, 'Leave room')
  await guest.getByRole('alertdialog').getByRole('button', { name: 'Leave room' }).click()
  await guest.locator('.net-code').waitFor()
  assert.ok(await guest.evaluate(() => window.probe.tracks.every(t => t.readyState === 'ended')))
  assert.deepEqual(errors, [])
  console.log(
    'PASS race voice, immediate stop, menu, reconnect, local mute persistence, blur and exit cleanup',
    a.packets,
    b.packets
  )
} catch (error) {
  for (const p of pages) {
    console.error((await p.locator('body').innerText()).slice(0, 600))
    console.error(
      await p.evaluate(() => ({
        ...window.probe,
        tracks: window.probe.tracks.map(t => t.readyState),
        socket: undefined,
      }))
    )
  }
  console.error(errors)
  throw error
} finally {
  await browser.close()
  await server.stop()
}
