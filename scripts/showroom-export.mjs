// Reproduce the stills through the same offline UI and PNG download path
// that a person inspecting an individual design uses.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import sharp from 'sharp'

const root = resolve('../output/NightRush-Showroom')
const destination = join(root, '六视图')
await mkdir(destination, { recursive: true })
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--enable-gpu', '--enable-unsafe-swiftshader'],
})
const cards = [],
  studies = [],
  bodywork = [],
  assemblies = [],
  corners = [],
  details = [],
  comparisons = [],
  faults = []
const width = 900,
  height = 600,
  gap = 4
const views = new Set()
const clayViews = new Set()
const studiesSeen = new Set()
const studyHeight = 972

// Keep the three principal body views on the same scale as their
// registration in the exhibit. Compare the actual exported PNGs against
// the optional artwork embedded in this build, without relighting either.
async function comparisonSheet(page, rows) {
  const codes = await page.evaluate(() =>
    Object.keys(JSON.parse(document.getElementById('reference-data').textContent))
  )
  if (!rows.every(({ code }) => codes.includes(code))) return
  const pairs = []
  for (const { code, name, path } of rows) {
    const image = await sharp(path)
      .extract({ left: 0, top: 0, width: 1200, height: 2400 })
      .resize(627, 1254)
      .png()
      .toBuffer()
    pairs.push({ code, name, url: 'data:image/png;base64,' + image.toString('base64') })
  }
  const jpeg = await page.evaluate(async pairs => {
    const source = JSON.parse(document.getElementById('reference-data').textContent)
    const sheet = document.createElement('canvas')
    const w = 627,
      h = 354,
      header = 124,
      key = 208,
      divider = 16,
      gap = 4
    const stride = 2 * w + gap + divider
    sheet.width = key + 3 * stride - divider
    sheet.height = header + pairs.length * (h + gap)
    const c = sheet.getContext('2d')
    c.fillStyle = '#fafafa'
    c.fillRect(0, 0, sheet.width, sheet.height)
    c.fillStyle = '#202126'
    c.fillRect(0, 0, sheet.width, header)
    c.textAlign = 'center'
    c.fillStyle = '#f7f7f8'
    c.font = 'italic 900 25px "Exo 2",sans-serif'
    c.fillText('NIGHTRUSH', key / 2, 52)
    c.font = '600 26px "Microsoft YaHei",sans-serif'
    c.fillText('造型对照', key / 2, 89)
    const views = ['前斜', '侧面', '正面']
    for (const [j, label] of views.entries()) {
      for (let k = 0; k < 2; k++) {
        const left = key + j * stride + k * (w + gap)
        c.fillStyle = k ? '#fff' : '#c3c4ca'
        c.font = '600 38px "Microsoft YaHei",sans-serif'
        c.fillText(label + (k ? '  /  展台模型' : '  /  参考图'), left + w / 2, 78)
        if (k) {
          c.fillStyle = '#ef4c34'
          c.fillRect(left, header - 8, w, 8)
        }
      }
    }
    for (const [i, { code, name, url }] of pairs.entries()) {
      const top = header + gap + i * (h + gap)
      c.fillStyle = '#25262b'
      c.font = 'italic 900 66px "Exo 2",sans-serif'
      c.fillText(code, key / 2, top + h / 2 + 3)
      c.font = '600 35px "Microsoft YaHei",sans-serif'
      c.fillText(name, key / 2, top + h / 2 + 62)
      for (const [k, src] of [source[code], url].entries()) {
        const image = new Image()
        image.src = src
        await image.decode()
        const sw = image.width / (k ? 1 : 2),
          sh = image.height / 3
        for (let j = 0; j < 3; j++) {
          // The three matching views occupy the left column of each drawing.
          const trim = j === 0 ? 43 : 32
          c.drawImage(
            image,
            0,
            (j + trim / 418) * sh,
            sw,
            (h / 418) * sh,
            key + j * stride + k * (w + gap),
            top,
            w,
            h
          )
        }
      }
    }
    return sheet.toDataURL('image/jpeg', 0.965).split(',')[1]
  }, pairs)
  await writeFile(join(root, '参考图对照.jpg'), Buffer.from(jpeg, 'base64'))
}

// Use the actual inspection switch and the free-orbit camera. The second
// view shows the opposite flank, rather than a mirrored front view.
async function clayStudy(page, code, plate) {
  await page.keyboard.press('z')
  await page.getByText('灰模', { exact: true }).waitFor()
  const canvas = page.locator('.scene canvas:not(.sheet)')
  const rect = await canvas.boundingBox()
  const x = rect.x + rect.width * 0.5,
    y = rect.y + rect.height * 0.5
  const photos = []
  for (const [i, dx] of [45, -460].entries()) {
    await page.keyboard.press('1')
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + dx, y + (i ? 35 : 17))
    await page.mouse.up()
    await page.getByRole('button', { name: '导出图片' }).click()
    const waiting = page.waitForEvent('download')
    await page.locator('.save button').first().click()
    const download = await waiting
    assert.equal(download.suggestedFilename(), code + '-自由视角-灰模.png')
    const filename = await download.path()
    const pixels = await sharp(filename).resize(72, 36).removeAlpha().raw().toBuffer()
    const key = pixels.toString('base64')
    assert.ok(
      !clayViews.has(key) && pixels.some(x => x < 83) && pixels.some(x => x > 187),
      code + ' missing clay angle'
    )
    clayViews.add(key)
    const h = (studyHeight - 76) / 2
    const input = await sharp(filename).resize(width, h, { fit: 'cover' }).png().toBuffer()
    photos.push({ input, top: 76 + h * i, left: 0 })
    await download.delete()
  }
  await page.keyboard.press('1')
  await page.keyboard.press('z')
  await page.getByText('斑马纹', { exact: true }).waitFor()
  await page.keyboard.press('z')
  await page.locator('.scene .tag').waitFor({ state: 'hidden' })
  return sharp({ create: { width, height: studyHeight, channels: 3, background: '#f0f0f2' } })
    .composite([{ input: plate, left: 0, top: 0 }, ...photos])
    .png()
    .toBuffer()
}

// Validate close-ups through the same camera controls and the same
// render-to-PNG path as a free orbit. Pair the whole panels and the two
// component views. Keep the nine model-specific features on their own sheet.
async function detailsFor(page, code, plate, i) {
  const x = (i % 3) * (width + gap),
    y = Math.floor(i / 3) * (studyHeight + gap)
  const panels = [],
    components = [],
    shoulder = [],
    h = (studyHeight - 76) / 2
  for (const k of [7, 8, 9, 'l', 'w', 'j', 'z']) {
    if (k === 7) await page.getByRole('button', { name: '局部特写' }).click()
    else if (k === 'z') {
      await page.keyboard.press('z')
      await page.keyboard.press('z')
      await page.locator('.tag').filter({ hasText: '斑马纹' }).waitFor()
    } else await page.keyboard.press(String(k))
    const caption = await page.locator('.views button[aria-pressed="true"]').innerText()
    assert.ok(caption)
    if (k === 7) assert.equal(caption, '车头')
    if (k === 8) assert.equal(caption, '车侧')
    if (k === 'l') assert.equal(caption, '灯组')
    if (k === 'w') assert.equal(caption, code === 'H1' ? '前舱' : '前轮')
    if (k === 'j' || k === 'z') assert.equal(caption, '转角')
    await page.getByRole('button', { name: '导出图片' }).click()
    const pending = page.waitForEvent('download')
    await page.locator('.save button').first().click()
    const file = await pending
    assert.equal(file.suggestedFilename(), code + '-' + caption + (k === 'z' ? '-斑马纹' : '') + '.png')
    const path = await file.path()
    const thumb = await sharp(path).resize(88, 44).removeAlpha().raw().toBuffer()
    const key = thumb.toString('base64')
    assert.ok(
      !studiesSeen.has(key) && thumb.some(t => t < 53) && thumb.some(t => t > 176),
      'empty or repeated ' + caption
    )
    studiesSeen.add(key)
    if (k === 9) {
      const photo = await sharp(path)
        .resize(width, height - 76)
        .png()
        .toBuffer()
      const input = await sharp({ create: { width, height, channels: 3, background: '#f0f0f2' } })
        .composite([
          { input: plate, top: 0, left: 0 },
          { input: photo, top: 76, left: 0 },
        ])
        .png()
        .toBuffer()
      details.push({ input, left: x, top: Math.floor(i / 3) * (height + gap) })
    } else {
      const input = await sharp(path).resize(width, h).png().toBuffer()
      const group = k === 'j' || k === 'z' ? shoulder : typeof k === 'string' ? components : panels
      group.push({ input, top: 76 + group.length * h, left: 0 })
    }
    await file.delete()
    if (k === 'z') await page.keyboard.press('z')
  }
  for (const [pair, sheet] of [
    [panels, bodywork],
    [components, assemblies],
    [shoulder, corners],
  ]) {
    const input = await sharp({ create: { width, height: studyHeight, channels: 3, background: '#f0f0f2' } })
      .composite([{ input: plate, top: 0, left: 0 }, ...pair])
      .png()
      .toBuffer()
    sheet.push({ input, left: x, top: y })
  }
  await page.getByRole('button', { name: '返回全车' }).click()
}

async function checkSheet(path) {
  const meta = await sharp(path).metadata()
  assert.equal(meta.format, 'png')
  assert.equal(meta.width, 2400)
  assert.equal(meta.height, 2400)
  for (let i = 0; i < 6; i++) {
    const pixels = await sharp(path)
      .extract({ left: (i % 2) * 1200, top: Math.floor(i / 2) * 800, width: 1200, height: 800 })
      .resize(72, 48)
      .removeAlpha()
      .raw()
      .toBuffer()
    // Check both ends of the luminance distribution. A teal roof
    // can cover most of the overhead view without any white highlights.
    // One stray black or white pixel shouldn't validate an empty export.
    const light = []
    for (let j = 0; j < pixels.length; j += 3)
      light.push(0.213 * pixels[j] + 0.715 * pixels[j + 1] + 0.072 * pixels[j + 2])
    light.sort((a, b) => a - b)
    const low = light[Math.floor(light.length * 0.045)]
    const high = light[Math.floor(light.length * 0.92)]
    assert.ok(
      low < 82 && high > 161 && high - low > 104,
      path + ' missing detail in view ' + (i + 1) + ' (' + low + ', ' + high + ')'
    )
    const key = pixels.toString('base64')
    assert.ok(!views.has(key), path + ' repeated view ' + (i + 1))
    views.add(key)
  }
}

try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
    locale: 'zh-CN',
  })
  page.on('console', msg => {
    if (msg.type() === 'error') faults.push(msg.text().slice(0, 500))
  })
  page.on('pageerror', e => faults.push(e.message))
  page.on('request', req => {
    if (/^https?:/i.test(req.url())) faults.push(req.url())
  })
  await page.context().setOffline(true)
  await page.goto(pathToFileURL(join(root, 'index.html')).href)
  const models = page.locator('footer button')
  await models.first().waitFor()
  assert.equal(await models.count(), 9)
  for (let i = 0; i < 9; i++) {
    const button = models.nth(i)
    await button.click()
    await page.locator('.busy').waitFor({ state: 'hidden' })
    assert.equal(await page.locator('.error').count(), 0, 'WebGL failed to start')
    assert.equal(await button.getAttribute('aria-pressed'), 'true')
    const [code, name] = (await button.getAttribute('aria-label')).split(' ')
    assert.match(code, /^[A-Z0-9]+$/)
    assert.match(name, /^[\p{Script=Han}]+$/u)
    const id = String(i + 1).padStart(2, '0')
    const path = join(destination, [id, code, name].join('-') + '.png')
    await page.getByRole('button', { name: '导出图片' }).click()
    const pending = page.waitForEvent('download')
    await page.locator('.save button').filter({ hasText: '六视图' }).click()
    const download = await pending
    assert.equal(download.suggestedFilename(), code + '-六视图.png')
    await download.saveAs(path)
    await checkSheet(path)
    comparisons.push({ code, name, path })

    // Reuse the exhibit's bundled fonts for the small nameplates.
    const label = await page.evaluate(
      ({ width, id, name }) => {
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = 76
        const c = canvas.getContext('2d')
        c.fillStyle = '#df4129'
        c.fillRect(29, 39, 24, 4)
        c.fillStyle = '#24252a'
        c.font = '500 19px "JetBrains Mono",monospace'
        c.fillText(id, 64, 48)
        c.font = 'italic 900 28px "Exo 2",sans-serif'
        c.fillText(document.querySelector('h1').innerText, 106, 51)
        c.font = '600 22px "Microsoft YaHei",sans-serif'
        c.textAlign = 'right'
        c.fillText(name, width - 29, 49)
        return canvas.toDataURL('image/png').split(',')[1]
      },
      { width, id, name }
    )
    const input = await sharp(path)
      .extract({ left: 0, top: 0, width: 1200, height: 800 })
      .resize(width, height)
      .composite([{ input: Buffer.from(label, 'base64'), left: 0, top: 0 }])
      .png()
      .toBuffer()
    cards.push({ input, left: (i % 3) * (width + gap), top: Math.floor(i / 3) * (height + gap) })
    const study = await clayStudy(page, code, Buffer.from(label, 'base64'))
    studies.push({ input: study, left: (i % 3) * (width + gap), top: Math.floor(i / 3) * (studyHeight + gap) })
    await detailsFor(page, code, Buffer.from(label, 'base64'), i)
    console.log(id, code, name, '· 6 views, 2 clay studies, 6 close-ups and a zebra check verified')
  }
  await comparisonSheet(page, comparisons)
  assert.deepEqual(faults, [])
  const create = { width: width * 3 + gap * 2, height: height * 3 + gap * 2, channels: 3, background: '#fafafa' }
  await sharp({ create }).composite(cards).png().toFile(join(root, '九车总览.png'))
  const grid = { ...create, height: studyHeight * 3 + gap * 2 }
  await sharp({ create: grid }).composite(studies).png().toFile(join(root, '灰模检查.png'))
  await sharp({ create: grid }).composite(bodywork).png().toFile(join(root, '车头与车侧.png'))
  await sharp({ create: grid }).composite(assemblies).png().toFile(join(root, '灯组与前轮.png'))
  await sharp({ create: grid }).composite(corners).png().toFile(join(root, '转角检查.png'))
  await sharp({ create }).composite(details).png().toFile(join(root, '局部细节.png'))
  console.log(
    views.size,
    'design views,',
    clayViews.size,
    'clay studies and',
    studiesSeen.size,
    'close-ups ·',
    root
  )
} finally {
  await browser.close()
}
