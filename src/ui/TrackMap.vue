<script setup lang="ts">
import { computed } from 'vue'
import { label, t } from '../i18n'
import { dreamGaps } from '../game/dream'
import { trackFor } from '../game/track'
import type { Race } from '../game/race'
const props = defineProps<{ index: number; race?: Race; pulse?: number; full?: boolean }>()
const track = computed(() => trackFor(props.index))
const start = computed(() => track.value.map(track.value.nodes[0]))
const drivers = computed(() => {
  if (!props.race || props.pulse === undefined) return []
  const r = props.race
  const all = r.active.map(v => ({ ...track.value.map(v), id: v.id, yaw: (v.yaw * 180) / Math.PI }))
  if (r.ghost && r.ghostActive) all.push({ ...track.value.map(r.ghost), id: -1, yaw: 0 })
  return all.reverse()
})
</script>
<template>
  <svg
    class="track-map"
    viewBox="-1 -1 202 202"
    role="img"
    :aria-label="label(track.course.name) + t(' 路线图', ' track map')"
  >
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path :d="track.path" stroke="#05091bd9" :stroke-width="race ? 11 : 8" />
      <path :d="track.path" :stroke="race ? '#c6cdecbb' : '#f3f7ff'" :stroke-width="race ? 5.5 : 4" />
      <template v-if="race?.dream && race.lap === 3">
        <path
          v-for="gap in dreamGaps"
          :key="gap.id"
          :d="track.path"
          stroke="#ff487e"
          stroke-width="7"
          stroke-linecap="butt"
          :pathLength="track.length"
          :stroke-dasharray="`0 ${gap.start} ${gap.end - gap.start} ${track.length}`"
        />
      </template>
      <path
        v-if="full"
        :d="track.path"
        stroke="var(--acid)"
        stroke-width="5"
        pathLength="100"
        stroke-dasharray="8 92"
      >
        <animate attributeName="stroke-dashoffset" dur="4s" values="0;-100" repeatCount="indefinite" />
      </path>
    </g>
    <g :transform="'translate(' + start.x + ' ' + start.y + ')'">
      <path d="M-8 -3H8V3H-8Z" fill="#fff" stroke="#121626" stroke-width="1" />
      <path d="M-8-3H-4V0H-8ZM0-3H4V0H0ZM-4 0H0V3H-4ZM4 0H8V3H4Z" fill="#101628" />
      <circle v-if="!race" cx="0" cy="0" r="6" stroke="#0a0d1b" stroke-width="2" fill="var(--acid)" />
    </g>
    <g v-for="d in drivers" :key="d.id" :transform="'translate(' + d.x + ' ' + d.y + ') rotate(' + d.yaw + ')'">
      <circle
        v-if="d.id !== 0"
        :r="d.id === -1 ? 5.5 : 4.8"
        stroke="#151427"
        stroke-width="1.5"
        :fill="d.id === -1 ? 'var(--ice)' : '#ff507c'"
      />
      <path
        v-else
        d="M0 -10L8 8 0 4 -8 8Z"
        fill="var(--acid)"
        stroke="#10151c"
        stroke-width="1.7"
        stroke-linejoin="round"
      />
    </g>
  </svg>
</template>
<style>
.track-map {
  width: 100%;
  height: 100%;
  overflow: visible;
  filter: drop-shadow(0 1px 5px #06091466);
}
</style>
