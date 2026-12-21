<script setup lang="ts">
import { computed } from 'vue'
import {
  CarFront,
  ChevronRight,
  ChevronsRight,
  CloudRain,
  MountainSnow,
  Sunrise,
  Sunset,
  Factory,
  Route,
  Trophy,
  Medal,
  CircleGauge,
  Timer,
  Swords,
  Orbit,
  Zap,
  TimerOff,
  Check,
} from '@lucide/vue'
import { useSession } from '../session'
import { dreamStage, label, lapsText, t } from '../i18n'
import {
  cars,
  competitive,
  courses,
  coursesFor,
  difficultyNames,
  dreamLaps,
  modes,
  opponents,
  trackCover,
} from '../game/catalog'
import { intText, timeText, two } from '../game/math'
import { bestFor, recordKey } from '../game/profile'
import { cutTimes, lastCut } from '../game/race'
import { trackFor } from '../game/track'
import TopBar from './TopBar.vue'
import TrackMap from './TrackMap.vue'
import ElevationProfile from './ElevationProfile.vue'
import Flag from './Flag.vue'
import DrivingIcon from './DrivingIcon.vue'
import DreamSurface from './DreamSurface.vue'
import DangerSwitch from './DangerSwitch.vue'
const game = useSession()
const { profile: p } = game
const config = p.event
const car = computed(() => cars[p.car])
const course = computed(() => courses[config.course])
const available = computed(() => coursesFor(config.mode))
const mountain = computed(() => course.value.id === 'aurora')
const mode = computed(() => modes.find(m => m.id === config.mode)!)
const dream = computed(() => config.mode === 'dream')
const cover = computed(() => trackCover(config.course, config.danger))
const track = computed(() => trackFor(config.course, dream.value))
const pads = computed(() => track.value.pads.map(({ s, offset }) => track.value.map(track.value.at(s, offset))))
const raceDistance = computed(() => {
  if (config.mode === 'elimination')
    return t(`${cutTimes.length} 轮 · ${lastCut} 秒`, `${cutTimes.length} cuts · ${lastCut}s`)
  const laps = dream.value ? dreamLaps : competitive(config.mode) ? config.laps : 1
  return lapsText(laps) + ' · ' + ((track.value.length * laps) / 1000).toFixed(2) + ' km'
})
const modeIcons = { race: Flag, time: Timer, elimination: TimerOff, duel: Swords, dream: Orbit }
const rival = computed(() => opponents[(config.rival ?? 3) - 1])
const tactic = computed(() => {
  const driver = rival.value
  const text =
    'specialty' in driver && driver.specialty.track === course.value.id ? driver.specialty.hint : driver.habit
  return label(text).replace(label(driver.name) + ' ', '')
})
const pb = computed(() => p.records[recordKey(config)])
const pbText = computed(() => {
  const best = pb.value
  if (!best) return t('暂无纪录', 'No record')
  if (config.mode === 'duel') {
    if (best.value === 1) return t('胜利', 'Win') + '  /  ' + timeText(best.time)
    const left = intText(Math.max(0, track.value.length * config.laps - (best.distance ?? 0)))
    return t(`惜败  /  距终点 ${left} m`, `Loss  /  ${left} m left`)
  }
  if (config.mode === 'elimination' || config.mode === 'race') {
    const result = config.mode === 'race' ? timeText(best.time) : intText(best.distance ?? 0) + ' m'
    return t(`第 ${best.value} 名`, `P${best.value}`) + '  /  ' + result
  }
  return config.mode === 'time' ? timeText(best.value) : intText(best.value) + t(' 分', ' pts')
})
const goals = computed(() =>
  config.mode === 'time'
    ? course.value.targets.map(v => timeText(v, false))
    : course.value.scores.map(v => intText(v))
)
const medalLabels = computed(() => ['', t('铜牌', 'Bronze'), t('银牌', 'Silver'), t('金牌', 'Gold')])
const medals = computed(() => available.value.map((_, i) => bestFor(p, i, config.mode)?.medal ?? 0))
const weather = [CloudRain, Sunset, Factory, Sunrise, MountainSnow]
function setDanger(enabled: boolean) {
  if (enabled) config.danger = true
  else delete config.danger
  game.sound('change')
}
function select(key: 'laps' | 'difficulty' | 'rival', val: number) {
  config[key] = val
  game.sound('change')
}
</script>
<template>
  <main class="page screen event-screen" :class="{ 'dream-event': dream, 'danger-event': config.danger }" data-page>
    <div
      class="event-img"
      :data-course="config.course"
      aria-hidden="true"
      :style="{ backgroundImage: 'url(' + cover + ')' }"
    ></div>
    <TopBar title="赛事选择" en="Race Setup">
      <button
        class="event-car text-button"
        :title="t('前往车库', 'Open garage')"
        :aria-label="t('前往车库', 'Open garage') + ' · ' + car.make + ' ' + car.code"
        @click="game.go('garage')"
      >
        <CarFront />
        {{ car.make }} {{ car.code }}
        <ChevronRight />
      </button>
    </TopBar>
    <div class="event-center">
      <div class="event-board">
        <section class="event-summary" :class="{ 'is-duel': config.mode === 'duel' }">
          <header class="course-title">
            <div v-if="dream" class="course-num">
              <b>06</b>
              <i></i>
              {{ mode.title }}
            </div>
            <div v-else class="course-num">
              <b>{{ two(config.course + 1) }}</b>
              <span>/ {{ two(available.length) }}</span>
              <i></i>
              {{ t(course.en, 'TRACK') }}
            </div>
            <h2 aria-live="polite">{{ label(dream ? '醒来之前' : course.name) }}</h2>
            <div class="event-stats" :class="{ mountain }" :aria-live="dream ? 'polite' : undefined">
              <span>
                <component :is="weather[config.course]" />
                {{
                  config.danger
                    ? t('断电 · 暴雪', 'Blackout · Blizzard')
                    : label(dream ? course.name : course.label)
                }}
              </span>
              <span>
                <Route />
                {{ (track.length / 1000).toFixed(2) }} km
              </span>
              <span v-if="dream">
                <Flag />
                {{ t(`六车同场 · 固定 ${dreamLaps} 圈`, `6 cars · ${dreamLaps} laps (fixed)`) }}
              </span>
              <span v-else class="heat">
                <i v-for="n in 4" :key="n" :class="{ on: n <= course.level }"></i>
                {{
                  [t('入门', 'Rookie'), t('进阶', 'Advanced'), t('挑战', 'Hard'), t('极限', 'Extreme')][
                    course.level - 1
                  ]
                }}
              </span>
            </div>
          </header>
          <div class="event-mode">
            <div class="segment" role="group" :aria-label="t('比赛模式', 'Race mode')">
              <button
                v-for="m in modes"
                :key="m.id"
                :class="{ selected: config.mode === m.id, 'dream-mode': m.id === 'dream' }"
                :aria-pressed="config.mode === m.id"
                :aria-description="label(m.desc)"
                @click="game.selectEvent(m.id)"
              >
                <DrivingIcon v-if="m.id === 'drift'" name="handbrake" />
                <component v-else :is="modeIcons[m.id]" aria-hidden="true" />
                {{ label(m.name) }}
              </button>
            </div>
            <div v-if="config.mode === 'duel'" class="rival-picker">
              <p aria-live="polite">
                <span>
                  <strong>{{ label(rival.name) }}</strong>
                  <small>{{ cars[rival.model].code }}</small>
                  {{ tactic }}
                </span>
              </p>
              <div class="event-option">
                <div class="option-buttons" role="group" :aria-label="t('选择宿敌', 'Choose a rival')">
                  <button
                    v-for="(driver, i) in opponents"
                    :key="driver.name"
                    :aria-pressed="i + 1 === config.rival"
                    :aria-description="cars[driver.model].make + ' ' + cars[driver.model].code"
                    :class="{ picked: i + 1 === config.rival }"
                    @click="select('rival', i + 1)"
                  >
                    {{ label(driver.name) }}
                  </button>
                </div>
              </div>
            </div>
            <DangerSwitch v-else-if="mountain" :active="config.danger" @change="setDanger" />
            <p v-else aria-live="polite">{{ label(dream ? course.dreamHint : mode.desc) }}</p>
          </div>
          <div v-if="competitive(config.mode)" class="race-options">
            <div class="event-option">
              <span>
                <CircleGauge />
                <span>{{ t('对手难度', 'Difficulty') }}</span>
              </span>
              <div class="option-buttons" role="group" :aria-label="t('对手难度', 'Difficulty')">
                <button
                  v-for="(n, i) in difficultyNames"
                  :key="i"
                  :class="{ picked: config.difficulty === i }"
                  :aria-pressed="config.difficulty === i"
                  @click="select('difficulty', i)"
                >
                  {{ label(n) }}
                </button>
              </div>
            </div>
            <div v-if="config.mode === 'elimination'" class="event-option cut-rules">
              <span>
                <Flag />
                {{ t('淘汰时刻', 'Eliminations') }}
              </span>
              <b>{{ cutTimes.join(' · ') }} {{ t('秒', 's') }}</b>
            </div>
            <div v-else-if="dream" class="goal-options dream-stages">
              <div v-for="(angle, i) in [0, 90, 180]" :key="angle">
                <DreamSurface :angle="angle" />
                <span>
                  <strong>{{ two(i + 1) }}</strong>
                  {{ dreamStage(i + 1) }}
                  <em>{{ angle }}°</em>
                </span>
              </div>
            </div>
            <div v-else class="event-option">
              <span>
                <Flag />
                <span>{{ t('比赛圈数', 'Laps') }}</span>
              </span>
              <div class="option-buttons" role="group" :aria-label="t('比赛圈数', 'Laps')">
                <button
                  v-for="n in config.mode === 'duel' ? 2 : 3"
                  :key="n"
                  :class="{ picked: config.laps === n }"
                  :aria-pressed="config.laps === n"
                  @click="select('laps', n)"
                >
                  {{ lapsText(n) }}
                </button>
              </div>
            </div>
          </div>
          <div v-else class="race-options goal-options">
            <div v-for="(v, i) in goals" :key="i">
              <span>
                <Medal :class="'medal-' + (3 - i)" />
                {{ medalLabels[3 - i] }}
              </span>
              <b>
                {{ v }}
                <small v-if="config.mode === 'drift'">{{ t('分', 'pts') }}</small>
              </b>
            </div>
          </div>
        </section>
        <div class="course-preview">
          <div v-if="dream" class="pb-row dream-rules">
            <span>
              <Timer />
              {{ t('救援时比赛继续', 'Race continues during rescues') }}
            </span>
            <small>{{ t('仅显示本场成绩', 'Results not saved') }}</small>
          </div>
          <div v-else class="pb-row" aria-live="polite">
            <span>
              <Medal v-if="pb?.medal" :class="'medal-' + pb.medal" :aria-label="medalLabels[pb.medal]" role="img" />
              <Trophy v-else />
              {{ config.danger ? t('危险模式最佳', 'Danger Mode PB') : t('个人最佳', 'Personal Best') }}
            </span>
            <b>{{ pbText }}</b>
          </div>
          <aside class="course-map">
            <div class="course-diagram">
              <TrackMap :index="config.course" :full="!p.settings.minimalMotion" />
              <svg class="pad-markers" viewBox="-1 -1 202 202" aria-hidden="true">
                <path
                  v-for="(point, i) in pads"
                  :key="i"
                  :transform="'translate(' + point.x + ' ' + point.y + ')'"
                  :d="mountain ? 'M0 -4 4 0 0 4 -4 0Z' : 'M0 -6 6 0 0 6 -6 0Z'"
                />
              </svg>
            </div>
            <ElevationProfile v-if="mountain" :track="track" />
            <span v-if="mountain" class="pass-climb">{{ t('单圈爬升', 'Climb per lap') }} {{ track.climb }} m</span>
            <span>
              <Zap />
              {{ t('加速带', 'Boost pads') }} × {{ pads.length }}
            </span>
          </aside>
        </div>
      </div>
    </div>
    <footer class="events-bottom">
      <nav class="track-list" :aria-label="t('选择赛道', 'Choose a track')">
        <button
          v-for="(c, i) in available"
          :key="c.id"
          :class="{ chosen: config.course === i }"
          class="track-button"
          :aria-label="label(c.name)"
          :aria-description="medals[i] ? medalLabels[medals[i]] : undefined"
          :aria-pressed="config.course === i"
          @click="game.selectEvent(config.mode, i)"
        >
          <img :src="trackCover(i, config.danger)" alt="" draggable="false" />
          <i>
            <Check v-if="config.course === i" />
            {{ two(i + 1) }}
          </i>
          <Medal v-if="medals[i]" class="earned" :class="'medal-' + medals[i]" />
          <b>{{ label(c.name) }}</b>
        </button>
      </nav>
      <button
        class="action primary start-race"
        data-default
        :aria-label="t('开始比赛', 'Start Race')"
        :aria-description="raceDistance"
        @click="game.start()"
      >
        <span>
          {{ t('开始比赛', 'Start Race') }}
          <ChevronsRight />
        </span>
        <small>{{ raceDistance }}</small>
      </button>
    </footer>
  </main>
</template>
<style>
.event-screen {
  background: #060b16;
  --rail: min(100%, max(502px, 46vw), max(502px, 666 * var(--u)));
  --accent: var(--acid);
}
.event-img {
  position: absolute;
  inset: 0 0 0 12%;
  z-index: -3;
  background-position: 56% 50%;
  background-size: cover;
}
.event-screen::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -2;
  background:
    linear-gradient(90deg, #060b16 6%, #060b16f5 21%, #060b16c9 42%, transparent 67%),
    linear-gradient(0deg, #060b16 1%, #060b16ad 17%, transparent 41%, transparent 65%, #060b16c7);
}
.event-car {
  font: 900 italic max(13px, calc(17 * var(--u))) var(--display);
  text-shadow: 0 1px 8px #000;
  white-space: nowrap;
  min-height: 44px;
}
.event-car svg:first-child {
  color: var(--acid);
}
.event-center {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  justify-content: safe center;
  overflow-y: auto;
  overflow-x: hidden;
  position: relative;
  container: setup-space / size;
}
.event-summary,
.pb-row {
  width: var(--rail);
  flex: none;
  padding-inline: 5px;
  font-size: max(13px, calc(16 * var(--u)));
}
.event-summary {
  container: setup-options / inline-size;
  text-shadow: 0 2px 5px #0008;
}
.event-board {
  --row: max(54px, 60 * var(--u));
  --tap: max(44px, 45 * var(--u));
  --gap: max(5px, 7 * var(--u));
}
.course-title {
  margin-bottom: calc(26 * var(--u));
}
.course-num,
.event-stats,
.event-stats span,
.event-option > span,
.pb-row > span,
.goal-options span,
.course-map > span,
.start-race span {
  display: flex;
  align-items: center;
  gap: 0.55em;
}
.course-num {
  font: 700 italic 1em var(--display);
  color: var(--accent);
  letter-spacing: 0.1em;
}
.course-num i {
  width: 2em;
  height: 1px;
  background: currentColor;
}
.course-num span {
  margin-left: -0.3em;
  opacity: 0.78;
}
.course-title h2 {
  width: fit-content;
  font-size: max(40px, calc(60 * var(--u)));
  font-weight: 900;
  letter-spacing: 0.04em;
  transform: skewX(-9deg);
  line-height: 1.36;
  margin-block: calc(4 * var(--u));
  padding-inline: 0.07em;
}
.course-title h2:lang(en) {
  font-family: var(--condensed);
  text-transform: uppercase;
  letter-spacing: 0.02em;
}
.event-stats {
  color: #e1e8fa;
  gap: 1.5em;
  font-size: 0.95em;
  white-space: nowrap;
}
.event-stats svg,
.event-option svg,
.pb-row svg,
.goal-options span svg,
.course-map span svg {
  width: 1.2em;
  height: 1.2em;
}
:where(.event-stats, .event-option, .pb-row, .goal-options) svg {
  color: #b9c7e1;
}
.event-stats .heat {
  gap: 3px;
}
.heat i {
  background: #667998;
  height: 0.9em;
  width: 0.3em;
  transform: skewX(-14deg);
}
.heat i:last-child {
  margin-right: 0.4em;
}
.heat i.on {
  background: var(--acid);
}
.event-mode .segment {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: var(--gap);
  border: none;
  padding: 0;
  background: transparent;
}
.event-mode .segment button,
.option-buttons button {
  color: #dfe8fb;
  background: #16213aee;
  box-shadow: inset 0 0 0 1px #bacdf51e;
  min-height: var(--tap);
  font: inherit;
  font-weight: 650;
  padding: 0;
}
.event-mode .segment button {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 0.46em;
  min-height: max(62px, calc(77 * var(--u)));
  font-size: max(13px, calc(15 * var(--u)));
}
.event-mode .segment button svg {
  width: 1.5em;
  height: 1.5em;
}
.event-mode .segment .dream-mode {
  color: #72ffe4;
  background: #0d3141e6;
}
.event-mode .segment button.selected {
  background: var(--acid);
  color: var(--dark);
  font-weight: 800;
}
.event-mode p {
  min-height: max(53px, calc(61 * var(--u)));
  display: grid;
  align-content: center;
  padding-block: 0.45em;
  color: #d4e0f5;
  font-size: max(13px, 0.95em);
  line-height: 1.45;
  text-wrap: balance;
}
.event-mode .danger-switch {
  margin-block: var(--gap);
}
.danger-event {
  --accent: var(--amber);
}
.danger-event .event-stats span:first-child,
.danger-event .event-stats span:first-child svg {
  color: var(--amber);
}
.rival-picker p strong {
  margin-right: 0.45em;
  white-space: nowrap;
}
.rival-picker p strong,
.cut-rules b {
  color: var(--ice);
}
.rival-picker p small {
  font: 800 italic 0.89em var(--display);
  color: #cfe1ff;
  padding-right: 0.45em;
}
.event-option,
.pb-row {
  min-height: var(--row);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--gap);
  border-top: 1px solid var(--line);
}
.event-option > span {
  white-space: nowrap;
}
.option-buttons {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: var(--gap);
  width: 55%;
}
.option-buttons button {
  font-size: 0.95em;
  white-space: nowrap;
}
.option-buttons button.picked {
  color: var(--acid);
  background: #273125f2;
  box-shadow: inset 0 0 0 1px #d4ff20b8;
}
.rival-picker .option-buttons {
  width: 100%;
}
.is-duel .race-options {
  display: grid;
  grid-template-columns: 1.4fr 1fr;
  gap: calc(var(--gap) * 3);
}
.is-duel .race-options .option-buttons {
  flex: 1;
}
.goal-options {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  min-height: calc(var(--row) * 2);
  align-items: center;
  border-top: 1px solid var(--line);
}
.goal-options > div {
  display: grid;
  gap: 0.4em;
  justify-items: center;
  border-inline-end: 1px solid var(--line);
}
.goal-options > div:last-child {
  border: 0;
}
.goal-options b {
  font: 900 italic 1.55em var(--display);
}
.goal-options small {
  font: 650 0.55em var(--ui);
}
.dream-event {
  --accent: #64ffe3;
}
.dream-stages {
  min-height: var(--row);
}
.dream-stages > div {
  display: flex;
  align-items: center;
  justify-content: center;
}
.dream-stages svg {
  width: 2.1em;
  height: 2.1em;
}
.dream-stages strong,
.dream-stages em {
  font: 700 italic 1em var(--display);
}
.dream-stages strong,
.dream-stages svg,
.dream-rules svg {
  color: var(--accent);
}
.dream-stages em,
.dream-rules small {
  color: #cad9f7;
}
.dream-rules small {
  font-size: 0.93em;
}
.pb-row {
  min-height: max(44px, calc(53 * var(--u)));
  font-size: max(13px, 15 * var(--u));
  margin-top: 2px;
  text-shadow: 0 1px 6px #030812;
  gap: 0.5em;
}
.pb-row b,
.cut-rules b {
  font:
    500 0.96em var(--mono),
    var(--ui);
}
.pb-row b {
  color: #c8d4ed;
}
.course-preview,
.event-board {
  display: contents;
}
.course-map {
  position: absolute;
  top: 4px;
  right: 0;
  width: min(19vw, 38cqh, 224 * var(--u));
  background:
    linear-gradient(90deg, #7b96d314 1px, transparent 1px) center / 12.5% 100%,
    linear-gradient(#7b96d314 1px, transparent 1px) center / 100% 10%,
    #071123c9;
  padding: max(4px, 11 * var(--u));
  border: 1px solid #abcdef36;
}
.course-diagram {
  position: relative;
  aspect-ratio: 1;
}
.course-diagram svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.pad-markers {
  fill: var(--ice);
  stroke: #02101e;
  stroke-width: 1.8;
}
.course-map > span {
  justify-content: center;
  color: var(--ice);
  margin-top: 0.45em;
  font-size: max(12px, 14 * var(--u));
}
.course-map > span svg {
  color: currentColor;
  fill: currentColor;
}
.course-map .elevation {
  margin-top: 0.4em;
}
.events-bottom {
  flex: none;
  display: flex;
  gap: max(12px, calc(19 * var(--u)));
  height: max(86px, calc(122 * var(--u)));
}
.track-list {
  flex: 1;
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: max(6px, calc(11 * var(--u)));
}
.track-button {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  background: #111a2c;
  text-align: left;
  color: white;
}
.track-button img,
.track-button::before,
.track-button::after {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.track-button img {
  object-fit: cover;
  z-index: -2;
  opacity: 0.65;
  transition:
    opacity 0.2s,
    transform 0.24s var(--ease);
}
.track-button::before {
  content: '';
  z-index: -1;
  background: linear-gradient(0deg, #030915f7, transparent 80%);
}
.track-button::after {
  content: '';
  box-shadow: inset 0 0 0 1px var(--line);
}
.track-button.chosen::after {
  box-shadow: inset 0 0 0 max(2px, calc(3 * var(--u))) var(--acid);
}
.track-button.chosen img,
.track-button:focus-visible img {
  opacity: 1;
}
.track-button i {
  position: absolute;
  display: flex;
  align-items: center;
  gap: 0.4em;
  top: 0;
  left: 0;
  background: #060b16ed;
  font: 900 italic max(12px, calc(16 * var(--u))) var(--display);
  padding: 0.34em 1.25em 0.34em 0.72em;
  clip-path: polygon(0 0, 100% 0, calc(100% - 9px) 100%, 0 100%);
}
.track-button i svg {
  width: 1em;
  height: 1em;
  stroke-width: 3;
}
.track-button.chosen i {
  color: #080e17;
  background: var(--acid);
}
.track-button b {
  position: absolute;
  inset: auto 6% 10%;
  font-size: max(13px, calc(19 * var(--u)));
  letter-spacing: 0.04em;
  color: white;
  line-height: 1.2;
  text-wrap: balance;
  text-shadow: 0 1px 3px #000;
}
.track-button b:lang(en) {
  letter-spacing: 0;
}
.earned {
  position: absolute;
  top: 9%;
  right: 6%;
  filter: drop-shadow(0 2px 3px #0007);
}
.events-bottom .start-race {
  height: auto;
  flex-direction: column;
  width: min(23%, 262 * var(--u));
  padding-inline: 8px;
  gap: 0.3em;
  font-size: max(19px, calc(25 * var(--u)));
  font-weight: 850;
}
.start-race small {
  font:
    700 max(12px, calc(15 * var(--u))) var(--mono),
    var(--ui);
  letter-spacing: 0;
  color: #29341a;
}
.start-race::after {
  content: '';
  position: absolute;
  inset: 0;
  clip-path: var(--cut);
  background: repeating-linear-gradient(112deg, transparent 0 4px, #0a11251f 4px 5px);
  mask-image: linear-gradient(-45deg, #000, transparent 60%);
}
.keyboard .event-screen .event-center button:focus {
  outline-offset: 1px;
}
@media (hover: hover) {
  .event-screen .option-buttons button:not(.picked):hover {
    background: #2f405f;
  }
  .track-button:hover img {
    opacity: 1;
    transform: scale(1.055);
  }
}
/* Keep the same two option rows when the rival selector appears. */
@container setup-options (max-width: 505px) {
  .is-duel .event-option > span > span,
  .dream-stages em {
    display: none;
  }
  .event-summary .event-mode .segment button:lang(en),
  .dream-stages:lang(en),
  .option-buttons:lang(en) button {
    font-family: var(--condensed);
    font-weight: 700;
    font-size: 15px;
  }
  .event-stats {
    gap: 0.85em;
  }
  .event-mode p:lang(en) {
    font: 700 16px/1.18 var(--condensed);
  }
  .event-summary .option-buttons {
    width: 64%;
  }
  .event-mode .segment button {
    font-size: 13px;
  }
  .event-summary .rival-picker .option-buttons {
    width: 100%;
  }
}
@container setup-options (min-width: 386px) and (max-width: 455px) {
  .event-summary .event-mode .segment button:lang(en) {
    font-size: 14px;
  }
}
@container setup-options (max-width: 384px) {
  .event-option > span > svg,
  .dream-stages strong {
    display: none;
  }
  .is-duel .race-options .event-option > span {
    display: none;
  }
  .is-duel .race-options {
    gap: 14px;
  }
  .event-summary .option-buttons {
    width: 66%;
  }
  .event-stats:lang(en) {
    font: 700 14px var(--condensed);
  }
  .event-stats {
    gap: 0.68em;
  }
  .event-stats span {
    gap: 0.35em;
  }
  .event-stats span:not(:last-child) svg {
    display: none;
  }
  .cut-rules b {
    font-size: 12px;
  }
}
@container setup-options (max-width: 325px) {
  .event-mode p:lang(en) {
    font-size: 14px;
  }
  .rival-picker p small {
    display: none;
  }
  .event-stats:lang(en) {
    font-size: 13px;
  }
  .event-stats svg {
    display: none;
  }
  .event-stats:lang(en) .heat i {
    width: 3px;
  }
  .event-summary .event-mode .segment button {
    font-size: 12px;
  }
  .event-screen .event-mode .segment button svg {
    width: 16px;
    height: 16px;
  }
  .cut-rules b {
    font-size: 11px;
  }
}
/* Put race modes and setup within reach of opposite thumbs in short landscape. */
@media (min-aspect-ratio: 27/25) and (max-height: 620px), (min-width: 510px) and (max-height: 559px) {
  .event-img {
    inset: 0 26% 10% -4%;
    background-position: 88% 55%;
  }
  .event-img[data-course='2'],
  .event-img[data-course='3'] {
    inset-inline: 8% 14%;
  }
  .event-screen::before {
    background:
      linear-gradient(90deg, #060b16ee 2%, #060b1670 28%, transparent 44%, #060b16ba 59%, #060b16 78%),
      linear-gradient(0deg, #060b16 3%, transparent 35%, #060b1660 69%, #060b16cd);
  }
  .event-center {
    padding-inline: 4px;
  }
  .event-board {
    --left: min(41cqw, max(256px, 33cqw), 380px);
    --right: min(56cqw, max(325px, 43cqw), 506px);
    --row: clamp(54px, 24.2cqh, 79px);
    --gap: clamp(5px, 2.7cqh, 9px);
    --tap: max(48px, calc(var(--row) - var(--gap)));
    --font: clamp(14px, 2.2cqw, 17px);
    display: grid;
    grid-template-columns: var(--left) var(--right);
    grid-template-rows: minmax(44px, 1fr) repeat(3, var(--row));
    justify-content: space-between;
    height: min(100%, 340px);
    min-height: calc(44px + 3 * var(--row));
    position: relative;
    font-size: var(--font);
  }
  .event-summary,
  .event-mode,
  .rival-picker {
    display: contents;
    font-size: inherit;
  }
  .event-summary {
    text-shadow:
      0 1px 4px #000,
      0 1px 9px #020817;
  }
  .event-mode p,
  .pb-row {
    text-shadow:
      0 1px 5px #000,
      0 1px 8px #020817;
  }
  .event-option > span {
    color: #f3f7ff;
  }
  .course-title {
    grid-area: 1/1;
    align-self: center;
    margin: 0;
  }
  .course-title h2 {
    font-size: clamp(22px, min(11.5cqh, 3.9cqw), 40px);
    line-height: 1.15;
    margin: 0 0 0.1em;
  }
  .course-num {
    display: none;
  }
  .event-stats {
    width: max-content;
    font-size: clamp(12px, 1.78cqw, 15px);
    gap: 0.7em;
  }
  .dream-event .event-stats span:nth-child(2),
  .event-stats .heat i,
  .dream-stages strong {
    display: none;
  }
  .event-stats .heat {
    color: var(--acid);
  }
  .event-stats span:not(:first-child) svg {
    display: none;
  }
  .event-stats span {
    gap: 0.4em;
  }
  .event-stats:lang(en) {
    font: 700 0.95em var(--condensed);
  }
  .event-mode .segment {
    grid-area: 2 / 1 / 5;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-rows: repeat(3, var(--tap));
    align-content: center;
  }
  .event-mode .segment button {
    flex-direction: row;
    min-height: 0;
    font-size: inherit;
    letter-spacing: 0;
    line-height: 1.2;
  }
  .event-mode .segment button:lang(en),
  .option-buttons button:lang(en) {
    font: 700 1.13em var(--condensed);
  }
  .event-mode .segment button svg {
    width: 1.35em;
    height: 1.35em;
  }
  .event-mode p {
    grid-area: 1 / 2;
    line-height: 1.35;
    min-height: 0;
    padding: 0;
    font-size: clamp(14px, 2cqw, 16px);
    color: #f3f7ff;
  }
  .event-mode .danger-switch {
    grid-area: 1/2;
    align-self: center;
    margin: 0;
    min-height: 44px;
    gap: 6px;
    padding: 3px 7px;
  }
  .event-mode p:lang(en),
  .dream-rules:lang(en) {
    font: 700 clamp(15px, 2.1cqw, 17px) / 1.18 var(--condensed);
  }
  .rival-picker .event-option {
    grid-area: 2 / 2;
  }
  .race-options {
    grid-area: 2 / 2 / 4;
  }
  .is-duel .race-options {
    grid-area: 3 / 2;
    grid-template-columns: 3fr 2fr;
  }
  .is-duel .race-options .event-option > span {
    display: none;
  }
  .event-option {
    border: 0;
  }
  .option-buttons {
    width: 67%;
  }
  .option-buttons button {
    font-size: inherit;
    letter-spacing: 0;
  }
  .goal-options b {
    font-size: 1.35em;
  }
  .dream-stages em {
    display: none;
  }
  .dream-stages svg {
    width: 1.85em;
    height: 1.85em;
  }
  .dream-stages:lang(en) {
    font: 700 1em var(--condensed);
  }
  .pb-row {
    grid-area: 4 / 2;
    width: auto;
    min-height: 0;
    margin-top: calc(0.5 * var(--gap));
    font-size: clamp(13px, 2cqw, 16px);
    padding: 0;
  }
  .pb-row b {
    color: #fff;
  }
  .course-map {
    top: 3px;
    right: calc(100% - var(--left));
    width: min(9cqw, 22cqh);
    padding: 2px;
  }
  .course-map > span,
  .course-map .elevation {
    display: none;
  }
  .events-bottom {
    height: clamp(54px, 16.5vh, 86px);
    gap: 10px;
  }
  .events-bottom .start-race {
    width: max(21%, 118px);
    font-size: clamp(16px, 2.3vw, 20px);
    gap: 2px;
    letter-spacing: 0.015em;
  }
  .track-button i {
    font-size: 12px;
    padding: 0.22em 1em 0.22em 0.5em;
  }
  .track-button b {
    font-size: clamp(14px, 1.8vw, 17px);
    letter-spacing: 0;
  }
  .track-button:lang(en) b {
    font: 700 clamp(15px, 1.9vw, 18px) var(--condensed);
  }
  .start-race small {
    font-size: clamp(11px, 1.6vw, 14px);
  }
  .start-race span {
    gap: 0.27em;
  }
  @container setup-space (max-height: 208px) {
    .event-board {
      --row: clamp(48px, 25.2cqh, 53px);
      --gap: 4px;
      --tap: calc(var(--row) - var(--gap));
    }
    .course-title h2 {
      font-size: 21px;
      line-height: 1.1;
    }
    .event-stats {
      line-height: 1.1;
    }
    .event-mode p {
      font-size: 13px;
      line-height: 1.18;
    }
    .event-mode p:lang(en) {
      font-size: 14px;
      line-height: 1.1;
    }
    .rival-picker p small {
      display: none;
    }
  }
  @container setup-space (max-width: 525px) {
    .event-board {
      --gap: 4px;
    }
    .event-mode .segment button svg {
      display: none;
    }
    .event-stats:not(.mountain) span:nth-child(2),
    .event-stats.mountain .heat {
      display: none;
    }
    .dream-stages svg {
      width: 1.55em;
      height: 1.55em;
    }
  }
  @container setup-space (min-width: 690px) {
    .course-map {
      right: auto;
      left: calc((100% + var(--left) - var(--right)) / 2);
      transform: translateX(-50%);
      width: min(14cqw, 43cqh, 140px);
      padding: 5px;
    }
    .course-map .elevation {
      display: block;
      margin-top: 1px;
    }
    .course-map .elevation span {
      display: none;
    }
  }
  @container setup-space (max-width: 689px) {
    .event-stats span svg {
      display: none;
    }
    .course-title h2:lang(en) {
      font-size: min(4cqw, 11.5cqh);
    }
    .event-stats:lang(en) {
      font-size: 13px;
    }
    .event-mode .segment button svg {
      width: 1.2em;
      height: 1.2em;
    }

    .cut-rules b {
      font-size: 13px;
    }
  }
  @container setup-space (max-width: 574px) {
    .event-mode .segment button {
      gap: 0.22em;
    }
    .event-mode .segment button svg {
      width: 1.13em;
      height: 1.13em;
      flex: none;
    }
    .event-mode .segment button:lang(en) {
      font-size: 15px;
    }
    .event-option > span > svg {
      display: none;
    }
    .goal-options b {
      font-size: 1.19em;
    }
    .dream-rules:lang(en) {
      font-size: 14px;
    }
    .option-buttons button:lang(en) {
      font-size: 15px;
    }
    .cut-rules b {
      font-size: 12px;
    }
    .event-screen .course-map {
      display: none;
    }
  }
}
@media (min-aspect-ratio: 27/25) and (max-height: 311px) {
  .event-screen {
    --edge: max(5px, env(safe-area-inset-top));
  }
}
@media (min-aspect-ratio: 27/25) and (max-height: 337px) {
  .screen.event-screen {
    gap: 4px;
  }
  .events-bottom {
    height: 50px;
  }
}
@media (min-aspect-ratio: 27/25) and (max-width: 655px), (510px <= width <= 655px) and (max-height: 559px) {
  .track-button:lang(en) b {
    font-size: 13px;
    inset-inline: 3%;
  }
  .start-race small:lang(en) {
    font: 700 14px var(--condensed);
  }
}
@media (aspect-ratio < 27/25) and ((min-height: 560px) or (width < 510px)) {
  .event-screen {
    --rail: min(100%, 640px);
  }
  .event-img {
    inset: 0 0 54%;
    background-position: 64% 53%;
  }
  .event-screen::before {
    background: linear-gradient(#030916dc, transparent 16%, #050a1698 30%, #060b16 46%);
  }
  .event-center {
    justify-content: safe flex-end;
    align-items: center;
  }
  .event-summary {
    font-size: clamp(14px, 1.7vh, 18px);
    --row: max(54px, 6.2vh);
    --tap: max(48px, 5.2vh);
    --gap: 5px;
  }
  .course-title {
    margin-bottom: 2.3vh;
  }
  .course-title h2 {
    font-size: clamp(30px, 5.2vh, 58px);
  }
  .course-title h2:lang(en) {
    font-size: clamp(28px, min(10vw, 6.4vh), 58px);
  }
  .event-mode .segment {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .event-mode .segment button {
    flex-direction: row;
    min-height: var(--tap);
    gap: 0.3em;
    font-size: inherit;
  }
  .event-mode .option-buttons button,
  .race-options .option-buttons button {
    font-size: inherit;
  }
  .event-stats,
  .event-mode p {
    font-size: inherit;
  }
  .pb-row {
    font-size: clamp(14px, 1.6vh, 18px);
  }
  .event-mode .segment button svg {
    width: 1.29em;
    height: 1.29em;
  }
  .course-map {
    width: min(24vw, 15cqh);
    padding: 4px;
  }
  .course-map > span,
  .course-map .elevation {
    display: none;
  }
  @media (min-height: 780px) {
    .course-map .elevation {
      display: block;
      margin-top: 1px;
    }
    .course-map .elevation span {
      display: none;
    }
  }
  .events-bottom {
    flex-direction: column;
    gap: max(9px, 1.5vh);
    align-self: center;
    width: var(--rail);
    height: auto;
  }
  .track-list {
    flex: none;
    height: clamp(64px, 10vh, 123px);
  }
  .track-button i {
    font-size: 12px;
    padding: 0.24em 1em 0.24em 0.56em;
  }
  .track-button b {
    font-size: clamp(13px, 3.4vw, 18px);
    text-align: center;
    letter-spacing: 0;
  }
  .track-button:lang(en) b {
    font: 700 clamp(13px, 3.5vw, 20px) var(--condensed);
  }
  .events-bottom .start-race {
    width: 100%;
    min-height: clamp(50px, 6.6vh, 80px);
    flex-direction: row;
    gap: 1em;
  }
  .start-race span {
    gap: 0.4em;
  }
  .earned {
    width: 16px;
    height: 16px;
  }
}
@media (max-width: 480px) {
  .track-button:has(.earned) i svg {
    display: none;
  }
  .event-car {
    gap: 0.3em;
    font-size: 12px;
  }
  .event-car svg:first-child {
    display: none;
  }
  .event-car svg:last-child {
    width: 14px;
  }
  .pb-row:lang(en) {
    font: 700 14px var(--condensed);
  }
  .pb-row:lang(en) b {
    font-size: 12px;
  }
  .event-screen .topbar {
    gap: 8px;
  }
  .event-screen .topbar h1:lang(en) {
    font-size: 18px;
  }
}
@media (max-width: 365px) {
  .track-button:lang(zh) b {
    inset-inline: 2px;
    font-size: max(12px, 3.5vw);
  }
  .event-summary,
  .pb-row {
    padding-inline: 0;
  }
  .is-duel .race-options {
    grid-template-columns: 1.5fr 1fr;
    gap: 8px;
  }
  .track-list {
    gap: 4px;
  }
  .event-summary,
  .event-stats {
    font-size: 13px;
  }
  .events-bottom .start-race {
    font-size: 17px;
    flex-direction: column;
    gap: 1px;
  }
  .event-screen .event-mode .segment button:lang(en) svg {
    display: none;
  }
  .track-button i {
    padding: 0.22em 0.82em 0.22em 0.3em;
    gap: 0.15em;
  }
  .pb-row {
    font-size: 12px;
  }
  .pb-row:lang(en) {
    font-size: 13px;
  }
  .pb-row:lang(en) b {
    font-size: 11px;
  }
  .cut-rules > span {
    font-size: 12px;
  }
  .event-screen .event-center .course-title h2:lang(en) {
    font-size: 30px;
  }
}
@media (aspect-ratio < 27/25) and ((min-height: 560px) or (width < 510px)) and (max-height: 710px) {
  .event-screen {
    gap: 8px;
  }
  .event-screen::before {
    background: linear-gradient(#020617b8, #060b1650 11%, #060b16a6 24%, #060b16 46%);
  }
  .event-summary {
    --row: clamp(50px, 8.4vh, 54px);
    --tap: clamp(45px, 7.6vh, 48px);
    --gap: 4px;
  }
  .course-title {
    margin-bottom: 10px;
  }
  .course-title h2 {
    line-height: 1.2;
  }
  .event-mode p {
    min-height: 48px;
    line-height: 1.3;
    font-size: 13px;
  }
  .event-mode p:lang(en) {
    font-size: 14px;
  }
  .course-num {
    display: none;
  }
  .pb-row {
    min-height: 34px;
  }
  .event-center .course-map {
    top: 0;
    width: min(17vw, 12cqh);
  }
}
@media (min-aspect-ratio: 27/25) and (max-width: 525px) {
  .event-screen .course-map,
  .start-race small,
  .start-race svg {
    display: none;
  }
  .track-button i {
    display: none;
  }
  .track-button b {
    font-size: 12px;
    inset-inline: 2%;
    text-align: center;
  }
  .track-button:lang(en) b {
    font-size: 13px;
  }
}
</style>
