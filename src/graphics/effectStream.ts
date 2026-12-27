import {
  type BufferGeometry,
  DynamicDrawUsage,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBuffer,
  InterleavedBufferAttribute,
} from 'three'

// These effects rebuild the same prefix of every attribute each frame.
// Keep each vertex (or instance) together for one contiguous GPU upload.
export function effectStream<K extends string>(
  geometry: BufferGeometry,
  capacity: number,
  layout: Record<K, number>
) {
  const stride = Object.values<number>(layout).reduce((total, width) => total + width, 0)
  const Stream = geometry instanceof InstancedBufferGeometry ? InstancedInterleavedBuffer : InterleavedBuffer
  const data = new Stream(new Float32Array(stride * capacity), stride).setUsage(DynamicDrawUsage)
  const attributes = {} as Record<K, InterleavedBufferAttribute>
  let offset = 0
  for (const name in layout) {
    const attribute = new InterleavedBufferAttribute(data, layout[name], offset)
    geometry.setAttribute(name, attribute)
    attributes[name] = attribute
    offset += layout[name]
  }
  const range = { start: 0, count: 0 }
  return {
    ...attributes,
    upload(count: number) {
      if (!count) return
      // Three clears this list after each transfer. Replace a pending
      // range too, in case the previous frame never reached the renderer.
      range.count = count * stride
      data.updateRanges[0] = range
      data.needsUpdate = true
    },
  }
}
