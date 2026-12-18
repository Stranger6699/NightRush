<script setup lang="ts">
import { useSession } from '../session'

const game = useSession()
const emit = defineEmits<{ tap: [] }>()
type Point = { x: number; y: number }
const touches = new Map<number, Point>()
let origin: Point | undefined

function start(e: PointerEvent) {
  if (e.button !== 0 || touches.size >= 2) return
  const target = e.currentTarget as HTMLElement
  target.setPointerCapture(e.pointerId)
  const current = { x: e.clientX, y: e.clientY }
  origin = touches.size ? undefined : current
  touches.set(e.pointerId, current)
}

function move(e: PointerEvent) {
  const previous = touches.get(e.pointerId)
  if (!previous) return
  const current = { x: e.clientX, y: e.clientY }
  if (origin && Math.hypot(current.x - origin.x, current.y - origin.y) > 5) origin = undefined

  if (touches.size === 1) {
    game.orbit((previous.x - current.x) * 0.008, (current.y - previous.y) * 0.005)
  } else {
    // Compare consecutive separations. Lifting a finger should never jump the orbit.
    const other = [...touches.values()].find(p => p !== previous)!
    const distance = (p: Point) => Math.max(12, Math.hypot(p.x - other.x, p.y - other.y))
    game.orbit(0, 0, Math.log(distance(previous) / distance(current)) * 0.56)
  }
  touches.set(e.pointerId, current)
}

function end(e: PointerEvent) {
  if (!touches.delete(e.pointerId)) return
  if (origin && e.type === 'pointerup') emit('tap')
  origin = undefined
}

function wheel(e: WheelEvent) {
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 120 : 1
  game.orbit(0, 0, e.deltaY * unit * 0.0008)
}
</script>

<template>
  <div
    class="orbit-surface"
    @pointerdown="start"
    @pointermove="move"
    @pointerup="end"
    @lostpointercapture="end"
    @pointercancel="end"
    @wheel.prevent="wheel"
    @dblclick="game.resetOrbit()"
  ></div>
</template>

<style>
.orbit-surface {
  position: absolute;
  inset: 0;
  cursor: grab;
  touch-action: none;
}
.orbit-surface:active {
  cursor: grabbing;
}
</style>
