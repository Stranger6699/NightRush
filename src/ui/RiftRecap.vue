<script setup lang="ts">
import { Clapperboard } from '@lucide/vue'
import { trackCover } from '../game/catalog'
import { timeText } from '../game/math'
import { label, t } from '../i18n'
import { useSession } from '../session'
import { lapPercent } from './riftHud'

const game = useSession()
const race = game.race.value!
const tape = game.tape!
const times = race.events.filter(e => e.type === 'rift').map(e => e.time)
const laps = race.result!.lapTimes.map((time, lap) => ({
  time,
  gates: race
    .rift!.gates.filter(g => Math.floor(g.progress) === lap)
    .map(g => ({
      index: g.index,
      name: label(g.to.course.name),
      cover: trackCover(g.to.index),
      at: lapPercent(g.progress - lap) + '%',
      time: times[g.index],
    })),
}))
</script>

<template>
  <section class="rift-recap" :aria-label="t('穿越回放', 'Rift replays')">
    <div v-for="(lap, i) in laps" :key="i" class="rift-split">
      <div :class="{ fastest: lap.time === race.bestLap }">
        <b>{{ t('第 ' + (i + 1) + ' 圈', 'Lap ' + (i + 1)) }}</b>
        <time>{{ timeText(lap.time) }}</time>
      </div>
      <button
        v-for="gate in lap.gates"
        :key="gate.index"
        :style="{ backgroundImage: 'linear-gradient(94deg,#0b0926ed,#130e2a73), url(' + gate.cover + ')' }"
        :disabled="!(gate.time >= tape.start && gate.time <= tape.end)"
        :aria-label="
          t('回放第 ' + (i + 1) + ' 圈穿越至 ', 'Replay lap ' + (i + 1) + ' rift to ') + gate.name + ' · ' + gate.at
        "
        @click="game.openReplay(gate.time)"
      >
        <span>
          <Clapperboard />
          {{ gate.at }}
        </span>
        <strong>{{ gate.name }}</strong>
      </button>
    </div>
  </section>
</template>

<style scoped>
.rift-recap {
  display: grid;
  gap: 6px;
  margin-block: clamp(10px, 2vh, 26px);
  font-size: max(13px, calc(15 * var(--u)));
}
.rift-split {
  display: grid;
  grid-template-columns: 0.76fr 1fr 1fr;
  gap: 6px;
  align-items: stretch;
}
.rift-split > div,
.rift-split button {
  display: grid;
  align-content: center;
  justify-items: start;
  gap: 0.14em;
}
.rift-split time {
  font: 700 0.92em var(--mono);
}
.fastest time {
  color: var(--ice);
}
.rift-split button {
  min-height: max(46px, calc(58 * var(--u)));
  padding: 0.3em 0.7em;
  background-position: center;
  background-size: cover;
  border-left: 2px solid #b876ff;
  line-height: 1.15;
  text-shadow: 0 2px 4px #030512;
}
.rift-split button span {
  display: flex;
  gap: 0.4em;
  align-items: center;
  font: 700 0.95em var(--mono);
  color: #e3cdff;
}
.rift-split button svg {
  width: 1.08em;
  height: 1.08em;
}
.rift-split button:is(:hover, :focus-visible):enabled {
  border-color: var(--acid);
  box-shadow: inset 0 0 0 1px var(--acid);
}
@media (max-width: 1100px), (max-height: 555px) {
  .rift-split button:lang(en) {
    font: 700 15px/1.04 var(--condensed);
  }
  .rift-split button {
    padding: 0.2em 0.4em;
  }
  .rift-split button span {
    font-size: 12px;
  }
}
@media (max-height: 470px) and (min-aspect-ratio: 27/25) {
  .rift-recap {
    gap: 4px;
    margin-block: 5px;
  }
  .rift-split button {
    min-height: 44px;
  }
}
</style>
