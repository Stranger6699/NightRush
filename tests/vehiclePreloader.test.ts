import assert from 'node:assert/strict'
import test from 'node:test'
import { buildBody, disposeModels, hasBody } from '../src/graphics/body'
import { buildCabin } from '../src/graphics/cabinGeometry'
import { packBody, packCabin, type VehicleJob, type VehicleResult } from '../src/graphics/vehicleBuffers'
import { VehiclePreloader } from '../src/graphics/vehiclePreloader'

test('rapid car selection prioritises the last model and keeps ownership through worker failure', t => {
  let worker!: Builder
  const requests: VehicleJob[] = []
  class Builder {
    onmessage?: (event: { data: VehicleResult }) => void
    onerror?: (event: Event) => void
    terminated = false
    constructor() {
      worker = this
    }
    postMessage(job: VehicleJob) {
      requests.push(job)
    }
    terminate() {
      this.terminated = true
    }
  }
  const preview = new VehiclePreloader()
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'Worker')
  t.after(() => {
    preview.clear()
    disposeModels()
    if (saved) Object.defineProperty(globalThis, 'Worker', saved)
    else Reflect.deleteProperty(globalThis, 'Worker')
  })
  Object.defineProperty(globalThis, 'Worker', { configurable: true, value: Builder })

  preview.focus(0, false, true)
  preview.focus(4, true)
  preview.focus(8, true)
  assert.deepEqual(requests, [{ model: 1, cabin: false }])
  worker.onmessage!({ data: { model: 1, body: packBody(buildBody(1), []) } })
  assert.equal(hasBody(1), true)
  assert.deepEqual(requests.at(-1), { model: 8, cabin: false })
  worker.onmessage!({ data: { model: 8, body: packBody(buildBody(8), []) } })
  assert.equal(preview.ready(8), true)
  assert.equal(preview.ready(8, true), false)
  assert.deepEqual(requests.at(-1), { model: 8, cabin: true })
  worker.onmessage!({ data: { model: 8, cabin: packCabin(buildCabin(8, true), []) } })
  assert.equal(preview.ready(8, true), true)

  let releases = 0
  const { dash, rear, wheel } = preview.cabin(8)!
  for (const part of [dash, rear, wheel]) part.addEventListener('dispose', () => releases++)
  worker.onerror!(new Event('error'))
  assert.equal(worker.terminated, true)
  assert.equal(preview.working, false)
  assert.equal(preview.ready(8, true), true)
  preview.focus(8, false)
  assert.equal(preview.cabin(8), undefined)
  assert.equal(preview.ready(8), true)
  preview.clear()
  assert.equal(releases, 3)
})
