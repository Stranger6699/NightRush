<script setup lang="ts">
import { computed } from 'vue'
import { ArrowUpRight, Check, Clapperboard, Flag, House, Medal, RotateCcw, Trophy } from '@lucide/vue'
import { useSession } from '../session'
import { isEnglish, label, lapsText, t } from '../i18n'
import { cars, competitive, courses, difficultyNames, modes } from '../game/catalog'
import { points, standings } from '../game/championship'
import { intText, timeText, two } from '../game/math'
import { level } from '../game/profile'

const game = useSession()
const race = game.race.value!
const r = race.result!
const reward = game.rewards.value!
const { mode, course, difficulty, laps } = r.setup
const p = game.profile
const season = game.inCup ? p.cup : null
const ended = season?.rounds.length === courses.length
const rank = season ? standings(season).findIndex(d => d.id === 0) + 1 : 0
const isRace = competitive(mode),
  isTime = mode === 'time'
const car = cars[r.model]
const track = courses[course]
const prev = reward.prev
const sectors = race.sectorReport
const cuts = race.events.filter(e => e.type === 'elimination')
const pass = race.keyPass
const win = r.position === 1
const stats = computed(() => [
  [
    race.elimination
      ? t('存活时间', 'Survived')
      : race.duel
        ? t('对决用时', 'Duel time')
        : t('完赛用时', 'Total time'),
    timeText(r.total),
  ],
  isRace
    ? race.elimination
      ? [t('累计赛程', 'Distance'), intText(r.distance) + ' m']
      : race.duel
        ? [t('冲线差距', 'Gap'), (race.duelGap < 1 ? race.duelGap.toFixed(2) : intText(race.duelGap)) + ' m']
        : [t('最快单圈', 'Best lap'), timeText(race.bestLap)]
    : isTime
      ? [t('上次最佳', 'Previous best'), prev ? timeText(prev.time) : '—']
      : [t('最高连击', 'Best combo'), intText(r.peakChain) + t(' 分', ' pts')],
  [t('最高时速', 'Top speed'), intText(r.maxSpeed) + ' km/h'],
  isRace
    ? [t('完成超车', 'Overtakes'), intText(r.overtakes) + t(' 次', '')]
    : [t('漂移距离', 'Drift distance'), intText(r.driftDistance) + ' m'],
])
const goal = computed(() =>
  r.medal < 3 && !isRace
    ? isTime
      ? timeText(track.targets[2 - r.medal], false)
      : intText(track.scores[2 - r.medal]) + t(' 分', ' pts')
    : ''
)
const medalTitle = computed(() => [
  t('完赛', 'Finish'),
  t('铜牌', 'Bronze'),
  t('银牌', 'Silver'),
  t('金牌', 'Gold'),
])
function positionText(position: number) {
  return t('第 ' + position + ' 名', 'P' + position)
}
const bestText = computed(() => {
  if (!prev) return ''
  if (isRace) return positionText(prev.value)
  return isTime ? timeText(prev.time) : intText(prev.value) + t(' 分', ' pts')
})
const delta =
  !race.elimination && !race.duel && prev && (isTime || (isRace && prev.value === r.value))
    ? (r.total - prev.time).toFixed(3)
    : ''
</script>
<template>
  <main data-page class="results page">
    <section class="result-panel">
      <div class="finish-bar">
        <Flag />
        {{
          season
            ? t('锦标赛 · 第 ' + (course + 1) + ' 站', 'Grand Prix · Round ' + (course + 1))
            : t('比赛结束', 'Results')
        }}
        <i></i>
        <b>FINISH</b>
      </div>
      <div class="result-caption">
        {{ label(track.name) }}
        <span>·</span>
        {{ label(modes.find(m => m.id === mode)!.name) }}
        <template v-if="isRace">
          <span>·</span>
          {{ label(difficultyNames[difficulty]) }}{{ race.elimination ? '' : ' ' + lapsText(laps) }}
          <template v-if="race.duel">
            <span>·</span>
            {{ label(race.rivals[0].name) }}
          </template>
        </template>
      </div>
      <div class="final-score" :class="{ lap: isTime, points: mode === 'drift' }">
        <h1 v-if="race.duel" class="duel-title">{{ win ? t('胜利', 'Victory') : t('惜败', 'Defeat') }}</h1>
        <h1 v-else-if="isRace">
          <small>{{ t('第', 'P') }}</small>
          {{ r.position }}
          <small v-if="!isEnglish">名</small>
        </h1>
        <h1 v-else-if="isTime">{{ timeText(r.total) }}</h1>
        <h1 v-else>
          {{ intText(r.score) }}
          <small>{{ t('分', 'pts') }}</small>
        </h1>
        <span v-if="r.medal" class="won" :class="'medal-' + r.medal">
          <Medal />
          {{ medalTitle[r.medal] }}
        </span>
      </div>
      <div class="pb-status">
        <b v-if="season">
          <Trophy />
          {{ ended ? t('最终排名', 'Final') : t('总排名', 'Overall') }} {{ positionText(rank) }}
        </b>
        <b v-else-if="reward.record">
          <Trophy />
          {{
            prev
              ? t('刷新个人最佳', 'New personal best')
              : (race.elimination || race.duel) && !win
                ? t('首次参赛', 'First race')
                : t('首次完赛', 'First finish')
          }}
        </b>
        <span v-else>{{ t('个人最佳　', 'Personal best ') }}{{ bestText }}</span>
        <span v-if="season">{{ t('本站', 'Round') }} +{{ points[r.position - 1] }} {{ t('积分', 'pts') }}</span>
        <span v-else-if="race.elimination">
          {{
            win
              ? t('最后幸存者', 'Last car standing')
              : t('第 ' + cuts.length + ' 轮出局', 'Out in round ' + cuts.length)
          }}
        </span>
        <span v-else-if="race.duel">
          {{
            win
              ? t('率先冲线', 'First across the line')
              : label(race.rivals[0].name) + t(' 率先冲线', ' finished first')
          }}
        </span>
        <span v-else-if="delta" :class="{ faster: +delta < 0 }">{{ +delta > 0 ? '+' : '' }}{{ delta }} s</span>
        <span v-else-if="goal">{{ medalTitle[r.medal + 1] }}{{ t('目标　', ' target ') }}{{ goal }}</span>
        <span v-else-if="!r.hits">
          <Check />
          {{ t('零碰撞', 'No collisions') }}
        </span>
      </div>
      <dl class="finish-stats">
        <div v-for="[stat, v] in stats" :key="stat">
          <dt>{{ stat }}</dt>
          <dd>{{ v }}</dd>
        </div>
      </dl>
      <div v-if="race.duel" class="splits duel-decision">
        <button v-if="pass" @click="game.openReplay(pass.time)">
          <Clapperboard />
          {{ pass.type === 'pass' ? t('关键超车', 'Winning pass') : t('被反超', 'Lost the lead') }} ·
          {{ timeText(pass.time) }} · {{ intText(pass.distance) }} m
        </button>
        <span v-else>
          {{ win ? label('你') : label(race.rivals[0].name) }} {{ t('从发车一直领先', 'led from the start') }}
        </span>
      </div>
      <div v-else-if="race.elimination" class="splits cut-list">
        <button
          v-for="cut in cuts"
          :key="cut.driver"
          @click="game.openReplay(cut.time)"
          :title="t(cut.time + ' 秒淘汰，点击回放', 'Replay elimination at ' + cut.time + ' s')"
        >
          <small>P{{ cut.value }}</small>
          {{ label(race.all.find(v => v.id === cut.driver)?.name) }}
        </button>
      </div>
      <div class="splits" v-else-if="isRace && laps > 1">
        <span v-for="(time, i) in r.lapTimes" :key="i" :class="{ fastest: time === race.bestLap }">
          L{{ i + 1 }}
          <b>{{ timeText(time) }}</b>
        </span>
      </div>
      <div class="splits sector-times" v-else-if="isTime">
        <button
          v-for="(sector, i) in sectors"
          :key="i"
          :class="{ lost: sector.worst }"
          :disabled="sector.delta === undefined"
          @click="game.openReplay(sector.start)"
          :title="
            sector.delta === undefined
              ? t('本圈分段', 'Sector time')
              : t('回放 S' + (i + 1) + ' 起点前 3 秒', 'Replay from 3 seconds before S' + (i + 1))
          "
        >
          <span>
            S{{ i + 1 }}
            <b>{{ timeText(sector.duration) }}</b>
          </span>
          <small v-if="sector.delta !== undefined" :class="{ gain: sector.delta <= 0 }">
            <Clapperboard v-if="sector.worst" />
            {{ sector.delta > 0 ? '+' : '' }}{{ sector.delta.toFixed(3) }} s
          </small>
        </button>
      </div>
      <div class="xp-summary">
        <div class="xp-label">
          <b>{{ reward.levelUp ? t('升级　', 'Level up · ') : '' }}LV. {{ two(level(p)) }}</b>
          <span>+{{ reward.xp }} XP</span>
          <span>{{ p.xp % 1000 }} / 1000 XP</span>
        </div>
        <div class="level-line"><i :style="{ width: (p.xp % 1000) / 10 + '%' }"></i></div>
      </div>
      <nav class="finish-actions">
        <button v-if="season" class="action primary" data-default @click="game.leave('cup')">
          <Trophy />
          {{ ended ? t('赛季结算', 'Final Results') : t('查看积分榜', 'Standings') }}
        </button>
        <template v-else>
          <button class="action primary" data-default @click="game.start()">
            <RotateCcw />
            {{ t('再跑一次', 'Retry') }}
          </button>
          <button class="action" @click="game.leave('events')">
            <ArrowUpRight />
            {{ t('选择赛事', 'Race Setup') }}
          </button>
        </template>
        <button class="action" @click="game.leave()">
          <House />
          {{ t('主菜单', 'Main Menu') }}
        </button>
      </nav>
    </section>
    <div class="result-machine">
      <strong>
        {{ car.make }}
        <em>{{ car.code }}</em>
      </strong>
      <span>{{ track.en }}</span>
    </div>
    <button class="replay-link" @click="game.openReplay()">
      <Clapperboard />
      {{ t('赛事回放', 'Replay') }}
    </button>
  </main>
</template>
<style>
.results {
  display: flex;
  align-items: center;
  padding: var(--edge) max(6vw, var(--gutter));
  background:
    linear-gradient(90deg, #060912fa 4%, #0a0e1bea 25%, #0a0e1bac 43%, #0a0e1b09 65%),
    linear-gradient(0deg, #070915aa, transparent 23%);
}
.result-panel {
  width: calc(550 * var(--u));
  animation: slideup 0.42s var(--ease);
}
.finish-bar {
  display: flex;
  align-items: center;
  gap: 0.7em;
  letter-spacing: 0.12em;
  font-weight: 800;
  color: var(--acid);
  font-size: calc(18 * var(--u));
}
.finish-bar svg {
  fill: currentColor;
  width: 1.08em;
  height: 1.08em;
}
.finish-bar b {
  font: 900 italic 1em var(--display);
  letter-spacing: 0.18em;
}
.finish-bar i {
  flex: 1;
  height: 0.53em;
  background: repeating-linear-gradient(115deg, var(--acid) 0 3px, transparent 3px 6px);
  opacity: 0.27;
}
.result-caption {
  font-size: max(13px, calc(17 * var(--u)));
  letter-spacing: 0.055em;
  display: flex;
  gap: 0.8em;
  margin-top: calc(33 * var(--u));
  color: #c8d5ed;
}
.result-caption span {
  color: #818aa4;
}
.final-score {
  display: flex;
  align-items: center;
  gap: calc(34 * var(--u));
  height: calc(134 * var(--u));
}
.final-score h1 {
  display: flex;
  gap: 0.1em;
  align-items: baseline;
  font: 900 italic calc(115 * var(--u)) / 1 var(--display);
  letter-spacing: -0.026em;
  text-shadow: 0 5px 40px #687df947;
}
.final-score h1 small {
  font: 900 0.36em var(--ui);
  transform: skewX(-9deg);
}
.final-score.lap h1 {
  font-size: calc(72 * var(--u));
}
.final-score.points h1 {
  font-size: calc(83 * var(--u));
}
.final-score .won {
  display: flex;
  flex-direction: column;
  align-items: center;
  font-size: max(12px, calc(14 * var(--u)));
  gap: 0.3em;
  letter-spacing: 0.07em;
  font-weight: 760;
  white-space: nowrap;
  margin-top: 0.68em;
}
.won svg {
  width: 2.4em;
  height: 2.4em;
}
.pb-status {
  display: flex;
  align-items: center;
  gap: calc(23 * var(--u));
  height: calc(36 * var(--u));
  font-size: max(12px, calc(15 * var(--u)));
  color: #c6cde3;
}
.pb-status > * {
  display: flex;
  align-items: center;
  gap: 0.5em;
}
.pb-status b {
  color: var(--acid);
  font-weight: 740;
}
.pb-status svg {
  height: 1.15em;
  width: 1.15em;
}
.pb-status .faster,
.splits .fastest {
  color: var(--ice);
}
.finish-stats {
  display: grid;
  grid-template-columns: 1fr 1fr;
  margin-top: calc(29 * var(--u));
  border-bottom: 1px solid var(--line);
}
.finish-stats div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 5px;
  border-top: 1px solid var(--line);
  height: calc(55 * var(--u));
  font-size: max(12px, calc(15 * var(--u)));
}
.finish-stats div:nth-child(odd) {
  padding-right: 9%;
}
.finish-stats div:nth-child(even) {
  padding-left: 9%;
}
.finish-stats dt {
  color: #b4c1dc;
}
.finish-stats dd {
  font: 700 max(12px, calc(16 * var(--u))) var(--mono);
}
.splits {
  display: flex;
  align-items: center;
  gap: 1.5em;
  color: #aebad2;
  font: 500 max(11px, calc(13 * var(--u))) var(--mono);
  margin-top: calc(17 * var(--u));
}
.splits b {
  margin-left: 0.25em;
}
.final-score h1.duel-title {
  font: 900 italic calc(80 * var(--u)) / 1 var(--ui);
  letter-spacing: 0.05em;
}
.splits button {
  white-space: nowrap;
  display: flex;
  align-items: center;
  gap: 0.34em;
  min-height: 2.3em;
}
.splits button:not(:disabled):hover {
  color: var(--acid);
}
.splits button svg {
  width: 1.18em;
  height: 1.18em;
}
.duel-decision button,
.cut-list button {
  font-family: var(--mono), var(--ui);
  color: #e8f5ff;
}
.duel-decision button svg,
.cut-list small {
  color: var(--acid);
}
.splits.cut-list,
.splits.sector-times {
  justify-content: space-between;
  gap: 5px;
}
.cut-list button {
  flex: 1;
  justify-content: center;
  background: #cddffe12;
}
.sector-times button {
  padding: 0.36em 0.1em;
  flex: 1;
  flex-direction: column;
  justify-content: center;
  background: #d5eeff0a;
  color: #d9e3f9;
}
.sector-times button:disabled {
  opacity: 1;
  cursor: default;
}
.sector-times button.lost {
  background: #ff58731c;
  box-shadow: inset 0 -2px #ff6c87;
}
.sector-times small {
  display: flex;
  align-items: center;
  gap: 0.3em;
  font-size: 1em;
  color: #ff90a7;
}
.sector-times small.gain {
  color: #9dfb88;
}
@media (max-height: 520px) and (min-aspect-ratio: 27/25) {
  .result-panel:has(.splits) .xp-summary {
    margin: 2vh 0 2.6vh;
  }
  .result-panel .splits {
    margin-top: 6px;
  }
  .final-score h1.duel-title {
    font-size: 12vh;
  }
}
@media (max-width: 420px) {
  .sector-times button {
    gap: 3px;
    font-size: 10px;
  }
  .sector-times button span {
    display: grid;
    text-align: center;
  }
  .cut-list button {
    flex-direction: column;
    line-height: 1.2;
    padding: 4px;
  }
}
.xp-summary {
  margin: calc(36 * var(--u)) 0 calc(47 * var(--u));
}
.xp-summary span:first-of-type {
  margin-right: auto;
  margin-left: 1em;
  color: var(--acid);
}
.xp-summary .level-line i {
  transform-origin: left;
  animation: earn 0.8s var(--ease);
}
.finish-actions {
  display: flex;
  gap: calc(12 * var(--u));
}
.finish-actions button {
  flex: 1;
  padding: 0;
  font-size: max(13px, calc(16 * var(--u)));
}
.finish-actions .primary {
  flex: 1.26;
}
.result-machine {
  display: grid;
  gap: 0.35em;
  text-align: right;
  position: absolute;
  right: var(--gutter);
  bottom: var(--edge);
  text-shadow: 0 2px 12px #000;
}
.result-machine strong {
  font: 900 italic calc(25 * var(--u)) var(--display);
}
.result-machine em {
  color: var(--acid);
}
.result-machine span {
  font: 700 italic calc(14 * var(--u)) var(--display);
  letter-spacing: 0.12em;
  color: #c9d6ec;
}
@keyframes earn {
  from {
    transform: scaleX(0);
  }
  to {
    transform: none;
  }
}
.replay-link {
  display: flex;
  align-items: center;
  position: absolute;
  gap: 0.73em;
  right: var(--gutter);
  top: var(--edge);
  border: 1px solid #bed6fc75;
  background: #080c1cbf;
  backdrop-filter: blur(8px);
  padding: 0.78em 1.3em;
  font-size: max(13px, calc(16 * var(--u)));
  font-weight: 700;
}
.replay-link svg,
.replay-link:hover {
  color: var(--acid);
}
.replay-link:hover {
  border-color: var(--acid);
}
@media (max-aspect-ratio: 27/25) {
  .result-machine > span {
    display: none;
  }
}
.results:lang(en) .result-caption {
  gap: 0.45em;
  letter-spacing: 0.01em;
  flex-wrap: wrap;
}
.results:lang(en) .duel-title {
  font-family: var(--display);
  font-size: min(80 * var(--u), 14vw, 12vh);
  letter-spacing: 0;
}
.results:lang(en) .finish-actions button {
  letter-spacing: 0.02em;
}
.results:lang(en) .finish-actions .primary:nth-last-child(3) {
  flex: 0.8;
}
@media (max-width: 960px), (max-height: 520px) {
  .results:lang(en) :is(.result-caption, .pb-status, .finish-stats dt, .finish-actions button) {
    font-family: var(--condensed);
    font-weight: 700;
  }
  .results:lang(en) .pb-status {
    gap: 0.75em;
    line-height: 1.1;
  }
}
</style>
