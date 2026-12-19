<script setup lang="ts">
import { computed } from 'vue'
import { CarFront, Check, ChevronRight, ChevronsRight, RotateCcw, Trophy } from '@lucide/vue'
import { useSession } from '../session'
import { cars, courses, difficultyNames, opponents } from '../game/catalog'
import { newSeason, points, standings } from '../game/championship'
import { two } from '../game/math'
import { trackFor } from '../game/track'
import TopBar from './TopBar.vue'

const game = useSession()
const { profile: p, cupDifficulty } = game
const season = computed(() => p.cup ?? newSeason(cupDifficulty.value, p.car))
const car = computed(() => cars[season.value.model])
const round = computed(() => season.value.rounds.length)
const done = computed(() => round.value === courses.length)
const rows = computed(() => standings(season.value))
const rank = computed(() => rows.value.findIndex(d => d.id === 0) + 1)
const course = computed(() => Math.min(round.value, courses.length - 1))
const difficulty = computed(() => season.value.difficulty)
const btnTitle = computed(() => (done.value ? '新赛季' : p.cup ? '继续赛季' : '首站发车'))
function choose(i: number) {
  cupDifficulty.value = i
  game.sound('change')
}
function enter() {
  if (done.value) game.resetCup()
  else game.startCup(cupDifficulty.value)
}
</script>
<template>
  <main class="page screen shade cup" data-page>
    <TopBar title="巡回锦标赛" en="Grand Prix">
      <button v-if="p.cup && !done" class="text-button" @click="game.go('resetCup')">
        <RotateCcw />
        重置赛季
      </button>
      <span v-else class="titles-won">
        <Trophy />
        冠军
        <strong>× {{ p.championships.reduce((a, b) => a + b, 0) }}</strong>
      </span>
    </TopBar>
    <div class="cup-sections">
      <section class="cup-start">
        <div class="cup-card" :style="{ backgroundImage: 'url(./covers/track-' + course + '.webp)' }">
          <b>{{ done ? '赛季结束' : '第 ' + two(round + 1) + ' 站 / ' + two(courses.length) }}</b>
          <div v-if="done">
            <p>赛季总排名 · {{ rows[rank - 1].total }} 分</p>
            <h2>{{ rank === 1 ? '巡回赛冠军' : '第 ' + rank + ' 名' }}</h2>
          </div>
          <div v-else>
            <p>{{ courses[course].en }}</p>
            <h2>{{ courses[course].name }}</h2>
            <p>1 圈　/　{{ (trackFor(course).length / 1000).toFixed(2) }} km</p>
          </div>
          <Trophy v-if="done && rank === 1" class="grand-cup" />
        </div>
        <ol class="cup-journey">
          <li v-for="(t, i) in courses" :key="i" :class="{ current: i === round, completed: round > i }">
            <div></div>
            <p>
              <Check v-if="round > i" />
              {{ t.name }}
            </p>
          </li>
        </ol>
        <div class="cup-choices">
          <div v-if="!p.cup" class="segment">
            <button
              v-for="(name, i) in difficultyNames"
              :key="i"
              :class="{ selected: i === difficulty }"
              :aria-pressed="i === difficulty"
              @click="choose(i)"
            >
              {{ name }}
            </button>
          </div>
          <div v-else class="cup-mode">{{ difficultyNames[difficulty] }}难度</div>
          <button class="text-button cup-machine" @click="game.go('garage')" :disabled="!!p.cup">
            <CarFront />
            {{ car.make }} {{ car.code }}
            <ChevronRight v-if="!p.cup" />
          </button>
        </div>
        <p class="cup-note">
          {{
            done
              ? '本赛季已完成，新赛季可重新选择车辆和难度。'
              : '四站各跑一圈，全程使用同一辆车和难度。每站结束自动保存积分。'
          }}
        </p>
      </section>
      <section class="cup-board">
        <div class="cup-heading">
          <h2 class="eyebrow">{{ done ? '最终积分榜' : '赛季积分榜' }}</h2>
          <span>
            {{ difficultyNames[difficulty] }}赛季个人最高
            <b>{{ p.bestPoints[difficulty] }} 分</b>
          </span>
        </div>
        <div class="league league-legend">
          <span>#</span>
          <span>车手</span>
          <span v-for="(_, i) in courses" :key="i">R{{ two(i + 1) }}</span>
          <span>总分</span>
        </div>
        <div v-for="(row, i) in rows" :key="row.id" class="league league-row" :class="{ self: row.id === 0 }">
          <span>{{ round ? two(i + 1) : '—' }}</span>
          <b>
            <span>{{ row.id === 0 ? p.name : opponents[row.id - 1].name }}</span>
            <small>{{ cars[row.model].make }} {{ cars[row.model].code }}</small>
          </b>
          <span v-for="(_, j) in courses" :key="j" :class="{ victory: row.scores[j] === points[0] }">
            {{ row.scores[j] ?? '·' }}
          </span>
          <strong>{{ row.total }}</strong>
        </div>
        <p class="cup-note">
          按你冲线时的排名依次获得 {{ points.join(' / ') }} 分。同分时比较各名次的获得次数，再看最近一站排名。
        </p>
      </section>
    </div>
    <footer class="cup-footer">
      <span v-if="round">
        已完成 {{ round }} / {{ courses.length }} 站　
        <b>总排名 第 {{ rank }} 名</b>
      </span>
      <span v-else>赢得赛季冠军，获得奖杯与额外经验。</span>
      <button data-default class="action primary" @click="enter">
        {{ btnTitle }}
        <ChevronsRight />
      </button>
    </footer>
  </main>
</template>
<style>
.titles-won,
.cup-heading,
.cup-choices,
.cup-footer,
.cup-journey,
.cup-journey p {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.titles-won {
  gap: 0.65em;
  font-size: max(13px, calc(16 * var(--u)));
}
.titles-won svg {
  color: #ffdb65;
  width: 1.25em;
}
.cup-sections {
  margin: auto;
  width: min(100%, calc(1240 * var(--u)));
  display: grid;
  grid-template-columns: 43% minmax(0, 1fr);
  gap: calc(56 * var(--u));
  min-height: 0;
}
.cup-start,
.cup-board {
  display: flex;
  flex-direction: column;
}
.cup-card {
  flex: 1;
  min-height: calc(285 * var(--u));
  background-position: 57% 50%;
  background-size: cover;
  position: relative;
  isolation: isolate;
  clip-path: var(--corners);
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  padding: calc(26 * var(--u));
}
.cup-card:before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(0deg, #070b14e8, transparent 80%), linear-gradient(90deg, #07091b6b, transparent);
  box-shadow: inset 0 0 0 1px var(--line);
  z-index: -1;
}
.cup-card > b {
  position: absolute;
  left: 0;
  top: 0;
  padding: 0.47em 2em 0.47em 1em;
  background: var(--acid);
  color: #080d15;
  font:
    800 max(13px, calc(16 * var(--u))) var(--display),
    var(--ui);
  clip-path: polygon(0 0, 100% 0, 87% 100%, 0 100%);
}
.cup-card h2 {
  font-size: calc(43 * var(--u));
  font-weight: 950;
  transform: skewX(-9deg);
  letter-spacing: 0.06em;
  text-shadow: 0 3px 17px #0009;
}
.cup-card p {
  font:
    700 italic max(13px, calc(15 * var(--u))) var(--display),
    var(--ui);
  color: #e2e9ff;
  letter-spacing: 0.06em;
}
.cup-card p:first-child {
  color: var(--acid);
}
.grand-cup {
  align-self: center;
  color: #ffde6e;
  fill: #ffde6e30;
  width: 29%;
  height: auto;
  stroke-width: 1.36;
  filter: drop-shadow(0 3px 15px #f57e0099);
}
.cup-journey {
  list-style: none;
  padding: 0;
  margin: calc(22 * var(--u)) 0 calc(36 * var(--u));
  gap: 5px;
}
.cup-journey li {
  flex: 1;
  color: var(--soft);
  font-size: max(12px, calc(14 * var(--u)));
}
.cup-journey li > div {
  height: 4px;
  background: #46506b;
  transform: skewX(-16deg);
  margin-bottom: 0.64em;
}
.cup-journey p {
  justify-content: center;
  gap: 0.38em;
}
.cup-journey svg {
  color: var(--acid);
  width: 1em;
  height: 1em;
}
.cup-journey .current {
  color: var(--acid);
  font-weight: 750;
}
.cup-journey .current > div {
  background: var(--acid);
}
.cup-journey .completed > div {
  background: #acbeeb;
}
.cup-choices {
  gap: 8px;
}
.cup-mode {
  font-weight: 750;
  color: var(--acid);
}
.cup-choices .segment button {
  min-width: calc(72 * var(--u));
  padding: 0 1em;
}
.cup-machine {
  font: 900 italic max(13px, calc(16 * var(--u))) var(--display);
}
.cup-machine svg:first-child {
  color: var(--acid);
}
.cup-machine:disabled {
  opacity: 1;
  color: #e6ebfa;
}
.cup-note {
  color: var(--soft);
  line-height: 1.72;
  font-size: max(12px, calc(14 * var(--u)));
  margin-top: calc(17 * var(--u));
}
.cup-heading {
  padding-bottom: calc(23 * var(--u));
  border-bottom: 1px solid var(--line);
}
.cup-heading h2 {
  color: white;
  font-size: calc(23 * var(--u));
}
.cup-heading > span {
  font-size: max(12px, calc(14 * var(--u)));
  color: var(--soft);
}
.cup-heading b {
  font:
    700 1.1em var(--mono),
    var(--ui);
  color: white;
}
.league {
  display: grid;
  grid-template-columns: 10% minmax(0, 1fr) repeat(4, 10.55%) 15%;
  align-items: center;
  text-align: center;
  font:
    500 max(12px, calc(14 * var(--u))) var(--mono),
    var(--ui);
}
.league > :nth-child(2) {
  text-align: left;
  padding-left: 5%;
}
.league-legend {
  height: calc(48 * var(--u));
  color: var(--soft);
}
.league-row {
  flex: 1;
  min-height: calc(60 * var(--u));
  margin-bottom: 4px;
  background: #26304b6e;
}
.league-row b {
  font:
    740 max(13px, calc(16 * var(--u))) var(--display),
    var(--ui);
  display: grid;
}
.league-row b span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.league-row b small {
  color: #acbbd8;
  font: 700 italic max(10px, calc(12 * var(--u))) var(--display);
  letter-spacing: 0.045em;
  margin-top: 0.13em;
}
.league-row span:first-child,
.league-row strong {
  font: 900 italic max(16px, calc(21 * var(--u))) var(--display);
}
.league-row b span:first-child {
  font: inherit;
}
.league-row .victory {
  color: #ffda67;
}
.league-row strong {
  font-size: max(18px, calc(24 * var(--u)));
}
.league-row.self {
  background: linear-gradient(105deg, #d4ff2027, #d4ff2012);
  box-shadow: inset 3px 0 var(--acid);
  color: var(--acid);
}
.cup-footer {
  font-size: max(13px, calc(15 * var(--u)));
  color: var(--soft);
}
.cup-footer b {
  color: var(--acid);
}
.cup-footer button {
  min-width: calc(220 * var(--u));
}
@media (max-width: 980px) {
  .cup-sections {
    gap: 3.7vw;
  }
  .cup-choices .segment button {
    padding: 0 0.7em;
  }
  .cup-heading h2 {
    font-size: 16px;
  }
  .cup-machine {
    gap: 0.4em;
  }
}
@media (max-height: 585px) and (min-aspect-ratio: 27/25) {
  .cup-sections {
    width: 96%;
    overflow: auto;
    align-items: stretch;
  }
  .cup-journey {
    margin: 12px 0;
  }
  .cup-journey li,
  .cup-note {
    font-size: 11px;
  }
  .cup-heading {
    padding-bottom: 7px;
  }
  .league-row {
    /* Fit all six drivers beside the difficulty and car selectors. */
    min-height: clamp(22px, 12vh - 21px, 33px);
    margin-bottom: 3px;
  }
  .cup-start .segment button {
    min-height: 28px;
    font-size: 12px;
    padding: 0 0.5em;
  }
  .cup-start .cup-machine {
    font-size: 11px;
  }
  .cup-machine svg:first-child,
  .league-row b small {
    display: none;
  }
  .cup-card {
    min-height: 107px;
  }
  .cup-card h2 {
    font-size: 24px;
  }
  .cup-heading > span,
  .cup-card p,
  .cup-footer {
    font-size: 11px;
  }
  .cup-note {
    line-height: 1.44;
  }
  .cup-footer button {
    height: 36px;
  }
}
@media (max-aspect-ratio: 27/25) {
  .cup-sections {
    width: min(100%, 600px);
    grid-template-columns: 1fr;
    overflow: auto;
    gap: 2.35vh;
    padding: 0 4px;
    align-content: start;
  }
  .cup-card {
    min-height: clamp(145px, 22vh, 266px);
    padding: 18px;
  }
  .cup-card h2 {
    font-size: clamp(25px, 3.83vh, 39px);
  }
  .cup-card p {
    font-size: 12px;
  }
  .cup-journey {
    margin: 13px 0;
  }
  .cup-journey li {
    font-size: 12px;
  }
  .cup-choices .segment button {
    min-width: 0;
    padding: 0 11px;
  }
  .cup-choices .segment {
    gap: 2px;
    padding: 3px;
  }
  .cup-machine {
    font-size: 12px;
  }
  .cup-note {
    font-size: 11px;
    margin-top: 10px;
  }
  .cup-heading {
    padding-bottom: 9px;
  }
  .league-row {
    min-height: 43px;
  }
  .league-legend {
    height: 32px;
  }
  .league {
    font-size: 11px;
  }
  .cup-footer {
    gap: 10px;
    font-size: 11px;
  }
  .cup-footer b {
    display: block;
    margin-top: 3px;
  }
  .cup-footer .action {
    min-width: 35%;
    font-size: 14px;
  }
}
@media (max-width: 364px) {
  .cup-choices .segment button {
    padding: 0 8px;
  }
  .cup-machine svg:first-child {
    display: none;
  }
  .league-row b small {
    font-size: 9px;
  }
  .cup-footer .action {
    padding: 0 14px;
  }
}
</style>
