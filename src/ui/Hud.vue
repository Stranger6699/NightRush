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
  Wind,
  Siren,
  AlertTriangle,
} from '@lucide/vue'
import { useSession } from '../session'
import { clamp, intText, timeText, two } from '../game/math'
import { cutTimes, lastCut } from '../game/race'
import { bestFor } from '../game/profile'
import type { Button } from '../game/controls'
import TrackMap from './TrackMap.vue'
import Tacho from './Tacho.vue'
import Flag from './Flag.vue'
const game = useSession()
const { profile: p, state, pulse } = game
const race = game.race.value!
const track = race.track
const field = race.rivals.length > 0
const messages = computed(() => state.messages)
const arrows = [
  '',
  'M9 32V22Q9 17 13 13L24 3M13 3H24V14',
  'M7 32V18Q7 10 15 10H31M23 2L31 10L23 18',
  'M6 32V15C6 1 26 1 26 15V24M18 16L26 24L34 16',
]
const mode = race.setup.mode
const launchHints = { wait: '黄灯时按住油门', press: '现在踩油门！', held: '保持油门', normal: '正常起步' }
const best = bestFor(p, race.setup.course, mode)
const touch = computed(() => state.device === 'touch')
const hud = computed(() => {
  const frame = pulse.value
  const car = race.player
  const speed = car.kmh
  const ranks = race.order
  const offset = clamp(race.position - 2, 0, Math.max(0, ranks.length - 3))
  const practice = p.settings.coach && !state.skipped ? race.practice : undefined
  const boostKey = state.device === 'pad' ? 'LB' : touch.value ? '氮气' : 'Shift'
  const lesson =
    practice &&
    {
      follow: '跟在前车正后方',
      hold: '保持车距，积蓄氮气',
      pull: '向侧面切出尾流',
      boost: '按 ' + boostKey + ' 加速超车',
      pass: '保持加速，超过前车',
      passed: '尾流超车完成',
    }[practice]
  const gap = race.duel ? Math.round(car.s - race.rivals[0].s) : 0
  return {
    frame,
    signal: game.launchSignal,
    pos: race.position,
    lap: race.lap,
    speed,
    gear: car.gear,
    rpm: car.rpm,
    nitro: car.nitro,
    boost: car.powered,
    draft: race.draft > 0 && !car.powered && car.nitro < 100,
    lesson,
    practice,
    survivors: ranks.length,
    danger: race.danger,
    gap,
    align: race.driftExit.correcting ? '回正车头' : race.driftExit.ready ? '松手刹后回正' : '',
    clock: timeText(race.elapsed),
    lapTime: timeText(race.timeInLap),
    bestLap: race.bestLap ? timeText(race.bestLap) : '––:––.–––',
    progress: race.elimination ? clamp(race.elapsed / lastCut) : clamp(car.s / race.length),
    distance: Math.max(0, race.length - car.s),
    score: race.score,
    chain: Math.round(race.chain * race.combo),
    combo: race.combo.toFixed(1),
    bank: race.driftTimer / 1.35,
    ghost: race.ghostActive ? (race.ghostDelta >= 0 ? '+' : '') + race.ghostDelta.toFixed(2) + ' s' : '',
    guide: race.turn,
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
  <main
    data-page
    class="page hud"
    :class="{ touch, 'hud-ready': count > 0, cockpit: game.drivingCamera === 3, knockout: race.elimination }"
  >
    <section class="hud-rank">
      <div v-if="field" class="counters">
        <div>
          <small>排名</small>
          <b>{{ hud.pos }}</b>
          <em>/ {{ hud.survivors }}</em>
        </div>
        <div v-if="hud.danger" class="cut-timer" :class="{ urgent: hud.danger.seconds <= 5 }">
          <small>{{ hud.danger.final ? '最后淘汰' : '下次淘汰' }}</small>
          <b>{{ two(hud.danger.seconds) }}</b>
          <em>s</em>
        </div>
        <div v-else>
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
      <div v-if="field" class="rankings">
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
      <div v-if="race.duel" class="duel-gap" :class="{ ahead: hud.pos === 1 }">
        {{ hud.gap === 0 ? '与' : hud.gap > 0 ? '领先' : '落后' }} {{ race.rivals[0].name }}
        <b>{{ hud.gap === 0 ? '并排' : Math.abs(hud.gap) + ' m' }}</b>
      </div>
      <div v-if="messages.pass && !hud.wrong" class="pass-call event-call">
        {{ messages.pass.text }}
        <b>{{ messages.pass.detail }}</b>
      </div>
      <div v-if="!count && !hud.wrong" class="drift-area">
        <div v-if="hud.chain" class="drifting">
          <b>+{{ intText(hud.chain) }}</b>
          <em>×{{ hud.combo }}</em>
          <i :style="{ transform: 'scaleX(' + hud.bank + ')' }"></i>
        </div>
        <div v-else-if="messages.drift" class="event-call drift-call">
          {{ messages.drift.text }}
          <b>{{ messages.drift.detail }}</b>
        </div>
        <small v-if="hud.align">{{ hud.align }}</small>
      </div>
    </section>
    <div class="hud-progress">
      <div class="race-line">
        <i :style="{ transform: 'scaleX(' + hud.progress + ')' }"></i>
        <span
          v-for="n in race.elimination ? cutTimes.length - 1 : race.laps - 1"
          :key="n"
          :style="{ left: (race.elimination ? cutTimes[n - 1] / lastCut : n / race.laps) * 100 + '%' }"
        ></span>
        <em :style="{ left: 100 * hud.progress + '%' }"></em>
        <Flag />
      </div>
      <section v-if="!count" class="pace-stack">
        <div v-if="hud.wrong" class="turn wrong">
          <AlertTriangle />
          逆行
          <kbd v-if="!touch">{{ state.device === 'pad' ? 'View' : 'R' }}</kbd>
          复位
        </div>
        <div v-else-if="hud.guide" class="turn" :class="'bend-' + hud.guide.grade">
          <svg viewBox="0 0 36 36" aria-hidden="true" :style="{ transform: hud.guide.k < 0 ? 'scaleX(-1)' : '' }">
            <path
              :d="arrows[hud.guide.grade]"
              stroke="currentColor"
              stroke-width="4.3"
              stroke-linecap="round"
              stroke-linejoin="round"
              fill="none"
            />
          </svg>
          <span>{{ hud.guide.k < 0 ? '左' : '右' }}{{ ['', '缓弯', '中弯', '急弯'][hud.guide.grade] }}</span>
          <b>{{ Math.max(0, Math.round(hud.guide.distance / 5) * 5) }}</b>
          m
        </div>
        <div
          v-if="hud.danger && hud.danger.seconds <= 5"
          class="cut-warning"
          :class="{ danger: !hud.danger.driver.id }"
        >
          <Siren />
          <strong>{{ hud.danger.driver.name }} 末位</strong>
          <span>距安全位 {{ Math.ceil(hud.danger.gap) }} m</span>
        </div>
        <template v-else-if="!hud.wrong">
          <div
            v-if="messages.skill && !state.go"
            class="event-call skill-call"
            :class="{ success: messages.skill.priority > 1 }"
          >
            <strong>{{ messages.skill.text }}</strong>
            {{ messages.skill.detail }}
          </div>
          <div v-else-if="messages.notice" class="notice" :key="messages.notice.until">
            <strong>{{ messages.notice.text }}</strong>
            <span>{{ messages.notice.detail }}</span>
          </div>
        </template>
      </section>
    </div>
    <section class="hud-tr">
      <div class="timing">
        <div class="race-clock">
          <Timer />
          {{ hud.clock }}
        </div>
        <span v-if="field && !race.elimination">
          本圈
          <b>{{ hud.lapTime }}</b>
        </span>
        <span v-if="field && !race.elimination && race.laps > 1">
          最佳
          <b>{{ hud.bestLap }}</b>
        </span>
        <span v-if="!field">
          最佳
          <b>{{ best ? (mode === 'time' ? timeText(best.time) : intText(best.value)) : '––' }}</b>
        </span>
      </div>
      <button class="icon-button" title="暂停 (Esc)" aria-label="暂停" @click="game.pause()">
        <Pause fill="currentColor" />
      </button>
    </section>
    <div v-if="game.drivingCamera !== 3" class="hud-map">
      <TrackMap :index="race.setup.course" :race="race" :pulse="hud.frame" />
      <div class="road-info">
        <Flag />
        {{ track.course.name }}
        <span v-if="race.elimination">第 {{ hud.lap }} 圈</span>
        <span v-else>{{ (hud.distance / 1000).toFixed(2) }} km</span>
      </div>
    </div>
    <div class="instrument" :class="{ 'has-gain': messages.fuel || hud.draft }">
      <Tacho
        :speed="hud.speed"
        :rpm="hud.rpm"
        :gear="hud.gear"
        :nitro="hud.nitro"
        :boost="hud.boost"
        :draft="hud.draft"
        :fuel="messages.fuel?.detail"
      />
    </div>
    <div
      v-if="count > 0 || state.go > 0"
      class="ready"
      :class="{ start: !count, window: count === 1 && (hud.signal === 'press' || hud.signal === 'held') }"
    >
      <div class="start-lights"><i v-for="n in 3" :key="n" :class="{ lit: n <= 4 - count }"></i></div>
      <b :key="count">{{ count || 'GO' }}</b>
      <div v-if="count" class="launch-hint">
        <i v-if="count === 1" :style="{ transform: 'scaleX(' + (1 - state.countdown) + ')' }"></i>
        {{ launchHints[hud.signal] }}
      </div>
      <div v-else-if="messages.skill" class="launch-hint" :class="{ perfect: messages.skill.priority > 1 }">
        {{ messages.skill.text }} · {{ messages.skill.detail }}
      </div>
    </div>
    <div v-if="hud.lesson && !hud.wrong && !(hud.danger && hud.danger.seconds <= 5)" class="draft-coach">
      <Wind />
      <span>尾流练习</span>
      <b>{{ hud.lesson }}</b>
      <button v-if="hud.practice !== 'passed'" aria-label="跳过练习" @click="state.skipped = true">
        <kbd v-if="!touch">{{ state.device === 'pad' ? '↑' : 'H' }}</kbd>
        跳过
      </button>
    </div>
    <div v-else-if="game.drivingCamera !== 3 && !touch && (hud.early || hud.ready)" class="drive-hints hints">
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
        <button aria-label="复位" @click="game.resetCar($event.timeStamp)"><RotateCcw /></button>
      </div>
    </div>
  </main>
</template>
<style>
.hud {
  --pad: max(var(--edge), 3vw);
  --pedal-width: clamp(54px, min(9vw, 14vh), 88px);
  --pedal-height: clamp(50px, min(9vw, 14vh), 78px);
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
.draft-coach,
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
.draft-coach,
.ready,
.drive-hints {
  left: 50%;
  transform: translateX(-50%);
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
  width: var(--pedal-width);
  height: var(--pedal-height);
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
  bottom: calc(2 * var(--pedal-height) + max(22px, env(safe-area-inset-bottom)) + 26px);
  transform-origin: bottom right;
  scale: 0.72;
}
.touch .road-info,
.touch .rankings {
  display: none;
}
.pace-stack {
  position: absolute;
  top: max(13px, calc(21 * var(--u)));
  left: 50%;
  transform: translateX(-50%);
  display: grid;
  justify-items: center;
  gap: max(5px, calc(8 * var(--u)));
  width: max-content;
  white-space: nowrap;
}
.turn {
  --signal: var(--acid);
  border-color: var(--signal);
  background: linear-gradient(105deg, #080e22f0, #0a1026d4);
  line-height: 1.25;
}
.turn.bend-2 {
  --signal: #ffc841;
}
.turn.bend-3 {
  --signal: #ff6471;
}
.turn:not(.wrong) svg {
  color: var(--signal);
}
.turn b {
  margin-right: -0.2em;
  min-width: 1.8em;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.event-call,
.cut-warning,
.duel-gap,
.draft-coach,
.launch-hint {
  background: linear-gradient(100deg, #070b1aee, #10182ad6);
  display: flex;
  width: max-content;
  align-items: center;
  gap: 0.62em;
  padding: 0.42em 0.8em;
  font-size: max(12px, calc(15 * var(--u)));
  white-space: nowrap;
  line-height: 1.25;
  font-variant-numeric: tabular-nums;
}
.event-call,
.duel-gap,
.cut-warning {
  border-left: 3px solid var(--acid);
  animation: slideup 0.16s var(--ease);
}
.skill-call:not(.success) {
  border-color: #96a7c3;
  color: #d7e0ef;
}
.event-call b,
.skill-call.success strong,
.duel-gap.ahead b {
  color: var(--acid);
}
.cut-warning {
  border-color: #ffb344;
  font-weight: 700;
}
.cut-warning svg {
  height: 1.3em;
  width: 1.3em;
  color: #ffb344;
}
.cut-warning.danger {
  border-color: #ff4460;
  background: #80172def;
}
.duel-gap:not(.ahead) {
  border-color: #ff6471;
}
.duel-gap:not(.ahead) b {
  color: #ff8890;
}
.counters .cut-timer {
  display: grid;
  grid-template-columns: max-content max-content;
  width: auto;
  gap: calc(6 * var(--u)) 0.3em;
}
.cut-timer small {
  grid-column: span 2;
  letter-spacing: 0.1em;
  white-space: nowrap;
}
.counters .cut-timer.urgent b,
.cut-timer.urgent em {
  color: #ff7181;
}
.duel-gap,
.pass-call,
.drift-area:not(:empty) {
  margin-top: max(5px, calc(10 * var(--u)));
}
.drift-area {
  width: max-content;
}
.drifting {
  gap: 0.32em;
  text-shadow: 0 2px 5px #05091a;
}
.drift-area small {
  display: block;
  margin-top: 0.65em;
  color: #fff;
  background: #080f23db;
  font-size: max(11px, calc(14 * var(--u)));
  padding: 0.28em 0.56em;
}
.launch-hint {
  position: relative;
  padding: 0.62em 1.1em;
  letter-spacing: 0.05em;
}
.launch-hint i {
  position: absolute;
  bottom: 0;
  height: 3px;
  background: #ffbe32;
  left: 0;
  width: 100%;
  transform-origin: left;
}
.ready.window .start-lights i:last-child {
  background: #ffca32;
  box-shadow: 0 0 18px #ffca32;
}
.ready.window .launch-hint,
.launch-hint.perfect {
  background: #ffca32;
  color: #06091a;
  text-shadow: none;
}
.launch-hint.perfect {
  background: var(--acid);
}
.draft-coach {
  bottom: calc(37 * var(--u));
  border-bottom: 2px solid var(--ice);
  padding: 0.1em 0.4em 0.1em 0.9em;
  min-height: 36px;
}
.draft-coach svg {
  width: 1.4em;
  height: 1.4em;
}
.draft-coach span,
.draft-coach svg {
  color: var(--ice);
}
.draft-coach button {
  padding: 0.45em 0.62em;
  color: #e2eaff;
  border-left: 1px solid var(--line);
}
.draft-coach button:hover {
  color: var(--acid);
}
.draft-coach kbd {
  font-size: 0.82em;
}
/* Keep the mirrors and dashboard map clear. The physical display already
   has the current gear, speed and fuel, so only show extra charging cues. */
.cockpit .instrument:not(.has-gain),
.cockpit .timing > span {
  display: none;
}
.cockpit .race-clock {
  transform: translateY(-0.33em);
}
.cockpit .tacho {
  height: calc(60 * var(--u));
}
.cockpit .tacho :is(.dial, .speed, .gear, .unit) {
  display: none;
}
.cockpit .tacho .nitro {
  background: #060a18ce;
  padding: 0.45em 0.8em;
}
.cockpit .draft-coach {
  left: auto;
  right: var(--pad);
  transform: none;
  bottom: calc(var(--edge) + 70 * var(--u));
}
.touch .draft-coach button {
  min-height: 40px;
}
</style>
