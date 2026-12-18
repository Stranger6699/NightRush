<script setup lang="ts">
import { ArrowUpRight, Check, Clapperboard, Flag, House, Medal, RotateCcw, Trophy } from '@lucide/vue'
import { useSession } from '../session'
import { cars, courses, difficultyNames, modes } from '../game/catalog'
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
const isRace = mode === 'race',
  isTime = mode === 'time'
const car = cars[r.model]
const track = courses[course]
const prev = reward.prev
const stats = [
  ['完赛用时', timeText(r.total)],
  isRace
    ? ['最快单圈', timeText(race.bestLap)]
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
const delta = prev && (isTime || (isRace && prev.value === r.value)) ? (r.total - prev.time).toFixed(3) : ''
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
          {{ difficultyNames[difficulty] }} {{ laps }} 圈
        </template>
      </div>
      <div class="final-score" :class="{ lap: isTime, points: mode === 'drift' }">
        <h1 v-if="isRace">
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
          {{ prev ? '刷新个人最佳' : '首次完赛' }}
        </b>
        <span v-else>
          个人最佳　{{
            isRace ? '第 ' + prev!.value + ' 名' : isTime ? timeText(prev!.time) : intText(prev!.value) + ' 分'
          }}
        </span>
        <span v-if="season">本站 +{{ points[r.position - 1] }} 积分</span>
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
      <div class="splits" v-if="isRace && laps > 1">
        <span v-for="(t, i) in r.lapTimes" :key="i" :class="{ fastest: t === race.bestLap }">
          L{{ i + 1 }}
          <b>{{ timeText(t) }}</b>
        </span>
      </div>
      <div class="splits" v-else-if="isTime">
        <span v-for="(t, i) in race.sectors" :key="i">
          S{{ i + 1 }}
          <b>{{ timeText(t - (race.sectors[i - 1] ?? 0)) }}</b>
        </span>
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
