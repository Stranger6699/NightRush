<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronDown, ChevronRight, Timer, Trophy } from '@lucide/vue'
import { trackCover, paints } from '../game/catalog'
import { two, timeText } from '../game/math'
import { RiftRoute } from '../game/rift'
import { seatPaint } from '../game/vehicle'
import { label, t } from '../i18n'
import { describe } from '../net/client'
import { courseIds, type Room } from '../net/protocol'
import { raceSeed } from '../net/simulation'
import { useSession } from '../session'
import RoomVoiceMute from './RoomVoiceMute.vue'

const props = defineProps<{ room: Room }>()
const net = useSession().online
const final = computed(() => props.room.phase === 'results')
const route = computed(() => {
  const { setup, raceId } = props.room
  if (setup.mode === 'rift' && raceId) return new RiftRoute(setup.laps, raceSeed(raceId))
})
const cover = computed(() => {
  const { setup } = props.room
  const r = route.value
  return trackCover(
    r ? r.trackAt(final.value ? r.gates.length : 0).index : courseIds.indexOf(setup.courseId),
    setup.danger
  )
})
const showLaps = ref(false)
const fastest = computed(() =>
  Math.min(...(props.room.standings ?? []).flatMap(r => r.lapTimes).filter(n => n > 0))
)
const winner = computed(() => props.room.standings?.find(r => r.total && !r.dnf)?.total)
</script>

<template>
  <section class="net-panel net-results" :class="{ 'show-laps': showLaps }">
    <header :style="{ backgroundImage: 'var(--results-shade), url(' + cover + ')' }">
      <div>
        <h2 aria-live="polite">
          <Trophy v-if="final" />
          <Timer v-else />
          {{ final ? t('最终成绩', 'Final results') : t('实时成绩', 'Live results') }}
        </h2>
        <p v-if="route && final">
          {{ t('破碎空间', 'Shattered Space') }} · {{ (route.length / 1000).toFixed(2) }} km
        </p>
        <p v-else>{{ describe(room.setup) }}</p>
      </div>
      <button
        v-if="room.standings?.some(row => row.lapTimes.length)"
        class="text-button net-laps"
        :aria-expanded="showLaps"
        @click="showLaps = !showLaps"
      >
        {{ t('分圈成绩', 'Lap times') }}
        <ChevronDown />
      </button>
      <p v-if="Number.isFinite(fastest)" class="room-fastest">
        {{ t('全场最快单圈', 'Fastest lap') }}
        <b class="numeric">{{ timeText(fastest) }}</b>
      </p>
    </header>
    <p v-if="route && final" class="rift-route" :aria-label="t('本场路线', 'Race route')">
      <span>{{ label(route.trackAt(0).course.name) }}</span>
      <span v-for="gate in route.gates" :key="gate.index">
        <ChevronRight aria-hidden="true" />
        {{ label(gate.to.course.name) }}
      </span>
    </p>
    <div class="standings-labels" aria-hidden="true">
      <span>{{ t('名次', 'Pos') }}</span>
      <span>{{ t('车手', 'Driver') }}</span>
      <span>{{ t('总用时', 'Time') }}</span>
      <span>{{ t('分圈成绩', 'Lap times') }}</span>
    </div>
    <div
      v-for="row in room.standings"
      :key="row.playerId"
      class="net-standing"
      :class="{ 'net-me': row.playerId === net.state.playerId, retired: row.dnf }"
      :aria-current="row.playerId === net.state.playerId || undefined"
      :style="{ '--seat': paints[seatPaint[row.seat - 1]].hex }"
    >
      <strong>{{ row.dnf ? 'DNF' : 'P' + row.rank }}</strong>
      <span class="standings-driver">
        <b>{{ two(row.seat) }}</b>
        <span :title="row.name">{{ row.name }}</span>
        <RoomVoiceMute v-if="room === net.state.room" :player-id="row.playerId" place="standing" />
        <em>{{ row.car }}</em>
      </span>
      <span class="standings-time">
        <b class="numeric" v-if="row.total && !row.dnf">{{ timeText(row.total) }}</b>
        <b v-else-if="row.dnf">{{ t('未完赛', 'Retired') }}</b>
        <b v-else>{{ t('比赛中', 'Racing') }} · L{{ Math.min(room.setup.laps, row.lapTimes.length + 1) }}</b>
        <small class="numeric" v-if="winner && row.total > winner">+{{ (row.total - winner).toFixed(3) }} s</small>
      </span>
      <div class="standing-laps">
        <span v-for="(lap, i) in row.lapTimes" :key="i" class="numeric" :class="{ quickest: lap === fastest }">
          <small>L{{ i + 1 }}</small>
          {{ timeText(lap) }}
        </span>
        <span v-if="!row.lapTimes.length">—</span>
        <span v-if="room.setup.mode === 'dream'">{{ t('救援 ', 'Rescues ') + row.rescues }}</span>
      </div>
    </div>
    <p v-if="!room.standings?.length" class="grid-locked">
      {{ t('正在等待发车灯', 'Waiting for the start lights') }}
    </p>
  </section>
</template>

<style scoped>
.net .net-results {
  min-width: 0;
  margin-block: auto;
  gap: 0;
  padding: 0;
  flex: none;
  --row: 3em minmax(0, 1fr) 8em minmax(0, 1.6fr);
  --space: clamp(10px, 1.65vw, 38px);
  font-size: max(14px, calc(16 * var(--u)));
  background: linear-gradient(125deg, #19263ff7, #0d162bf7);
}
.net-results header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--net-gap);
  padding: var(--net-pad) var(--space);
  --results-shade: linear-gradient(90deg, #0a142de8, #0f163d81, #0a1029f5);
  background-position: 50% 60%;
  background-size: cover;
}
.net-results h2 {
  font-size: max(20px, calc(32 * var(--u)));
  margin-bottom: 0.2em;
}
.net-results header p {
  color: #dae5fa;
}
.rift-route {
  display: flex;
  flex-wrap: wrap;
  gap: 0.32em;
  padding: 0.6em var(--space);
  background: linear-gradient(90deg, #8847df30, transparent);
  color: var(--rift);
  font-size: max(13px, 0.94em);
  font-weight: 650;
}
.rift-route span {
  display: inline-flex;
  align-items: center;
  gap: 0.32em;
}
.rift-route svg {
  width: 1em;
  height: 1em;
  color: var(--ice);
}
.net-results .net-laps {
  display: none;
}
.net-results .room-fastest {
  text-align: right;
  font-size: max(13px, 0.95em);
}
.room-fastest b {
  display: block;
  color: var(--ice);
  font-size: 1.35em;
}
.net-standing,
.standings-labels {
  display: grid;
  grid-template-columns: var(--row);
  gap: 0.35em 1em;
  align-items: center;
  padding: 0.9em var(--space);
  border-bottom: 1px solid var(--line);
}
.standings-labels {
  padding-block: 0.55em;
  color: var(--soft);
}
.standings-labels > span {
  font-size: 0.9em;
}
.standings-labels > :last-child {
  text-align: right;
}
.net-standing {
  min-height: max(66px, 8vh);
  font-weight: 650;
}
.net-standing strong,
.standings-driver em {
  font: 900 italic 1.4em var(--display);
}
.net-standing.net-me {
  background: linear-gradient(90deg, #d4ff2028, #d4ff2007);
  box-shadow: inset 4px 0 var(--acid);
  color: var(--acid);
}
.net-standing.retired strong,
.retired .standings-time {
  color: #ffac90;
}
.standings-driver {
  display: flex;
  align-items: center;
  gap: 0.65em;
  min-width: 0;
}
.standings-driver span {
  min-width: 0;
  overflow: hidden;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.standings-driver b,
.standings-driver em {
  flex: none;
  white-space: nowrap;
}
.standings-driver em {
  color: #c6d6ef;
  font-size: 1em;
  margin-left: auto;
}
.standings-driver .voice-mute {
  margin-block: -8px;
  margin-inline: -0.3em;
}
.standings-driver b {
  border-left: 3px solid var(--seat);
  padding-left: 0.34em;
  font: 700 0.9em var(--mono);
}
.standings-time small {
  display: block;
  color: var(--soft);
}
.standing-laps {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: end;
  gap: 0.2em 1em;
  color: #c8d5ee;
  font-size: max(13px, 0.91em);
}
.standing-laps small {
  margin-right: 0.32em;
  font-size: 0.86em;
}
.quickest {
  color: var(--ice);
}
.grid-locked {
  padding: var(--net-pad);
}
@media (max-width: 900px), (max-height: 560px) {
  .net .net-results {
    --row: 2.8em minmax(0, 1fr) auto;
  }
  .net-standing {
    min-height: 45px;
    padding-block: 0.46em;
  }
  .standings-driver .voice-mute {
    height: 44px;
    margin-block: -0.4em;
  }
  .net-results .net-laps {
    display: flex;
    color: var(--ice);
  }
  .net-laps[aria-expanded='true'] svg {
    transform: rotate(180deg);
  }
  .standings-labels,
  .room-fastest,
  .net-results:not(.show-laps) .standing-laps {
    display: none;
  }
  .standing-laps {
    grid-column: 2/-1;
    justify-content: start;
  }
  .standings-time {
    text-align: right;
  }
  .net-results header {
    padding-block: 7px;
  }
}
@media (max-width: 520px) {
  .net-results header {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    row-gap: 0;
  }
  .net-results header > div {
    display: contents;
  }
  .net-results h2 {
    font-size: clamp(17px, 5.4vw, 21px);
    gap: 0.35em;
  }
  .net-results header > div p {
    grid-column: 1/-1;
    grid-row: 2;
  }
  .net-results .net-laps {
    grid-area: 1/2;
    min-height: 44px;
  }
  .net-standing {
    gap: 0.3em 0.45em;
  }
  .net-standing strong {
    font-size: 1.18em;
  }
  .standings-driver {
    gap: 0.28em;
  }
  .standings-driver em {
    font-size: 0.96em;
  }
  .net-results header p {
    font-size: 13px;
  }
  .net-results .net-laps {
    font-size: 13px;
  }
  .standing-laps {
    grid-column: 1/-1;
  }
}
</style>
