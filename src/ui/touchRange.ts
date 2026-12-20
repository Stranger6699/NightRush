import type { Directive } from 'vue'

// Chromium updates a range on touchstart, before it knows if the user is
// scrolling. Keep that first value pending until a tap or horizontal drag.
// Mouse, keyboard, assistive input and the native range thumb stay unchanged.
export const vTouchRange: Directive<HTMLInputElement> = {
  mounted(input) {
    let touch: { id: number; x: number; y: number; start: string; value: string; scrolling: boolean } | undefined

    function finish() {
      const gesture = touch!
      touch = undefined
      if (gesture.scrolling || gesture.start === gesture.value) return
      input.value = gesture.value
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }

    input.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.pointerType !== 'touch') return
      touch = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        start: input.value,
        value: input.value,
        scrolling: false,
      }
    })
    input.addEventListener(
      'input',
      e => {
        if (!touch) return
        touch.value = input.value
        input.value = touch.start
        e.stopImmediatePropagation()
      },
      true
    )
    input.addEventListener('pointermove', e => {
      if (!touch || e.pointerId !== touch.id || touch.scrolling) return
      const dx = Math.abs(e.clientX - touch.x)
      const dy = Math.abs(e.clientY - touch.y)
      if (Math.max(dx, dy) < 7) return
      if (dx > dy) finish()
      else touch.scrolling = true
    })
    input.addEventListener('pointerup', e => {
      if (e.pointerId === touch?.id) finish()
    })
    input.addEventListener('pointercancel', e => {
      if (e.pointerId === touch?.id) touch = undefined
    })
  },
}
