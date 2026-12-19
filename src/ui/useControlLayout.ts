import { computed, shallowRef, watch, type CSSProperties, type Ref } from 'vue'
import { arrange, type Box, type Boxes, type ControlId, type Layout } from '../game/controlLayout'

export function bounds(element: Element): Box {
  const { left, top, width, height } = element.getBoundingClientRect()
  return { x: left + width / 2, y: top + height / 2, width, height }
}

export function useControlLayout(root: Ref<HTMLElement | undefined>, layout: () => Layout, mode: () => string) {
  const geometry = shallowRef<{ bases: Boxes; area: Box; reserved: Box[] }>()
  const customized = computed(() => Object.keys(layout()).length > 0)
  watch(
    [root, mode, customized],
    ([container, , enabled], _, cleanup) => {
      geometry.value = undefined
      if (!container || !enabled) return
      const buttons = container.querySelectorAll<HTMLElement>('[data-control]')
      const area = container.querySelector('.control-area')!
      const reserved = container.closest('.hud')!.querySelectorAll('.hud-tr button, .fold-keys')
      // A transform changes hit testing but not the CSS grid/flex slots. Read the
      // original slots only on layout changes, never in the simulation loop.
      function measure() {
        container!.classList.add('measuring')
        const bases: Boxes = {}
        for (const button of buttons) {
          if (button.offsetWidth) bases[button.dataset.control as ControlId] = bounds(button)
        }
        geometry.value = { bases, area: bounds(area), reserved: [...reserved].map(bounds) }
        container!.classList.remove('measuring')
      }
      const observer = new ResizeObserver(measure)
      for (const element of [area, ...buttons, ...reserved]) observer.observe(element)
      measure()
      cleanup(() => observer.disconnect())
    },
    { flush: 'post' }
  )

  return computed(() => {
    const styles: Partial<Record<ControlId, CSSProperties>> = {}
    if (!geometry.value) return styles
    const { bases, area, reserved } = geometry.value
    const placed = arrange(layout(), bases, area, reserved)
    for (const id of Object.keys(layout()) as ControlId[]) {
      const edit = layout()[id]!
      const base = bases[id],
        box = placed[id]
      const style: CSSProperties = { '--control-opacity': edit.opacity / 100 }
      if (base && box) {
        style.transform =
          'translate(' + (box.x - base.x) + 'px,' + (box.y - base.y) + 'px) scale(' + edit.size / 100 + ')'
      }
      styles[id] = style
    }
    return styles
  })
}
