<script setup lang="ts">
import { computed } from 'vue'
import { ArrowUpRight, Check, Clapperboard, Flag, House, Medal, RotateCcw, Trophy } from '@lucide/vue'
import { useSession } from '../session'
import { isEnglish, label, lapsText, t } from '../i18n'
import { cars, competitive, courses, difficultyNames, modes, standardCourses } from '../game/catalog'
import { points, standings } from '../game/championship'
import { intText, timeText, two } from '../game/math'
import { level } from '../game/profile'
import RiftIcon from './RiftIcon.vue'
import RiftRecap from './RiftRecap.vue'

const game = useSession()
const race = game.race.value!
const r = race.result!
const reward = game.rewards.value
const { mode, course, difficulty, laps } = r.setup
const p = game.profile
const season = game.inCup ? p.cup : null
const ended = season?.rounds.length === standardCourses.length
const rank = season ? standings(season).findIndex(d => d.id === 0) + 1 : 0
const isRace = competitive(mode),
  isTime = mode === 'time'
const car = cars[r.model]
const track = courses[course]
const prev = reward?.prev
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
  <main data-page class="results page" :class="{ 'rift-results': race.rift }">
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
        {{ (race.rift ? t('起点 ', 'Start · ') : '') + label(track.name) }}
        <span>·</span>
        {{ label(race.storm ? '危险模式' : modes.find(m => m.id === mode)!.name) }}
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
      <div v-if="race.rift" class="pb-status">
        <b>
          <RiftIcon />
          {{ t('穿越 ' + race.rift.gates.length + ' 次', race.rift.gates.length + ' rifts crossed') }}
        </b>
        <span>{{ t('实际赛程', 'Route length') }} {{ (r.distance / 1000).toFixed(2) }} km</span>
      </div>
      <div v-else class="pb-status">
        <b v-if="season">
          <Trophy />
          {{ ended ? t('最终排名', 'Final') : t('总排名', 'Overall') }} {{ positionText(rank) }}
        </b>
        <b v-else-if="reward?.record">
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
      <RiftRecap v-if="race.rift" />
      <div v-else-if="race.duel" class="splits duel-decision">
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
      <div v-if="reward" class="xp-summary">
        <div class="xp-earned">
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
            {{ race.rift ? t('随机新路线', 'New Route') : t('再跑一次', 'Retry') }}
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
      <span>{{ race.track.course.en }}</span>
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
  align-items: safe center;
  --results-side: 6vw;
  --results-top: max(var(--edge), env(safe-area-inset-top));
  --results-bottom: max(var(--edge), env(safe-area-inset-bottom));
  --results-right: max(var(--results-side), env(safe-area-inset-right));
  padding: var(--results-top) var(--results-right) var(--results-bottom)
    max(var(--results-side), env(safe-area-inset-left));
  overflow: auto;
  background:
    linear-gradient(90deg, #060912fa 4%, #0a0e1bea 25%, #0a0e1bac 43%, #0a0e1b09 65%),
    linear-gradient(0deg, #070915aa, transparent 23%);
}
.result-panel {
  width: min(46vw, max(432px, 550 * var(--u)));
  animation: slideup 0.42s var(--ease);
}
.finish-bar {
  display: flex;
  align-items: center;
  gap: 0.7em;
  letter-spacing: 0.12em;
  font-weight: 800;
  color: var(--acid);
  font-size: max(15px, calc(18 * var(--u)));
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
  margin-top: calc(26 * var(--u));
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
.rift-results .pb-status b {
  color: var(--rift);
}
.rift-results .result-caption {
  flex-wrap: wrap;
  row-gap: 2px;
}
.finish-stats {
  display: grid;
  grid-template-columns: 1fr 1fr;
  margin-top: calc(20 * var(--u));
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
  padding-right: 6%;
}
.finish-stats div:nth-child(even) {
  padding-left: 6%;
}
.finish-stats dt {
  color: #c4d2eb;
}
.finish-stats dd {
  font: 700 max(12px, calc(16 * var(--u))) var(--mono);
}
.splits {
  display: flex;
  align-items: center;
  gap: 0.9em;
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
  min-height: 44px;
  padding-inline: 0.3em;
  font-size: inherit;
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
.duel-decision button {
  justify-content: center;
  width: 100%;
  background: #1a243bda;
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
  background: #28354f99;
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
.xp-summary {
  margin: calc(26 * var(--u)) 0 calc(35 * var(--u));
}
.xp-earned {
  display: flex;
  align-items: center;
  color: #d0daef;
  font: 500 max(12px, calc(14 * var(--u))) var(--mono);
  margin-bottom: 0.55em;
}
.xp-earned b {
  font: 900 italic max(14px, calc(17 * var(--u))) var(--display);
  color: var(--acid);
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
  gap: max(6px, calc(12 * var(--u)));
}
.finish-actions button {
  flex: 1;
  padding: 0;
  min-height: 46px;
  font-size: max(14px, calc(16 * var(--u)));
}
.finish-actions .primary {
  flex: 1.26;
}
.result-machine {
  display: grid;
  gap: 0.35em;
  text-align: right;
  position: absolute;
  right: var(--results-right);
  bottom: var(--results-bottom);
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
  right: var(--results-right);
  top: var(--results-top);
  min-height: 46px;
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
  flex: 0.85;
}
@media (max-width: 1100px), (max-height: 660px) {
  .results {
    --results-side: 3.4vw;
  }
  .results:lang(en) :is(.result-caption, .pb-status, .finish-stats dt, .finish-actions button) {
    font-family: var(--condensed);
    font-weight: 700;
    font-size: 16px;
  }
  .results:lang(en) .pb-status {
    gap: 0.75em;
    line-height: 1.1;
  }
  .finish-actions button {
    gap: 0.44em;
    letter-spacing: 0.02em;
  }
  .finish-actions button svg {
    width: 1.1em;
    height: 1.1em;
  }
  .finish-stats div {
    font-size: 14px;
  }
  .finish-stats dd {
    font-size: 14px;
  }
  .result-machine strong {
    font-size: 20px;
  }
  .result-machine span {
    font-size: 12px;
  }
}
@media (max-height: 635px) and (min-aspect-ratio: 27/25), (max-width: 900px) and (min-aspect-ratio: 27/25) {
  .results {
    --results-side: 3.4vw;
    --results-top: max(2.5vh, env(safe-area-inset-top));
    --results-bottom: max(2.5vh, env(safe-area-inset-bottom));
    --result-button: clamp(46px, 13.6vh, 58px);
    background:
      linear-gradient(90deg, #040918fc 4%, #090f20f2 27%, #070c1ccb 46%, #070c1b1a 67%),
      linear-gradient(0deg, #050915e6, transparent 28%, transparent 77%, #050915b0);
  }
  .result-panel {
    width: clamp(305px, 48vw, 528px);
  }
  .finish-bar {
    font-size: clamp(14px, 3.9vh, 18px);
  }
  .result-caption {
    margin-top: clamp(4px, calc(4.5vh - 10px), 18px);
    font-size: clamp(14px, 3.65vh, 17px);
    gap: 0.6em;
  }
  .final-score {
    gap: 1.6em;
    height: clamp(47px, 15vh, 106px);
  }
  .final-score h1 {
    font-size: clamp(46px, 14.1vh, 86px);
  }
  .final-score.lap h1 {
    font-size: clamp(31px, min(5.5vw, 11.2vh), 61px);
  }
  .final-score.points h1,
  .final-score h1.duel-title {
    font-size: clamp(33px, 11vh, 67px);
  }
  .final-score .won {
    margin: 0.5em 0 0;
    gap: 0.44em;
    flex-direction: row;
    font-size: clamp(14px, 3.7vh, 17px);
  }
  .won svg {
    width: 1.85em;
    height: 1.85em;
  }
  .pb-status {
    height: auto;
    min-height: 5.7vh;
    font-size: clamp(13px, 3.6vh, 16px);
  }
  .finish-stats {
    margin-top: clamp(5px, 1.9vh, 16px);
    background: linear-gradient(90deg, transparent, #10172a66);
  }
  .finish-stats div {
    height: clamp(27px, 8.5vh, 45px);
  }
  .finish-stats div:nth-child(odd) {
    padding-right: 5%;
  }
  .finish-stats div:nth-child(even) {
    padding-left: 5%;
  }
  .finish-stats dd {
    white-space: nowrap;
  }
  .splits {
    margin-top: clamp(4px, 1.5vh, 12px);
    gap: 0.6em;
    font-size: clamp(12px, 1.6vw, 15px);
  }
  .splits button {
    padding: 2px;
    gap: 2px;
    min-height: var(--result-button);
  }
  .xp-summary {
    margin: clamp(7px, 2.7vh, 22px) 0;
  }
  .xp-earned {
    margin-bottom: 5px;
  }
  .finish-actions .action,
  .results .replay-link {
    height: var(--result-button);
  }
  .finish-actions .action {
    font-size: clamp(14px, 1.88vw, 18px);
  }
  .result-machine {
    top: calc(var(--results-top) + 0.4em);
    bottom: auto;
  }
  .results .replay-link {
    bottom: var(--results-bottom);
    top: auto;
    padding-inline: 1.25em;
    font-size: 15px;
    background: #0b1429e6;
  }
}
@media (max-aspect-ratio: 27/25) {
  .results {
    --results-side: clamp(14px, 4vw, 40px);
    --results-top: max(2vh, env(safe-area-inset-top));
    --results-bottom: max(2vh, env(safe-area-inset-bottom));
    align-items: safe flex-end;
    background: linear-gradient(0deg, #050915 6%, #070b19f2 47%, #070b1985 61%, transparent 74%, #070b19af);
  }
  .result-panel {
    width: min(100%, 548px);
    margin: 0 auto;
    padding-top: 65px;
  }
  .result-machine {
    top: var(--results-top);
    left: var(--results-side);
    right: auto;
    bottom: auto;
    min-height: 46px;
    align-items: center;
  }
  .result-machine > span {
    display: none;
  }
  .finish-bar {
    font-size: clamp(14px, 2vh, 21px);
  }
  .result-caption {
    font-size: clamp(13px, 1.85vh, 18px);
    margin-top: 1.4vh;
    gap: 7px;
  }
  .final-score {
    height: 10vh;
    gap: 4vw;
  }
  .final-score h1 {
    font-size: min(9.4vh, 19vw);
  }
  .final-score.lap h1 {
    font-size: min(6.45vh, 11.2vw);
  }
  .final-score.points h1 {
    font-size: min(7.9vh, 15vw);
  }
  .final-score .won {
    font-size: 13px;
    gap: 0;
  }
  .won svg {
    width: 2em;
    height: 2em;
  }
  .pb-status {
    height: 3.4vh;
    font-size: 14px;
  }
  .finish-stats {
    margin-top: 1.4vh;
  }
  .finish-stats div {
    height: 5vh;
  }
  .splits {
    justify-content: space-between;
    gap: 0.4em;
    font-size: clamp(12px, 2.8vw, 14px);
    margin-top: 1.2vh;
  }
  .xp-summary {
    margin: 2.6vh 0 3.1vh;
  }
  .finish-actions .action {
    height: clamp(46px, 6vh, 65px);
    font-size: clamp(14px, 3.4vw, 18px);
  }
}
@media (max-width: 755px) {
  .result-caption {
    letter-spacing: 0;
    gap: 0.42em;
  }
  .finish-actions button svg {
    display: none;
  }
  .finish-stats div,
  .finish-stats dd {
    font-size: clamp(12px, 2vw, 14px);
  }
  .finish-stats div:nth-child(odd) {
    padding-right: 4%;
  }
  .finish-stats div:nth-child(even) {
    padding-left: 4%;
  }
  .cut-list button {
    flex-direction: column;
    line-height: 1.2;
    font-size: 13px;
  }
  .splits b {
    margin: 0;
  }
  .results:lang(en) .finish-stats dt,
  .results:lang(en) .pb-status {
    font-size: 15px;
  }
}
@media (max-width: 665px) {
  .results .result-caption {
    font-size: 13px;
  }
  .results:lang(en) .result-caption {
    font-size: 15px;
    gap: 0.28em;
  }
  .result-panel {
    max-width: 100%;
  }
  .finish-stats div,
  .finish-stats dd {
    font-size: 13px;
  }
  .pb-status {
    font-size: 13px;
  }
  .xp-earned {
    font-size: 12px;
  }
  .sector-times button {
    font-size: 12px;
  }
}
@media (max-width: 365px), (max-width: 620px) and (min-aspect-ratio: 27/25) {
  .finish-stats div,
  .finish-stats dd {
    font-size: 12px;
  }
  .results:lang(en) .finish-stats dt {
    font-size: 14px;
  }
  .splits {
    font-size: 11px;
  }
  .splits.sector-times {
    gap: 3px;
  }
  .sector-times button {
    font-size: 11.5px;
  }
  .xp-earned b {
    font-size: 13px;
  }
  .xp-earned {
    font-size: 11px;
  }
  .final-score .won {
    font-size: 12px;
  }
  .finish-actions button {
    letter-spacing: 0;
  }
}
@media (min-aspect-ratio: 27/25) and (max-height: 485px) {
  .result-panel {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    min-height: 100%;
  }
  .result-caption {
    margin-top: 4px;
  }
  .final-score {
    height: 14vh;
  }
  .finish-stats {
    margin-top: 4px;
  }
  .finish-stats div {
    height: 8.1vh;
  }
  .xp-summary {
    margin: 2.1vh 0;
  }
  .finish-bar {
    line-height: 1.24;
  }
}
@media (max-height: 352px) and (min-aspect-ratio: 27/25) {
  .results {
    --result-button: 44px;
  }
  .results .finish-actions .action,
  .results .replay-link {
    min-height: 44px;
  }
  .finish-bar {
    font-size: 13px;
  }
  .result-caption {
    margin-top: 3px;
  }
  .finish-stats {
    margin-top: 4px;
  }
  .finish-stats div {
    height: 26px;
  }
  .final-score {
    height: 44px;
  }
  .final-score h1 {
    font-size: 42px;
  }
  .result-caption {
    line-height: 1.15;
  }
  .results:lang(en) .result-caption {
    line-height: 1.05;
  }
  .xp-summary {
    margin: 6px 0;
  }
}
@media (max-height: 310px) and (min-aspect-ratio: 27/25) {
  .finish-bar {
    display: none;
  }
}
/* Six replay targets need three full rows. On short screens place the
   finishing position alongside the summary to keep the actions in reach. */
@media (max-height: 485px) and (min-aspect-ratio: 27/25) {
  .rift-results:has(.rift-split:nth-child(3)) .result-panel {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    grid-template-rows: auto auto auto auto 1fr auto;
    column-gap: 10px;
    align-items: center;
    width: min(60vw, max(368px, 48vw));
  }
  .rift-results .finish-bar,
  .rift-results .finish-stats,
  .rift-results .rift-recap,
  .rift-results .finish-actions {
    grid-column: 1 / -1;
  }
  .rift-results .final-score {
    grid-area: 2 / 1 / 4;
  }
  .rift-results .result-caption {
    grid-row: 2;
  }
  .rift-results .pb-status {
    grid-row: 3;
  }
  .rift-results .result-caption,
  .rift-results .pb-status {
    grid-column: 2;
    margin-block: 0;
    gap: 0.4em;
    letter-spacing: 0;
    font-size: 13px;
  }
  .rift-results:lang(en) .result-caption,
  .rift-results:lang(en) .pb-status {
    font: 650 15px / 1.08 var(--condensed);
  }
}
@media (max-height: 700px) and (max-aspect-ratio: 27/25) {
  .rift-results:has(.rift-split:nth-child(3)) {
    background: linear-gradient(0deg, #050915 6%, #070b19f2 53%, #070b19cf 72%, transparent 83%, #070b196b);
  }
}
@media (max-height: 365px) and (min-aspect-ratio: 27/25) {
  .rift-results:has(.rift-split:nth-child(3)) .finish-bar {
    display: none;
  }
  .rift-results:has(.rift-split:nth-child(3)) .finish-stats div {
    height: 23px;
  }
  .rift-results:lang(en) .result-caption,
  .rift-results:lang(en) .pb-status {
    font-size: 14px;
  }
}
</style>
