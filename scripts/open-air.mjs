// Capture the three open vehicles using real showroom, track and cockpit
// passes. No showcase camera or test state ships in the game.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const server = await createServer({
  server: { host: '127.0.0.1', port: 0, open: false, watch: null, hmr: false },
  plugins: [
    {
      name: 'vehicle-gallery',
      transformIndexHtml: {
        order: 'pre',
        handler:
          () => `<!doctype html><link rel="icon" href="data:,"><canvas style="width:100vw;height:100vh;display:block"></canvas>
        <script type="module">import './style.css'</script>`,
      },
    },
  ],
})
const output = process.argv.includes('--docs') ? 'docs/screens' : '.qa/open-air'
const errors = []
let browser
try {
  await server.listen()
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    args: ['--enable-gpu', '--mute-audio'],
  })
  const page = await browser.newPage({ viewport: { width: 1536, height: 864 } })
  page.on('pageerror', e => errors.push(e.message))
  page.on('requestfailed', request => console.error(request.url(), request.failure()?.errorText))
  page.on('console', m => {
    if (m.type() === 'error' || m.text().includes('THREE.WebGLProgram')) errors.push(m.text())
  })
  await page.goto(server.resolvedUrls.local[0])
  const result = await page.evaluate(async () => {
    await Promise.all(
      ['italic 900 54px "Exo 2"', '900 64px "Barlow Condensed"', '700 20px "JetBrains Mono"'].map(font =>
        document.fonts.load(font)
      )
    )
    const { GameRenderer } = await import('/graphics/renderer.ts')
    const { defaultProfile } = await import('/game/profile.ts')
    const { cars, isHoverBike } = await import('/game/catalog.ts')
    const { Race } = await import('/game/race.ts')
    const canvas = document.querySelector('canvas')
    const sheet = document.createElement('canvas')
    const w = 768,
      h = 432,
      header = 122,
      gap = 6
    sheet.width = 3 * w + 2 * gap
    sheet.height = header + 3 * h + 2 * gap
    const c = sheet.getContext('2d')
    c.fillStyle = '#090d19'
    c.fillRect(0, 0, sheet.width, sheet.height)
    c.imageSmoothingQuality = 'high'
    const profile = defaultProfile()
    const settings = Object.assign(profile.settings, { quality: 'ultra', blur: false, shake: false, rain: false })
    const game = await GameRenderer.create(canvas, profile)
    const view = { mode: 'garage', countdown: 0, lookBack: false, frozen: true }
    const views = [
      { code: 'SP', color: '#ffa6cb', course: 1, metres: 148, size: 4.78, azimuth: -0.75 },
      { code: 'XR', color: '#e4fb42', course: 3, metres: 123, size: 5.36, azimuth: -0.68 },
      { code: 'H1', color: '#64e5ff', course: 0, metres: 101, size: 3.96, azimuth: -0.73 },
    ]
    const studio = game.studio
    const follow = game.follow
    try {
      for (const [column, shot] of views.entries()) {
        const model = cars.findIndex(car => car.code === shot.code)
        const car = cars[model],
          bike = isHoverBike(model)
        const x = column * (w + gap)
        c.fillStyle = shot.color
        c.fillRect(x, 0, w, 5)
        c.font = 'italic 900 54px "Exo 2"'
        c.fillStyle = '#eff4fd'
        const make = car.make + ' '
        c.fillText(make, x + 34, 68)
        c.fillStyle = shot.color
        c.fillText(car.code, x + 34 + c.measureText(make).width, 68)
        c.font = '900 72px "Barlow Condensed"'
        c.textAlign = 'right'
        c.fillText(car.number, x + w - 35, 86)
        c.textAlign = 'left'
        c.fillStyle = '#becce4'
        c.font = '700 19px "JetBrains Mono"'
        c.fillText([car.class, car.drive, car.top + ' KM/H'].join('  /  '), x + 36, 102)
        const capture = row => {
          for (let i = 0; i < 2; i++) game.draw(view, settings, 0)
          c.drawImage(canvas, x, header + row * (h + gap), w, h)
          const pixels = c.getImageData(x, header + row * (h + gap), w, h).data
          if (!pixels.some((v, i) => i % 4 < 3 && v > 150)) throw new Error(shot.code + ' blank frame ' + row)
        }
        const angle = (yaw, distance, y, target, p) => {
          const cam = game.camera
          cam.clearViewOffset()
          cam.fov = 36
          cam.position.set(p.x + Math.sin(yaw) * distance, p.y + y, p.z + Math.cos(yaw) * distance)
          cam.lookAt(p.x, p.y + target, p.z)
        }
        profile.car = model
        if (column) game.showStudio(profile)
        else game.showCar(profile)
        if (game.cars[0].wheels.length !== (bike ? 0 : 4)) throw Error(shot.code + ' wrong running gear')
        view.mode = 'garage'
        game.studio = () => angle(-2.27, shot.size, bike ? 1.98 : 2.23, bike ? 0.65 : 0.39, { x: 0, y: 0, z: 0 })
        capture(0)
        game.studio = studio
        const race = new Race({ mode: 'time', course: shot.course, laps: 1, difficulty: 1 }, model)
        await game.loadRace(race, profile.garage[model], async () => {})
        const p = race.player
        p.place(shot.metres, 0)
        Object.assign(p, {
          speed: 65,
          rpm: 0.79,
          throttle: 1,
          gear: bike ? 1 : 5,
          spin: bike ? 0 : 1,
          nitro: 78,
          lean: bike ? 0.022 : 0.012,
          steering: 0.14,
        })
        game.time = race.elapsed = 7.8
        view.mode = 'play'
        settings.camera = 0
        game.follow = () => angle(shot.azimuth - p.yaw, shot.size + 0.25, bike ? 2.06 : 2.03, bike ? 0.79 : 0.37, p)
        capture(1)
        game.follow = follow
        game.resetCamera()
        settings.camera = 3
        capture(2)
        if (!game.world.lens.cockpit || game.cockpit.backGlass) throw Error(shot.code + ' closed cockpit')
        // Advance a dry handbrake slide with boost. The two roadsters lay
        // down rubber, while the H1 banks without touching the surface.
        settings.camera = 0
        view.frozen = false
        game.resetCamera()
        for (let i = 0; i < 4; i++) {
          p.place(shot.metres + i * 2, 0)
          Object.assign(p, {
            speed: 60,
            lean: 0.064,
            drift: 1,
            slip: 0.34,
            throttle: 1,
            boosting: true,
            immunity: 0,
          })
          race.elapsed += 1 / 30
          game.draw(view, settings, 1 / 30)
        }
        const rubber = game.effects.skids.geometry.drawRange.count
        if (rubber > 0 === bike) throw Error(shot.code + ' wrong tire marks ' + rubber)
        if (bike) {
          const { frame, material } = game.cars[0]
          if (frame.rotation.z > -0.32 || material.uniforms.uThrust.value !== 1)
            throw Error('H1 missing bank or thrust')
          settings.minimalMotion = true
          game.draw(view, settings, 1 / 30)
          const level = frame.position.y
          race.elapsed += 0.63
          game.draw(view, settings, 1 / 30)
          if (Math.abs(frame.rotation.z) > 0.15 || frame.position.y !== level) throw Error('H1 reduced motion')
          settings.minimalMotion = false
        }
        view.frozen = true
      }
    } finally {
      game.dispose()
    }
    return sheet.toDataURL('image/webp', 0.94).split(',')[1]
  })
  assert.deepEqual(errors, [])
  await mkdir(output, { recursive: true })
  const path = output + '/open-air.webp'
  await writeFile(path, Buffer.from(result, 'base64'))
  console.log('PASS SP, XR and H1 showroom, racing and rider cameras', path)
} finally {
  await browser?.close()
  await server.close()
}
