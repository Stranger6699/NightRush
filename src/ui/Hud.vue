<script setup lang="ts">
import { computed } from 'vue'
import {
  Pause,
  Timer,
  Trophy,
  Camera,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Zap,
  CornerUpLeft,
  CornerUpRight,
  AlertTriangle,
} from '@lucide/vue'
import { useSession } from '../session'
import { clamp, intText, timeText, two } from '../game/math'
import { bestFor } from '../game/profile'
import type { Button } from '../game/controls'
import TrackMap from './TrackMap.vue'
import Tacho from './Tacho.vue'
import Flag from './Flag.vue'
const game = useSession()
const { profile: p, state, pulse } = game
const race = game.race.value!
const track = race.track
const mode = race.setup.mode
const best = bestFor(p, race.setup.course, mode)
const touch = computed(() => state.device === 'touch')
const hud = computed(() => {
  const frame = pulse.value
  const car = race.player
  const speed = car.kmh
  const ranks = [...race.all].sort((a, b) => (a.finish && b.finish ? a.finish - b.finish : b.s - a.s))
  const offset = clamp(race.position - 2, 0, Math.max(0, ranks.length - 3))
  const guide = track.nextTurn(car.s, clamp(car.speed * 2.11, 55, 164))
  return {
    frame,
    pos: race.position,
    lap: race.lap,
    speed,
    gear: car.gear,
    rpm: car.rpm,
    nitro: car.nitro,
    boost: car.boosting || car.padBoost > 0.04,
    draft: race.draft > 0.45 && !car.boosting && car.padBoost <= 0 && car.nitro < 99.95,
    clock: timeText(race.elapsed),
    lapTime: timeText(race.timeInLap),
    bestLap: race.bestLap ? timeText(race.bestLap) : '––:––.–––',
    progress: clamp(car.s / race.length),
    distance: Math.max(0, race.length - car.s),
    score: race.score,
    chain: Math.round(race.chain * race.combo),
    combo: race.combo.toFixed(1),
    bank: race.driftTimer / 1.35,
    ghost: race.ghostActive ? (race.ghostDelta >= 0 ? '+' : '') + race.ghostDelta.toFixed(2) + ' s' : '',
    guide: guide && speed > 50 && guide.d >= 10 ? guide : null,
    wrong: race.wrongWay,
    early: race.elapsed < 7,
    ready: race.elapsed < 1 || speed < 3,
    ranks: ranks
      .slice(offset, offset + 3)
      .map((v, i) => ({ id: v.id, name: v.id === 0 ? p.name : v.name, n: offset + i + 1, delta: v.s - car.s })),
  }
})
const count = computed(() => Math.min(3, Math.ceil(state.countdown)))
function hold(e: PointerEvent, key: Button) {
  game.hold(e, key)
}
</script>
<template>
  <main data-page class="page hud" :class="{ touch, 'hud-ready': count > 0 }">
    <section class="hud-rank">
      <div v-if="mode === 'race'" class="counters">
        <div>
          <small>排名</small>
          <b>{{ hud.pos }}</b>
          <em>/ {{ race.all.length }}</em>
        </div>
        <div>
          <small>圈数</small>
          <b>{{ hud.lap }}</b>
          <em>/ {{ race.laps }}</em>
        </div>
      </div>
      <div v-else class="solo-figure">
        <small>{{ mode === 'time' ? '计时挑战' : '漂移挑战' }}</small>
        <b v-if="mode === 'time'">
          {{ Math.floor(100 * hud.progress) }}
          <em>%</em>
        </b>
        <b v-else>
          {{ intText(hud.score) }}
          <em>PTS</em>
        </b>
      </div>
      <div v-if="mode === 'race'" class="rankings">
        <div v-for="v in hud.ranks" :key="v.id" :class="{ self: v.id === 0 }">
          <i>{{ two(v.n) }}</i>
          <span>{{ v.name }}</span>
          <small v-if="v.id !== 0">{{ v.delta > 0 ? '+' : '' }}{{ Math.round(v.delta) }} m</small>
          <span v-else class="you">你</span>
        </div>
      </div>
      <div v-else-if="hud.ghost" class="time-gap" :class="{ ahead: race.ghostDelta <= 0 }">
        幽灵车 {{ hud.ghost }}
      </div>
      <div v-else class="target-goal">
        <Trophy />
        金牌 {{ mode === 'time' ? timeText(track.course.targets[0]) : intText(track.course.scores[0]) }}
      </div>
    </section>
    <div class="hud-progress">
      <div class="race-line">
        <i :style="{ transform: 'scaleX(' + hud.progress + ')' }"></i>
        <span v-for="n in race.laps - 1" :key="n" :style="{ left: (100 * n) / race.laps + '%' }"></span>
        <em :style="{ left: 100 * hud.progress + '%' }"></em>
        <Flag />
      </div>
    </div>
    <section class="hud-tr">
      <div class="timing">
        <div class="race-clock">
          <Timer />
          {{ hud.clock }}
        </div>
        <span v-if="mode === 'race'">
          本圈
          <b>{{ hud.lapTime }}</b>
        </span>
        <span v-if="mode === 'race' && race.laps > 1">
          最佳
          <b>{{ hud.bestLap }}</b>
        </span>
        <span v-if="mode !== 'race'">
          最佳
          <b>{{ best ? (mode === 'time' ? timeText(best.time) : intText(best.value)) : '––' }}</b>
        </span>
      </div>
      <button class="icon-button" title="暂停 (Esc)" aria-label="暂停" @click="game.pause()">
        <Pause fill="currentColor" />
      </button>
    </section>
    <section v-if="!count && state.go === 0" class="race-alert">
      <div v-if="hud.wrong" class="turn wrong">
        <AlertTriangle />
        逆行
        <kbd v-if="!touch">R</kbd>
        复位
      </div>
      <div v-else-if="hud.chain" class="drifting">
        <b>+{{ intText(hud.chain) }}</b>
        <em>×{{ hud.combo }}</em>
        <i :style="{ transform: 'scaleX(' + hud.bank + ')' }"></i>
      </div>
      <div v-else-if="state.notice" class="notice" :key="state.notice.until">
        <strong>{{ state.notice.text }}</strong>
        <span>{{ state.notice.detail.startsWith('P') ? 'P' + hud.pos : state.notice.detail }}</span>
      </div>
      <div v-else-if="hud.guide" class="turn">
        <component :is="hud.guide.k > 0 ? CornerUpRight : CornerUpLeft" />
        <b>{{ Math.round(hud.guide.d / 5) * 5 }}</b>
        m
      </div>
    </section>
    <div class="hud-map">
      <TrackMap :index="race.setup.course" :race="race" :pulse="hud.frame" />
      <div class="road-info">
        <Flag />
        {{ track.course.name }}
        <span>{{ (hud.distance / 1000).toFixed(2) }} km</span>
      </div>
    </div>
    <div class="instrument">
      <Tacho
        :speed="hud.speed"
        :rpm="hud.rpm"
        :gear="hud.gear"
        :nitro="hud.nitro"
        :boost="hud.boost"
        :draft="hud.draft"
      />
    </div>
    <div v-if="count > 0 || state.go > 0" class="ready" :class="{ start: !count }">
      <div class="start-lights"><i v-for="n in 3" :key="n" :class="{ lit: n <= 4 - count }"></i></div>
      <b :key="count">{{ count || 'GO' }}</b>
    </div>
    <div v-if="!touch && (hud.early || hud.ready)" class="drive-hints hints">
      <template v-if="state.device === 'pad'">
        <span>
          <kbd>RT</kbd>
          油门
        </span>
        <span>
          <kbd>LT</kbd>
          刹车
        </span>
        <span>
          <kbd>X</kbd>
          漂移
        </span>
        <span>
          <kbd>LB</kbd>
          氮气
        </span>
      </template>
      <template v-else>
        <span>
          <kbd>W</kbd>
          油门
        </span>
        <span>
          <kbd>A</kbd>
          <kbd>D</kbd>
          转向
        </span>
        <span>
          <kbd>S</kbd>
          刹车
        </span>
        <span>
          <kbd>Space</kbd>
          漂移
        </span>
        <span>
          <kbd>Shift</kbd>
          氮气
        </span>
      </template>
    </div>
    <div v-if="touch" class="touch-controls" @contextmenu.prevent>
      <div class="touch-left">
        <button aria-label="左转" @pointerdown.prevent="hold($event, 'left')"><ChevronLeft /></button>
        <button aria-label="右转" @pointerdown.prevent="hold($event, 'right')"><ChevronRight /></button>
      </div>
      <div class="touch-right">
        <button @pointerdown.prevent="hold($event, 'brake')">刹车</button>
        <button class="accelerate" @pointerdown.prevent="hold($event, 'gas')">油门</button>
        <button @pointerdown.prevent="hold($event, 'handbrake')">漂移</button>
        <button class="nitrous" aria-label="氮气" @pointerdown.prevent="hold($event, 'nitro')">
          <Zap fill="currentColor" />
        </button>
      </div>
      <div class="touch-extra">
        <button aria-label="切换镜头" @click="game.camera()"><Camera /></button>
        <button aria-label="向后看" @pointerdown.prevent="hold($event, 'rear')">后视</button>
        <button aria-label="复位" @click="!count && race.resetCar()"><RotateCcw /></button>
      </div>
    </div>
  </main>
</template>
<style>
.hud {
  --pad: max(var(--edge), 3vw);
  color: #f8faff;
  pointer-events: none;
  text-shadow: 0 2px 8px #050812c7;
  background: linear-gradient(180deg, #020512a3, transparent 23%, transparent 70%, #02051080);
  font-weight: 650;
}
.hud button {
  pointer-events: auto;
}
.hud-rank,
.hud-tr,
.hud-map,
.instrument,
.race-alert,
.ready,
.drive-hints,
.hud-progress {
  position: absolute;
}
.hud-rank {
  top: var(--edge);
  left: var(--pad);
}
.counters {
  display: flex;
  align-items: flex-start;
  gap: calc(22 * var(--u));
}
.counters > div,
.solo-figure {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: calc(6 * var(--u));
  min-width: calc(86 * var(--u));
  position: relative;
}
.counters > div {
  width: calc(86 * var(--u));
}
.counters > div + div:before {
  content: '';
  position: absolute;
  left: calc(-16 * var(--u));
  top: 16%;
  bottom: 6%;
  width: 1px;
  background: #fcffff52;
  transform: skewX(-13deg);
}
.solo-figure {
  display: block;
}
.counters small,
.solo-figure small {
  width: 100%;
  display: block;
  letter-spacing: 0.28em;
  font-size: max(12px, calc(14 * var(--u)));
  line-height: 1.2;
  padding-left: calc(7 * var(--u));
}
.counters b,
.solo-figure b {
  font: 900 italic calc(54 * var(--u)) / 0.96 var(--display);
  color: var(--acid);
}
.counters > div + div b {
  color: white;
}
.counters em,
.solo-figure em {
  color: #e0e5f3;
  font: 700 italic calc(22 * var(--u)) var(--display);
  letter-spacing: 0.01em;
}
.rankings {
  display: grid;
  gap: calc(3 * var(--u));
  margin-top: calc(21 * var(--u));
  max-width: calc(204 * var(--u));
}
.rankings > div {
  display: flex;
  height: calc(31 * var(--u));
  align-items: center;
  padding: 0 calc(14 * var(--u)) 0 calc(9 * var(--u));
  background: linear-gradient(90deg, #05091ace, #09102573);
  clip-path: polygon(0 0, 100% 0, 96% 100%, 0 100%);
  font:
    700 italic max(12px, calc(15 * var(--u))) var(--display),
    var(--ui);
  gap: 0.76em;
}
.rankings i {
  font-weight: 900;
  opacity: 0.85;
}
.rankings span {
  max-width: calc(98 * var(--u));
  text-overflow: ellipsis;
  overflow: hidden;
  white-space: nowrap;
}
.rankings small,
.rankings .you {
  flex-shrink: 0;
  margin-left: auto;
  font:
    500 max(10px, calc(11 * var(--u))) var(--mono),
    var(--ui);
}
.rankings .self {
  background: var(--acid);
  color: #090c14;
  text-shadow: none;
}
.time-gap,
.target-goal {
  display: flex;
  align-items: center;
  gap: 0.62em;
  background: #0a1025bf;
  margin-top: calc(14 * var(--u));
  font:
    700 max(12px, calc(15 * var(--u))) var(--mono),
    var(--ui);
  padding: 0.44em 0.71em;
  color: #ffc55e;
}
.time-gap {
  color: #ff668a;
}
.time-gap.ahead {
  color: var(--acid);
}
.target-goal svg {
  width: 1em;
  height: 1em;
}
.hud-tr {
  right: var(--pad);
  top: var(--edge);
  display: flex;
  align-items: flex-start;
  gap: calc(20 * var(--u));
}
.timing {
  text-align: right;
  display: grid;
  gap: calc(6 * var(--u));
  font-variant-numeric: tabular-nums;
}
.race-clock {
  font: 900 italic calc(31 * var(--u)) var(--display);
  letter-spacing: 0.017em;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.34em;
}
.race-clock svg {
  width: 0.76em;
  height: 0.76em;
  color: var(--acid);
}
.timing span {
  font-size: max(12px, calc(14 * var(--u)));
  letter-spacing: 0.08em;
  color: #edf0ff;
}
.timing b {
  display: inline-block;
  margin-left: calc(6 * var(--u));
  font: 700 max(13px, calc(15 * var(--u))) var(--mono);
  letter-spacing: 0.01em;
}
.hud-map {
  bottom: calc(var(--edge) + 32 * var(--u));
  left: var(--pad);
  width: calc(183 * var(--u));
  height: calc(183 * var(--u));
}
.hud-map:before {
  content: '';
  position: absolute;
  inset: -30%;
  background: radial-gradient(closest-side, #02051188, transparent);
  z-index: -1;
}
.road-info {
  display: flex;
  align-items: center;
  gap: 0.34em;
  font-size: max(11px, calc(13 * var(--u)));
  letter-spacing: 0.04em;
  white-space: nowrap;
  justify-content: center;
  margin-top: calc(8 * var(--u));
}
.road-info svg {
  width: 1.23em;
  height: 1.23em;
  fill: var(--acid);
}
.road-info span {
  font: 700 max(11px, calc(13 * var(--u))) var(--mono);
  color: #d9e5fb;
  margin-left: calc(5 * var(--u));
}
.instrument {
  right: calc(var(--pad) - 25 * var(--u));
  bottom: calc(var(--edge) - 5 * var(--u));
}
.hud-progress {
  top: calc(var(--edge) + 12 * var(--u));
  width: min(31vw, 413 * var(--u));
  left: 50%;
  transform: translateX(-50%);
}
.race-line {
  height: calc(4 * var(--u));
  background: #d1dcfa57;
  position: relative;
  box-shadow: 0 1px 6px #0a0d1c90;
}
.race-line i {
  display: block;
  width: 100%;
  height: 100%;
  transform-origin: left;
  background: var(--acid);
}
.race-line span,
.race-line em {
  position: absolute;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 2px;
  height: calc(12 * var(--u));
  background: #fff7;
}
.race-line em {
  width: calc(9 * var(--u));
  height: calc(9 * var(--u));
  background: var(--acid);
  box-shadow: 0 0 9px #e4ff44bd;
  transform: translate(-50%, -50%) rotate(45deg);
}
.race-line svg {
  position: absolute;
  left: calc(100% + 10 * var(--u));
  top: 50%;
  transform: translateY(-50%);
  height: calc(18 * var(--u));
  width: calc(18 * var(--u));
}
.race-alert,
.ready,
.drive-hints {
  left: 50%;
  transform: translateX(-50%);
}
.race-alert {
  top: 13.8%;
  text-align: center;
  white-space: nowrap;
}
.notice,
.turn {
  display: flex;
  align-items: center;
  gap: 0.6em;
  padding: calc(7 * var(--u)) calc(21 * var(--u));
  background: #0b1024ce;
  clip-path: polygon(7% 0, 100% 0, 93% 100%, 0 100%);
  border-bottom: 2px solid var(--acid);
  font-size: max(13px, calc(17 * var(--u)));
  animation: slideup 0.2s var(--ease);
}
.notice span,
.turn b {
  font: 900 italic 1.18em var(--display);
  color: var(--acid);
}
.turn b {
  font-size: 1.52em;
  color: white;
}
.turn svg {
  width: 1.6em;
  height: 1.6em;
  stroke-width: 3;
  color: var(--acid);
}
.turn.wrong {
  border-color: #ff5371;
  background: #8e1422d4;
}
.turn.wrong svg {
  color: #fffded;
}
.drifting {
  display: flex;
  align-items: baseline;
  gap: 0.7em;
  font: 900 italic calc(38 * var(--u)) var(--display);
  position: relative;
}
.drifting b {
  font-weight: 900;
}
.drifting em {
  color: var(--acid);
  font-size: 0.81em;
}
.drifting i {
  background: var(--acid);
  width: 100%;
  height: 3px;
  transform-origin: left;
  position: absolute;
  bottom: -3px;
  box-shadow: 0 0 6px #000;
}
.ready {
  top: 20.5%;
  display: grid;
  justify-items: center;
  gap: calc(7 * var(--u));
  filter: drop-shadow(0 7px 19px #050717c4);
}
.ready b {
  font: 900 italic calc(119 * var(--u)) / 1 var(--display);
  animation: launch 0.8s var(--ease) both;
}
.start-lights {
  display: flex;
  gap: calc(9 * var(--u));
  transform: skewX(-15deg);
  padding: calc(6 * var(--u));
  background: #090d18cc;
}
.start-lights i {
  height: calc(10 * var(--u));
  width: calc(49 * var(--u));
  background: #e7efff2e;
}
.start-lights i.lit {
  background: #ff334f;
  box-shadow: 0 0 16px #ff3555;
}
.start .start-lights i {
  background: var(--acid);
  box-shadow: 0 0 14px #d4ff20;
}
.ready.start b {
  color: var(--acid);
}
@keyframes launch {
  from {
    transform: scale(1.38);
    opacity: 0.2;
  }
  to {
    transform: scale(1);
    opacity: 1;
  }
}
.drive-hints {
  position: absolute;
  bottom: calc(37 * var(--u));
  white-space: nowrap;
  background: #0c0e19cc;
  padding: calc(9 * var(--u)) calc(21 * var(--u));
  border: 1px solid #f0f4ff17;
  color: #fff;
  animation: appear 0.25s;
}
.touch-left,
.touch-right,
.touch-extra {
  position: absolute;
  display: flex;
  gap: 10px;
}
.touch-controls button {
  display: grid;
  place-items: center;
  min-width: 48px;
  min-height: 48px;
  touch-action: none;
  font-weight: 740;
  background: #10172cbd;
  backdrop-filter: blur(5px);
  border: 1px solid #ceefff96;
  border-radius: 14px;
}
.touch-controls button:active {
  background: #c6ff3099;
}
.touch-controls button svg {
  width: 28px;
  height: 28px;
}
.touch-left,
.touch-right {
  bottom: max(22px, env(safe-area-inset-bottom));
  align-items: flex-end;
}
.touch-left {
  left: var(--gutter);
}
.touch-right {
  right: var(--gutter);
  display: grid;
  grid-template-columns: repeat(2, 1fr);
}
.touch-left button,
.touch-right button {
  width: clamp(52px, 8vw, 90px);
  height: clamp(50px, 8vw, 79px);
}
.touch-right button:nth-child(-n + 2) {
  grid-row: 2;
}
.touch-right .accelerate {
  color: var(--acid);
  border-color: var(--acid);
}
.touch-right .nitrous {
  color: var(--ice);
  border-color: var(--ice);
}
.touch-extra {
  right: var(--gutter);
  top: calc(var(--edge) + 78 * var(--u));
  flex-direction: column;
}
.touch-extra button {
  font-size: clamp(12px, 1.6vw, 15px);
  padding: 0;
}
.touch .hud-map {
  bottom: calc(116px + 3vh);
  scale: 0.75;
  transform-origin: bottom left;
}
.touch .instrument {
  bottom: calc(158px + 4vh);
  transform-origin: bottom right;
  scale: 0.72;
}
.touch .road-info,
.touch .rankings {
  display: none;
}
</style>
