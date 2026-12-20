import assert from 'node:assert/strict'
import { chromium, type Page } from 'playwright-core'
import { startServer } from '../server/host'
import { defaultProfile, profileKey } from '../src/game/profile'
import { carIds } from '../src/net/protocol'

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
async function driver(name: string, english = false) {
  const page = await browser.newPage({
    locale: english ? 'en-US' : 'zh-CN',
    viewport: { width: 1024, height: 620 },
    hasTouch: english,
  })
  pages.push(page)
  page.setDefaultTimeout(20000)
  page.on('pageerror', e => errors.push(e.message))
  page.on('websocket', () => connections++)
  const save = defaultProfile(true)
  save.name = name
  Object.assign(save.settings, { assist: 2, autoGas: true, quality: 'low', fps: true })
  await page.addInitScript(({ key, data }) => localStorage.setItem(key, data), {
    key: profileKey,
    data: JSON.stringify(save),
  })
  await page.goto(server.webUrl!)
  await page.locator('.home').waitFor()
  return page
}
try {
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
  const code = await host.locator('.net-banner strong').innerText()
  assert.match(code, /^\d{6}$/)
  await click(guest, 'Multiplayer')
  await click(guest, 'LAN')
  await guest.locator('.net-code').fill(code)
  await click(guest, 'Join room')
  await guest.locator('.net-banner').waitFor()
  for (const page of pages) assert.equal(await page.locator('.net-cars button').count(), carIds.length)
  await click(host, '逐影 RS')
  await guest.locator('.net-member').filter({ hasText: 'RS' }).waitFor()
  await click(host, '焰星 S9')
  await click(guest, 'LUMEN LM')
  await guest.locator('.net-member').filter({ hasText: 'S9' }).waitFor()
  await host.locator('.net-member').filter({ hasText: 'LM' }).waitFor()
  await click(host, '晴岚 SP')
  await guest.locator('.net-member').filter({ hasText: 'SP' }).waitFor()
  await click(host, '流火 XR')
  await click(guest, 'PULSE H1')
  await guest.locator('.net-member').filter({ hasText: 'XR' }).waitFor()
  await host.locator('.net-member').filter({ hasText: 'H1' }).waitFor()
  const background = () => guest.locator('.net-banner').evaluate(el => getComputedStyle(el).backgroundImage)
  const circuit = await background()
  assert.match(circuit, /covers\/track-0\.webp/)
  await click(host, '梦境赛车')
  await guest.locator('.net-banner h2').filter({ hasText: 'Dream Race' }).waitFor()
  assert.equal(await background(), circuit)
  await click(host, '街头竞速')
  await guest.locator('.net-banner h2').filter({ hasText: '2 laps' }).waitFor()
  await click(guest, 'Dream Race')
  await click(guest, 'Send to host')
  await host.getByText(/梦境赛车.*× 1/).waitFor()
  await click(guest, 'Ready')
  await click(host, '1 圈')
  await guest.getByRole('button', { name: 'Ready', exact: true }).waitFor()
  await click(host, '2 圈')
  await guest.locator('.net-banner h2').filter({ hasText: '2 laps' }).waitFor()
  await click(guest, 'Ready')
  await click(host, '准备')
  await click(host, '开始比赛')
  await Promise.all(pages.map(p => p.locator('.hud').waitFor({ timeout: 50000 })))
  await Promise.all(
    pages.map(p =>
      p.waitForFunction(() => Number(document.querySelector('.speed')?.textContent) > 30, null, { timeout: 20000 })
    )
  )
  assert.equal(await host.locator('.rankings>div').count(), 2)
  await guest.keyboard.press('Escape')
  await guest.getByText('Race still in progress', { exact: true }).waitFor()
  await click(guest, 'Resume')
  console.log(
    'PASS server switching, direct code entry, two drivers, suggestions, ready reset, synchronized start and local menu'
  )
  await Promise.all(pages.map(p => p.locator('.net-standing').first().waitFor({ timeout: 190000 })))
  await host.getByText('最终成绩', { exact: true }).waitFor({ timeout: 105000 })
  await guest.getByText('Final results', { exact: true }).waitFor()
  const standings = await host.locator('.net-standing').allTextContents()
  assert.deepEqual(standings, await guest.locator('.net-standing').allTextContents())
  assert.equal(standings.length, 2)
  for (const text of standings) assert.equal(text.match(/\d+:\d+\.\d{3}/g)?.length, 3)
  console.log('PASS matching results', standings)
  await click(host, '返回房间')
  for (const p of pages) assert.equal(await p.locator('.net-banner strong').innerText(), code)
  await click(host, '离开房间')
  await guest.getByRole('button', { name: 'Waiting', exact: true }).waitFor()
  await click(guest, 'Leave room')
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
