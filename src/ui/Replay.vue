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
import { intText, timeText } from '../game/math'
import { replayCameras } from '../graphics/replayCamera'
import TopBar from './TopBar.vue'
import OrbitSurface from './OrbitSurface.vue'

const game = useSession()
const tape = game.tape!
const play = game.playback
const percent = computed(() => (100 * (play.time - tape.start)) / (tape.end - tape.start || 1))
const speed = computed(() => {
  void play.time
  return tape.view.player.kmh
})
const race = game.race.value!
const moments = race.events
  .flatMap(e => {
    if (e.time < tape.start || e.time > tape.end || e.type === 'miss') return []
    const who = race.all.find(d => d.id === e.driver)?.name
    const name = {
      launch: '完美起步',
      exit: '完美出弯',
      impact: e.value > 0.28 ? '重撞' : '',
      draft: e.value >= 0.1 ? '尾流 · ' + who : '',
      pass: '超越 ' + who,
      lostLead: who + ' 反超',
      pad: '加速带',
      sector: '分段 S' + (((e.value - 1) % 3) + 1),
      elimination: who + ' 淘汰 · P' + e.value,
      drift: '漂移结算',
      turn: e.value < 0 ? '左弯' : '右弯',
    }[e.type]
    return name ? [{ name, time: e.time, distance: e.distance }] : []
  })
  .sort((a, b) => a.time - b.time)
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
            <button title="上一个镜头" aria-label="上一个镜头" @click="game.changeShot(-1)"><ChevronLeft /></button>
            <button title="切换回放镜头 (C)" @click="game.changeShot()">{{ replayCameras[play.camera] }}</button>
            <button title="下一个镜头" aria-label="下一个镜头" @click="game.changeShot()"><ChevronRight /></button>
          </div>
          <button class="icon-button" title="拍照模式 (V)" aria-label="拍照模式" @click="game.go('photo')">
            <Camera />
          </button>
          <button class="icon-button" title="隐藏界面 (U)" aria-label="隐藏界面" @click="play.ui = false">
            <EyeOff />
          </button>
        </TopBar>
        <footer class="replay-controls">
          <div class="replay-readout">
            <span>
              <i :class="{ active: play.playing }"></i>
              {{ tape.view.track.course.name }}
              <em>{{ tape.start > 0 ? '保留最近 ' + timeText(tape.end - tape.start, false) : '' }}</em>
            </span>
            <button v-if="moments.length" class="moment-open" @click="game.showMoments(true)">
              <ListVideo />
              关键时刻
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
              aria-label="回放进度"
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
              <button title="后退 5 秒" aria-label="后退 5 秒" @click="game.seekReplay(play.time - 5)">
                <RotateCcw />
                <b>5</b>
              </button>
              <button
                class="play-toggle"
                data-default
                :aria-label="play.playing ? '暂停回放' : '播放回放'"
                @click="game.toggleReplay()"
              >
                <Pause v-if="play.playing" fill="currentColor" />
                <Play v-else fill="currentColor" />
              </button>
              <button title="前进 5 秒" aria-label="前进 5 秒" @click="game.seekReplay(play.time + 5)">
                <RotateCw />
                <b>5</b>
              </button>
            </div>
            <div class="hints" v-if="game.state.device === 'keys'">
              <span>
                <kbd>C</kbd>
                镜头
              </span>
              <span>
                <kbd>X</kbd>
                保存照片
              </span>
            </div>
          </div>
        </footer>
      </template>
      <section v-else class="moment-sheet" aria-label="关键时刻">
        <header>
          <ListVideo />
          关键时刻
          <button class="icon-button" aria-label="关闭关键时刻" @click="game.showMoments(false)"><X /></button>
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
    <button v-else class="photo-reveal icon-button" aria-label="显示界面" @click="play.ui = true"><Eye /></button>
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
</style>
