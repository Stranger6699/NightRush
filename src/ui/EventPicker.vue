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
  Timer,
} from '@lucide/vue'
import { useSession } from '../session'
import { dreamStage, label, lapsText, t } from '../i18n'
import { cars, competitive, courses, difficultyNames, dreamLaps, modes, opponents } from '../game/catalog'
import { intText, timeText, two } from '../game/math'
import { bestFor, recordKey } from '../game/profile'
import { cutTimes } from '../game/race'
import { trackFor } from '../game/track'
import TopBar from './TopBar.vue'
import TrackMap from './TrackMap.vue'
import Flag from './Flag.vue'
import DreamSurface from './DreamSurface.vue'
const game = useSession()
const { profile: p } = game
const config = p.event
const car = computed(() => cars[p.car])
const course = computed(() => courses[config.course])
const mode = computed(() => modes.find(m => m.id === config.mode)!)
const dream = computed(() => config.mode === 'dream')
const cover = computed(() =>
  dream.value ? `./covers/dream-${config.course}-${p.car}.webp` : coverFor(config.course)
)
const rival = computed(() => opponents[(config.rival ?? 3) - 1])
const tactic = computed(() => {
  const driver = rival.value
  return 'specialty' in driver && driver.specialty.track === course.value.id ? driver.specialty.hint : driver.habit
})
const pb = computed(() => p.records[recordKey(config)])
const pbText = computed(() => {
  const best = pb.value
  if (!best) return t('暂无纪录', 'No record')
  if (config.mode === 'duel') {
    if (best.value === 1) return t('胜利', 'Win') + '  /  ' + timeText(best.time)
    const left = intText(Math.max(0, trackFor(config.course).length * config.laps - (best.distance ?? 0)))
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
const badges = ['', '#cb896a', '#d1e9ff', '#ffdf58']
const weather = [CloudRain, Sunset, Factory, Sunrise]
function coverFor(index: number) {
  if (dream.value && index === 0) return './covers/dream.webp'
  return './covers/' + (dream.value ? 'dream-' : 'track-') + index + '.webp'
}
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
  <main class="page screen event-screen" :class="{ 'dream-event': dream }" data-page>
    <div class="event-img" :key="cover" :style="{ backgroundImage: 'url(' + cover + ')' }"></div>
    <TopBar title="赛事选择" en="Race Setup">
      <button
        class="event-car text-button"
        :aria-label="t('前往车库', 'Open garage') + ' · ' + car.make + ' ' + car.code"
        @click="game.go('garage')"
      >
        <CarFront />
        {{ car.make }} {{ car.code }}
        <ChevronRight />
      </button>
    </TopBar>
    <div class="event-center">
      <section class="event-summary" :class="{ 'is-duel': config.mode === 'duel' }">
        <div v-if="dream" class="course-num">
          <b>06</b>
          <i></i>
          {{ mode.title }}
        </div>
        <div v-else class="course-num">
          <b>{{ two(config.course + 1) }}</b>
          <span>/ 04</span>
          <i></i>
          {{ t(course.en, 'TRACK') }}
        </div>
        <h2>{{ label(dream ? '醒来之前' : course.name) }}</h2>
        <div class="event-stats" :aria-live="dream ? 'polite' : undefined">
          <span>
            <component :is="weather[config.course]" />
            {{ label(dream ? course.name : course.label) }}
          </span>
          <span>
            <Route />
            {{ ((trackFor(config.course).length * (dream ? dreamLaps : 1)) / 1000).toFixed(2) }} km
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
        <div class="event-mode">
          <div class="segment" role="group" :aria-label="t('比赛模式', 'Race mode')">
            <button
              v-for="m in modes"
              :key="m.id"
              :class="{ selected: config.mode === m.id, 'dream-mode': m.id === 'dream' }"
              :aria-pressed="config.mode === m.id"
              :aria-description="m.id === 'dream' ? label(m.desc) : undefined"
              @click="game.mode(m.id)"
            >
              {{ label(m.name) }}
            </button>
          </div>
          <div v-if="config.mode === 'duel'" class="rival-picker">
            <div class="option-buttons" role="group" :aria-label="t('选择宿敌', 'Choose a rival')">
              <button
                v-for="(driver, i) in opponents"
                :key="driver.name"
                :aria-pressed="i + 1 === config.rival"
                :class="{ picked: i + 1 === config.rival }"
                @click="select('rival', i + 1)"
              >
                {{ label(driver.name) }}
              </button>
            </div>
            <p>
              <strong>{{ label(rival.name) }}</strong>
              · {{ cars[rival.model].code }}　{{ label(tactic) }}
            </p>
          </div>
          <p v-else>{{ label(dream ? course.dreamHint : mode.desc) }}</p>
        </div>
        <div v-if="competitive(config.mode)" class="race-options">
          <div class="event-option">
            <span>
              <CircleGauge />
              {{ t('对手难度', 'Difficulty') }}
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
              {{ t('比赛圈数', 'Laps') }}
            </span>
            <div class="option-buttons">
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
              <Medal :style="{ color: badges[3 - i] }" />
              {{ [t('金牌', 'Gold'), t('银牌', 'Silver'), t('铜牌', 'Bronze')][i] }}
            </span>
            <b>{{ v }}</b>
          </div>
        </div>
        <div v-if="dream" class="pb-row dream-rules">
          <span>
            <Timer />
            {{ t('救援时比赛继续', 'Race continues during rescues') }}
          </span>
          <small>{{ t('仅显示本场成绩', 'Results not saved') }}</small>
        </div>
        <div v-else class="pb-row">
          <span>
            <Trophy />
            {{ t('个人最佳', 'Personal Best') }}
          </span>
          <b>{{ pbText }}</b>
        </div>
      </section>
      <div class="course-map"><TrackMap :index="config.course" :full="!p.settings.minimalMotion" /></div>
    </div>
    <footer class="events-bottom">
      <nav class="track-list" :aria-label="t('选择赛道', 'Choose a track')">
        <button
          v-for="(c, i) in courses"
          :key="c.id"
          :class="{ chosen: config.course === i }"
          class="track-button"
          :aria-label="label(c.name)"
          :aria-pressed="config.course === i"
          @click="choose(i)"
        >
          <img :src="coverFor(i)" alt="" draggable="false" />
          <i>{{ two(i + 1) }}</i>
          <Medal
            v-if="!dream && bestFor(p, i, config.mode)?.medal"
            class="earned"
            :style="{ color: badges[bestFor(p, i, config.mode)!.medal] }"
          />
          <b>{{ label(c.name) }}</b>
        </button>
      </nav>
      <button class="action primary start-race" data-default @click="game.start()">
        <span>{{ t('开始比赛', 'Start Race') }}</span>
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
  container-type: inline-size;
}
.event-mode .segment button {
  padding: 0 0.5em;
}
.event-mode .segment .dream-mode:not(.selected, :hover) {
  color: var(--ice);
  background: #28679438;
}
.event-screen.dream-event .course-num,
.event-summary .dream-stages svg,
.dream-stages strong,
.event-summary .dream-rules svg {
  color: #55ffdb;
}
.event-screen.dream-event .event-img {
  height: min(88vh, 52vw);
  top: 43%;
  transform: translateY(-50%);
  background-position: left center;
  mask-image: linear-gradient(transparent, black 13% 84%, transparent);
}
.event-screen.dream-event:before {
  background:
    linear-gradient(90deg, #070b15 20%, #071125ee 31%, #071336a6 42%, transparent 58%),
    linear-gradient(0deg, #04071a 0%, #070a1cba 15%, transparent 36%, transparent 77%, #070a1cbb);
}
.dream-event .option-buttons button.picked {
  background: #253120eb;
}
.dream-event .dream-stages {
  height: max(38px, 58 * var(--u));
}
.event-summary .dream-stages svg {
  width: max(24px, 34 * var(--u));
  height: max(24px, 34 * var(--u));
}
.dream-event .dream-stages > div {
  display: flex;
  align-items: center;
  justify-content: center;
  line-height: 1.35;
  gap: 0.25em;
}
.dream-stages strong,
.dream-stages em {
  font: 700 italic 1em var(--display);
}
.dream-stages em,
.dream-rules small {
  color: #bdc9ea;
}
.dream-rules small {
  font-size: 0.94em;
}
.dream-event .event-mode p {
  text-wrap: balance;
}
.dream-event :is(.event-stats, .event-mode p, .dream-stages, .dream-rules) {
  text-shadow: 0 1px 5px #03071e;
}
.dream-event .event-center {
  container: dream-setup / size;
}
.dream-event .event-summary {
  container: dream-summary / inline-size;
}
@container dream-summary (max-width: 335px) {
  .dream-event .event-stats {
    font-size: 11px;
    gap: 0.75em;
  }
  .dream-event .event-stats span:not(:last-child) svg {
    display: none;
  }
}
@media (max-aspect-ratio: 27/25) {
  .event-screen.dream-event .event-img {
    top: 0;
    height: min(33vh, 70vw);
    transform: none;
    background-position: 58% top;
  }
  .event-screen.dream-event .course-map {
    top: 0;
    right: 4px;
    width: min(17vw, 8.2vh);
    height: min(17vw, 8.2vh);
  }
  .event-screen.dream-event:before {
    background: linear-gradient(#070b15d1, transparent 13%, #070b1544 25%, #070b15f5 37%, #070b15 52%);
  }
}
@media (min-aspect-ratio: 17/25) and (max-aspect-ratio: 27/25) {
  .event-screen.dream-event .event-img {
    left: auto;
    width: 67.5vh;
    height: 38vh;
    mask-image: linear-gradient(90deg, transparent, black 20%), linear-gradient(black 82%, transparent);
    mask-composite: intersect;
  }
  .event-screen.dream-event:before {
    background: linear-gradient(#070b15cf, transparent 14%, transparent 30%, #070b15 40%);
  }
}
@container dream-summary (max-width: 468px) {
  .dream-stages span {
    gap: 0.3em;
  }
  .dream-stages em {
    display: none;
  }
  .dream-stages:lang(en) {
    font-family: var(--condensed);
    font-weight: 700;
  }
}
@container dream-summary (max-width: 345px) {
  .dream-stages strong {
    display: none;
  }
}
@media (max-width: 460px) {
  .dream-rules {
    font-size: 12px;
  }
  .dream-rules:lang(en) {
    font-family: var(--condensed);
    font-weight: 700;
  }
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
.event-screen:lang(en) h2 {
  font-family: var(--condensed);
  letter-spacing: 0.015em;
  text-transform: uppercase;
}
.event-screen:lang(en) .track-button b,
.event-screen:lang(en) .event-mode p {
  letter-spacing: 0;
}
.event-screen:lang(en) .event-mode .segment button {
  padding-inline: 0.25em;
}
@media (max-height: 520px) and (min-aspect-ratio: 27/25) {
  .event-screen:lang(en) .event-summary.is-duel {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: 1em;
  }
  .event-screen:lang(en) .event-summary.is-duel .event-stats {
    position: static;
    margin-top: 0;
  }
  .event-screen:lang(en) .is-duel :is(.event-mode, .race-options, .pb-row) {
    width: 100%;
  }
}
@media (max-width: 620px), (max-height: 565px) {
  .event-screen:lang(en) .event-mode .segment button,
  .event-screen:lang(en) .track-button b {
    font-family: var(--condensed);
    font-weight: 700;
    font-size: 14px;
  }
  .event-screen:lang(en) .event-stats {
    gap: 0.75em;
  }
  .event-screen:lang(en) .start-race {
    letter-spacing: 0;
  }
}
@media (max-height: 380px) and (min-aspect-ratio: 27/25) {
  .event-screen:lang(en) .is-duel .race-options {
    display: flex;
    justify-content: space-between;
    gap: 8px;
  }
  .event-screen:lang(en) .is-duel .event-option {
    gap: 5px;
    font-size: 11px;
  }
  .event-screen:lang(en) .is-duel .event-option svg {
    display: none;
  }
  .event-screen:lang(en) .is-duel .event-option button {
    min-width: 0;
    padding-inline: 5px;
  }
  .event-screen:lang(en) .is-duel .event-mode {
    margin: 3px 0 0;
  }
  .event-screen:lang(en) .is-duel .rival-picker p {
    margin: 4px 0;
    text-shadow: 0 1px 3px black;
  }
  .event-screen:lang(en) .is-duel .pb-row {
    height: 24px;
  }
}
@media (max-width: 480px) {
  .event-screen:lang(en) .event-car {
    white-space: nowrap;
    gap: 0.35em;
  }
  .event-screen:lang(en) .event-car svg:first-child {
    display: none;
  }
  .event-screen:lang(en) .event-stats {
    font-size: 11px;
    gap: 0.65em;
  }
}
</style>
