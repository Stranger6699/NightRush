<script setup lang="ts">
import type { Component } from 'vue'
import { ChevronsRight } from '@lucide/vue'
import { useSession } from '../session'
defineProps<{ items: { label: string; icon: Component; run: () => void; sub?: string; caption?: string }[] }>()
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
  <nav class="menu-list" :class="{ 'touch-list': game.state.device === 'touch' }" data-stack>
    <button
      v-for="(item, i) in items"
      :key="i"
      class="stack-item"
      :data-default="i === 0 ? true : undefined"
      @pointermove="hover"
      @click="item.run"
    >
      <span class="stack-bg"></span>
      <component :is="item.icon" class="stack-ico" :stroke-width="2.1" />
      <span class="stack-label">{{ item.label }}</span>
      <span v-if="item.caption" class="stack-caption" aria-hidden="true">{{ item.caption }}</span>
      <small v-if="item.sub">{{ item.sub }}</small>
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
  touch-action: manipulation;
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
  clip-path: polygon(11px 0, 100% 0, calc(100% - 11px) 100%, 0 100%);
  background: linear-gradient(100deg, #202d46d4, #131c31cf 65%, #10182ba6);
  border-block: 1px solid #9eb6f719;
}
.stack-bg::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: 3px;
  left: 5px;
  transform: skewX(-12deg);
  background: #acbfed40;
}
.stack-bg::after {
  content: '';
  position: absolute;
  inset: 0;
  background: repeating-linear-gradient(112deg, transparent 0 3px, #10200730 3px 4px);
  mask-image: linear-gradient(90deg, transparent 50%, black);
  opacity: 0;
}
.stack-ico,
.stack-next {
  width: 1.23em;
  height: 1.23em;
  flex-shrink: 0;
}
.stack-ico {
  color: #bdcce7;
}
.stack-caption {
  color: #a0aecb;
  font: 700 italic max(11px, calc(12 * var(--u))) var(--display);
  text-transform: uppercase;
  letter-spacing: 0.09em;
  margin-left: auto;
}
.stack-next {
  opacity: 0.45;
  width: 1em;
  margin-left: auto;
  transition:
    transform 0.18s,
    opacity 0.18s;
}
.stack-caption + .stack-next {
  margin-left: 0;
}
.stack-item small {
  margin-left: auto;
  font: 700 max(11px, calc(13 * var(--u))) var(--mono);
  color: var(--acid);
}
.stack-item small + .stack-next {
  margin-left: 0;
}
.menu-list:not(.touch-list) .stack-item:focus,
.menu-list:is(.touch-list, :not(:focus-within)) .stack-item:first-child {
  outline: none;
  color: #080d16;
  transform: translateX(var(--stack-step, calc(8 * var(--u))));
}
.menu-list:not(.touch-list) .stack-item:focus :is(.stack-caption, .stack-ico, small),
.menu-list:is(.touch-list, :not(:focus-within)) .stack-item:first-child :is(.stack-caption, .stack-ico, small) {
  color: inherit;
}
.menu-list:not(.touch-list) .stack-item:focus .stack-next,
.menu-list:is(.touch-list, :not(:focus-within)) .stack-item:first-child .stack-next {
  opacity: 1;
  transform: translateX(3px) scale(1.12);
}
.menu-list:not(.touch-list) .stack-item:focus .stack-bg,
.menu-list:is(.touch-list, :not(:focus-within)) .stack-item:first-child .stack-bg {
  background: var(--acid);
  border-color: transparent;
}
.menu-list:not(.touch-list) .stack-item:focus .stack-bg::after,
.menu-list:is(.touch-list, :not(:focus-within)) .stack-item:first-child .stack-bg::after {
  opacity: 1;
}
.menu-list:not(.touch-list) .stack-item:focus::before,
.menu-list:is(.touch-list, :not(:focus-within)) .stack-item:first-child::before {
  content: '';
  position: absolute;
  left: calc(-4 * var(--u));
  height: 100%;
  width: calc(4 * var(--u));
  transform: skewX(-12deg);
  background: var(--acid);
  box-shadow: -4px 0 15px #ceff2730;
}
</style>
