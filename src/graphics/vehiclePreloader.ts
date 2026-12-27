import { isAndroidApp } from '../android'
import { cars } from '../game/catalog'
import { mod } from '../game/math'
import { cacheBody, hasBody } from './body'
import type { CabinGeometry } from './cabinGeometry'
import { unpackBody, unpackCabin, type VehicleJob, type VehicleResult } from './vehicleBuffers'

function disposeCabin(cabin: CabinGeometry) {
  cabin.dash.dispose()
  cabin.rear.dispose()
  cabin.wheel.dispose()
}

// Build on one background thread, one car at a time. A new selection
// replaces the queue, so rapid taps never have to wait for every prior car.
export class VehiclePreloader {
  private worker?: Worker
  private failed = false
  private model = -1
  private garage = false
  private interiors: number[] = []
  private jobs: VehicleJob[] = []
  private cabins = new Map<number, CabinGeometry>()

  focus(model: number, garage: boolean, initial = false) {
    if (this.model === model && this.garage === garage) return
    this.model = model
    this.garage = garage
    const order = cars.map((_, i) => mod(model + (i % 2 ? (i + 1) / 2 : -i / 2), cars.length))
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
    const compact = isAndroidApp() || (memory !== undefined && memory <= 4)
    // Reserve about 15 MiB at most for parked interiors on smaller devices.
    // On desktop, finish the set only while the garage is open. Closing
    // the garage releases its meshes before a race can claim that memory.
    this.interiors = garage ? (compact ? order.slice(0, 3) : order) : initial && !compact ? order.slice(0, 3) : []
    for (const [id, cabin] of this.cabins) {
      if (this.interiors.includes(id)) continue
      disposeCabin(cabin)
      this.cabins.delete(id)
    }
    this.jobs = []
    if (this.failed) return
    for (const id of order) {
      if (!(initial && id === model)) this.jobs.push({ model: id, cabin: false })
      if (garage && this.interiors.includes(id)) this.jobs.push({ model: id, cabin: true })
    }
    // Give the exterior selector priority during startup.
    if (initial) for (const id of this.interiors) this.jobs.push({ model: id, cabin: true })
    if (!this.worker) this.next()
  }

  ready(model: number, cabin = false) {
    return hasBody(model) && (!cabin || this.cabins.has(model))
  }

  get working() {
    return !!this.worker
  }

  cabin(model: number) {
    return this.cabins.get(model)
  }

  private next() {
    let job
    while ((job = this.jobs.shift())) {
      if (job.cabin ? this.cabins.has(job.model) : hasBody(job.model)) continue
      try {
        if (!this.worker) {
          this.worker = new Worker(new URL('./vehicleWorker.ts', import.meta.url), { type: 'module' })
          this.worker.onmessage = this.receive
          this.worker.onerror = this.worker.onmessageerror = this.fallback
        }
        this.worker.postMessage(job)
      } catch {
        this.fallback()
      }
      return
    }
    this.stop()
  }

  private receive = ({ data }: MessageEvent<VehicleResult>) => {
    const { model } = data
    if ('body' in data) {
      if (!hasBody(model)) cacheBody(model, unpackBody(data.body))
    } else if (this.interiors.includes(model)) {
      this.cabins.set(model, unpackCabin(data.cabin))
    }
    this.next()
  }

  private stop() {
    if (!this.worker) return
    this.worker.onmessage = this.worker.onerror = this.worker.onmessageerror = null
    this.worker.terminate()
    this.worker = undefined
  }

  // Offline WebViews can disallow workers. The synchronous builders use the
  // same meshes, so a blocked worker must never prevent a car from appearing.
  private fallback = (event?: Event) => {
    event?.preventDefault()
    this.failed = true
    this.stop()
  }

  clear() {
    this.stop()
    this.jobs = []
    this.model = -1
    for (const cabin of this.cabins.values()) disposeCabin(cabin)
    this.cabins.clear()
  }
}
