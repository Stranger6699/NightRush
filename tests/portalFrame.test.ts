import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { RiftRoute } from '../src/game/rift'
import { trackFor } from '../src/game/track'
import { Batch } from '../src/graphics/mesh'
import { portalBottom, PortalFrame, portalTop, portalWidth } from '../src/graphics/portalFrame'
import { riftCracks, riftWindows, vergePoint } from '../src/graphics/riftWindows'
import { riftWeather } from '../src/graphics/weather'

function near(a: number, b: number) {
  assert.ok(Math.abs(a - b) < 1e-7, `${a} vs ${b}`)
}

test('multi-map batches keep full position and atlas precision, surface IDs and HDR colour', () => {
  const batch = new Batch()
  batch.vertex([2031.017, 24.18, -9012.821], [-0.808, 0.577, 0.115], [0x5b3aff, 17, 3.27], 2.0293, 0.9833)
  const standard = batch.geometry()
  const compact = batch.geometry(true)
  for (const field of ['position', 'uv']) {
    assert.deepEqual(compact.getAttribute(field).array, standard.getAttribute(field).array)
  }
  for (const field of ['normal', 'surface']) {
    const a = standard.getAttribute(field),
      b = compact.getAttribute(field)
    assert.equal(b.array.byteLength, a.array.byteLength / 2)
    assert.ok(Math.abs(a.getX(0) - b.getX(0)) < 0.002)
    assert.ok(Math.abs(a.getY(0) - b.getY(0)) < 0.002)
    assert.ok(Math.abs(a.getZ(0) - b.getZ(0)) < 0.002)
  }
  assert.equal(compact.getAttribute('surface').getW(0), 17)
  standard.dispose()
  compact.dispose()
})

test('the two road frames agree at the aperture under steering, grade, camera offsets and reverse views', () => {
  const remote = new PerspectiveCamera()
  const viewer = new PerspectiveCamera(63, 16 / 9)
  viewer.setViewOffset(1280, 720, 0, 86.4, 1280, 720)
  const maps = new Set()
  for (const gate of new RiftRoute(3, 12).gates) {
    for (const reverse of [false, true]) {
      const frame = new PortalFrame(gate, reverse)
      const { entrance, exit, crop } = frame
      maps.add(entrance.track)
      assert.equal(frame.exitStage, gate.index + Number(!reverse))
      for (const [x, y, z] of [
        [-3, 2.9, 70],
        [6, 1.04, 7.5],
        [0, 1.31, 0.45],
        [0, 1.42, -0.63],
      ]) {
        viewer.position.set(x, y, z).applyQuaternion(entrance.rotation).add(entrance.center)
        viewer.quaternion.copy(entrance.rotation)
        viewer.rotateY(-0.09)
        viewer.rotateX(-0.12)
        assert.ok(frame.aim(remote, viewer))
        const eye = remote.position.clone().sub(exit.center).applyQuaternion(exit.rotation.clone().invert())
        near(eye.x / exit.track.half, x / entrance.track.half)
        near(eye.y, y)
        near(eye.z, z)
        assert.ok(crop.z >= 1 && crop.w >= 1)
        if (z < 1) assert.ok(crop.z > 6 && crop.w > 6)

        // Any point on the virtual opening must land on its own texel.
        const push = frame.center.distanceTo(entrance.center)
        for (const [u, v] of [
          [0, 0],
          [0.32, 0.81],
          [1, 1],
        ]) {
          const point = new Vector3(
            ((crop.x + u / crop.z) * 2 - 1) * exit.track.half * portalWidth,
            portalBottom + (crop.y + v / crop.w) * (portalTop - portalBottom),
            -push
          )
            .applyQuaternion(exit.rotation)
            .add(exit.center)
            .project(remote)
          near(point.x, 2 * u - 1)
          near(point.y, 2 * v - 1)
          assert.ok(point.z > -1 && point.z < 1)
        }
        if (z > 4) {
          const obstacle = new Vector3(0, 1, 2).applyQuaternion(exit.rotation).add(exit.center)
          assert.ok(obstacle.project(remote).z < -1)
        }
      }
      viewer.position.set(0, 1.4, -10).applyQuaternion(entrance.rotation).add(entrance.center)
      assert.equal(frame.aim(remote, viewer), false)
    }
  }
  assert.equal(maps.size, 5)
})

test('the exit restores true angular size and carries the source road behind a chase camera', () => {
  const remote = new PerspectiveCamera()
  const viewer = new PerspectiveCamera(63, 16 / 9)
  for (const gate of new RiftRoute(3, 12).gates) {
    const front = new PortalFrame(gate)
    const { entrance, exit, crop } = front
    viewer.position.set(5, 2.9, 7).applyQuaternion(entrance.rotation).add(entrance.center)
    viewer.quaternion.copy(entrance.rotation)
    assert.ok(front.aim(remote, viewer, 1))
    const x = ((crop.x + 0.75 / crop.z) * 2 - 1) * entrance.track.half * portalWidth
    const at = (5 * exit.track.half) / entrance.track.half + x - 5
    const target = new Vector3(at, 1, 0).applyQuaternion(exit.rotation).add(exit.center)
    near(target.project(remote).x, 0.5)
    viewer.rotateY(Math.PI)
    assert.equal(front.aim(remote, viewer), false)

    const back = new PortalFrame(gate, true)
    viewer.position
      .set((5 * exit.track.half) / entrance.track.half, 2.9, 7)
      .applyQuaternion(exit.rotation)
      .add(exit.center)
    viewer.quaternion.copy(exit.rotation)
    assert.equal(back.trailingRoad(remote, viewer), 1)
    const local = remote.position.clone().sub(entrance.center).applyQuaternion(entrance.rotation.clone().invert())
    near(local.x, 5)
    near(local.y, 2.9)
    near(local.z, 7)
    viewer.rotateY(Math.PI)
    assert.equal(back.trailingRoad(remote, viewer), 0)
  }
})

test('the lens keeps continuous droplet positions, fades rain and clears light after each crossing', () => {
  const route = new RiftRoute(3, 12)
  for (const gate of route.gates) {
    const left = riftWeather(route, gate.index, gate.s)
    const right = riftWeather(route, gate.index + 1, gate.targetS)
    near(left.travel, right.travel)
    near(left.rain, right.rain)
    near(left.glow, 1)
    near(right.glow, 1)
    const half = riftWeather(route, gate.index + 1, gate.targetS + 12)
    if (gate.from.index === 0 || gate.to.index === 0) assert.ok(half.rain > 0 && half.rain < 1)
    const dry = riftWeather(route, gate.index + 1, gate.targetS + 31)
    near(dry.glow, 0)
    near(dry.rain, Number(gate.to.index === 0))
  }
})

test('a photo looking along the seam retains the full view without a grazing projection singularity', () => {
  const camera = new PerspectiveCamera(38, 16 / 9)
  const other = new PerspectiveCamera()
  const frame = new PortalFrame(new RiftRoute(1, 7).gates[0])
  const { entrance, exit } = frame
  camera.position.set(-6, 2.1, 0.34).applyQuaternion(entrance.rotation).add(entrance.center)
  camera.quaternion.copy(entrance.rotation)
  camera.rotateY(-Math.PI * 0.49)
  assert.ok(frame.aim(other, camera))
  assert.ok(frame.screenView)
  assert.deepEqual(other.projectionMatrix.elements, camera.projectionMatrix.elements)
  const point = new Vector3(0, 1, -0.7)
  const local = point.clone().applyQuaternion(entrance.rotation).add(entrance.center).project(camera)
  point.x = 6 * (1 - exit.track.half / entrance.track.half)
  const remote = point.applyQuaternion(exit.rotation).add(exit.center).project(other)
  near(local.x, remote.x)
  near(local.y, remote.y)
})

test('verge fissures are deterministic, on both sides, and never reveal the same world', () => {
  const sizes = new Set<number>()
  for (let seed = 0; seed < 64; seed++) {
    for (const laps of [1, 3]) {
      const route = new RiftRoute(laps, seed)
      sizes.add(route.tracks.length)
      const list = riftWindows(route, seed)
      assert.deepEqual(riftWindows(new RiftRoute(laps, seed), seed), list)
      for (let stage = 0; stage <= route.gates.length; stage++) {
        const track = route.trackAt(stage)
        const group = list.filter(window => window.stage === stage)
        assert.ok(group.length >= 2)
        assert.equal(group[0].side, -group[1].side)
        if (route.tracks.length === 2) assert.notEqual(group[0].vista, group[1].vista)
        else assert.notEqual(group[0].view, group[1].view)
        for (const window of group) {
          assert.ok(route.tracks.includes(window.view))
          assert.notEqual(window.view, track)
          assert.ok(window.s - window.span > (route.gates[stage - 1]?.targetS ?? 0))
          assert.ok(window.s + window.span < (route.gates[stage]?.s ?? laps * track.length))
          if (track.inTunnel(window.s)) assert.ok(window.height < 8)
        }
      }
    }
  }
  assert.deepEqual([...sizes].sort(), [2, 3, 4, 5])
})

test('the full vista pool varies on a two-course race and the tilted sheets stay clear of cars', () => {
  const pool = [0, 1, 2, 3, 4].map(i => trackFor(i))
  const route = new RiftRoute(1, 51)
  assert.equal(route.tracks.length, 2)
  const windows = riftWindows(route, 51, pool)
  const cracks = riftCracks(route, 51, windows)
  assert.deepEqual(cracks, riftCracks(route, 51, windows))
  assert.ok(cracks.length > windows.length)
  assert.equal(new Set(windows.map(w => w.view)).size, 5)
  for (let i = 0; i < windows.length; i++) {
    const w = windows[i]
    const track = route.trackAt(w.stage)
    assert.notEqual(w.view, track)
    for (const prev of windows.slice(Math.max(0, i - 2), i)) {
      if (prev.stage === w.stage) assert.notEqual(w.view, prev.view)
    }
    if (track.inTunnel(w.s)) continue
    const [nearEdge, farEdge] = [0.3, 0.7].map(u => {
      const p = vergePoint(track, w, u, 0.5)
      return track.project(p.x, p.z, w.s)
    })
    if (!track.inTunnel(nearEdge.s) && !track.inTunnel(farEdge.s)) {
      assert.ok(Math.abs(nearEdge.offset) > Math.abs(farEdge.offset) + 2)
    }
  }
  for (const w of [...windows, ...cracks]) {
    const track = route.trackAt(w.stage)
    for (const u of [0, 0.5, 1]) {
      const p = vergePoint(track, w, u, 0)
      const at = track.project(p.x, p.z, w.s + (u - 0.5) * 2 * w.span)
      const limit = w.lift < 2.36 ? track.half - 0.26 : track.half - 1.9
      assert.ok(Math.abs(at.offset) > limit)
    }
  }
})
