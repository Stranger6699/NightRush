<script setup lang="ts">
import { computed } from 'vue'
import {
  CarFront,
  ChevronRight,
  ChevronsRight,
  CloudRain,
  Sunrise,
  Sunset,
  Factory,
  Route,
  Trophy,
  Medal,
  CircleGauge,
} from '@lucide/vue'
import { useSession } from '../session'
import { cars, competitive, courses, difficultyNames, modes, opponents } from '../game/catalog'
import { intText, timeText, two } from '../game/math'
import { bestFor, recordKey } from '../game/profile'
import { cutTimes } from '../game/race'
import { trackFor } from '../game/track'
import TopBar from './TopBar.vue'
import TrackMap from './TrackMap.vue'
import Flag from './Flag.vue'
const game = useSession()
const { profile: p } = game
const config = p.event
const car = computed(() => cars[p.car])
const course = computed(() => courses[config.course])
const mode = computed(() => modes.find(m => m.id === config.mode)!)
const rival = computed(() => opponents[(config.rival ?? 3) - 1])
const tactic = computed(() => {
  const driver = rival.value
  return 'specialty' in driver && driver.specialty.track === course.value.id ? driver.specialty.hint : driver.habit
})
const pb = computed(() => p.records[recordKey(config)])
const pbText = computed(() => {
  const best = pb.value
  if (!best) return '暂无纪录'
  if (config.mode === 'duel')
    return best.value === 1
      ? '胜利  /  ' + timeText(best.time)
      : '惜败  /  距终点 ' +
          intText(Math.max(0, trackFor(config.course).length * config.laps - (best.distance ?? 0))) +
          ' m'
  if (config.mode === 'elimination') return '第 ' + best.value + ' 名  /  ' + intText(best.distance ?? 0) + ' m'
  if (config.mode === 'race') return '第 ' + best.value + ' 名  /  ' + timeText(best.time)
  return config.mode === 'time' ? timeText(best.value) : intText(best.value) + ' 分'
})
const goals = computed(() =>
  config.mode === 'time'
    ? course.value.targets.map(v => timeText(v, false))
    : course.value.scores.map(v => intText(v))
)
const badges = ['', '#cb896a', '#d1e9ff', '#ffdf58']
const weather = [CloudRain, Sunset, Factory, Sunrise]
function choose(i: number) {
  if (i !== config.course) {
    config.course = i
    game.sound('change')
  }
}
function select(key: 'laps' | 'difficulty' | 'rival', val: number) {
  config[key] = val
  game.sound('change')
}
</script>
<template>
  <main class="page screen event-screen" data-page>
    <div
      class="event-img"
      :key="config.course"
      :style="{ backgroundImage: 'url(./covers/track-' + config.course + '.webp)' }"
    ></div>
    <TopBar title="赛事选择" en="Race Setup">
      <button class="event-car text-button" @click="game.go('garage')">
        <CarFront />
        {{ car.make }} {{ car.code }}
        <ChevronRight />
      </button>
    </TopBar>
    <div class="event-center">
      <section class="event-summary" :class="{ 'is-duel': config.mode === 'duel' }">
        <div class="course-num">
          <b>{{ two(config.course + 1) }}</b>
          <span>/ 04</span>
          <i></i>
          {{ course.en }}
        </div>
        <h2>{{ course.name }}</h2>
        <div class="event-stats">
          <span>
            <component :is="weather[config.course]" />
            {{ course.label }}
          </span>
          <span>
            <Route />
            {{ (trackFor(config.course).length / 1000).toFixed(2) }} km
          </span>
          <span class="heat">
            <i v-for="n in 4" :key="n" :class="{ on: n <= course.level }"></i>
            {{ ['入门', '进阶', '挑战', '极限'][course.level - 1] }}
          </span>
        </div>
        <div class="event-mode">
          <div class="segment" role="group" aria-label="比赛模式">
            <button
              v-for="m in modes"
              :key="m.id"
              :class="{ selected: config.mode === m.id }"
              :aria-pressed="config.mode === m.id"
              @click="game.mode(m.id)"
            >
              {{ m.name }}
            </button>
          </div>
          <div v-if="config.mode === 'duel'" class="rival-picker">
            <div class="option-buttons" role="group" aria-label="选择宿敌">
              <button
                v-for="(driver, i) in opponents"
                :key="driver.name"
                :aria-pressed="i + 1 === config.rival"
                :class="{ picked: i + 1 === config.rival }"
                @click="select('rival', i + 1)"
              >
                {{ driver.name }}
              </button>
            </div>
            <p>
              <strong>{{ rival.name }}</strong>
              · {{ cars[rival.model].code }}　{{ tactic }}
            </p>
          </div>
          <p v-else>{{ mode.desc }}</p>
        </div>
        <div v-if="competitive(config.mode)" class="race-options">
          <div class="event-option">
            <span>
              <CircleGauge />
              对手难度
            </span>
            <div class="option-buttons">
              <button
                v-for="(n, i) in difficultyNames"
                :key="i"
                :class="{ picked: config.difficulty === i }"
                :aria-pressed="config.difficulty === i"
                @click="select('difficulty', i)"
              >
                {{ n }}
              </button>
            </div>
          </div>
          <div v-if="config.mode === 'elimination'" class="event-option cut-rules">
            <span>
              <Flag />
              淘汰时刻
            </span>
            <b>{{ cutTimes.join(' · ') }} 秒</b>
          </div>
          <div v-else class="event-option">
            <span>
              <Flag />
              比赛圈数
            </span>
            <div class="option-buttons">
              <button
                v-for="n in config.mode === 'duel' ? 2 : 3"
                :key="n"
                :class="{ picked: config.laps === n }"
                :aria-pressed="config.laps === n"
                @click="select('laps', n)"
              >
                {{ n }} 圈
              </button>
            </div>
          </div>
        </div>
        <div v-else class="race-options goal-options">
          <div v-for="(v, i) in goals" :key="i">
            <span>
              <Medal :style="{ color: badges[3 - i] }" />
              {{ ['金牌', '银牌', '铜牌'][i] }}
            </span>
            <b>{{ v }}</b>
          </div>
        </div>
        <div class="pb-row">
          <span>
            <Trophy />
            个人最佳
          </span>
          <b>{{ pbText }}</b>
        </div>
      </section>
      <div class="course-map"><TrackMap :index="config.course" :full="!p.settings.minimalMotion" /></div>
    </div>
    <footer class="events-bottom">
      <nav class="track-list" aria-label="选择赛道">
        <button
          v-for="(c, i) in courses"
          :key="c.id"
          :class="{ chosen: config.course === i }"
          class="track-button"
          :aria-pressed="config.course === i"
          @click="choose(i)"
        >
          <img :src="'./covers/track-' + i + '.webp'" alt="" draggable="false" />
          <i>{{ two(i + 1) }}</i>
          <Medal
            v-if="bestFor(p, i, config.mode)?.medal"
            class="earned"
            :style="{ color: badges[bestFor(p, i, config.mode)!.medal] }"
          />
          <b>{{ c.name }}</b>
        </button>
      </nav>
      <button class="action primary start-race" data-default @click="game.start()">
        <span>开始比赛</span>
        <ChevronsRight />
      </button>
    </footer>
  </main>
</template>
<style>
.event-screen {
  background: #080b14;
}
.event-img {
  position: absolute;
  inset: 0 0 0 20%;
  z-index: -3;
  background-position: 55% 50%;
  background-size: cover;
  animation: appear 0.4s;
}
.event-screen:before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -2;
  background:
    linear-gradient(90deg, #070b15 4%, #070b15fe 20%, #070b15de 31%, #070b1542 52%, transparent 69%),
    linear-gradient(0deg, #070b15 0%, #070b15cc 12%, transparent 38%, transparent 60%, #070b1572 84%, #070b15ba);
}
.event-car {
  font: 900 italic calc(16 * var(--u)) var(--display);
  text-shadow: 0 2px 12px #000;
  letter-spacing: 0.04em;
}
.event-car svg:first-child {
  color: var(--acid);
}
.event-center {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  position: relative;
}
.event-summary {
  width: min(57vw, 580 * var(--u));
  margin-left: calc(15 * var(--u));
}
.course-num {
  display: flex;
  align-items: center;
  gap: 0.6em;
  letter-spacing: 0.12em;
  font: 700 italic calc(16 * var(--u)) var(--display);
  color: var(--acid);
}
.course-num i {
  width: 2em;
  height: 1px;
  background: currentColor;
}
.course-num span {
  font-size: 0.84em;
  margin-left: -0.5em;
  opacity: 0.6;
}
.event-summary h2 {
  font-weight: 950;
  letter-spacing: 0.04em;
  font-size: calc(62 * var(--u));
  transform: skewX(-9deg);
  line-height: 1.4;
}
.event-stats {
  display: flex;
  align-items: center;
  color: #dae2f0;
  gap: calc(23 * var(--u));
  margin-top: calc(7 * var(--u));
  font-size: max(12px, calc(15 * var(--u)));
}
.event-stats span,
.event-option > span,
.pb-row > span,
.goal-options span {
  display: flex;
  align-items: center;
  gap: 0.55em;
}
.event-summary svg {
  width: 1.2em;
  height: 1.2em;
  color: var(--soft);
}
.event-stats .heat {
  gap: 3px;
}
.heat i {
  background: #64728c;
  display: block;
  height: 0.88em;
  width: 0.29em;
  transform: skewX(-14deg);
}
.heat i:last-child {
  margin-right: 0.48em;
}
.heat i.on {
  background: var(--acid);
}
.event-mode {
  margin-top: calc(40 * var(--u));
}
.event-mode .segment button {
  padding: 0 0.5em;
}
.rival-picker {
  margin-top: calc(14 * var(--u));
}
.rival-picker .option-buttons button {
  flex: 1;
  min-width: 0;
}
.rival-picker p strong,
.cut-rules b {
  color: var(--ice);
}
.cut-rules b {
  font-family: var(--mono), var(--ui);
}
.event-summary.is-duel .event-mode {
  margin-top: calc(14 * var(--u));
}
.event-mode p {
  font-size: max(12px, calc(14 * var(--u)));
  color: #b8c1d7;
  letter-spacing: 0.035em;
  margin: calc(13 * var(--u)) 0 calc(19 * var(--u));
}
.event-option,
.pb-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: max(13px, calc(15 * var(--u)));
  font-weight: 580;
  border-top: 1px solid var(--line);
  height: calc(53 * var(--u));
}
.option-buttons {
  display: flex;
  align-items: center;
  gap: calc(6 * var(--u));
}
.option-buttons button {
  min-width: calc(78 * var(--u));
  height: calc(34 * var(--u));
  font-size: max(12px, calc(14 * var(--u)));
  letter-spacing: 0.04em;
  color: #d4dbef;
  background: #192135ce;
}
.option-buttons button:is(:hover, :focus) {
  background: #394262;
}
.option-buttons button.picked {
  background: #d4ff201a;
  color: var(--acid);
  box-shadow: inset 0 0 0 1px #d4ff2099;
}
.goal-options {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  height: calc(106 * var(--u));
  align-items: center;
  border-top: 1px solid var(--line);
}
.goal-options > div {
  display: grid;
  gap: 4px;
  justify-items: center;
  border-right: 1px solid var(--line);
}
.goal-options > div:last-child {
  border: none;
}
.goal-options span {
  font-size: max(12px, calc(14 * var(--u)));
}
.goal-options b {
  font: 900 italic calc(24 * var(--u)) var(--display);
}
.pb-row b {
  font: 500 max(12px, calc(14 * var(--u))) var(--mono);
  color: var(--soft);
}
.course-map {
  position: absolute;
  width: calc(178 * var(--u));
  height: calc(178 * var(--u));
  top: calc(5 * var(--u));
  right: 0;
  transform: rotate(-10deg);
}
.events-bottom {
  display: flex;
  align-items: stretch;
  gap: calc(20 * var(--u));
  height: calc(127 * var(--u));
  flex-shrink: 0;
}
.track-list {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: calc(12 * var(--u));
}
.track-button {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  background: #151e36;
  text-align: left;
  opacity: 0.78;
}
.track-button img,
.track-button:before,
.track-button:after {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.track-button img {
  object-fit: cover;
  z-index: -2;
  transition: transform 0.4s;
}
.track-button:before {
  content: '';
  z-index: -1;
  background: linear-gradient(0deg, #04070de6, transparent 80%);
}
.track-button:after {
  content: '';
  box-shadow: inset 0 0 0 1px var(--line);
}
.track-button.chosen,
.track-button:hover,
.track-button:focus-visible {
  opacity: 1;
}
.track-button.chosen:after {
  box-shadow: inset 0 0 0 3px var(--acid);
}
.track-button.chosen img,
.track-button:hover img {
  transform: scale(1.066);
}
.track-button i {
  position: absolute;
  top: 0;
  left: 0;
  background: #090e1ccf;
  font: 900 italic calc(16 * var(--u)) var(--display);
  padding: 0.31em 0.91em 0.31em 0.6em;
  clip-path: polygon(0 0, 100% 0, 83% 100%, 0 100%);
}
.track-button.chosen i {
  background: var(--acid);
  color: #111;
}
.track-button b {
  font-weight: 790;
  position: absolute;
  left: 7%;
  bottom: 10.3%;
  font-size: max(13px, calc(19 * var(--u)));
  letter-spacing: 0.05em;
  color: white;
}
.earned {
  position: absolute;
  top: 10%;
  right: 6%;
  filter: drop-shadow(0 2px 3px #000);
}
.events-bottom .start-race {
  height: auto;
  width: calc(255 * var(--u));
  font-size: calc(24 * var(--u));
}
.start-race:after {
  content: '';
  position: absolute;
  inset: 0;
  clip-path: var(--cut);
  background: repeating-linear-gradient(112deg, transparent 0 4px, #0a112511 4px 6px);
  mask-image: linear-gradient(-55deg, #000, transparent 74%);
}
</style>
