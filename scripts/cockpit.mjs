// Compare the real vertex shader with the driver's perspective camera. A
// narrower view can crop the cabin, but cannot move a mount or shift the eye.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const shots = process.argv.includes('--shots')
const selected = process.argv.filter(arg => arg.startsWith('--car=')).map(arg => Number(arg.slice(6)))
const output = '.qa/cockpit/driver'
const sizes = [
  [1280, 720],
  [1280, 720, true],
  [640, 360, true],
  [1024, 768, true],
  [650, 640, true],
  [1680, 720],
  [2560, 720],
  [3840, 720],
]

async function setup() {
  const { GameRenderer } = await import('/graphics/renderer.ts')
  const { cabinMounts, wheelMount } = await import('/graphics/carProfile.ts')
  const { brakeLevers, cockpitSeats, shoulderCheck } = await import('/graphics/interior.ts')
  const { brakePin } = await import('/graphics/hoverHardware.ts')
  const { defaultProfile } = await import('/game/profile.ts')
  const { Race } = await import('/game/race.ts')
  const { cars, isHoverBike, isRoadster } = await import('/game/catalog.ts')
  const { FloatType, Matrix4, ShaderMaterial, Points, Raycaster, Vector2, Vector3, WebGLRenderTarget } =
    window.THREE
  const profile = defaultProfile()
  const settings = Object.assign(profile.settings, { camera: 3, quality: 'medium', rain: true, shake: true })
  await Promise.all(
    ['italic 900 32px "Exo 2"', 'italic 700 48px "Exo 2"', '700 60px "Barlow Condensed"'].map(font =>
      document.fonts.load(font)
    )
  )
  const game = await GameRenderer.create(document.querySelector('canvas'), profile)
  const gpu = game.output.renderer
  if (!gpu.extensions.has('EXT_color_buffer_float')) throw Error('Projection test needs floating-point targets')
  const target = new WebGLRenderTarget(256, 1, { type: FloatType, depthBuffer: false })
  const mirrors = { 18: 'left', 19: 'rear', 23: 'right', 26: 'tail' }
  const masks = []
  const glassCenters = new Map()
  let rightPasses = 0
  game.world.scene.onBeforeRender = (renderer, scene, camera, destination) => {
    const side = destination === game.mirrors?.right ? 'right' : destination === game.mirrors?.left ? 'left' : null
    if (!side) return
    const car = game.cars[0]
    const position = car.frame.worldToLocal(camera.position.clone())
    if (position.distanceTo(glassCenters.get(side)) > 1e-4)
      throw Error(`${cars[car.model].code} ${side} mirror camera left the glass`)
    if (side === 'right') rightPasses++
  }
  window.start = async model => {
    const race = new Race(profile.event, model)
    const bike = isHoverBike(model),
      open = bike || isRoadster(model)
    const { player } = race
    const { s, offset } = player
    Object.assign(player, { speed: 53, rpm: 0.74, gear: 5, nitro: 74 })
    await game.loadRace(race, profile.garage[model], async () => {})
    const { root, dash, wheel, bonnet, rear, material, frontGlass, backGlass } = game.cockpit
    if (open !== !backGlass || frontGlass.pane === backGlass?.pane) throw Error('Incorrect rear glazing')
    const code = cars[model].code
    for (const [part, mesh] of Object.entries({ dash, wheel, rear, bonnet })) {
      for (const [attribute, values] of Object.entries(mesh.geometry.attributes)) {
        if (!values.array.every(Number.isFinite)) throw Error(`${code} has invalid ${part} ${attribute}`)
      }
    }
    // Require every digit, the RPM and boost scales, and the route even
    // when a new binnacle looks unlike the previous dashboard moulds.
    const { surface } = dash.geometry.attributes
    const gauges = new Map()
    for (let i = 0; i < surface.count; i++) {
      const kind = surface.getW(i) % 32
      if (kind < 5 || (kind > 14 && kind !== 20)) continue
      if (!gauges.has(kind)) gauges.set(kind, [])
      gauges.get(kind).push(i)
    }
    for (const id of [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 20]) {
      if (!gauges.has(id)) throw Error(`${code} is missing gauge ${id}`)
    }
    const car = game.cars[0]
    const { camera } = game
    const eye = new Vector3(...cabinMounts[model].eye)
    // Each shell lifts the housings to clear its shoulders. Measure the
    // installed glass directly, independently of the camera mount code.
    // Both mirror meshes put the innermost ring at the centre of the UVs.
    const { position, uv } = dash.geometry.attributes
    for (const kind of [18, 23]) {
      const center = new Vector3()
      let count = 0
      for (let i = 0; i < surface.count; i++) {
        if (surface.getW(i) % 32 !== kind || uv.getX(i) !== 0.5 || uv.getY(i) !== 0.5) continue
        center.add(new Vector3().fromBufferAttribute(position, i))
        count++
      }
      if (!count) throw Error(`${code} missing ${mirrors[kind]} mirror center`)
      glassCenters.set(mirrors[kind], center.divideScalar(count).add(eye))
    }
    const mount = wheelMount(model)
    const hub = eye.clone().add(new Vector3(0, mount.y, mount.z))
    const origin = new Matrix4().makeTranslation(eye)
    const rearEye = eye
      .clone()
      .add(new Vector3(bike ? 0 : shoulderCheck.x, shoulderCheck.y[model], shoulderCheck.z))
    const shoulder = new Matrix4()
      .makeRotationY(bike ? -Math.PI : shoulderCheck.yaw)
      .multiply(new Matrix4().makeRotationX(-0.035))
    const changed = (a, b) => a.elements.some((v, i) => !(Math.abs(v - b.elements[i]) < 1e-5))
    const bases = new Map()
    let seenRight = false
    // Emit one pixel per vertex index, even for points outside the window.
    // RG holds the projected position and BA the actual texture coordinates.
    const probe = new ShaderMaterial({
      uniforms: material.uniforms,
      vertexShader: `#define main projectCabin
        ${material.vertexShader}
        #undef main
        varying vec4 landmark;
        void main(){
          projectCabin();
          landmark=vec4(gl_Position.xy/gl_Position.w,vUV);
          if(vData.a==18. || vData.a==19. || vData.a==23.)
            landmark.zw=vMirror.z>0. ? .5+.5*vMirror.xy/vMirror.z : vec2(-1.);
          vec2 pixel=vec2(gl_VertexID%256,gl_VertexID/256)+.5;
          gl_Position=vec4(pixel/vec2(256.,rows)*2.-1.,0.,1.);
          gl_PointSize=1.;
        }`,
      fragmentShader: 'varying vec4 landmark; void main(){gl_FragColor=landmark;}',
    })
    const counts = [dash, wheel, rear].map(mesh => mesh.geometry.attributes.position.count)
    target.setSize(256, Math.ceil(Math.max(...counts) / 256))
    probe.defines = { ...material.defines, rows: target.height }
    const read = mesh => {
      if (!mesh.visible || !mesh.geometry.attributes.position.count) throw Error('Missing cockpit')
      const points = new Points(mesh.geometry, probe)
      points.frustumCulled = points.matrixWorldAutoUpdate = false
      points.matrixWorld.copy(mesh.matrixWorld)
      const data = new Float32Array(target.width * target.height * 4)
      gpu.setRenderTarget(target)
      gpu.render(points, camera)
      gpu.readRenderTargetPixels(target, 0, 0, target.width, target.height, data)
      gpu.setRenderTarget(null)
      return {
        mesh,
        data,
        lens: camera.projectionMatrix.elements.slice(),
        view: camera.matrixWorldInverse.clone().multiply(mesh.matrixWorld),
      }
    }
    const checkImage = (target, uniform, label) => {
      const row = new Uint8Array(4 * target.width)
      gpu.readRenderTargetPixels(target, 0, target.height >> 1, target.width, 1, row)
      if (uniform.value !== target.texture || !row.some((v, i) => v !== row[i % 4]))
        throw Error(`Missing ${label} image`)
    }
    window.measure = ({ seat, turn, touch, rearShot }) => {
      settings.seat = seat
      settings.minimalMotion = !turn || (bike && seat === 0)
      // Freeze the blades on the outward stroke, at full sweep and returning.
      race.elapsed = seat === 2 ? 6.18 : turn > 0 ? 5.82 : 5.58
      // Moving to a different bend also catches a cabin left in world space.
      if (turn) player.place(race.track.length * (turn > 0 ? 0.31 : 0.75), turn)
      else player.place(s, offset)
      player.lean = turn * 0.07
      player.steering = turn
      if (bike) player.brake = turn < 0 ? 1 : turn > 0 ? 0.42 : 0
      player.suspension = turn * 0.018
      // At the lowest seat, combine braking with the bottom of a camera shake.
      game.time = (1.5 * Math.PI) / 93
      if (turn && seat === 2) Object.assign(player, { collision: 1, suspension: -0.0325 })
      game.resize(settings)
      game.resetCamera()
      const draw = lookBack => {
        rightPasses = 0
        game.draw({ mode: 'play', countdown: 0, frozen: true, lookBack, touch }, settings, 0)
        if (
          !root.visible ||
          rear.visible !== lookBack ||
          car.root.visible !== lookBack ||
          car.glazing.depthWrite === lookBack ||
          car.material.uniforms.uDriverView.value !== (lookBack ? 2 : 1) ||
          [dash, wheel, bonnet].some(m => m.visible === lookBack)
        )
          throw Error('Wrong cockpit parts visible')
        const wiping = material.uniforms.uWipe.value.x > 0
        if (
          game.world.lens.pane !== (lookBack ? (backGlass?.pane ?? null) : frontGlass.pane) ||
          wiping !== !(bike || lookBack || settings.minimalMotion) ||
          (lookBack && open && game.world.lens.drops !== 0)
        )
          throw Error('Wrong glass or wiper state')
      }
      const key = seat + '/' + turn
      const base = bases.get(key)
      if (bike && seat === 1 && !turn && !base) {
        player.gear = -1
        draw(false)
        const reverse = read(dash).data
        if (gauges.get(8).some(i => Math.floor(reverse[i * 4 + 2] * 12) !== 10))
          throw Error('Reverse is missing the R glyph')
        player.gear = 1
      }
      draw(false)
      const local = car.frame.matrixWorld.clone().invert()
      const pose = local.clone().multiply(camera.matrixWorld)
      const seatPose = cockpitSeats[seat]
      const driver = new Vector3().setFromMatrixPosition(pose).sub(eye)
      // Turn over the right shoulder, then release Q without resetting the camera.
      const before = read(dash).data
      if (bike && gauges.get(8).some(i => Math.floor(before[i * 4 + 2] * 12) !== 11))
        throw Error('Direct drive is missing the D glyph')
      if (bike ? wheel.rotation.y !== -0.1 * turn || wheel.rotation.z !== 0 : wheel.rotation.z !== -0.57 * turn)
        throw Error('Steering axis diverged from the controls')
      const projection = camera.projectionMatrix.clone()
      const { zoom, fov } = camera
      draw(true)
      const shoulderView = rearShot ? gpu.domElement.toDataURL('image/png').split(',')[1] : null
      const expected = shoulder.clone()
      if (bike)
        expected.premultiply(
          new Matrix4().makeRotationZ(-car.frame.rotation.z * (settings.minimalMotion ? 1 : 0.69))
        )
      expected.setPosition(rearEye.clone().add(driver))
      if (
        changed(local.clone().multiply(camera.matrixWorld), expected) ||
        changed(local.clone().multiply(rear.matrixWorld), origin) ||
        camera.view?.enabled ||
        camera.fov !== fov ||
        camera.zoom !== zoom ||
        rightPasses
      )
        throw Error('Unexpected over-shoulder view')
      const behind = read(rear)
      draw(false)
      if (changed(local.clone().multiply(camera.matrixWorld), pose) || changed(camera.projectionMatrix, projection))
        throw Error('Camera failed to return after Q')
      const lens = camera.projectionMatrix.elements
      if (
        !camera.isPerspectiveCamera ||
        lens[11] !== -1 ||
        lens[15] !== 0 ||
        Math.abs(lens[0] * innerWidth - lens[5] * innerHeight) > 1e-4
      )
        throw Error('Expected a perspective camera with square pixels')
      if (
        !turn &&
        (camera.fov !== seatPose.fov || driver.distanceTo(new Vector3(0, seatPose.y, seatPose.z)) > 1e-4)
      )
        throw Error('Camera left the driver seat')
      if (driver.distanceTo(material.uniforms.uEye.value) > 1e-4) throw Error('Mirrors lost the driver eye')
      if (
        changed(bonnet.matrixWorld, car.frame.matrixWorld) ||
        bonnet.material !== car.material ||
        !bonnet.geometry.index.count ||
        bonnet.geometry.attributes.position !== car.body.geometry.attributes.position
      )
        throw Error('Cockpit bonnet diverged from the exterior')
      if (
        changed(local.clone().multiply(dash.matrixWorld), origin) ||
        new Vector3().setFromMatrixPosition(wheel.matrixWorld).applyMatrix4(local).distanceTo(hub) > 1e-4
      )
        throw Error('Cabin or steering hub moved relative to the car')
      if (!base) {
        // Project the centres of the actual shader-positioned digits at
        // 191 km/h, gear 5 or D and 74% nitro. The hundreds cell (9) is hidden.
        const ray = new Raycaster()
        for (const id of [5, 6, 7, 8, 10, 11]) {
          const center = new Vector2()
          const indices = gauges.get(id)
          for (const i of indices) {
            center.x += before[i * 4]
            center.y += before[i * 4 + 1]
          }
          center.divideScalar(indices.length)
          ray.setFromCamera(center, camera)
          if (Math.abs(center.x) > 1 || Math.abs(center.y) > 1 || ray.intersectObject(wheel).length)
            throw Error(`${code} gauge ${id} obscured at seat ${seat}, steering ${turn}`)
          // The deflector and instrument rack must sit behind the screen.
          // Exclude glyphs since the shader moves them as their values change.
          if (bike) {
            const blocker = ray.intersectObject(dash).find(hit => {
              const kind = surface.getW(hit.face.a) % 32
              return kind < 5 || kind > 12
            })
            const z = dash.geometry.attributes.position.getZ(indices[0])
            if (blocker && dash.worldToLocal(blocker.point).z > z + 0.001)
              throw Error(`Motorcycle gauge ${id} blocked by the instrument rack at seat ${seat}`)
          }
        }
        if (bike) checkImage(game.mirrors.rear, material.uniforms.uRear, 'tail camera')
      }
      if (base && changed(pose, base.pose)) throw Error('Resizing moved the driver')
      if (base?.aspect === camera.aspect && changed(camera.projectionMatrix, base.projection))
        throw Error('Input or resolution changed the field of view')
      // Compare the visible roof, pillars and mirrors, ignoring trim colours.
      if (seat === 1 && !turn && !base) {
        const screen = game.output.screen
        const mask = new Uint16Array(2 * screen.width * screen.height)
        gpu.readRenderTargetPixels(screen, 0, screen.height / 2, screen.width, screen.height / 2, mask)
        for (const other of masks) {
          let diff = 0
          for (let i = 3; i < mask.length; i += 4) if ((mask[i] === 0) !== (other[i] === 0)) diff++
          if (diff < (mask.length / 4) * 0.01)
            throw Error('Indistinguishable cabin silhouettes for ' + cars[model].code)
        }
        masks.push(mask)
      }
      // Undo the principal point and focal length to compare each camera ray.
      // Every fixed vertex must also match the actual 3D mesh in view space.
      const point = new Vector3()
      const parts = [read(wheel), read(dash), behind]
      const glass = new Set()
      let error = 0,
        uv = 0,
        visible = false
      for (const [j, { mesh, data, view, lens }] of parts.entries()) {
        const { position, surface } = mesh.geometry.attributes
        const ref = base?.parts[j].data ?? data
        for (let i = 0; i < position.count; i++) {
          const k = i * 4
          const u = data[k + 2],
            v = data[k + 3]
          uv = Math.max(uv, Math.abs(u - ref[k + 2]), Math.abs(v - ref[k + 3]))
          if (mesh === dash) uv = Math.max(uv, Math.abs(u - before[k + 2]), Math.abs(v - before[k + 3]))
          const group = Math.floor(surface.getW(i) / 32),
            kind = surface.getW(i) % 32
          // In the two wider settings, even the deep round touring wheels
          // should fit at rest. The closest seat can crop the bottom rim.
          if (mesh === wheel && !bike && !turn && seat !== 2 && Math.abs(data[k + 1]) > 1.0001)
            throw Error(`${code} wheel cropped at seat ${seat}`)
          if (kind in mirrors) {
            if (!(u >= 0 && u <= 1 && v >= 0 && v <= 1))
              throw Error(`${cars[model].code} ${mirrors[kind]} mirror sampled outside the target at ${u}, ${v}`)
            glass.add(kind)
          }
          point.fromBufferAttribute(position, i)
          if (group === brakeLevers / 32) {
            const side = Math.sign(point.x)
            const angle = side * 0.095 * player.brake
            const x = point.x - side * brakePin[0]
            const z = point.z - brakePin[2]
            point.x = side * brakePin[0] + Math.cos(angle) * x - Math.sin(angle) * z
            point.z = brakePin[2] + Math.sin(angle) * x + Math.cos(angle) * z
          }
          if (kind === 27) {
            const scale = material.uniforms.uDigitScale.value
            const centre = new Vector3(u * scale, v * scale, point.z)
            point
              .sub(centre)
              .applyAxisAngle(new Vector3(0, 0, 1), (0.5 - player.rpm) * 2.832)
              .add(centre)
          }
          point.applyMatrix4(view)
          if (point.z > -camera.near) continue
          data[k] = (data[k] + lens[8]) / lens[0]
          data[k + 1] = (data[k + 1] + lens[9]) / lens[5]
          error = Math.max(error, Math.abs(data[k] - ref[k]), Math.abs(data[k + 1] - ref[k + 1]))
          if (group === 6 || group === 7 || group === 9 || group === 10 || (kind >= 5 && kind <= 12)) continue
          error = Math.max(error, Math.abs(data[k] + point.x / point.z), Math.abs(data[k + 1] + point.y / point.z))
          if (kind === 23) {
            point.applyMatrix4(camera.projectionMatrix)
            if (Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1 && Math.abs(point.z) <= 1) visible = true
          }
        }
      }
      if (glass.size !== 3 || !glass.has(bike ? 26 : 19)) throw Error('Missing mirror or rear camera')
      if (!base) bases.set(key, { parts, pose, aspect: camera.aspect, projection: camera.projectionMatrix.clone() })
      // Each model reveals the passenger mirror at its own field of view.
      if (rightPasses !== Number(visible))
        throw Error('Unexpected passenger mirror pass at ' + innerWidth + '×' + innerHeight)
      if (visible) {
        seenRight = true
        checkImage(game.mirrors.right, material.uniforms.uRight, 'passenger mirror')
      }
      return { drift: (error * lens[5] * innerHeight) / 2, uv, shoulderView }
    }
    window.finish = () => {
      probe.dispose()
      if (!seenRight) throw Error('No visible right mirror for ' + cars[model].code)
    }
  }
  window.cleanup = () => {
    target.dispose()
    game.dispose()
  }
  return cars.map(car => car.code)
}

const server = await createServer({
  server: { host: '127.0.0.1', port: 0, hmr: false, open: false, watch: null },
  plugins: [
    {
      name: 'cockpit',
      transformIndexHtml: {
        order: 'pre',
        handler:
          () => `<!doctype html><link rel="icon" href="data:,"><canvas style="width:100vw;height:100vh"></canvas>
          <script type="module">import * as THREE from 'three'; import './style.css'; window.THREE = THREE</script>`,
      },
    },
  ],
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', args: ['--enable-gpu'] })
  const page = await browser.newPage()
  const input = await page.context().newCDPSession(page)
  const faults = []
  page.on('pageerror', error => faults.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') faults.push(message.text())
  })
  await page.goto(server.resolvedUrls.local[0])
  const cars = await page.evaluate(setup)
  for (const id of selected) assert.ok(Number.isInteger(id) && cars[id], 'Unknown car ' + id)
  if (shots) await mkdir(output, { recursive: true })
  for (const [model, name] of cars.entries()) {
    if (selected.length && !selected.includes(model)) continue
    await page.evaluate(model => start(model), model)
    let peak = 0
    for (const [width, height, touch = false] of sizes) {
      await page.setViewportSize({ width, height })
      await input.send('Emulation.setTouchEmulationEnabled', { enabled: touch })
      const poses = [[0], [1], [2], [1, -1], [1, 1], [2, -1]]
      if (name === 'H1') poses.push([0, 1])
      for (const [seat, turn = 0] of poses) {
        const { drift, uv, shoulderView } = await page.evaluate(args => measure(args), {
          seat,
          turn,
          touch,
          rearShot: shots && seat === 1 && !turn,
        })
        const pose = `${name}-${width}x${height}-${seat}${touch ? '-touch' : ''}${turn ? '-turn' + turn : ''}`
        if (!(drift < 0.1)) faults.push(`${pose} drifted ${drift.toFixed(2)} px`)
        if (!(uv < 1e-5)) faults.push(`${pose} changed UVs by ${uv.toFixed(4)}`)
        peak = Math.max(peak, drift)
        if (shots) await page.screenshot({ path: `${output}/${pose}.png` })
        if (shoulderView) await writeFile(`${output}/${pose}-rear.png`, Buffer.from(shoulderView, 'base64'))
      }
    }
    await page.evaluate(() => finish())
    console.log(name, 'maximum projection error', peak.toFixed(4), 'px')
  }
  await page.evaluate(() => cleanup())
  assert.deepEqual(faults, [])
  console.log(
    'PASS driver perspective, shoulder checks, vehicle mounts, distinct cabins, stable UVs and mirror passes'
  )
} finally {
  await browser?.close()
  await server.close()
}
