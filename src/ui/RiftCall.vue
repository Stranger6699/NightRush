<script setup lang="ts">
import { label, t } from '../i18n'
import RiftIcon from './RiftIcon.vue'
import type { RiftApproach } from './riftHud'

defineProps<{ approach: RiftApproach }>()
</script>

<template>
  <div class="rift-call">
    <RiftIcon />
    <span role="status">
      {{ t('通往 ', 'To ') }}
      <strong>{{ label(approach.target) }}</strong>
    </span>
    <b>{{ approach.metres }} m</b>
    <i :style="{ transform: 'scaleX(' + approach.proximity + ')' }"></i>
  </div>
</template>

<style scoped>
.rift-call {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.5em;
  background: linear-gradient(115deg, #35205df5, #100e29ed 73%);
  padding: 0.34em 1em 0.42em 0.6em;
  color: #e1caff;
  clip-path: polygon(0 0, 100% 0, calc(100% - 0.66em) 100%, 0 100%);
  font-size: clamp(13px, calc(16 * var(--u)), 24px);
  white-space: nowrap;
}
.rift-call svg {
  height: 1.4em;
  width: 1.4em;
  color: var(--rift);
}
.rift-call strong {
  color: white;
}
.rift-call b {
  min-width: 3.1em;
  text-align: right;
  font: 900 italic 1.15em var(--display);
  font-variant-numeric: tabular-nums;
}
.rift-call i {
  position: absolute;
  inset: auto 0 0;
  height: 2px;
  background: linear-gradient(90deg, #af72ff, var(--ice));
  transform-origin: left;
}
@media (max-width: 700px), (max-height: 460px) {
  .rift-call {
    font-size: 12px;
    padding-block: 0.15em 0.3em;
  }
  .rift-call:lang(en) {
    font: 700 14px/1.05 var(--condensed);
  }
}
</style>
