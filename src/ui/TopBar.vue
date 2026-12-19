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
      @click="game.back()"
    >
      <ArrowLeft />
    </button>
    <h1>{{ t(title, en) }}</h1>
    <b v-if="!isEnglish">{{ en }}</b>
    <div class="top-line"></div>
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
  transform: skewX(-9deg);
}
.topbar h1:lang(en) {
  font-family: var(--display);
  letter-spacing: 0.015em;
  white-space: nowrap;
}
.topbar b {
  font: 900 italic calc(16 * var(--u)) var(--display);
  color: var(--acid);
  letter-spacing: 0.075em;
  padding-top: 0.36em;
}
.top-line {
  flex: 1;
  height: 1px;
  background: linear-gradient(to right, #8593bc66, transparent);
  margin: 0 1vw;
}
.topbar .back-button {
  margin-right: calc(5 * var(--u));
}
@media (max-width: 600px) {
  .topbar b {
    display: none;
  }
}
</style>
