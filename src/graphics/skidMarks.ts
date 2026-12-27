import { BufferAttribute, BufferGeometry, type Vector3 } from 'three'
import type { ribbonCoordinates } from './dreamFrame'
import { effectStream } from './effectStream'

// Each sample joins a pair of rear tyre contacts to the previous pair.
// Four corners per strip are enough for the two original triangles.
const capacity = 1024 // 2,048 individual tyre strips
const indices = new Uint16Array(capacity * 12)
const corners = [0, 1, 3, 0, 3, 2]
for (let i = 0; i < indices.length; i++) indices[i] = 4 * Math.floor(i / 6) + corners[i % 6]

type Contact = { points: Vector3[]; time: number; strength: number; metres: number }

export class SkidMarks {
  readonly geometry = new BufferGeometry()
  private readonly surface = effectStream(this.geometry, capacity * 8, { position: 3, birth: 1, tread: 3 })
  private readonly buffers = [this.surface.position.data]
  private bind?: ReturnType<typeof ribbonCoordinates>
  private first = 0
  private written = 0
  private time = 0

  constructor() {
    this.geometry.setIndex(new BufferAttribute(indices, 1))
    this.reset()
  }

  // Only Dream Race needs the extra coordinates for twisting the marks
  // with the road as it rolls beneath the player.
  setRibbon(bind?: ReturnType<typeof ribbonCoordinates>) {
    if (bind === this.bind) return false
    if (this.bind) {
      this.geometry.dispose()
      this.geometry.deleteAttribute('aRibbon')
      this.geometry.deleteAttribute('aTurns')
      this.buffers.length = 1
    }
    if (bind) {
      const ribbon = effectStream(this.geometry, capacity * 8, { aRibbon: 4, aTurns: 4 })
      this.buffers.push(ribbon.aRibbon.data)
    }
    this.bind = bind
    return true
  }

  reset() {
    this.first = this.written = this.time = 0
    for (const buffer of this.buffers) buffer.clearUpdateRanges()
    this.geometry.setDrawRange(0, 0)
  }

  append(prev: Contact, next: Vector3[], time: number, strength: number, metres: number) {
    const { position, tread, birth } = this.surface
    const first = (this.written++ % capacity) * 8
    for (let i = 0; i < 8; i++) {
      const old = i % 4 < 2
      const edge = i % 2
      const p = (old ? prev.points : next)[(i < 4 ? 0 : 2) + edge]
      position.setXYZ(first + i, p.x, p.y, p.z)
      tread.setXYZ(first + i, edge ? 1 : -1, old ? prev.strength : strength, old ? prev.metres : metres)
      birth.setX(first + i, old ? prev.time : time)
    }
    this.bind?.(this.geometry, first, 8)
    for (const data of this.buffers) {
      data.addUpdateRange(first * data.stride, 8 * data.stride)
      data.needsUpdate = true
    }
  }

  draw(time: number) {
    // The newer edge of each pair fades last. Keep the shader's float
    // precision and rescan surviving samples if the clock moves backwards.
    const oldest = Math.max(0, this.written - capacity)
    this.first = time < this.time ? oldest : Math.max(oldest, this.first)
    this.time = time
    const now = Math.fround(time)
    while (this.first < this.written && now - this.surface.birth.getX((this.first % capacity) * 8 + 3) >= 6.5)
      this.first++
    const start = this.first % capacity
    const count = this.written - this.first
    // Preserve blending order in one draw while live strips straddle
    // the end of the ring. Once they pass it the range shrinks again.
    if (start + count > capacity) this.geometry.setDrawRange(0, capacity * 12)
    else this.geometry.setDrawRange(start * 12, count * 12)
  }
}
