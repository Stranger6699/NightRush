// Generate review copies only. The shipped images retain the catalogue
// indices used by saves, the event background and course thumbnails.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { createServer } from 'vite'

const output = '.qa/covers'
const dream = process.argv.includes('--dream')
const viewport = { width: 1920, height: 1080 }
// Metres in the track's coordinates, roll in radians, field of view in degrees.
const shots = [
  { at: 31, lane: 2.1, side: -0.83, back: 7.3, height: 1.5, aim: 1.91, roll: -0.008, fov: 46, pan: 3.96 },
  { at: 147, lane: 2.4, side: -0.62, back: 7.39, height: 1.47, aim: 1.88, roll: -0.019, fov: 46, pan: 4.1 },
  { at: 96, lane: -1.8, side: 1.33, back: 7.36, height: 1.45, aim: 2, roll: 0.014, fov: 47, pan: -6.7 },
  { at: 112, lane: -1.8, side: 0.9, back: 7.45, height: 1.45, aim: 1.89, roll: 0.012, fov: 47, pan: -6 },
]
const dreamShots = [
  { at: 663, lane: -4.1, side: -6.74, back: 6.82, height: 1.56, aim: 1.93, roll: -0.065, fov: 44, pan: 3.96 },
]

const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false, open: false, watch: null } })
let browser
try {
  await server.listen()
  await mkdir(output, { recursive: true })
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    headless: true,
    args: ['--enable-gpu', '--mute-audio'],
  })
  const page = await browser.newPage({ viewport })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.route('**/covers.html', route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><body style="margin:0"><canvas style="display:block;width:100vw;height:100vh"></canvas>',
    })
  )
  await page.goto(server.resolvedUrls.local[0] + 'covers.html')
  const frames = await page.evaluate(
    async ({ shots, dream }) => {
      const { GameRenderer } = await import('/graphics/renderer.ts')
      const { defaultProfile } = await import('/game/profile.ts')
      const { Race } = await import('/game/race.ts')
      const profile = defaultProfile(false)
      const settings = Object.assign(profile.settings, {
        camera: 0,
        quality: 'ultra',
        rain: false,
        blur: false,
        shake: false,
        bloom: true,
      })
      const canvas = document.querySelector('canvas')
      const renderer = await GameRenderer.create(canvas, profile)
      const view = { mode: 'play', frozen: true, countdown: 0, lookBack: false }
      const frames = []
      try {
        for (const [index, shot] of shots.entries()) {
          const course = dream ? 0 : index
          const { at, lane, side, back, height, aim, roll, fov, pan } = shot
          const model = [0, 1, 2, 0][course]
          const race = new Race(
            { course, mode: dream ? 'dream' : course < 2 ? 'race' : 'time', laps: 2, difficulty: 1 },
            model
          )
          const job = { ...profile.garage[model], paint: [0, 2, 5, 1][course], glow: [1, 3, 3, 1][course] }
          await renderer.loadRace(race, job, async () => {})
          const t = race.track
          if (dream) race.lap = 2
          renderer.resetCamera()
          renderer.time = race.elapsed = 7.96
          for (const [i, car] of race.all.entries()) {
            car.place(
              (dream ? t.length : 0) + at + [0, 10.5, 16.4, 25.5, 31.1, 36.79][i],
              [lane, -4.9, -0.9, 4.35, -5, 1.41][i]
            )
            car.speed = 42
            car.rpm = 0.66
            car.gear = 3
            car.spin = car.s / 0.352
            car.steering = t.node(car.s).curvature * 39
          }
          // Stage the tracking camera in this isolated renderer. All scene
          // passes, including the reflections, see the same projection.
          renderer.follow = () => {
            const c = renderer.camera
            const p = t.at(at)
            const look = t.at(at + 9.6, side + pan)
            c.clearViewOffset()
            c.fov = fov
            c.position.set(
              p.x + side * p.rx - p.rz * back,
              p.y + height - back * Math.sin(p.pitch),
              p.z + side * p.rz + p.rx * back
            )
            c.lookAt(look.x, look.y + aim, look.z)
            c.rotateZ(roll)
          }
          for (let i = 0; i < 3; i++) renderer.draw(view, settings, 0)
          frames.push(canvas.toDataURL('image/webp', 0.924).split(',')[1])
        }
      } finally {
        renderer.dispose()
      }
      return frames
    },
    { shots: dream ? dreamShots : shots, dream }
  )
  assert.deepEqual(errors, [])
  for (const [i, frame] of frames.entries()) {
    const bytes = Buffer.from(frame, 'base64')
    const image = sharp(bytes)
    const { format, width, height } = await image.metadata()
    assert.deepEqual({ format, width, height }, { format: 'webp', ...viewport })
    assert.ok(
      (await image.stats()).channels.some(channel => channel.stdev > 12),
      'blank frame'
    )
    const path = output + (dream ? '/dream.webp' : '/track-' + i + '.webp')
    await writeFile(path, bytes)
    console.log(path, width, height, bytes.length)
  }
} finally {
  await browser?.close()
  await server.close()
}
