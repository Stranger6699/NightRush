<script setup lang="ts">
import { ArrowUpRight, Check, Clapperboard, Flag, House, Medal, RotateCcw, Trophy } from '@lucide/vue'
import { useSession } from '../session'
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
const stats = [
  [race.elimination ? '存活时间' : race.duel ? '对决用时' : '完赛用时', timeText(r.total)],
  isRace
    ? race.elimination
      ? ['累计赛程', intText(r.distance) + ' m']
      : race.duel
        ? ['冲线差距', (race.duelGap < 1 ? race.duelGap.toFixed(2) : intText(race.duelGap)) + ' m']
        : ['最快单圈', timeText(race.bestLap)]
    : isTime
      ? ['上次最佳', prev ? timeText(prev.time) : '—']
      : ['最高连击', intText(r.peakChain) + ' 分'],
  ['最高时速', intText(r.maxSpeed) + ' km/h'],
  isRace ? ['完成超车', intText(r.overtakes) + ' 次'] : ['漂移距离', intText(r.driftDistance) + ' m'],
]
const goal =
  r.medal < 3 && !isRace
    ? isTime
      ? timeText(track.targets[2 - r.medal], false)
      : intText(track.scores[2 - r.medal]) + ' 分'
    : ''
const medalTitle = ['完赛', '铜牌', '银牌', '金牌']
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
        {{ season ? '锦标赛 · 第 ' + (course + 1) + ' 站' : '比赛结束' }}
        <i></i>
        <b>FINISH</b>
      </div>
      <div class="result-caption">
        {{ track.name }}
        <span>·</span>
        {{ modes.find(m => m.id === mode)!.name }}
        <template v-if="isRace">
          <span>·</span>
          {{ difficultyNames[difficulty] }}
          <template v-if="!race.elimination">{{ laps }} 圈</template>
          <template v-if="race.duel">· {{ race.rivals[0].name }}</template>
        </template>
      </div>
      <div class="final-score" :class="{ lap: isTime, points: mode === 'drift' }">
        <h1 v-if="race.duel" class="duel-title">{{ win ? '胜利' : '惜败' }}</h1>
        <h1 v-else-if="isRace">
          <small>第</small>
          {{ r.position }}
          <small>名</small>
        </h1>
        <h1 v-else-if="isTime">{{ timeText(r.total) }}</h1>
        <h1 v-else>
          {{ intText(r.score) }}
          <small>分</small>
        </h1>
        <span v-if="r.medal" class="won" :class="'medal-' + r.medal">
          <Medal />
          {{ medalTitle[r.medal] }}
        </span>
      </div>
      <div class="pb-status">
        <b v-if="season">
          <Trophy />
          {{ ended ? '最终排名' : '总排名' }} 第 {{ rank }} 名
        </b>
        <b v-else-if="reward.record">
          <Trophy />
          {{ prev ? '刷新个人最佳' : (race.elimination || race.duel) && !win ? '首次参赛' : '首次完赛' }}
        </b>
        <span v-else>
          个人最佳　{{
            isRace ? '第 ' + prev!.value + ' 名' : isTime ? timeText(prev!.time) : intText(prev!.value) + ' 分'
          }}
        </span>
        <span v-if="season">本站 +{{ points[r.position - 1] }} 积分</span>
        <span v-else-if="race.elimination">{{ win ? '最后幸存者' : '第 ' + cuts.length + ' 轮出局' }}</span>
        <span v-else-if="race.duel">{{ win ? '率先冲线' : race.rivals[0].name + ' 率先冲线' }}</span>
        <span v-else-if="delta" :class="{ faster: +delta < 0 }">{{ +delta > 0 ? '+' : '' }}{{ delta }} s</span>
        <span v-else-if="goal">{{ medalTitle[r.medal + 1] }}目标　{{ goal }}</span>
        <span v-else-if="!r.hits">
          <Check />
          零碰撞
        </span>
      </div>
      <dl class="finish-stats">
        <div v-for="[label, v] in stats" :key="label">
          <dt>{{ label }}</dt>
          <dd>{{ v }}</dd>
        </div>
      </dl>
      <div v-if="race.duel" class="splits duel-decision">
        <button v-if="pass" @click="game.openReplay(pass.time)">
          <Clapperboard />
          {{ pass.type === 'pass' ? '关键超车' : '被反超' }} · {{ timeText(pass.time) }} ·
          {{ intText(pass.distance) }} m
        </button>
        <span v-else>{{ win ? '你' : race.rivals[0].name }} 从发车一直领先</span>
      </div>
      <div v-else-if="race.elimination" class="splits cut-list">
        <button
          v-for="cut in cuts"
          :key="cut.driver"
          @click="game.openReplay(cut.time)"
          :title="cut.time + ' 秒淘汰，点击回放'"
        >
          <small>P{{ cut.value }}</small>
          {{ race.all.find(v => v.id === cut.driver)?.name }}
        </button>
      </div>
      <div class="splits" v-else-if="isRace && laps > 1">
        <span v-for="(t, i) in r.lapTimes" :key="i" :class="{ fastest: t === race.bestLap }">
          L{{ i + 1 }}
          <b>{{ timeText(t) }}</b>
        </span>
      </div>
      <div class="splits sector-times" v-else-if="isTime">
        <button
          v-for="(t, i) in sectors"
          :key="i"
          :class="{ lost: t.worst }"
          :disabled="t.delta === undefined"
          @click="game.openReplay(t.start)"
          :title="t.delta === undefined ? '本圈分段' : '回放 S' + (i + 1) + ' 起点前 3 秒'"
        >
          <span>
            S{{ i + 1 }}
            <b>{{ timeText(t.duration) }}</b>
          </span>
          <small v-if="t.delta !== undefined" :class="{ gain: t.delta <= 0 }">
            <Clapperboard v-if="t.worst" />
            {{ t.delta > 0 ? '+' : '' }}{{ t.delta.toFixed(3) }} s
          </small>
        </button>
      </div>
      <div class="xp-summary">
        <div class="xp-label">
          <b>{{ reward.levelUp ? '升级　' : '' }}LV. {{ two(level(p)) }}</b>
          <span>+{{ reward.xp }} XP</span>
          <span>{{ p.xp % 1000 }} / 1000 XP</span>
        </div>
        <div class="level-line"><i :style="{ width: (p.xp % 1000) / 10 + '%' }"></i></div>
      </div>
      <nav class="finish-actions">
        <button v-if="season" class="action primary" data-default @click="game.leave('cup')">
          <Trophy />
          {{ ended ? '赛季结算' : '查看积分榜' }}
        </button>
        <template v-else>
          <button class="action primary" data-default @click="game.start()">
            <RotateCcw />
            再跑一次
          </button>
          <button class="action" @click="game.leave('events')">
            <ArrowUpRight />
            选择赛事
          </button>
        </template>
        <button class="action" @click="game.leave()">
          <House />
          主菜单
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
      赛事回放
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
</style>
