import assert from 'node:assert/strict'
import test from 'node:test'
import { Euler, PerspectiveCamera, Vector3 } from 'three'
import { courses } from '../src/game/catalog'
import { Race } from '../src/game/race'
import { positionReplayCamera } from '../src/graphics/replayCamera'

test('replay cameras keep the car in frame and clear of the timeline near either barrier', () => {
  const camera = new PerspectiveCamera(52, 1, 0.06, 1500)
  const rotation = new Euler(0, 0, 0, 'YXZ')
  const world = new Vector3()
  const corners = []
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      corners.push(new Vector3(side * 1.03, 0.06, end * 2.39))
      corners.push(new Vector3(side * 1.03, 0.93, end * 2.39))
      corners.push(new Vector3(side * 0.8, 1.42, end * 1.19))
    }
  }
  for (const course of courses.keys()) {
    const race = new Race({ mode: 'race', course, laps: 1, difficulty: 0 }, 1)
    const p = race.player
    for (const aspect of [16 / 9, 4 / 3, 390 / 844]) {
      camera.aspect = aspect
      for (let i = 0; i < 80; i++) {
        for (const side of [-1, 0, 1]) {
          p.place((i / 80) * race.length, (race.track.half - 1.25) * side)
          p.speed = i * 1.1
          p.slip = 0.43 * Math.sin(i)
          rotation.set(p.pitch, -p.yaw, 0)
          for (const shot of [0, 1, 2, 3]) {
            positionReplayCamera(camera, race, shot, i * 0.615)
            camera.updateProjectionMatrix()
            camera.updateMatrixWorld()
            for (const v of corners) {
              world.copy(v).applyEuler(rotation)
              world.x += p.x
              world.y += p.y
              world.z += p.z
              world.project(camera)
              // In NDC the bottom edge of the viewport is -1. Leave a quarter
              // of the height for the time ruler and the transport controls.
              if (!(Math.abs(world.x) <= 0.92 && world.y >= -0.5 && world.y <= 0.76 && Math.abs(world.z) < 1)) {
                assert.fail(JSON.stringify({ course, aspect, i, side, shot, point: world.toArray() }))
              }
            }
          }
        }
      }
    }
  }
})

test('scrubbing to a replay time restores the same lens and composition', () => {
  const camera = new PerspectiveCamera(45, 9 / 16, 0.06, 1500)
  const race = new Race({ mode: 'race', course: 2, laps: 1, difficulty: 2 }, 2)
  race.player.place(740, -8)
  const shot = (t: number) => {
    positionReplayCamera(camera, race, 0, t)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    return [...camera.projectionMatrix.elements, ...camera.matrixWorld.elements]
  }
  const a = shot(21.43)
  assert.notDeepEqual(shot(7.2), a)
  assert.deepEqual(shot(21.43), a)
})

test('Aurora auto shots face downhill hazards across laps and keep the manual camera available', () => {
  const race = new Race({ mode: 'race', course: 4, laps: 2, difficulty: 1, danger: true }, 0)
  const camera = new PerspectiveCamera(51, 1, 0.06, 1500)
  const forward = new Vector3()
  for (const aspect of [16 / 9, 390 / 844]) {
    camera.aspect = aspect
    for (const at of [812, 1790, 7604]) {
      for (const lap of [0, 1]) {
        const s = lap * race.track.length + at
        race.player.place(s - 32, 0)
        race.player.speed = 75
        const projected = (mode: number, reduced: boolean) => {
          positionReplayCamera(camera, race, mode, 2, reduced)
          camera.updateProjectionMatrix()
          camera.updateMatrixWorld()
          const target = race.track.at(s)
          return forward.set(target.x, target.y + 1.2, target.z).project(camera)
        }
        for (const reduced of [false, true]) {
          const v = projected(0, reduced)
          assert.ok(Math.abs(v.x) < 0.91 && Math.abs(v.y) < 0.79 && Math.abs(v.z) < 1)
        }
        assert.ok(projected(2, false).z > 1)
      }
    }
  }
})
