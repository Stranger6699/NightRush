<script setup lang="ts">
import { computed } from 'vue'
import { ChevronLeft, ChevronRight, MountainSnow, Snowflake, TriangleAlert } from '@lucide/vue'
import type { HazardWarning } from '../game/auroraDanger'
import { t } from '../i18n'

const props = defineProps<{ warning: HazardWarning }>()
const instruction = computed(() => {
  const { kind, side, distance } = props.warning
  if (!side) return distance > 0 ? t('提前减速', 'Slow down') : t('缓打方向', 'Steer gently')
  if (kind === 'ice' && !distance && props.warning.intensity > 0.3) return t('缓打方向', 'Steer gently')
  return side < 0 ? t('靠右', 'Keep right') : t('靠左', 'Keep left')
})
const name = computed(() => {
  switch (props.warning.kind) {
    case 'ice':
      return t('路面结冰', 'Ice')
    case 'rock':
      return t('落石', 'Rockfall')
    case 'avalanche':
      return t('雪崩', 'Avalanche')
  }
})
</script>

<template>
  <div class="hazard-call" :class="warning.kind" role="status">
    <Snowflake v-if="warning.kind === 'ice'" />
    <MountainSnow v-else-if="warning.kind === 'avalanche'" />
    <TriangleAlert v-else />
    <strong>{{ name }}</strong>
    <b v-if="warning.distance > 0" aria-hidden="true">{{ Math.ceil(warning.distance / 5) * 5 }} m</b>
    <span>
      <ChevronLeft v-if="warning.side > 0" />
      {{ instruction }}
      <ChevronRight v-if="warning.side < 0" />
    </span>
  </div>
</template>

<style scoped>
.hazard-call {
  --signal: var(--amber);
  display: flex;
  align-items: center;
  gap: 0.5em;
  padding-left: 0.7em;
  background: #0b1122f5;
  color: var(--signal);
  font-size: max(14px, 17 * var(--u));
  border-left: 3px solid var(--signal);
  clip-path: var(--corners);
}
.ice {
  --signal: #88edff;
}
.avalanche {
  --signal: #ff896f;
}
.hazard-call svg {
  height: 1.28em;
  width: 1.28em;
}
.hazard-call b {
  color: var(--text);
  font: 700 0.9em var(--mono);
  text-align: right;
  min-width: 3.2em;
}
.hazard-call span {
  display: flex;
  align-items: center;
  font-weight: 850;
  margin-left: 0.3em;
  padding: 0.4em 0.85em 0.4em 0.7em;
  color: var(--dark);
  background: var(--signal);
}
.hazard-call span svg {
  stroke-width: 3;
}
@media (max-width: 760px), (max-height: 500px) {
  .hazard-call {
    font-size: 12px;
    padding-left: 0.42em;
    gap: 0.35em;
  }
  .hazard-call:lang(en) {
    font: 700 14px/1 var(--condensed);
  }
  .hazard-call span {
    padding-block: 0.28em;
  }
}
</style>
