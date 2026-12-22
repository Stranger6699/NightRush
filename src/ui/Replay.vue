<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  Camera,
  ListVideo,
  X,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
} from '@lucide/vue'
import { useSession } from '../session'
import { dreamRoute, dreamStage, label, t } from '../i18n'
import { intText, timeText, two } from '../game/math'
import { courses } from '../game/catalog'
import { replayCameras } from '../graphics/replayCamera'
import TopBar from './TopBar.vue'
import MenuScroll from './MenuScroll.vue'
import OrbitSurface from './OrbitSurface.vue'
import DreamCalls from './DreamCalls.vue'
import HazardCall from './HazardCall.vue'
import { dreamReadout } from './dreamHud'
import RiftCall from './RiftCall.vue'
import { riftReadout } from './riftHud'

const game = useSession()
const tape = game.tape!
const play = game.playback
const percent = computed(() => (100 * (play.time - tape.start)) / (tape.end - tape.start || 1))
const speed = computed(() => {
  void play.time
  return tape.view.player.kmh
})
const race = game.race.value!
const hazard = computed(() => {
  void play.time
  return tape.view.hazard
})
const dream = computed(() => {
  void play.time
  return dreamReadout(tape.view, game.profile.settings.minimalMotion)
})
const rift = computed(() => {
  void play.time
  return riftReadout(tape.view)
})
const moments = computed(() =>
  race.events
    .flatMap(e => {
      if (e.time < tape.start || e.time > tape.end || e.type === 'miss') return []
      const who = label(race.all.find(d => d.id === e.driver)?.name)
      const gap = race.dream ? t('断口 ', 'Gap ') + two(Math.abs(e.value)) + ' · ' : ''
      const name = {
        launch: t('完美起步', 'Perfect Start'),
        exit: t('完美出弯', 'Perfect Exit'),
        impact: e.value > 0.28 ? t('重撞', 'Heavy crash') : '',
        draft: e.value >= 0.1 ? t('尾流', 'Slipstream') + ' · ' + who : '',
        pass: t('超越 ', 'Passed ') + who,
        lostLead: who + t(' 反超', ' takes the lead'),
        pad: t('加速带', 'Boost pad'),
        sector: t('分段 S', 'Sector ') + (((e.value - 1) % 3) + 1),
        elimination: who + t(' 淘汰 · P', ' out · P') + e.value,
        drift: t('漂移结算', 'Drift scored'),
        turn: e.value < 0 ? t('左弯', 'Left turn') : t('右弯', 'Right turn'),
        rock: t('落石', 'Rockfall'),
        ice: t('全幅结冰', 'Ice across the road'),
        avalanche: t('山顶雪崩', 'Summit avalanche'),
        dreamWall: label('第一次上墙'),
        dreamGap: label('断口选线') + ' · ' + two(e.value),
        dreamRoute: gap + dreamRoute(e.value < 0 ? 'left' : 'right'),
        dreamFall: gap + (e.value < 0 ? t('手动复位', 'Reset') : t('失足', 'Fall')),
        dreamReset: e.value ? gap + t('救援完成', 'Rescued') : t('车辆复位', 'Car reset'),
        dreamRadio: e.value === 4 ? '' : t('蓝色灯牌', 'Blue sign') + ' · ' + dreamStage(e.value),
        dreamWake: label('醒来'),
        rift: t('穿越至 ', 'Rift to ') + label(courses[e.value]?.name),
      }[e.type]
      return name ? [{ name, time: e.time, distance: e.distance }] : []
    })
    .sort((a, b) => a.time - b.time)
)
const sheet = ref<HTMLElement>()
// A long tape can contain dozens of turns and passes. Open the list near
// the current frame, keeping the complete chronological list accessible.
const nearest = computed(() =>
  moments.value.reduce(
    (best, m, i, all) => (Math.abs(m.time - play.time) < Math.abs(all[best].time - play.time) ? i : best),
    0
  )
)
watch(sheet, panel => panel?.querySelector('[data-default]')?.scrollIntoView({ block: 'center' }), {
  flush: 'post',
})
function reveal() {
  if (play.moments) game.showMoments(false)
  play.ui = true
}
function jump(time: number) {
  game.showMoments(false)
  game.seekReplay(time)
  game.sound('select')
}
const rates = [0.25, 0.5, 1, 1.5, 2]
function setRate(rate: number) {
  play.rate = rate
  game.sound('change')
}
let scrub: { pointer: number; resume: boolean } | undefined
function startSeek(e: PointerEvent) {
  if (e.button !== 0 || scrub) return
  scrub = { pointer: e.pointerId, resume: play.playing }
  play.playing = false
  ;(e.currentTarget as HTMLInputElement).setPointerCapture(e.pointerId)
}
function endSeek(e: PointerEvent) {
  if (!scrub || scrub.pointer !== e.pointerId) return
  play.playing = scrub.resume && play.time < tape.end
  scrub = undefined
}
function seek(e: Event) {
  game.seekReplay(Number((e.target as HTMLInputElement).value))
}
</script>
<template>
  <main class="page screen replay" :class="{ clean: !play.ui }" data-page @click.self="reveal">
    <OrbitSurface v-if="play.camera === 4" @tap="reveal" />
    <template v-if="play.ui">
      <template v-if="!play.moments">
        <TopBar title="赛事回放" en="Replay">
          <div class="angle-select" role="group" :aria-label="t('回放镜头', 'Replay camera')">
            <button
              :title="t('上一个镜头', 'Previous camera')"
              :aria-label="t('上一个镜头', 'Previous camera')"
              @click="game.changeShot(-1)"
            >
              <ChevronLeft />
            </button>
            <button :title="t('切换回放镜头', 'Switch replay camera') + ' (C)'" @click="game.changeShot()">
              {{ label(replayCameras[play.camera]) }}
            </button>
            <button
              :title="t('下一个镜头', 'Next camera')"
              :aria-label="t('下一个镜头', 'Next camera')"
              @click="game.changeShot()"
            >
              <ChevronRight />
            </button>
          </div>
          <button
            class="icon-button"
            :title="t('拍照模式', 'Photo Mode') + ' (V)'"
            :aria-label="t('拍照模式', 'Photo Mode')"
            @click="game.go('photo')"
          >
            <Camera />
          </button>
          <button
            class="icon-button"
            :title="t('隐藏界面', 'Hide UI') + ' (U)'"
            :aria-label="t('隐藏界面', 'Hide UI')"
            @click="play.ui = false"
          >
            <EyeOff />
          </button>
        </TopBar>
        <div v-if="dream" class="dream-calls replay-calls">
          <DreamCalls :frame="dream" />
        </div>
        <div v-else-if="rift?.approach" class="replay-calls">
          <RiftCall :approach="rift.approach" />
        </div>
        <div v-else-if="hazard" class="replay-calls">
          <HazardCall :warning="hazard" />
        </div>
        <footer class="replay-controls">
          <div class="replay-readout">
            <span>
              <i :class="{ active: play.playing }"></i>
              <template v-if="dream">
                <b class="replay-position">{{ t('第 ' + dream.position + ' 名', 'P' + dream.position) }}</b>
                <span class="replay-course">{{ label(tape.view.track.course.name) + ' · ' }}</span>
                {{ two(tape.view.lap) }} · {{ dream.stage }}
              </template>
              <template v-else>
                {{ label(tape.view.track.course.name) }}
                <b v-if="rift" class="replay-position">· {{ rift.percent }}%</b>
                <span v-if="tape.view.storm">· {{ label('危险模式') }}</span>
              </template>
              <em>{{ tape.start > 0 ? t('保留最近 ', 'Last ') + timeText(tape.end - tape.start, false) : '' }}</em>
            </span>
            <button v-if="moments.length" class="moment-open" @click="game.showMoments(true)">
              <ListVideo />
              {{ t('关键时刻', 'Highlights') }}
            </button>
            <span class="replay-speed">
              <b>{{ speed }}</b>
              KM/H
            </span>
          </div>
          <div class="replay-time">
            <span>{{ timeText(play.time) }}</span>
            <input
              type="range"
              :aria-label="t('回放进度', 'Replay progress')"
              :min="tape.start"
              :max="tape.end"
              :value="play.time"
              :style="{ '--amount': percent + '%' }"
              step="any"
              :aria-valuetext="timeText(play.time)"
              @pointerdown="startSeek"
              @pointerup="endSeek"
              @pointercancel="endSeek"
              @lostpointercapture="endSeek"
              @input="seek"
            />
            <span>{{ timeText(tape.end) }}</span>
          </div>
          <div class="replay-buttons">
            <div class="rates" role="group" :aria-label="t('播放速度', 'Playback speed')">
              <button v-for="rate in rates" :key="rate" :aria-pressed="play.rate === rate" @click="setRate(rate)">
                {{ rate }}×
              </button>
            </div>
            <div class="replay-transport">
              <button
                :title="t('后退 5 秒', 'Back 5 seconds')"
                :aria-label="t('后退 5 秒', 'Back 5 seconds')"
                @click="game.seekReplay(play.time - 5)"
              >
                <RotateCcw />
                <b>5</b>
              </button>
              <button
                class="play-toggle"
                data-default
                :aria-label="play.playing ? t('暂停回放', 'Pause replay') : t('播放回放', 'Play replay')"
                @click="game.toggleReplay()"
              >
                <Pause v-if="play.playing" fill="currentColor" />
                <Play v-else fill="currentColor" />
              </button>
              <button
                :title="t('前进 5 秒', 'Forward 5 seconds')"
                :aria-label="t('前进 5 秒', 'Forward 5 seconds')"
                @click="game.seekReplay(play.time + 5)"
              >
                <RotateCw />
                <b>5</b>
              </button>
            </div>
            <div class="hints" v-if="game.state.device === 'keys'">
              <span>
                <kbd>C</kbd>
                {{ t('镜头', 'Camera') }}
              </span>
              <span>
                <kbd>X</kbd>
                {{ t('保存照片', 'Save Photo') }}
              </span>
            </div>
          </div>
        </footer>
      </template>
      <section v-else ref="sheet" class="moment-sheet" :aria-label="t('关键时刻', 'Highlights')">
        <header>
          <ListVideo />
          {{ t('关键时刻', 'Highlights') }}
          <span class="moment-count">{{ moments.length }}</span>
          <button
            class="icon-button"
            :aria-label="t('关闭关键时刻', 'Close highlights')"
            @click="game.showMoments(false)"
          >
            <X />
          </button>
        </header>
        <MenuScroll data-stack class="moment-list">
          <button
            v-for="(m, i) in moments"
            :key="i"
            :data-default="i === nearest ? '' : undefined"
            @click="jump(m.time)"
          >
            <b>{{ timeText(m.time) }}</b>
            {{ m.name }}
            <small>{{ intText(m.distance) }} m</small>
          </button>
        </MenuScroll>
      </section>
    </template>
    <button v-else class="photo-reveal icon-button" :aria-label="t('显示界面', 'Show UI')" @click="play.ui = true">
      <Eye />
    </button>
  </main>
</template>
<style>
.replay {
  --tap: clamp(46px, calc(52 * var(--u)), 78px);
  justify-content: space-between;
  text-shadow: 0 2px 8px #000b;
}
.replay:not(.clean) {
  background: linear-gradient(#040716a1, transparent 20%, transparent 70%, #050818eb);
}
.replay-calls {
  position: absolute;
  left: 50%;
  top: calc(var(--edge) + max(50px, 55 * var(--u)));
  transform: translateX(-50%);
  display: grid;
  width: max-content;
  justify-items: center;
  gap: 5px;
  pointer-events: none;
}
@media (max-height: 375px) {
  .replay-calls:has(.dream-gap) .dream-turn {
    display: none;
  }
}
@media (max-height: 290px) {
  .replay-calls {
    display: none;
  }
}
.angle-select,
.replay-time,
.replay-readout,
.replay-buttons,
.rates,
.replay-transport {
  display: flex;
  align-items: center;
}
.angle-select {
  background: #080d1bc9;
  backdrop-filter: blur(6px);
  height: var(--tap);
  box-shadow: inset 0 0 0 1px var(--line);
  font-weight: 710;
}
.angle-select button {
  display: grid;
  place-items: center;
  height: 100%;
  width: var(--tap);
  padding: 0;
  background: #13233a70;
}
.angle-select button:nth-child(2) {
  width: max(88px, 6.6em);
  background: transparent;
  letter-spacing: 0.08em;
  font-size: max(14px, calc(15 * var(--u)));
}
.angle-select:lang(en) button:nth-child(2) {
  padding-inline: 0;
  letter-spacing: normal;
}
.replay-readout:lang(en) {
  letter-spacing: 0.02em;
  gap: 0.8em;
}
.replay-position {
  margin-right: 0.6em;
  white-space: nowrap;
  color: var(--acid);
}
@media (max-width: 720px) {
  .replay-course {
    display: none;
  }
}
@media (max-width: 400px) {
  .replay-readout:lang(en) > span:first-child {
    flex: 1;
    font-family: var(--condensed);
    line-height: 1.15;
  }
  .replay-readout:lang(en) .replay-speed {
    text-align: right;
    width: 4em;
  }
  .replay-readout:lang(en) .replay-speed b {
    margin: 0;
  }
}

.replay-controls {
  position: relative;
}
.replay-readout,
.replay-buttons {
  justify-content: space-between;
}
.replay-readout {
  font-size: max(13px, calc(16 * var(--u)));
  font-weight: 720;
  letter-spacing: 0.08em;
}
.replay-readout i {
  display: inline-block;
  width: 0.59em;
  height: 0.59em;
  border-radius: 50%;
  margin-right: 0.79em;
  background: var(--soft);
}
.replay-readout i.active {
  background: var(--pink);
  box-shadow: 0 0 10px #ff366cac;
}
.replay-readout em {
  font-size: 0.8em;
  color: #ddd;
  margin-left: 0.65em;
}
.moment-open,
.moment-sheet header,
.moment-list > button {
  display: flex;
  align-items: center;
  gap: 0.65em;
  font-family: var(--ui);
}
.moment-open {
  font-size: max(14px, calc(15 * var(--u)));
  min-height: var(--tap);
  border: 1px solid #93b0d94a;
  color: var(--acid);
  background: #0d162bbd;
  padding: 0.55em 0.9em;
}
.moment-open svg {
  width: 1.3em;
  height: 1.3em;
}
.moment-sheet {
  position: relative;
  align-self: flex-end;
  display: flex;
  flex-direction: column;
  width: min(100%, max(388px, min(54vw, 560px)));
  height: 100%;
  max-height: 100%;
  background: #080e20ed;
  border-top: 3px solid var(--acid);
  padding: 0 max(12px, 1vw) max(12px, 1vw);
}
.moment-sheet header {
  font-weight: 800;
  padding: 0.7em 0.4em;
  color: var(--acid);
}
.moment-sheet header button,
.moment-sheet small {
  margin-left: auto;
}
.moment-count {
  font: 700 0.92em var(--mono);
  color: var(--soft);
}
.moment-list > button {
  width: 100%;
  min-height: max(49px, var(--tap));
  text-align: left;
  border-top: 1px solid var(--line);
  padding: 0.7em;
  font-size: max(14px, calc(15 * var(--u)));
}
.moment-list > button:focus {
  background: #d5ff2024;
}
.moment-list > button b {
  font-family: var(--mono);
  color: var(--ice);
}
.moment-list > button small {
  font: 500 max(12px, calc(13 * var(--u))) var(--mono);
  color: #c7d1ea;
  white-space: nowrap;
}
@media (max-width: 600px) {
  .replay-readout em {
    display: none;
  }
}
.replay-speed {
  font: 900 italic max(12px, calc(13 * var(--u))) var(--display);
  letter-spacing: 0.06em;
}
.replay-speed b {
  font-size: 2.33em;
  margin-right: 0.25em;
}
.replay-time {
  gap: 1.6em;
  font: 700 max(12px, calc(15 * var(--u))) var(--mono);
  padding: 0.52em 0 1em;
}
.replay-time input {
  flex: 1;
  height: 44px;
  min-width: 0;
  appearance: none;
  cursor: pointer;
  touch-action: none;
  background: linear-gradient(90deg, var(--acid) var(--amount), #ebf3ff54 var(--amount)) center / 100% 4px no-repeat;
}
.replay-time input::-webkit-slider-thumb {
  appearance: none;
  width: 15px;
  height: 24px;
  background: var(--acid);
  transform: skewX(-12deg);
  box-shadow: 0 0 11px #cbfb353a;
}
.replay-time span:first-child {
  color: var(--acid);
}
.replay-buttons {
  position: relative;
  min-height: var(--tap);
}
.rates {
  gap: 4px;
}
.rates button {
  font: 700 max(13px, calc(15 * var(--u))) var(--display);
  background: #0e162ebd;
  border: 1px solid var(--line);
  height: var(--tap);
  min-width: max(44px, 3.65em);
}
.rates button[aria-pressed='true'] {
  background: #25322b;
  border-color: var(--acid);
  color: var(--acid);
}
.replay-transport {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  gap: calc(21 * var(--u));
}
.replay-transport button {
  position: relative;
  display: grid;
  place-items: center;
  height: var(--tap);
  width: var(--tap);
}
.replay-transport button svg {
  width: 60%;
  height: 60%;
}
.replay-transport button b {
  position: absolute;
  font: 700 max(10px, calc(12 * var(--u))) var(--mono);
}
.replay-transport .play-toggle {
  color: #0b1221;
  background: var(--acid);
  border-radius: 50%;
}
.replay-transport button:not(.play-toggle) {
  background: #0b152bbd;
  border: 1px solid var(--line);
  border-radius: 50%;
}
.replay .icon-button {
  width: var(--tap);
  height: var(--tap);
}
@media (hover: hover) {
  .angle-select button:hover,
  .replay-transport button:not(.play-toggle):hover,
  .rates button:hover,
  .moment-open:hover {
    color: var(--acid);
    background-color: #1e304c;
  }
  .moment-list > button:hover {
    background: #182745;
  }
  .replay-transport .play-toggle:hover {
    background: #e4ff78;
  }
}
.replay-transport .play-toggle svg {
  width: 48%;
  height: 48%;
}
@media (max-width: 1000px), (max-height: 600px) {
  .replay-buttons .hints,
  .replay .topbar > b {
    display: none;
  }
  .replay-transport {
    position: relative;
    left: 0;
    transform: none;
    gap: 8px;
  }
  .replay-time {
    padding: 2px 0;
    gap: 0.9em;
  }
  .replay .topbar {
    gap: 9px;
  }
}
@media (min-aspect-ratio: 27/25) and (max-height: 565px) {
  .replay.screen {
    --tap: clamp(46px, 13.4vh, 56px);
    --edge: max(7px, env(safe-area-inset-top));
    --gutter: clamp(12px, 2.65vw, 30px);
    padding-left: max(var(--gutter), env(safe-area-inset-left));
    padding-bottom: max(2.1vh, env(safe-area-inset-bottom));
  }
  .replay-controls {
    display: grid;
    grid-template-columns: min-content 1fr min-content;
    grid-template-areas:
      'title title speed'
      'time time time'
      'rates moments controls';
    align-items: center;
    column-gap: 10px;
  }
  .replay-readout,
  .replay-buttons {
    display: contents;
  }
  .replay-readout {
    font-size: clamp(14px, 3.8vh, 18px);
  }
  .replay-readout > span:first-child {
    grid-area: title;
  }
  .replay-speed {
    grid-area: speed;
    justify-self: end;
    line-height: 1;
  }
  .replay-speed b {
    font-size: 1.9em;
  }
  .replay-time {
    grid-area: time;
    padding: 0;
    font-size: clamp(13px, 3.55vh, 17px);
  }
  .rates {
    grid-area: rates;
  }
  .rates button {
    font-size: clamp(13px, 1.7vw, 17px);
    min-width: max(46px, 3.7em);
  }
  .moment-open {
    grid-area: moments;
    justify-self: center;
    padding: 0 1.2em;
    white-space: nowrap;
  }
  .replay-transport {
    grid-area: controls;
  }
  .moment-sheet header {
    padding-block: 5px;
    font-size: 16px;
  }
}
@media (min-aspect-ratio: 27/25) and (max-width: 695px) {
  .replay.screen {
    --tap: 46px;
  }
  .moment-open {
    padding-inline: 0.7em;
  }
  .rates button {
    font-size: 12.5px;
    min-width: 44px;
  }
  .replay-transport {
    gap: 5px;
  }
}
@media (min-aspect-ratio: 27/25) and (max-width: 610px) {
  .moment-open svg {
    display: none;
  }
  .moment-open {
    font-size: 14px;
    padding-inline: 0.5em;
  }
  .replay-controls {
    column-gap: 4px;
  }
}
@media (max-width: 530px) {
  .replay .topbar h1,
  .replay .top-line {
    display: none;
  }
  .replay .topbar {
    justify-content: space-between;
    gap: 4px;
  }
  .replay .topbar .back-button {
    margin: 0;
  }
  .angle-select button:nth-child(2) {
    width: 5.4em;
    letter-spacing: 0;
  }
  .replay-readout {
    gap: 6px;
    font-size: 13px;
    letter-spacing: 0;
  }
  .replay-readout:lang(en) {
    font-size: 15px;
  }
  .moment-open {
    padding: 0.3em 0.65em;
    font-size: 13px;
  }
  .replay-buttons {
    flex-direction: column;
    gap: 12px;
  }
  .replay-transport {
    order: -1;
    gap: 22px;
  }
  .replay-time {
    margin: 6px 0;
  }
  .moment-list > button {
    font-size: 13px;
    padding: 0.7em 0.1em;
  }
}
@media (max-width: 365px) {
  .replay.screen {
    --tap: 44px;
    --gutter: max(10px, env(safe-area-inset-left));
  }
  .angle-select button:nth-child(2) {
    width: 5em;
    font-size: 13px;
  }
  .angle-select:lang(en) button:nth-child(2) {
    font: 700 15px var(--condensed);
  }
  .moment-open svg {
    display: none;
  }
  .replay-speed {
    font-size: 11px;
  }
}
@media (orientation: landscape) and (max-width: 530px) {
  .replay-controls {
    grid-template-areas: 'title title speed' 'time time time' 'rates rates controls';
  }
  .replay .moment-open {
    grid-area: title;
    justify-self: end;
  }
  .replay .top-line {
    display: block;
  }
  .replay-transport {
    gap: 2px;
  }
  .replay-time {
    margin: 0;
  }
}
</style>
