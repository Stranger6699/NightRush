<script setup lang="ts">
import { computed } from 'vue'
import { t } from '../i18n'
import { mod } from '../game/math'
import type { Track } from '../game/track'

const props = defineProps<{ track: Track; distance?: number }>()
// Sample by road distance so a marker moving at constant speed follows the
// same timeline as the car, including the final descent to the start line.
const profile = computed(() => {
  const track = props.track
  const heights = track.nodes.map(p => p.y)
  const low = Math.min(...heights)
  const range = Math.max(...heights) - low
  const project = (height: number) => 32 - ((height - low) * 28) / Math.max(1, range)
  const path = Array.from({ length: 181 }, (_, x) => {
    const height = track.node((track.length * x) / 180).y
    return `${x ? 'L' : 'M'}${x} ${project(height).toFixed(1)}`
  }).join('')
  return { range: Math.round(range), path, project }
})
const here = computed(() => {
  if (props.distance === undefined) return
  const s = mod(props.distance, props.track.length)
  const road = props.track.node(s)
  const grade = Math.round(100 * Math.tan(road.pitch))
  return { x: (180 * s) / props.track.length, y: profile.value.project(road.y), grade }
})
</script>
<template>
  <div class="elevation">
    <div v-if="here" class="road-grade">
      {{ t('坡度', 'Grade') }}
      <b :class="{ downhill: here.grade < 0 }">{{ here.grade > 0 ? '+' : '' }}{{ here.grade }}%</b>
    </div>
    <svg viewBox="-4 0 188 36" aria-hidden="true">
      <path :d="profile.path + 'V33H0Z'" fill="currentColor" opacity=".17" />
      <path d="M0 33H180M60 3V33M120 3V33" stroke="currentColor" opacity=".3" stroke-dasharray="2 2" />
      <path :d="profile.path" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" />
      <circle
        v-if="here"
        :cx="here.x"
        :cy="here.y"
        r="3.9"
        fill="var(--acid)"
        stroke="#071629"
        stroke-width="1.4"
      />
    </svg>
    <span v-if="!here">{{ t('单圈高差', 'Elevation range') }} {{ profile.range }} m</span>
  </div>
</template>
<style scoped>
.elevation {
  color: #71ffdb;
  text-align: center;
  font-size: max(12px, 14 * var(--u));
}
.road-grade {
  display: flex;
  align-items: baseline;
  gap: 0.5em;
  color: #e0e9fa;
  text-align: left;
}
.road-grade b {
  color: #71ffdb;
  font: 800 max(13px, 15 * var(--u)) var(--mono);
}
.road-grade .downhill {
  color: #ffc370;
}
svg {
  display: block;
  width: 100%;
}
</style>
