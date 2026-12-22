<script setup lang="ts">
import { computed } from 'vue'
import { label, t } from '../i18n'
import { paints } from '../game/catalog'
import { trackFor } from '../game/track'
import type { Race } from '../game/race'
const props = defineProps<{ index: number; race?: Race; pulse?: number; full?: boolean }>()
// Race is intentionally shallow. The index prop changes with the displayed
// car, including when the same map returns later in a multi-lap route.
const track = computed(() => trackFor(props.index, !!props.race?.dream))
const mountain = computed(() => track.value.course.id === 'aurora')
const start = computed(() => track.value.map(track.value.nodes[0]))
const upcoming = computed(() => {
  const r = props.race
  if (!r?.rift || props.pulse === undefined) return
  const next = r.rift.gates[r.player.riftStage]
  if (next && next.progress < r.lap) return next
})
const portal = computed(() => {
  const next = upcoming.value
  if (next) return next.from.map(next.from.at(next.s))
})
// A top-down SVG path is shorter than the road over crests and dips.
// Project the actual start and end of each cut, once for the loaded track.
const gaps = computed(() => {
  const road = track.value
  return props.race?.dream?.layout.gaps.map(({ id, start, end }) => {
    const steps = Math.ceil((end - start) / road.step)
    const points = Array.from({ length: steps + 1 }, (_, i) => {
      const { x, y } = road.map(road.at(start + ((end - start) * i) / steps))
      return x.toFixed(2) + ',' + y.toFixed(2)
    })
    return { id, points: points.join(' ') }
  })
})
const drivers = computed(() => {
  if (!props.race || props.pulse === undefined) return []
  const r = props.race
  const visible = r.rift
    ? r.active.filter(v => v === r.player || (v.track === r.track && !v.online?.dnf && !v.finish))
    : r.online
      ? r.active.filter(v => !v.online?.dnf)
      : r.dream
        ? r.active.filter(v => v === r.player || (!v.finish && !v.rescueRemaining))
        : r.active
  const all = visible.map(v => ({
    ...track.value.map(v),
    id: v.id,
    yaw: (v.yaw * 180) / Math.PI,
    fill: v.online ? paints[v.online.paintJob.paint].hex : '#ff507c',
    lap: v.online?.lap,
  }))
  if (r.ghost && r.ghostActive)
    all.push({ ...track.value.map(r.ghost), id: -1, yaw: 0, fill: 'var(--ice)', lap: undefined })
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
      <path :d="track.path" stroke="#05091bd9" :stroke-width="mountain ? 7 : race ? 11 : 8" />
      <path
        :d="track.path"
        :stroke="race ? '#c6cdecbb' : '#f3f7ff'"
        :stroke-width="mountain ? 3 : race ? 5.5 : 4"
      />
      <template v-if="race?.dream && race.lap === 3">
        <polyline
          v-for="gap in gaps"
          :key="gap.id"
          :points="gap.points"
          stroke="#ff487e"
          stroke-width="7"
          stroke-linecap="butt"
        />
      </template>
      <path
        v-if="full"
        :d="track.path"
        stroke="var(--acid)"
        :stroke-width="mountain ? 3.8 : 5"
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
    <g v-if="portal" :transform="'translate(' + portal.x + ' ' + portal.y + ')'" class="map-portal">
      <path d="M0-11 10 0 0 11-10 0Z" fill="#291047" stroke="var(--rift)" stroke-width="3" />
      <path d="M3-7-4 1H0L-3 7 4-1H0Z" fill="#fff" />
    </g>
    <g v-for="d in drivers" :key="d.id" :transform="'translate(' + d.x + ' ' + d.y + ') rotate(' + d.yaw + ')'">
      <circle
        v-if="d.id !== 0"
        :r="d.lap ? 7.8 : d.id === -1 ? 5.5 : 4.8"
        stroke="#151427"
        stroke-width="1.5"
        :fill="d.fill"
      />
      <path
        v-else
        d="M0 -10L8 8 0 4 -8 8Z"
        fill="var(--acid)"
        stroke="#10151c"
        stroke-width="1.7"
        stroke-linejoin="round"
      />
      <text
        v-if="d.id > 0 && d.lap"
        :transform="'rotate(' + -d.yaw + ')'"
        text-anchor="middle"
        fill="#fff"
        stroke="#0a0d1b"
        stroke-width="2.5"
        paint-order="stroke"
        y="4.5"
        font-size="13"
        font-weight="900"
      >
        {{ d.lap }}
      </text>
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
