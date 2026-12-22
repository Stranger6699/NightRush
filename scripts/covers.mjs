// Generate review copies only. The shipped images retain the catalogue
// indices used by saves, the event background and course thumbnails.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { createServer } from 'vite'

const output = '.qa/covers'
const guide = process.argv.includes('--dream-guide')
const danger = process.argv.includes('--danger')
const rift = process.argv.includes('--rift')
const viewport = rift ? { width: 640, height: 480 } : { width: 1920, height: 1080 }
// Roadside windows may glimpse landmarks on tracks outside the race.
// Stage an empty road here, with no other rifts or gameplay overlays.
const vistas = [
  { at: 27, height: 2.8, aim: 4.7, fov: 62 },
  { at: 142, height: 3.1, aim: 6.8, fov: 65 },
  { at: 90, height: 2.9, aim: 3.4, fov: 60 },
  { at: 82, height: 2.7, aim: 3.9, fov: 64 },
  { at: 55, height: 2.7, aim: 5.5, fov: 62 },
]
// Metres in the track's coordinates, roll in radians, field of view in degrees.
const shots = [
  { at: 31, lane: 2.1, side: -0.83, back: 7.3, height: 1.5, aim: 1.91, roll: -0.008, fov: 46, pan: 3.96 },
  { at: 147, lane: 2.4, side: -0.62, back: 7.39, height: 1.47, aim: 1.88, roll: -0.019, fov: 46, pan: 4.1 },
  { at: 96, lane: -1.8, side: 1.33, back: 7.36, height: 1.45, aim: 2, roll: 0.014, fov: 47, pan: -6.7 },
  { at: 112, lane: -1.8, side: 0.9, back: 7.45, height: 1.45, aim: 1.89, roll: 0.012, fov: 47, pan: -6 },
  { at: 65.5, lane: 2.12, side: -0.71, back: 7.38, height: 1.51, aim: 2.24, roll: -0.018, fov: 51, pan: 2.97 },
]
// The same electrical fault as in play, frozen on the first discharge.
const dangerShots = [
  { ...shots[4], course: 4, at: 63, powerSeed: 5688, height: 1.34, aim: 2.08, back: 6.65, roll: -0.042 },
]
// Final-lap landmarks for the route guide. Keep the two lane choices in
// the driver's frame, and let the horizon frame the inverted bay bridge.
const guideShots = [
  {
    course: 1,
    at: 2028,
    lane: -1.6,
    side: 1.8,
    back: 8.3,
    height: 1.85,
    aim: 1.68,
    roll: -3.12,
    fov: 54,
    pan: -4.61,
  },
  { course: 2, at: 742, lane: 3.15, side: 0.9, back: 9, height: 4.17, aim: 1.29, roll: -0.017, fov: 55, pan: 1.83 },
  {
    course: 3,
    at: 3355,
    lane: -4.71,
    side: -1.53,
    back: 9.4,
    height: 4.49,
    aim: 1.33,
    roll: 0.014,
    fov: 56,
    pan: -2.98,
  },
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
    async ({ shots, guide, danger, rift }) => {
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
          const { course = index, at, lane = 0, side = 0, back = 0, height, aim, roll = 0, fov, pan = 0 } = shot
          const model = [0, 1, 2, 0, 5][course]
          const race = new Race(
            {
              course,
              mode: guide ? 'dream' : rift || course < 2 || course === 4 ? 'race' : 'time',
              laps: guide ? 3 : 2,
              difficulty: 1,
              danger,
            },
            model,
            undefined,
            { powerSeed: shot.powerSeed }
          )
          const job = { ...profile.garage[model], paint: [0, 2, 5, 1, 0][course], glow: [1, 3, 3, 1, 4][course] }
          if (danger) job.glow = 1
          await renderer.loadRace(race, job, async () => {})
          if (rift) {
            renderer.world.fleet.visible = false
            renderer.world.fx.visible = false
            renderer.road.update([], false)
            // Suppress the per-frame car reflections as well as the models.
            renderer.road.update = () => {}
          }
          const t = race.track
          if (guide) race.lap = 3
          renderer.resetCamera()
          renderer.time = race.elapsed = 7.96
          // Keep the staged pack on the surviving lanes in final-lap guide shots.
          for (const [i, car] of race.all.entries()) {
            const metres = at + [0, 10.5, 16.4, 25.5, 31.1, 36.79][i]
            const gap = guide && i > 0 && race.dream.layout.gaps.find(g => metres >= g.start && metres <= g.end)
            let offset = [lane, -4.9, -0.9, 4.35, -5, 1.41][i]
            if (gap) {
              const lanes = gap.left === null ? [3.2, 6.7] : [-4.8, 6.7]
              offset = lanes[i % 2]
            }
            car.place((race.lap - 1) * t.length + metres, offset)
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
            const look = t.at(at + (rift ? 40 : 9.6), side + pan)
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
          frames.push({ course, data: canvas.toDataURL('image/webp', 0.924).split(',')[1] })
        }
      } finally {
        renderer.dispose()
      }
      return frames
    },
    { shots: rift ? vistas : danger ? dangerShots : guide ? guideShots : shots, guide, danger, rift }
  )
  assert.deepEqual(errors, [])
  for (const frame of frames) {
    const bytes = Buffer.from(frame.data, 'base64')
    const image = sharp(bytes)
    const { format, width, height } = await image.metadata()
    assert.deepEqual({ format, width, height }, { format: 'webp', ...viewport })
    assert.ok(
      (await image.stats()).channels.some(channel => channel.stdev > 12),
      'blank frame'
    )
    const name = (rift ? 'rift-' : guide ? 'dream-guide-' : 'track-') + frame.course
    const path = output + '/' + name + (danger ? '-danger' : '') + '.webp'
    await writeFile(path, bytes)
    console.log(path, width, height, bytes.length)
  }
} finally {
  await browser?.close()
  await server.close()
}
