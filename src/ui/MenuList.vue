<script setup lang="ts">
import type { Component } from 'vue'
import { ChevronsRight } from '@lucide/vue'
import { useSession } from '../session'
defineProps<{ items: { label: string; icon: Component; run: () => void; sub?: string }[] }>()
const game = useSession()
function hover(e: PointerEvent) {
  if (e.pointerType === 'touch') return
  const btn = e.currentTarget as HTMLElement
  if (document.activeElement !== btn) {
    game.sound('move')
    btn.focus({ preventScroll: true })
  }
}
</script>
<template>
  <nav class="menu-list" data-stack>
    <button
      v-for="(item, i) in items"
      :key="item.label"
      class="stack-item"
      :data-default="i === 0 ? true : undefined"
      @pointermove="hover"
      @click="item.run"
    >
      <span class="stack-bg"></span>
      <component :is="item.icon" class="stack-ico" :stroke-width="2.1" />
      <span>{{ item.label }}</span>
      <small v-if="item.sub" aria-hidden="true">{{ item.sub }}</small>
      <ChevronsRight class="stack-next" :stroke-width="2.8" />
    </button>
  </nav>
</template>
<style>
.menu-list {
  display: flex;
  flex-direction: column;
  gap: calc(5 * var(--u));
  width: calc(340 * var(--u));
}
.stack-item {
  position: relative;
  isolation: isolate;
  height: calc(57 * var(--u));
  display: flex;
  align-items: center;
  padding: 0 calc(28 * var(--u));
  gap: calc(19 * var(--u));
  font-weight: 760;
  letter-spacing: 0.15em;
  font-size: max(15px, calc(20 * var(--u)));
  text-align: left;
  transition:
    color 0.13s,
    transform 0.18s var(--ease);
  color: #e2e7f4;
  white-space: nowrap;
}
.stack-item:lang(en) {
  font-family: var(--display);
  letter-spacing: 0.035em;
  font-weight: 900;
}
.stack-bg {
  position: absolute;
  z-index: -1;
  inset: 0;
  clip-path: polygon(3.6% 0, 100% 0, 96.4% 100%, 0 100%);
  background: linear-gradient(90deg, #17192ac9, #15172a70 78%, #12132735);
  transition: background-color 0.14s;
}
.stack-bg:after {
  content: '';
  position: absolute;
  inset: 0;
  background:
    linear-gradient(110deg, #fff1 0% 1%, transparent 20%), linear-gradient(90deg, #ffffff57 0 1px, transparent 1px);
  border-top: 1px solid #c3d9ff0d;
}
.stack-ico {
  flex-shrink: 0;
  width: calc(24 * var(--u));
  height: calc(24 * var(--u));
}
.stack-next {
  position: absolute;
  right: 8%;
  width: calc(24 * var(--u));
  height: calc(24 * var(--u));
  opacity: 0;
  transform: translateX(-9px);
  transition:
    opacity 0.16s,
    transform 0.18s;
}
.stack-item small {
  margin-left: auto;
  font: 600 calc(12 * var(--u)) var(--mono);
  opacity: 0.52;
}
.stack-item:focus,
.menu-list:not(:focus-within) .stack-item:first-child {
  outline: none;
  color: #080c10;
  transform: translateX(calc(9 * var(--u)));
}
.stack-item:focus small,
.menu-list:not(:focus-within) .stack-item:first-child small {
  opacity: 0;
}
.stack-item:focus .stack-next,
.menu-list:not(:focus-within) .stack-item:first-child .stack-next {
  opacity: 1;
  transform: none;
}
.stack-item:focus .stack-bg,
.menu-list:not(:focus-within) .stack-item:first-child .stack-bg {
  background: var(--acid);
}
.stack-item:focus .stack-bg:after,
.menu-list:not(:focus-within) .stack-item:first-child .stack-bg:after {
  background: repeating-linear-gradient(112deg, transparent 0 3px, #44570036 3px 4px);
  mask-image: linear-gradient(90deg, transparent 58%, black 150%);
}
.stack-item:focus::before,
.menu-list:not(:focus-within) .stack-item:first-child:before {
  content: '';
  position: absolute;
  left: calc(-5 * var(--u));
  height: 100%;
  width: calc(4 * var(--u));
  transform: skewX(-12deg);
  background: var(--acid);
}
.stack-item:active {
  scale: 0.978;
}
</style>
