import { computed, watch, type Ref } from 'vue'
import { arrange, type Box, type Boxes, type ControlId, type Layout } from '../game/controlLayout'

export function bounds(element: Element, rect = element.getBoundingClientRect()): Box {
  let { left, top, right, bottom } = rect
  // The finish flag, elevation profile and track caption extend beyond their
  // parent. Include them when clamping a drag against the screen edges.
  if (element.matches('.hud-map, .race-line')) {
    for (const child of element.querySelectorAll('.elevation, .road-info, .race-line > svg')) {
      const r = child.getBoundingClientRect()
      if (!r.width || !r.height) continue
      left = Math.min(left, r.left)
      right = Math.max(right, r.right)
      top = Math.min(top, r.top)
      bottom = Math.max(bottom, r.bottom)
    }
  }
  return { x: (left + right) / 2, y: (top + bottom) / 2, width: right - left, height: bottom - top }
}

export function useControlLayout(root: Ref<HTMLElement | undefined>, layout: () => Layout, mode: () => string) {
  const customized = computed(() => Object.keys(layout()).length > 0)
  watch(
    [root, () => customized.value && mode(), customized],
    ([container, , enabled], _, cleanup) => {
      if (!container || !enabled) return
      const area = container.querySelector('.control-area')!
      const hudArea = container.querySelector('.hud-area')!
      const items = [...container.querySelectorAll<HTMLElement>('[data-control]')].map(el => ({
        el,
        id: el.dataset.control as ControlId,
        transform: '',
        originX: 0,
        originY: 0,
      }))
      let bases: Boxes, buttons: Box, screen: Box

      function reset() {
        for (const { el } of items) {
          el.style.removeProperty('translate')
          el.style.removeProperty('transform')
          el.style.removeProperty('--control-opacity')
        }
      }
      function apply() {
        const edits = layout()
        const placed = arrange(edits, bases, buttons, [], screen)
        for (const { id, el, transform, originX, originY } of items) {
          const edit = edits[id]
          const base = bases[id],
            box = placed[id]
          if (edit) el.style.setProperty('--control-opacity', String(edit.opacity / 100))
          else el.style.removeProperty('--control-opacity')
          el.style.translate = base && box ? `${box.x - base.x}px ${box.y - base.y}px` : ''
          // CSS already scales some gauges from a corner and centres other
          // readouts with translateX. Apply the extra scale about the visible
          // centre, leaving the viewport translation independent of both.
          const scale = box && edit ? edit.size / 100 : 1
          el.style.transform =
            scale === 1
              ? ''
              : `${transform} translate(${originX * (scale - 1)}px, ${originY * (scale - 1)}px) scale(${scale})`
        }
      }
      // Read the original responsive slots only when their geometry changes.
      // Dragging and changing sliders reuse them without remeasuring the HUD.
      function measure() {
        reset()
        bases = {}
        buttons = bounds(area)
        screen = bounds(hudArea)
        for (const item of items) {
          const { el, id } = item
          if (!el.offsetWidth || !el.offsetHeight) continue
          const rect = el.getBoundingClientRect()
          const base = bounds(el, rect)
          bases[id] = base
          const css = getComputedStyle(el)
          const [x, y] = css.transformOrigin.split(' ').map(parseFloat)
          item.originX = x - ((base.x - rect.left) / rect.width) * parseFloat(css.width)
          item.originY = y - ((base.y - rect.top) / rect.height) * parseFloat(css.height)
          item.transform = css.transform === 'none' ? '' : css.transform
        }
        apply()
      }
      const observer = new ResizeObserver(measure)
      for (const element of [area, hudArea, ...items.map(item => item.el)]) observer.observe(element)
      measure()
      const stop = watch(layout, apply, { deep: true, flush: 'post' })
      cleanup(() => {
        stop()
        observer.disconnect()
        reset()
      })
    },
    { flush: 'post' }
  )
}
