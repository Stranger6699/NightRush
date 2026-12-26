import { ref, type Ref } from 'vue'
import { clamp } from '../game/math'
import { preset } from './views'

// The camera zooms by narrowing its field of view. Scale pan by the
// projected height so the point beneath the cursor stays there at any zoom.
export function useOrbit(canvas: Ref<HTMLCanvasElement | undefined>) {
  const view = ref(preset(0)),
    selected = ref(0),
    turning = ref(false),
    moved = ref(false)
  const dragging = ref(false)
  let height = 1
  const pointers = new Map<number, { x: number; y: number }>()

  function choose(index: number) {
    turning.value = false
    moved.value = false
    selected.value = index
    view.value = preset(index)
  }

  function zoom(factor: number, x?: number, y?: number) {
    turning.value = false
    const v = view.value
    const next = clamp(v.zoom * factor, 0.72, 6)
    if (x != null && y != null && canvas.value) {
      const box = canvas.value.getBoundingClientRect()
      const scale = (height * (1 - v.zoom / next)) / box.height
      v.x += (x - box.left - box.width * 0.5) * scale
      v.y -= (y - box.top - box.height * 0.5) * scale
    }
    v.zoom = next
    constrain()
  }

  function constrain() {
    const v = view.value
    const k = v.study === undefined ? 1 - 1 / Math.max(1, v.zoom) : 1
    v.x = clamp(v.x, -2.92 * k, 2.92 * k)
    v.y = clamp(v.y, -2.53 * k, 2.53 * k)
  }
  function down(e: PointerEvent) {
    if (!canvas.value || pointers.size >= 2) return
    turning.value = false
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    canvas.value.setPointerCapture(e.pointerId)
  }
  function end(e: PointerEvent) {
    pointers.delete(e.pointerId)
    if (!pointers.size) dragging.value = false
  }
  function move(e: PointerEvent) {
    const last = pointers.get(e.pointerId)
    if (!last || !canvas.value) return
    const dx = e.clientX - last.x,
      dy = e.clientY - last.y,
      v = view.value
    dragging.value = true
    const scale = height / canvas.value.clientHeight
    const other = [...pointers.values()].find(pt => pt !== last)
    if (other) {
      const dist = Math.hypot(last.x - other.x, last.y - other.y)
      if (dist > 2)
        zoom(
          Math.hypot(e.clientX - other.x, e.clientY - other.y) / dist,
          (last.x + other.x) * 0.5,
          (last.y + other.y) * 0.5
        )
      v.x -= dx * 0.5 * scale
      v.y += dy * 0.5 * scale
    } else if (e.buttons === 2 || e.shiftKey) {
      v.x -= dx * scale
      v.y += dy * scale
    } else if (dx || dy) {
      v.yaw += dx * 0.37
      v.elevation = clamp(v.elevation + dy * 0.26, 0.3, 90)
      moved.value = true
    }
    last.x = e.clientX
    last.y = e.clientY
    constrain()
  }

  function wheel(e: WheelEvent) {
    const change = clamp(e.deltaY * (e.deltaMode === 1 ? 16 : 1), -180, 180)
    zoom(Math.exp(-change * 0.00155), e.clientX, e.clientY)
  }

  return {
    view,
    selected,
    moved,
    turning,
    dragging,
    choose,
    zoom,
    setHeight: (h: number) => {
      height = h
    },
    events: { pointerdown: down, pointermove: move, pointerup: end, pointercancel: end, lostpointercapture: end },
    wheel,
  }
}
