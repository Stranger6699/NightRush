<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  BookOpen,
  CarFront,
  ChevronRight,
  ChevronsRight,
  ListOrdered,
  LockKeyhole,
  Medal,
  RotateCcw,
  Route,
  Trophy,
} from '@lucide/vue'
import { useSession } from '../session'
import { isEnglish, label, lapsText, playerName, t } from '../i18n'
import { cars, standardCourses as courses, difficultyNames, opponents, trackCover } from '../game/catalog'
import { newSeason, points, standings } from '../game/championship'
import { two } from '../game/math'
import { trackFor } from '../game/track'
import TopBar from './TopBar.vue'
import TrackMap from './TrackMap.vue'
import Flag from './Flag.vue'

const game = useSession()
const { profile: p, cupDifficulty } = game
const season = computed(() => p.cup ?? newSeason(cupDifficulty.value, p.car))
const car = computed(() => cars[season.value.model])
const round = computed(() => season.value.rounds.length)
const done = computed(() => round.value === courses.length)
const rows = computed(() => standings(season.value))
const rank = computed(() => rows.value.findIndex(d => d.id === 0) + 1)
const driver = computed(() => rows.value[rank.value - 1])
const course = computed(() => Math.min(round.value, courses.length - 1))
const difficulty = computed(() => season.value.difficulty)
const btnTitle = computed(() =>
  done.value ? t('新赛季', 'New Season') : p.cup ? t('继续赛季', 'Continue') : t('首站发车', 'Start Season')
)
const showRules = ref(false)
const boardTitle = computed(() =>
  showRules.value
    ? t('赛季规则', 'Season Rules')
    : done.value
      ? t('最终积分榜', 'Final Standings')
      : t('赛季积分榜', 'Standings')
)
const status = computed(() => {
  if (done.value) return t('新赛季可重选车辆与难度。', 'Pick a new car and difficulty for the next season.')
  if (!p.cup) return t('首站发车后锁定车辆与难度。', 'Car and difficulty lock at the start.')
  if (!round.value) return t('本赛季的车辆与难度已锁定。', 'Car and difficulty locked for this season.')
  const lead = rank.value === 1
  const gap = lead ? driver.value.total - rows.value[1].total : rows.value[0].total - driver.value.total
  if (!gap) return t('榜首同分，按分站名次决胜。', 'Tied on points for the lead.')
  return lead
    ? t(`领先第二名 ${gap} 分`, `${gap} ${gap === 1 ? 'pt' : 'pts'} ahead of P2`)
    : t(`距榜首 ${gap} 分`, `${gap} ${gap === 1 ? 'pt' : 'pts'} behind the leader`)
})
function toggleRules() {
  showRules.value = !showRules.value
  game.sound('change')
}
function choose(i: number) {
  cupDifficulty.value = i
  game.sound('change')
}
function enter() {
  if (done.value) {
    showRules.value = false
    game.resetCup()
  } else game.startCup(cupDifficulty.value)
}
</script>
<template>
  <main class="page screen shade cup" data-page>
    <TopBar title="巡回锦标赛" en="Grand Prix">
      <button v-if="p.cup && !done" class="text-button cup-reset" @click="game.go('resetCup')">
        <RotateCcw />
        {{ t('重置赛季', 'Reset Season') }}
      </button>
      <span v-else class="titles-won">
        <Trophy />
        {{ t('冠军', 'Titles') }}
        <strong>× {{ p.championships.reduce((a, b) => a + b, 0) }}</strong>
      </span>
    </TopBar>
    <div class="cup-sections">
      <section class="cup-start">
        <div class="cup-card" :style="{ backgroundImage: 'url(' + trackCover(course) + ')' }">
          <b>
            {{
              done
                ? t('赛季结束', 'Season Complete')
                : t(`第 ${two(round + 1)} 站`, `Round ${two(round + 1)}`) + ' / ' + two(courses.length)
            }}
          </b>
          <div v-if="done">
            <h2>{{ rank === 1 ? t('巡回赛冠军', 'Champion') : t(`总排名 第 ${rank} 名`, `Overall P${rank}`) }}</h2>
            <p>
              <Medal />
              {{
                t(
                  `${driver.total} 分 · ${driver.places[0]} 站夺冠`,
                  `${driver.total} pts · ${driver.places[0]} ${driver.places[0] === 1 ? 'win' : 'wins'}`
                )
              }}
            </p>
          </div>
          <div v-else>
            <p v-if="!isEnglish" class="cup-code">{{ courses[course].en }}</p>
            <h2>{{ label(courses[course].name) }}</h2>
            <p>
              <Flag />
              {{ lapsText(1) }}
              <Route />
              {{ (trackFor(course).length / 1000).toFixed(2) }} km
            </p>
          </div>
          <Trophy v-if="done && rank === 1" class="grand-cup" />
          <TrackMap v-else-if="!done" :index="course" :full="!p.settings.minimalMotion" />
        </div>
        <ol class="cup-journey" :aria-label="t('分站行程', 'Season schedule')">
          <li
            v-for="(track, i) in courses"
            :key="track.id"
            :class="{ current: i === round, completed: round > i }"
            :aria-current="i === round ? 'step' : undefined"
            :aria-label="label(track.name) + (i < round ? ' · P' + (driver.positions[i] + 1) : '')"
          >
            <div>
              <b>{{ two(i + 1) }}</b>
              <i></i>
              <strong v-if="round > i">P{{ driver.positions[i] + 1 }}</strong>
              <Flag v-else-if="i === round" />
            </div>
            <span>{{ label(track.name) }}</span>
          </li>
        </ol>
        <div class="cup-choices">
          <div v-if="!p.cup" class="segment" role="group" :aria-label="t('对手难度', 'Difficulty')">
            <button
              v-for="(name, i) in difficultyNames"
              :key="i"
              :class="{ selected: i === difficulty }"
              :aria-pressed="i === difficulty"
              @click="choose(i)"
            >
              {{ label(name) }}
            </button>
          </div>
          <div v-else class="cup-mode">
            <LockKeyhole />
            {{ label(difficultyNames[difficulty]) }}{{ t('难度', ' difficulty') }}
          </div>
          <button
            class="text-button cup-machine"
            @click="game.go('garage')"
            :disabled="!!p.cup"
            :title="p.cup ? t('赛季用车已锁定', 'Car locked for this season') : t('前往车库', 'Open garage')"
          >
            <LockKeyhole v-if="p.cup" />
            <CarFront v-else />
            {{ car.make }} {{ car.code }}
            <ChevronRight v-if="!p.cup" />
          </button>
        </div>
        <p class="cup-note">
          {{ t('每站一圈，冲线后自动保存积分。', 'One lap per round. Points save at the finish.') }}
        </p>
      </section>
      <section class="cup-board" id="cup-board">
        <div class="cup-heading">
          <h2 id="cup-board-title" class="eyebrow" aria-live="polite">{{ boardTitle }}</h2>
          <span>
            {{ label(difficultyNames[difficulty]) }}{{ t('最佳', ' best') }}
            <b>{{ p.bestPoints[difficulty] ? p.bestPoints[difficulty] + t(' 分', ' pts') : '—' }}</b>
          </span>
        </div>
        <div v-if="showRules" class="cup-rules">
          <p>{{ t('四站各跑一圈，车辆与难度固定。', 'One lap per track. Car and difficulty lock.') }}</p>
          <p>{{ t('以你冲线时的排名计分，每站自动保存。', 'Points save in race order when you finish.') }}</p>
          <ol :aria-label="t('分站积分', 'Points per round')">
            <li v-for="(score, i) in points" :key="i">
              P{{ i + 1 }}
              <b>{{ score }}</b>
            </li>
          </ol>
          <p>
            {{
              t(
                '同分先比冠军次数，再比亚军次数，依此类推。仍相同则看最近一站排名。',
                'Ties go to most wins, then second places and so on, then the latest result.'
              )
            }}
          </p>
          <p class="cup-reward">
            <Trophy />
            {{ t('赢得赛季冠军，获得奖杯与额外经验。', 'Win the title for a trophy and XP.') }}
          </p>
        </div>
        <template v-else>
          <table class="cup-table" aria-labelledby="cup-board-title">
            <colgroup>
              <col class="cup-pos" />
              <col />
              <col v-for="track in courses" :key="track.id" class="cup-score" />
              <col class="cup-total" />
            </colgroup>
            <thead>
              <tr class="league league-legend">
                <th scope="col">#</th>
                <th scope="col">{{ t('车手', 'Driver') }}</th>
                <th
                  v-for="(track, i) in courses"
                  :key="track.id"
                  scope="col"
                  :title="label(track.name)"
                  :class="{ next: i === round }"
                >
                  R{{ i + 1 }}
                </th>
                <th scope="col">{{ t('总分', 'Total') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, i) in rows" :key="row.id" class="league league-row" :class="{ self: row.id === 0 }">
                <td>{{ round ? two(i + 1) : '—' }}</td>
                <th scope="row">
                  <b>{{ row.id === 0 ? playerName(p.name) : label(opponents[row.id - 1].name) }}</b>
                  <small>{{ cars[row.model].make }} {{ cars[row.model].code }}</small>
                </th>
                <td
                  v-for="(track, j) in courses"
                  :key="track.id"
                  :class="{ victory: row.scores[j] === points[0], next: j === round, upcoming: j >= round }"
                >
                  {{ row.scores[j] ?? '·' }}
                </td>
                <td>{{ row.total }}</td>
              </tr>
            </tbody>
          </table>
          <p class="cup-note">
            {{ t('分站积分', 'Points per round') }}
            <b>{{ points.join(' / ') }}</b>
          </p>
        </template>
      </section>
    </div>
    <footer class="cup-footer">
      <span>
        <b v-if="round && !done">{{ t(`总排名 第 ${rank} 名`, `Overall P${rank}`) }}</b>
        {{ status }}
      </span>
      <button
        class="action rules-toggle"
        aria-controls="cup-board"
        :aria-expanded="showRules"
        :data-cancel="showRules || undefined"
        @click="toggleRules"
      >
        <ListOrdered v-if="showRules" />
        <BookOpen v-else />
        {{ showRules ? t('积分榜', 'Standings') : t('赛季规则', 'Rules') }}
      </button>
      <button data-default class="action primary" @click="enter">
        {{ btnTitle }}
        <ChevronsRight />
      </button>
    </footer>
  </main>
</template>
<style>
.cup {
  --body-size: max(14px, 16 * var(--u));
  --small-size: max(13px, 14 * var(--u));
  --control-size: max(48px, 53 * var(--u));
  --board-gap: clamp(14px, 3vw, 58 * var(--u));
}
.titles-won,
.cup-choices,
.cup-mode,
.cup-heading,
.cup-footer,
.cup-card p,
.cup-journey li > div,
.cup-reward {
  display: flex;
  align-items: center;
  gap: 0.65em;
}
.titles-won,
.cup-reset {
  font-size: var(--body-size);
  min-height: 44px;
}
.titles-won svg,
.cup-reward svg {
  color: #ffde6d;
  width: 1.3em;
  height: 1.3em;
}
.cup-sections {
  container: cup-space / size;
  margin: auto;
  flex: 1;
  max-height: max(470px, 560 * var(--u));
  width: min(100%, max(940px, 1240 * var(--u)));
  display: grid;
  grid-template-columns: 43% minmax(0, 1fr);
  grid-template-rows: 100%;
  gap: var(--board-gap);
  min-height: 0;
  overflow: auto;
  padding: 0 4px;
}
.cup-start,
.cup-board {
  display: flex;
  flex-direction: column;
  min-width: 0;
  font-size: var(--body-size);
}
.cup-start {
  container: cup-info / inline-size;
}
.cup-board {
  container: standings / inline-size;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
}
.cup-card {
  flex: 1;
  min-height: 88px;
  background-position: 60% 59%;
  background-size: cover;
  position: relative;
  isolation: isolate;
  clip-path: var(--corners);
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  padding: clamp(10px, 5cqw, 30 * var(--u));
}
.cup-card::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(0deg, #030712db, transparent 54%), linear-gradient(90deg, #050b1ab8, transparent 76%);
  box-shadow: inset 0 0 0 1px var(--line);
  z-index: -1;
}
.cup-card > b {
  position: absolute;
  left: 0;
  top: 0;
  padding: 0.42em 1.9em 0.42em 0.9em;
  background: var(--acid);
  color: #080d15;
  font:
    800 var(--body-size) var(--display),
    var(--ui);
  clip-path: polygon(0 0, 100% 0, 87% 100%, 0 100%);
}
.cup-card h2 {
  font-size: clamp(22px, 8cqw, 45 * var(--u));
  line-height: 1.4;
  font-weight: 950;
  transform: skewX(-9deg);
  letter-spacing: 0.045em;
  text-shadow: 0 2px 9px #000a;
}
.cup-card h2:lang(en) {
  font-family: var(--condensed);
  text-transform: uppercase;
  font-size: clamp(26px, 9.3cqw, 52 * var(--u));
  letter-spacing: 0.02em;
  line-height: 1.25;
}
.cup-card p {
  gap: 0.45em;
  font:
    700 italic var(--body-size) var(--display),
    var(--ui);
  color: #f2f7ff;
  text-shadow: 0 1px 6px #010512;
}
.cup-card .cup-code {
  color: var(--acid);
  letter-spacing: 0.06em;
}
.cup-card p svg {
  width: 1.12em;
  height: 1.12em;
}
.cup-card p svg:not(:first-child) {
  margin-left: 0.8em;
}
.cup-card .track-map {
  position: absolute;
  right: 3%;
  top: 6%;
  width: min(24cqw, 23cqh);
  height: auto;
  aspect-ratio: 1;
  background: #080e1a8f;
  border: 1px solid var(--line);
  padding: 0.29em;
}
.grand-cup {
  align-self: center;
  color: #ffde6e;
  fill: #ffde6e30;
  width: 26%;
  height: auto;
  stroke-width: 1.4;
  filter: drop-shadow(0 3px 15px #f57e0099);
}
.cup-journey,
.cup-rules ol {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  justify-content: stretch;
}
.cup-journey {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin: clamp(6px, 3.2cqh, 22 * var(--u)) 0 clamp(8px, 4.1cqh, 33 * var(--u));
  gap: 3cqw;
  color: #bfcde8;
  font-size: var(--small-size);
}
.cup-journey li > div {
  margin-bottom: 0.36em;
  font: 800 italic 1em var(--display);
  gap: 0.36em;
}
.cup-journey i {
  height: 4px;
  flex: 1;
  transform: skewX(-20deg);
  background: #435370;
}
.cup-journey svg {
  width: 1em;
  height: 1em;
}
.cup-journey .current {
  color: var(--acid);
  font-weight: 750;
}
.cup-journey .completed {
  color: #e0edff;
}
.cup-journey .completed strong {
  color: var(--ice);
}
.cup-journey .completed i {
  background: var(--ice);
}
.cup-journey .current i {
  background: var(--acid);
}
.cup-choices {
  justify-content: space-between;
  gap: 2.6cqw;
  min-height: var(--control-size);
  margin-bottom: 4px;
}
.cup-choices .segment {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  padding: 0;
  gap: max(5px, 6 * var(--u));
  background: none;
  border: 0;
}
.cup-choices .segment button,
.cup-machine {
  min-height: var(--control-size);
  font-size: var(--body-size);
  padding: 0;
  line-height: 1.15;
}
.cup-choices .segment button:not(.selected),
.cup-machine:enabled {
  background: #19243d;
  box-shadow: inset 0 0 0 1px #a4c2ee40;
  color: #f1f6ff;
}
.cup-machine {
  font: 900 italic var(--body-size) var(--display);
  justify-content: center;
  padding-inline: 1.2em;
  gap: 0.65em;
  white-space: nowrap;
}
.cup-machine svg,
.cup-mode svg {
  width: 1.17em;
  height: 1.17em;
}
.cup-machine svg:first-child,
.cup-mode svg {
  color: var(--acid);
}
.cup-mode {
  font-weight: 720;
}
.cup-machine:disabled {
  opacity: 1;
  color: #e6ebfa;
  padding: 0;
}
.cup-note {
  color: #bfcde8;
  font-size: var(--small-size);
  margin-top: calc(15 * var(--u));
}
.cup-note b {
  font: 700 1em var(--mono);
  color: #e9f1ff;
}
.cup-heading {
  justify-content: space-between;
  padding-bottom: max(8px, 17 * var(--u));
  border-bottom: 1px solid var(--line);
}
.cup-heading h2 {
  color: white;
  font-size: max(17px, 23 * var(--u));
}
.cup-heading > span {
  font-size: var(--small-size);
  color: #bfcde8;
}
.cup-heading b {
  margin-left: 0.3em;
  color: white;
  font:
    700 1.06em var(--mono),
    var(--ui);
}
.cup-table {
  height: 100%;
  min-height: 0;
  width: 100%;
  table-layout: fixed;
  border-spacing: 0 max(3px, 4 * var(--u));
  font:
    500 max(14px, 15 * var(--u)) var(--mono),
    var(--ui);
  text-align: center;
}
.cup-pos {
  width: 10%;
}
.cup-score {
  width: 10.25%;
}
.cup-total {
  width: 15%;
}
.league th,
.league td {
  padding: 0;
}
.league th:nth-child(2) {
  text-align: left;
  padding-left: 1.2%;
}
.league-legend th {
  height: max(28px, 40 * var(--u));
  color: #bbcce8;
  font-weight: 600;
  font-size: var(--small-size);
}
.league-row {
  background: #25334e74;
  height: max(42px, 54 * var(--u));
}
.league-row th b {
  display: block;
  font:
    750 var(--body-size) var(--display),
    var(--ui);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.league-row th small {
  display: block;
  color: #b0c1e0;
  font: 700 italic max(12px, 13 * var(--u)) var(--display);
  letter-spacing: 0.045em;
  margin-top: 0.2em;
}
.league-row td:first-child,
.league-row td:last-child {
  font: 900 italic max(16px, 21 * var(--u)) var(--display);
}
.league-row td:last-child {
  font-size: max(18px, 24 * var(--u));
}
.league .upcoming {
  color: #7f90b3;
}
.league .next {
  color: var(--ice);
  background: #39e8ff0b;
}
.league-row .victory {
  color: #ffda67;
}
.league-row.self {
  background: linear-gradient(105deg, #d4ff202d, #d4ff2010);
  color: var(--acid);
}
.league-row.self td:first-child {
  box-shadow: inset 3px 0 var(--acid);
}
.cup-rules {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: space-evenly;
  gap: 0.45em;
  line-height: 1.55;
  color: #e1e9fa;
}
.cup-rules ol {
  gap: 4px;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  color: #aec0e3;
  font: 700 0.94em var(--mono);
  text-align: center;
}
.cup-rules li {
  padding: 0.75em 0;
  background: #25334e95;
  border-top: 2px solid #556580;
}
.cup-rules li:first-child {
  color: #ffda67;
  border-color: currentColor;
}
.cup-rules li b {
  display: block;
  margin-top: 0.3em;
  color: #fff;
  font: 900 italic 1.7em var(--display);
}
.cup-reward {
  color: #ffdf86;
  font-weight: 700;
}
.cup-reward svg {
  flex: none;
}
.cup-footer {
  font-size: var(--body-size);
  color: #d3dff4;
  gap: max(10px, 14 * var(--u));
}
.cup-footer > span {
  flex: 1;
  text-wrap: balance;
}
.cup-footer b {
  color: var(--acid);
  margin-right: 0.65em;
}
.cup-footer button {
  min-height: var(--control-size);
  padding-inline: 1.1em;
  font-size: max(16px, 19 * var(--u));
}
.cup-footer .action.primary {
  min-width: max(155px, 225 * var(--u));
}
.cup-footer .rules-toggle {
  min-width: max(123px, 162 * var(--u));
  font-size: var(--body-size);
  letter-spacing: 0.02em;
  gap: 0.55em;
}
.keyboard .cup .cup-choices button:focus {
  outline-offset: 1px;
}
@media (hover: hover) {
  .cup-choices .segment button:not(.selected):hover,
  .cup-machine:enabled:hover {
    background: #324765;
  }
}

/* The same pickers stay put when a season starts and the car locks. */
@container cup-info (max-width: 455px) {
  .cup-journey {
    gap: 2.2cqw;
  }
  .cup-journey li:lang(en) {
    font: 700 16px var(--condensed);
  }
  .cup-journey li > div:lang(en) {
    font-size: 13px;
  }
  .cup-machine {
    padding-inline: 0.75em;
    gap: 0.48em;
  }
  .cup-choices .segment button:lang(en) {
    font: 700 16px var(--condensed);
  }
}
@container cup-info (max-width: 354px) {
  .cup-journey {
    gap: 1.6cqw;
  }
  .cup-journey li:lang(en) {
    font-size: 14px;
  }
  .cup-journey li > div {
    margin-bottom: 0.19em;
    gap: 0.24em;
    font-size: 12px;
  }
  .cup-machine {
    font: 900 italic 16px var(--condensed);
    gap: 0.3em;
    padding-inline: 0.55em;
  }
  .cup-machine:enabled svg:first-child {
    display: none;
  }
  .cup-mode:lang(en) {
    font: 700 16px var(--condensed);
  }
}
@container cup-info (max-width: 280px) {
  .cup-machine {
    font-size: 15px;
    padding-inline: 0.3em;
    gap: 0.15em;
  }
  .cup-choices .segment button:lang(en) {
    font-size: 15px;
  }
  .cup-journey:lang(en) li > span {
    display: none;
  }
}
@container cup-info (max-width: 234px) {
  .cup-journey span,
  .cup-machine:enabled svg {
    display: none;
  }
  .cup-machine:enabled {
    font-size: 14px;
    white-space: normal;
    max-width: 27%;
  }
  .cup-choices .segment {
    gap: 4px;
  }
  .cup-choices .segment button:lang(en) {
    font-size: 14px;
  }
}
@container standings (max-width: 445px) {
  .cup-heading h2 {
    font-size: 17px;
    letter-spacing: 0.03em;
  }
  .cup-heading h2:lang(en) {
    font: 700 18px var(--condensed);
    letter-spacing: 0.01em;
  }
  .cup-heading > span:lang(en) {
    font: 700 16px var(--condensed);
  }
  .cup-heading b {
    font-size: 13px;
  }
  .cup-table {
    font-size: 14px;
  }
  .league-row th b {
    font-size: 14px;
  }
  .league-row th b:lang(en) {
    font: 700 16px var(--condensed);
  }
}
@container standings (max-width: 325px) {
  .cup-heading h2 {
    font-size: 15px;
  }
  .cup-heading h2:lang(en) {
    font-size: 17px;
  }
  .cup-heading > span {
    font-size: 12px;
  }
  .cup-heading > span:lang(en),
  .cup-heading b:lang(en) {
    font: 700 14px var(--condensed);
  }
  .cup-pos {
    width: 11%;
  }
  .cup-total {
    width: 16%;
  }
  .cup-score {
    width: 9%;
  }
  .league-row td:first-child {
    font-size: 14px;
  }
  .league-legend th:lang(en) {
    font: 700 15px var(--condensed);
  }
}
@container cup-space (max-height: 440px) {
  .cup-heading {
    padding-bottom: 6px;
  }
  .cup-note {
    display: none;
  }
  .cup-table {
    border-spacing: 0 3px;
  }
  .league-legend th {
    height: 25px;
  }
  .league-row {
    height: 37px;
  }
  .cup-card .track-map {
    width: min(19cqw, 19cqh);
  }
}
@container cup-space (max-height: 332px) {
  .cup-card {
    padding: 10px 13px;
  }
  .cup-card h2 {
    font-size: clamp(24px, 8.65cqw, 32px);
  }
  .cup-card p {
    font-size: 13px;
  }
  .cup-card .track-map,
  .league-row th small {
    display: none;
  }
  .cup-journey {
    margin: 2.6cqh 0 3cqh;
  }
  .cup-journey li > div {
    margin-bottom: 0.19em;
    font-size: 12px;
  }
  .cup-table {
    border-spacing: 0 2px;
  }
  .league-legend th {
    height: 22px;
  }
  .league-row {
    height: 24px;
  }
  .cup-rules {
    gap: 0.35em;
    line-height: 1.27;
  }
  .cup-rules li {
    padding: 0.38em 0;
  }
  .cup-rules li b {
    font-size: 1.34em;
    margin-top: 0.12em;
  }
  .cup-rules:lang(en) {
    font: 700 16px/1.14 var(--condensed);
  }
}
@container cup-space (max-height: 234px) {
  .cup-card {
    padding: 7px 10px;
  }
  .cup-card .cup-code {
    display: none;
  }
  .cup-card h2 {
    font-size: 23px;
    line-height: 1.25;
  }
  .cup-card h2:lang(en) {
    font-size: 26px;
  }
  .cup-card > b {
    font-size: 13px;
    padding-block: 0.31em;
  }
  .cup-journey {
    margin: 4px 0 6px;
  }
  .cup-heading {
    padding-bottom: 2px;
  }
  .league-legend th {
    height: 19px;
  }
  .league-row {
    height: 20px;
  }
  .cup-rules {
    font-size: 13px;
    line-height: 1.24;
    gap: 3px;
  }
  .cup-rules:lang(en) {
    font-size: 15px;
  }
}
@media (min-aspect-ratio: 27/25) and (max-height: 565px) {
  .cup-sections {
    grid-template-columns: max(200px, 42%) minmax(0, 1fr);
    gap: 2.6vw;
  }
  .cup-footer button {
    padding-inline: 1em;
  }
  .cup-footer .action.primary {
    min-width: 150px;
  }
  .cup-footer .rules-toggle {
    min-width: 120px;
  }
}
@media (min-aspect-ratio: 27/25) and (max-height: 311px) {
  .cup {
    --edge: max(5px, env(safe-area-inset-top));
  }
}
@media (min-aspect-ratio: 27/25) and (max-height: 340px) {
  .screen.cup {
    gap: 4px;
  }
  .cup {
    --control-size: 44px;
  }
}
@media (min-aspect-ratio: 27/25) and (max-width: 680px) {
  .cup-footer {
    gap: 7px;
  }
  .cup-footer button {
    padding-inline: 0.65em;
    gap: 0.4em;
  }
  .cup-footer .action.primary {
    min-width: 125px;
  }
  .cup-footer .rules-toggle {
    min-width: 106px;
  }
  .cup-footer:lang(en) {
    font: 700 15px var(--condensed);
  }
  .cup-footer .rules-toggle:lang(en) {
    font: 700 15px var(--condensed);
  }
}
@media (aspect-ratio < 27/25) and ((min-height: 560px) or (width < 510px)) {
  .cup-sections {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(190px, 0.96fr) minmax(209px, 1.04fr);
    width: min(100%, 625px);
    max-height: none;
    gap: clamp(8px, 1.5vh, 20px);
  }
  .cup-card {
    min-height: 90px;
    padding: clamp(9px, 1.7vh, 20px);
  }
  .cup-card .track-map {
    width: min(19cqw, 9vh);
  }
  .cup-card .cup-code {
    display: none;
  }
  .cup-card > b {
    font-size: 13px;
  }
  .cup-journey {
    margin: clamp(6px, 1.3vh, 16px) 0;
  }
  .cup-journey li > div {
    margin-bottom: 0.2em;
  }
  .cup-note {
    display: none;
  }
  .cup-heading {
    padding-bottom: 6px;
  }
  .league-row {
    height: 35px;
  }
  .league-legend th {
    height: 24px;
  }
  .cup-footer {
    display: grid;
    grid-template-columns: 0.88fr 1.12fr;
    width: min(100%, 625px);
    margin-inline: auto;
    row-gap: 1.2vh;
  }
  .cup-footer > span {
    grid-column: span 2;
    text-align: center;
  }
  .cup-footer button {
    padding-inline: 0.45em;
  }
  .cup-footer .action.primary {
    min-width: 0;
  }
  .cup-footer:lang(en) > span {
    font: 700 16px var(--condensed);
  }
}
@media (aspect-ratio < 27/25) and ((min-height: 560px) or (width < 510px)) and (max-height: 805px) {
  .screen.cup {
    gap: 8px;
  }
  .cup-card .track-map,
  .league-row th small {
    display: none;
  }
  .cup-journey {
    margin: 5px 0;
  }
  .cup-table {
    border-spacing: 0 2px;
  }
  .league-row {
    height: 23px;
  }
  .cup-rules {
    gap: 4px;
    line-height: 1.31;
  }
  .cup-rules:lang(en) {
    font: 700 15px/1.15 var(--condensed);
  }
  .cup-rules li {
    padding: 0.4em 0;
  }
  .cup-rules li b {
    font-size: 1.4em;
    margin-top: 0.1em;
  }
}
@media (max-width: 365px) {
  .cup .topbar {
    gap: 7px;
  }
  .cup .topbar h1 {
    font-size: 18px;
  }
  .cup-reset {
    font-size: 13px;
    gap: 0.3em;
  }
  .cup-footer .rules-toggle {
    min-width: 0;
  }
  .cup-footer > span {
    font-size: 13px;
  }
  .cup-card > b {
    padding-block: 0.26em;
  }
}
</style>
