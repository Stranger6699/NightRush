<script setup lang="ts">
import { computed } from 'vue'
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
import { replayCameras } from '../graphics/replayCamera'
import TopBar from './TopBar.vue'
import OrbitSurface from './OrbitSurface.vue'
import DreamCalls from './DreamCalls.vue'
import { dreamReadout } from './dreamHud'

const game = useSession()
const tape = game.tape!
const play = game.playback
const percent = computed(() => (100 * (play.time - tape.start)) / (tape.end - tape.start || 1))
const speed = computed(() => {
  void play.time
  return tape.view.player.kmh
})
const race = game.race.value!
const dream = computed(() => {
  void play.time
  return dreamReadout(tape.view, game.profile.settings.minimalMotion)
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
        dreamWall: label('第一次上墙'),
        dreamGap: label('断口选线') + ' · ' + two(e.value),
        dreamRoute: gap + dreamRoute(e.value < 0 ? 'left' : 'right'),
        dreamFall: gap + (e.value < 0 ? t('手动复位', 'Reset') : t('失足', 'Fall')),
        dreamReset: e.value ? gap + t('救援完成', 'Rescued') : t('车辆复位', 'Car reset'),
        dreamRadio: e.value === 4 ? '' : t('蓝色灯牌', 'Blue sign') + ' · ' + dreamStage(e.value),
        dreamWake: label('醒来'),
      }[e.type]
      return name ? [{ name, time: e.time, distance: e.distance }] : []
    })
    .sort((a, b) => a.time - b.time)
)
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
function seek(e: Event) {
  game.seekReplay(Number((e.target as HTMLInputElement).value))
}
</script>
<template>
  <main class="page screen replay" :class="{ clean: !play.ui }" data-page @click.self="play.ui = true">
    <OrbitSurface v-if="play.camera === 4" @tap="play.ui = true" />
    <template v-if="play.ui">
      <template v-if="!play.moments">
        <TopBar title="赛事回放" en="Replay">
          <div class="angle-select">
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
        <footer class="replay-controls">
          <div class="replay-readout">
            <span>
              <i :class="{ active: play.playing }"></i>
              <template v-if="dream">
                <b class="replay-position">{{ t('第 ' + dream.position + ' 名', 'P' + dream.position) }}</b>
                <span class="replay-course">{{ label(tape.view.track.course.name) + ' · ' }}</span>
                {{ two(tape.view.lap) }} · {{ dream.stage }}
              </template>
              <template v-else>{{ label(tape.view.track.course.name) }}</template>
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
              @input="seek"
            />
            <span>{{ timeText(tape.end) }}</span>
          </div>
          <div class="replay-buttons">
            <div class="rates">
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
      <section v-else class="moment-sheet" :aria-label="t('关键时刻', 'Highlights')">
        <header>
          <ListVideo />
          {{ t('关键时刻', 'Highlights') }}
          <button
            class="icon-button"
            :aria-label="t('关闭关键时刻', 'Close highlights')"
            @click="game.showMoments(false)"
          >
            <X />
          </button>
        </header>
        <div data-stack>
          <button v-for="(m, i) in moments" :key="i" :data-default="i === 0 ? '' : undefined" @click="jump(m.time)">
            <b>{{ timeText(m.time) }}</b>
            {{ m.name }}
            <small>{{ intText(m.distance) }} m</small>
          </button>
        </div>
      </section>
    </template>
    <button v-else class="photo-reveal icon-button" :aria-label="t('显示界面', 'Show UI')" @click="play.ui = true">
      <Eye />
    </button>
  </main>
</template>
<style>
.replay {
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
  height: max(40px, calc(46 * var(--u)));
  border: 1px solid var(--line);
  font-weight: 710;
}
.angle-select button {
  display: grid;
  place-items: center;
  height: 100%;
  padding: 0 0.7em;
}
.angle-select button:nth-child(2) {
  width: 6.6em;
  letter-spacing: 0.08em;
  font-size: max(13px, calc(15 * var(--u)));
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
.angle-select button:hover,
.replay-transport button:hover {
  color: var(--acid);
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
.moment-sheet > div > button {
  display: flex;
  align-items: center;
  gap: 0.65em;
  font-family: var(--ui);
}
.moment-open {
  font-size: max(12px, calc(14 * var(--u)));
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
  width: min(100%, 420px);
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
.moment-sheet > div {
  min-height: 0;
  overflow: auto;
}
.moment-sheet > div > button {
  width: 100%;
  min-height: 43px;
  border-top: 1px solid var(--line);
  padding: 0.7em;
  font-size: max(12px, calc(14 * var(--u)));
}
.moment-sheet > div > button:is(:hover, :focus) {
  background: #d5ff2024;
}
.moment-sheet > div > button b {
  font-family: var(--mono);
  color: var(--ice);
}
.moment-sheet > div > button small {
  color: var(--soft);
}
@media (max-width: 600px) {
  .replay-readout em {
    display: none;
  }
  .moment-open {
    font-size: 11px;
    padding: 7px;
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
  height: 32px;
  min-width: 0;
  appearance: none;
  cursor: pointer;
  touch-action: none;
  background: linear-gradient(90deg, var(--acid) var(--amount), #ebf3ff54 var(--amount)) center / 100% 4px no-repeat;
}
.replay-time input::-webkit-slider-thumb {
  appearance: none;
  width: 11px;
  height: 21px;
  background: var(--acid);
  transform: skewX(-12deg);
  box-shadow: 0 0 11px #cbfb353a;
}
.replay-time span:first-child {
  color: var(--acid);
}
.replay-buttons {
  position: relative;
  min-height: calc(48 * var(--u));
}
.rates {
  gap: 4px;
}
.rates button {
  font: 700 max(12px, calc(14 * var(--u))) var(--display);
  background: #0e162ebd;
  border: 1px solid var(--line);
  height: max(35px, calc(40 * var(--u)));
  min-width: 3.71em;
}
.rates button[aria-pressed='true'],
.rates button:hover {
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
  height: max(42px, calc(48 * var(--u)));
  width: max(42px, calc(48 * var(--u)));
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
.replay-transport .play-toggle:hover {
  background: #e4ff78;
  color: #0b1221;
}
.replay-transport .play-toggle svg {
  width: 48%;
  height: 48%;
}
@media (max-width: 920px), (max-height: 560px) {
  .replay-buttons .hints {
    display: none;
  }
  .replay-transport {
    position: relative;
    left: 0;
    transform: none;
    gap: 7px;
  }
  .replay-time {
    padding: 2px 0;
    gap: 0.8em;
  }
  .replay .topbar {
    gap: 9px;
  }
  .replay .topbar b {
    display: none;
  }
}
@media (max-width: 600px) {
  .replay .topbar h1 {
    display: none;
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
  .angle-select button {
    padding: 0 0.44em;
  }
  .angle-select button:nth-child(2) {
    padding: 0;
    width: 5em;
  }
}
@media (max-width: 600px) and (max-height: 260px) {
  .replay.screen {
    gap: 3px;
    padding-block: 4px;
  }
  .replay-controls .replay-buttons {
    gap: 3px;
  }
  .replay-controls .replay-time {
    margin-block: 0;
    padding-block: 0;
  }
}
</style>
