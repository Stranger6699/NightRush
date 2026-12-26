// Renderer-only benchmark. Identical world-space choreography on both versions,
// independent of AI, input sampling or frame rate. No hooks in the game bundle.
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const baseline = process.argv.includes('--baseline')
if (baseline && !JSON.parse(await readFile('package.json', 'utf8')).version.startsWith('1.1.')) {
  throw Error('Record --baseline only from a V1.1 checkout. Omit this flag to measure V1.2.')
}
const output = '.qa/scenes-' + (baseline ? 'v11' : 'v12')
const quality = process.env.QUALITY || 'high'
const reduced = process.argv.includes('--reduced')
const shots = process.argv.includes('--shots')
const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false, open: false } })
let browser
try {
  await server.listen()
  await mkdir(output, { recursive: true })
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    headless: true,
    args: ['--enable-gpu', '--mute-audio', '--enable-precise-memory-info'],
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const faults = []
  page.on('pageerror', e => faults.push(e.message))
  page.on('console', m => {
    if (m.type() === 'error') faults.push(m.text())
  })
  await page.route('**/benchmark.html', route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><body style="margin:0"><canvas style="display:block;width:100vw;height:100vh"></canvas>',
    })
  )
  await page.goto(server.resolvedUrls.local[0] + 'benchmark.html')
  const hardware = await page.evaluate(
    async ({ quality, reduced }) => {
      const { GameRenderer } = await import('/graphics/renderer.ts')
      const { defaultProfile } = await import('/game/profile.ts')
      const { Race } = await import('/game/race.ts')
      const profile = defaultProfile(reduced)
      profile.settings.quality = quality
      const renderer = await GameRenderer.create(document.querySelector('canvas'), profile)
      window.bench = { renderer, Race, profile }
      const gl = renderer.output.renderer.getContext()
      const ext = gl.getExtension('WEBGL_debug_renderer_info')
      return {
        gpu: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
        chrome: navigator.userAgent,
        quality,
        reduced,
        resolution: [renderer.output.widthPx, renderer.output.heightPx],
      }
    },
    { quality, reduced }
  )
  console.log(hardware)
  const scenes = [
    { name: 'rain', course: 0, model: 0, camera: 0, start: 0, speed: 62 },
    { name: 'tunnel', course: 2, model: 2, camera: 0, start: 0.107, speed: 60 },
    { name: 'final', course: 0, model: 0, camera: baseline ? 2 : 3, start: 1.82, speed: 76 },
  ]
  if (shots)
    scenes.push(
      { name: 'bay', course: 1, model: 1, camera: 3, start: 0.03, speed: 77 },
      { name: 'sky', course: 3, model: 2, camera: 3, start: 0.11, speed: 70 }
    )
  // Keep the three comparative timings unchanged. Check the cable crossing,
  // summit crest and downhill tunnel approach in the screenshot pass.
  if (shots && !baseline)
    scenes.push(
      { name: 'aurora-village', course: 4, model: 0, camera: 3, start: 0, speed: 40 },
      { name: 'aurora-summit', course: 4, model: 8, camera: 0, start: 0.645, speed: 72 },
      { name: 'aurora-descent', course: 4, model: 5, camera: 0, start: 0.749, speed: 78 }
    )
  const results = []
  for (const scene of scenes) {
    const result = await page.evaluate(
      async ({ scene, shots }) => {
        const { renderer, Race, profile } = window.bench
        const { course, model, camera, start, speed } = scene
        const race = new Race({ mode: course === 2 ? 'drift' : 'race', course, laps: 2, difficulty: 1 }, model)
        await renderer.loadRace(race, profile.garage[model], async () => {})
        profile.settings.camera = camera
        const view = { mode: 'play', countdown: 0, lookBack: false, frozen: false }
        const frames = []
        const next = () => new Promise(resolve => requestAnimationFrame(resolve))
        for (let trial = 0; trial < (shots ? 1 : 3); trial++) {
          const samples = []
          renderer.resetCamera()
          let prev = performance.now()
          for (let i = -60; i < (shots ? 1 : 300); i++) {
            await next()
            const sec = i / 60
            const s = start * race.track.length + (sec + 1.5) * speed
            race.elapsed = (start > 1 ? 73 : 8) + sec
            race.lap = start > 1 ? 2 : 1
            for (const [j, d] of race.all.entries()) {
              d.place(s + j * 10, j === 0 ? 0 : j === 1 ? 0.7 : j % 2 ? 3.5 : -3.5)
              const k = race.track.node(d.s).curvature
              d.speed = speed
              d.rpm = 0.75
              d.gear = 5
              d.spin = d.s / 0.352
              d.steering = Math.max(-1, Math.min(1, k * speed))
              d.drift = course === 2 ? 0.9 : Math.abs(d.steering) * 0.35
              d.slip = course === 2 ? 0.31 * Math.cos(sec * 2.5) : 0.13 * d.steering
              d.brake = course === 2 ? 0.8 : 0
            }
            renderer.draw(view, profile.settings, 1 / 60)
            const now = performance.now()
            if (i >= 0) samples.push({ ms: now - prev, s: Math.round(s % race.track.length) })
            prev = now
          }
          samples.sort((a, b) => a.ms - b.ms)
          frames.push({
            p95: +samples[Math.ceil(samples.length * 0.95) - 1].ms.toFixed(2),
            worst: samples.at(-1),
            heapMB: Math.round((performance.memory?.usedJSHeapSize || 0) / 1048576),
            calls: renderer.output.calls,
            ...renderer.output.renderer.info.memory,
          })
        }
        return frames
      },
      { scene, shots }
    )
    const entry = { scene: scene.name, result }
    console.log(scene.name, result)
    results.push(entry)
    await page.screenshot({
      path: output + '/' + scene.name + '-' + quality + (reduced ? '-reduced' : '') + '.png',
    })
    if (faults.length) throw new Error(faults.join('\n'))
  }
  if (!shots) {
    const file = output + '/' + quality + (reduced ? '-reduced' : '') + '.json'
    await writeFile(file, JSON.stringify({ hardware, results }, null, 2), { flag: baseline ? 'wx' : 'w' })
  }
  await page.evaluate(() => {
    const { renderer } = window.bench
    const gl = renderer.output.renderer.getContext()
    renderer.dispose()
    const error = gl.getError()
    if (error !== gl.NO_ERROR) throw new Error('WebGL error after scene playback: ' + error)
    if (gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL) || gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL))
      throw new Error('Canvas retains upload flags incompatible with 3D textures')
  })
} finally {
  await browser?.close()
  await server.close()
}
