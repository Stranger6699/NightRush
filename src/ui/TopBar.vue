<script setup lang="ts">
import { isEnglish, t } from '../i18n'
import { ArrowLeft } from '@lucide/vue'
import { useSession } from '../session'
defineProps<{ title: string; en: string }>()
const game = useSession()
</script>
<template>
  <header class="topbar">
    <button
      class="icon-button back-button"
      :aria-label="t('返回', 'Back')"
      :title="t('返回 (Esc)', 'Back (Esc)')"
      aria-keyshortcuts="Escape"
      @click="game.back()"
    >
      <ArrowLeft />
    </button>
    <h1>{{ t(title, en) }}</h1>
    <b v-if="!isEnglish" aria-hidden="true">{{ en }}</b>
    <div class="top-line" aria-hidden="true"></div>
    <slot />
  </header>
</template>
<style>
.topbar {
  display: flex;
  align-items: center;
  gap: calc(18 * var(--u));
  z-index: 1;
  flex-shrink: 0;
}
.topbar h1 {
  font-size: calc(34 * var(--u));
  font-weight: 930;
  letter-spacing: 0.055em;
  line-height: 1.24;
  white-space: nowrap;
  transform: skewX(-8deg);
}
.topbar h1:lang(en) {
  font-family: var(--display);
  font-style: italic;
  letter-spacing: 0.015em;
  transform: none;
}
.topbar > b {
  font: 700 italic calc(15 * var(--u)) var(--display);
  text-transform: uppercase;
  color: var(--acid);
  letter-spacing: 0.075em;
  padding-top: 0.4em;
}
.top-line {
  flex: 1;
  height: 1px;
  position: relative;
  background: linear-gradient(90deg, #91aadc7a, #b4ccf612);
  margin: 0 1vw;
}
.top-line::before {
  content: '';
  position: absolute;
  top: -2px;
  height: 5px;
  width: min(100%, 40px);
  transform: skewX(-24deg);
  background: repeating-linear-gradient(90deg, #b4ccf65c 0 6px, transparent 6px 9px);
}
.topbar .back-button {
  background-color: #14213ac9;
  margin-right: calc(5 * var(--u));
}
@media (hover: hover) {
  .topbar .back-button:hover {
    color: #0a1016;
    background-color: var(--acid);
  }
}
@media (max-width: 600px) {
  .topbar b {
    display: none;
  }
}
</style>
