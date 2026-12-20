<script setup lang="ts">
import { onBeforeUnmount, onMounted, onUpdated, ref } from 'vue'

// Android hides its overlay scrollbar at rest. Keep the amount and position of
// off-screen content visible without putting another target over the controls.
defineOptions({ inheritAttrs: false })
const page = ref<HTMLElement>()
const thumb = ref<HTMLElement>()
let sizes: ResizeObserver
let scale = 0

function position() {
  if (!scale || !thumb.value || !page.value) return
  thumb.value.style.transform = 'translateY(' + page.value.scrollTop * scale + 'px)'
}

function measure() {
  const el = thumb.value
  if (!page.value || !el) return
  const { clientHeight, scrollHeight } = page.value
  const overflow = scrollHeight - clientHeight
  el.hidden = overflow < 2
  if (el.hidden) {
    scale = 0
    return
  }
  const height = Math.min(clientHeight, Math.max(24, (clientHeight * clientHeight) / scrollHeight))
  el.style.height = height + 'px'
  scale = (clientHeight - height) / overflow
  position()
}

function observe() {
  sizes.disconnect()
  sizes.observe(page.value!)
  for (const child of page.value!.children) sizes.observe(child)
}

onMounted(() => {
  sizes = new ResizeObserver(measure)
  observe()
})
onUpdated(observe)
// A fling can still dispatch a final scroll after a tab or page has changed.
onBeforeUnmount(() => sizes.disconnect())
</script>

<template>
  <div class="menu-scroll">
    <div ref="page" v-bind="$attrs" class="menu-scroll-page" @scroll.passive="position">
      <slot />
    </div>
    <i ref="thumb" aria-hidden="true" hidden></i>
  </div>
</template>

<style scoped>
.menu-scroll {
  position: relative;
  min-width: 0;
  min-height: 0;
  flex: 1;
}
.menu-scroll-page {
  height: 100%;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.menu-scroll > i {
  position: absolute;
  inset: 0 0 auto auto;
  width: 4px;
  border-radius: 2px;
  background: var(--acid);
  pointer-events: none;
}
@media (pointer: coarse) {
  .menu-scroll-page {
    /* Reserve space even at the top so a change in overflow never reflows the measured rows. */
    padding-inline-end: 12px;
    scrollbar-width: none;
  }
  .menu-scroll-page::-webkit-scrollbar {
    display: none;
  }
  .menu-scroll:has(> i:not([hidden]))::before {
    content: '';
    position: absolute;
    inset: 0 0 0 auto;
    width: 4px;
    border-radius: 2px;
    background: #bbd3ff26;
    pointer-events: none;
  }
}
@media (pointer: fine), (pointer: none) {
  .menu-scroll > i {
    display: none;
  }
}
</style>
