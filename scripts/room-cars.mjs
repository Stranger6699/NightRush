// Render each model with two garage configurations. The lobby and the
// interactive car selector must share the existing WebGL context.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { createServer } from 'vite'

const root = '.qa/room-cars/covers'
const server = await createServer({
  server: { host: '127.0.0.1', port: 0, hmr: false, open: false, watch: null },
  plugins: [
    {
      name: 'room-cars',
      transformIndexHtml: {
        order: 'pre',
        handler: () => `<!doctype html><link rel="icon" href="data:,"><canvas></canvas>
          <script type="module">
            import './style.css'
          </script>`,
      },
    },
  ],
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    args: ['--enable-gpu', '--mute-audio'],
  })
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => {
    if (m.type() === 'error' || m.text().includes('THREE.WebGLProgram')) errors.push(m.text())
  })
  await mkdir(root, { recursive: true })
  let previous
  await page.exposeFunction('saveCar', async (url, png) => {
    const frame = sharp(Buffer.from(png, 'base64'))
    const { info } = await frame
      .clone()
      .trim({ background: '#00000000', threshold: 1 })
      .toBuffer({ resolveWithObject: true })
    assert.ok(
      info.trimOffsetLeft < 0 &&
        info.trimOffsetTop < 0 &&
        info.width - info.trimOffsetLeft < 640 &&
        info.height - info.trimOffsetTop < 320,
      'clipped or empty frame: ' + url
    )
    const data = await frame
      // Same brightness as the small cards, which skip scene bloom.
      .linear([1.36, 1.36, 1.36, 1], [0, 0, 0, 0])
      .webp({ quality: 83, effort: 5 })
      .toBuffer()
    assert.ok(!previous?.equals(data), 'repeated frame: ' + url)
    previous = data
    await writeFile(root + '/' + url, data)
    console.log(url, data.length)
  })
  await page.goto(server.resolvedUrls.local[0])
  await page.evaluate(async () => {
    await document.fonts.load('italic 900 54px "Exo 2"')
    await document.fonts.load('900 64px "Barlow Condensed"')
    const { GameRenderer } = await import('/graphics/renderer.ts')
    const { defaultProfile } = await import('/game/profile.ts')
    const { cars, paints } = await import('/game/catalog.ts')
    const profile = defaultProfile(true)
    const game = await GameRenderer.create(document.querySelector('canvas'), profile)
    const { renderer } = game.output
    const alpha = renderer.getClearAlpha()
    try {
      let base
      for (const [model, car] of cars.entries()) {
        const job = profile.garage[model]
        for (const variant of ['stock', 'custom']) {
          if (variant === 'custom') {
            job.paint = (job.paint + 1) % paints.length
            job.glow = 0
            job.wheels = (job.wheels + 1) % 4
            job.decals = 2
          }
          const cover = game.roomCarCover(model, job, profile)
          if (
            renderer.getRenderTarget() ||
            renderer.getClearAlpha() !== alpha ||
            game.cars[0].model !== profile.car
          )
            throw new Error('Failed to restore showroom car and render target')
          await window.saveCar(`car-${car.code}-${variant}.webp`, cover.split(',')[1])
          game.showRoomCar(model, job, !base)
          const { scene } = game.roomStage
          base ??= scene.children[0]
          const fleet = game.world.fleet
          if (scene.children.length !== 2 || scene.children[0] !== base || fleet.parent !== scene)
            throw new Error('The preview must contain only the shared base and the fleet')
          if (
            fleet.children.length !== 1 ||
            game.cars[0].model !== model ||
            Object.keys(job).some(key => game.cars[0].paintJob[key] !== job[key])
          )
            throw new Error('Wrong vehicle or paint for ' + car.code + ' / ' + variant)
        }
      }
      game.restoreStudio(profile)
      if (game.world.fleet.parent !== game.world.scene || game.cars[0].model !== profile.car || game.roomStage)
        throw new Error('Failed to restore the solo showroom')
    } finally {
      game.dispose()
    }
  })
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
