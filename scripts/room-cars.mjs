// Run `node scripts/room-cars.mjs` to review, then add --write to update the
// shipped assets. Opening the online garage never needs a second WebGL context.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { createServer } from 'vite'

const root = process.argv.includes('--write') ? 'public' : '.qa/room-cars'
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
            import { WebGLRenderTarget } from 'three'
            window.RenderTarget = WebGLRenderTarget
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
  await mkdir(root + '/covers', { recursive: true })
  let previous
  await page.exposeFunction('saveCar', async (url, png) => {
    const background = '#00000000'
    const { data, info } = await sharp(Buffer.from(png, 'base64'))
      .trim({ background, threshold: 1 })
      .flip()
      .resize(640, 320, { fit: 'contain', background })
      // A separate exposure for the small cards, which skip scene bloom.
      .linear([1.36, 1.36, 1.36, 1], [0, 0, 0, 0])
      .webp({ quality: 83, effort: 5 })
      .toBuffer({ resolveWithObject: true })
    assert.ok(info.trimOffsetLeft < 0 && info.trimOffsetTop < 0, 'clipped or empty frame: ' + url)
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
    const { cars } = await import('/game/catalog.ts')
    const { seatPaint } = await import('/game/vehicle.ts')
    const { roomCarCover } = await import('/ui/roomCar.ts')
    const profile = defaultProfile(true)
    const game = await GameRenderer.create(document.querySelector('canvas'), profile)
    const { renderer } = game.output
    const { camera } = game
    // The showroom reflection probe is baked already. Render just the cars
    // onto a clear buffer to keep glass, exterior details and soft edges.
    const w = 1920,
      h = 1120
    const target = new window.RenderTarget(w, h, { samples: 4 })
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    const pixels = ctx.createImageData(w, h)
    const bytes = new Uint8Array(pixels.data.buffer)
    camera.aspect = w / h
    camera.fov = 24
    camera.position.set(-7.7, 2.63, -5.42)
    camera.lookAt(0, 0.58, 0)
    camera.updateProjectionMatrix()
    renderer.setClearColor(0, 0)
    try {
      let base
      for (const [model, car] of cars.entries()) {
        for (const index of seatPaint.keys()) {
          game.showRoomCar(model, index + 1, !base)
          const { scene } = game.roomStage
          base ??= scene.children[0]
          const fleet = game.world.fleet
          if (scene.children.length !== 2 || scene.children[0] !== base || fleet.parent !== scene)
            throw new Error('The preview must contain only the shared base and the fleet')
          if (
            fleet.children.length !== 1 ||
            game.cars[0].model !== model ||
            game.cars[0].paintJob.paint !== seatPaint[index]
          )
            throw new Error('Wrong vehicle or paint for ' + car.code + ' / ' + (index + 1))
          renderer.setRenderTarget(target)
          renderer.render(game.world.fleet, camera)
          renderer.setRenderTarget(null)
          renderer.readRenderTargetPixels(target, 0, 0, w, h, bytes)
          ctx.putImageData(pixels, 0, 0)
          await window.saveCar(roomCarCover(car.code, index + 1), canvas.toDataURL().split(',')[1])
        }
      }
      game.restoreStudio(profile)
      if (game.world.fleet.parent !== game.world.scene || game.cars[0].model !== profile.car || game.roomStage)
        throw new Error('Failed to restore the solo showroom')
    } finally {
      renderer.setRenderTarget(null)
      target.dispose()
      game.dispose()
    }
  })
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
