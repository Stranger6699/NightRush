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
  { at: 1128, side: 1, height: 1.76, aim: 4.2, fov: 54 },
  { at: 862, side: 5, height: 3.7, pan: -22, aim: 6.2, fov: 55 },
  { at: 673.2, side: -0.4, height: 1.73, aim: 4, fov: 58 },
  { at: 3149, side: -3, height: 2, pan: 3, aim: 5.7, fov: 61 },
  { at: 7675, side: 3, height: 1.8, pan: -18, aim: 7, fov: 55 },
]
// Metres in the track's coordinates, roll in radians, field of view in degrees.
const shots = [
  { at: 1138, lane: 1.79, side: -0.86, back: 8.19, height: 1.43, aim: 2.77, roll: -0.011, fov: 46, pan: 4.14 },
  { at: 147, lane: 2.4, side: -0.62, back: 7.39, height: 1.47, aim: 1.88, roll: -0.019, fov: 46, pan: 4.1 },
  { at: 682.5, lane: -1.8, side: 1.03, back: 7.89, height: 1.51, aim: 2.68, roll: 0.015, fov: 48, pan: -4.93 },
  { at: 3154, lane: -2.1, side: 0.82, back: 8.3, height: 1.47, aim: 3.16, roll: 0.012, fov: 50, pan: -3.86 },
  { at: 7682.6, lane: 0.3, side: 3.27, back: 8.48, height: 1.41, aim: 4.01, roll: 0, fov: 54, pan: -6.84 },
]
// The same electrical fault as in play, frozen on the first discharge.
const dangerShots = [
  {
    course: 4,
    at: 63,
    lane: 2.12,
    side: -0.71,
    powerSeed: 5688,
    height: 1.34,
    aim: 2.08,
    back: 6.65,
    roll: -0.042,
    fov: 51,
    pan: 2.97,
  },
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
          settings.rain = course === 0 && !rift
          const job = {
            ...profile.garage[model],
            paint: [0, 2, 5, 1, 0][course],
            glow: guide ? [1, 3, 3, 1, 4][course] : 0,
          }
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
          renderer.time = race.elapsed = course === 0 ? 7.26 : 7.96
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
          if (settings.rain) {
            // Roll into the shot so airborne water has time to leave the
            // tyres. End on the same station and train position every run.
            const ends = race.all.map(car => [car.s, car.offset])
            race.elapsed -= 18 / 60
            renderer.time = race.elapsed
            for (let f = 17; f >= 0; f--) {
              race.elapsed += 1 / 60
              for (const [i, car] of race.all.entries()) {
                const [s, x] = ends[i]
                car.place(s - (42 * f) / 60, x)
                car.speed = 42
                car.spin = car.s / 0.352
                car.steering = t.node(car.s).curvature * 39
              }
              renderer.draw({ ...view, frozen: false }, settings, 1 / 60)
            }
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
