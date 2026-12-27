<script setup lang="ts">
import { computed, onMounted, onUnmounted, provide, ref } from 'vue'
import { t } from './i18n'
import { cars, trackCover } from './game/catalog'
import { Session, sessionKey } from './session'
import { isAndroidApp } from './android'
import Home from './ui/Home.vue'
import Multiplayer from './ui/Multiplayer.vue'
import { describe } from './net/client'
import EventPicker from './ui/EventPicker.vue'
import Championship from './ui/Championship.vue'
import Hud from './ui/Hud.vue'
import RaceVoice from './ui/RaceVoice.vue'
import Garage from './ui/Garage.vue'
import Settings from './ui/Settings.vue'
import Guide from './ui/Guide.vue'
import PauseMenu from './ui/PauseMenu.vue'
import Photo from './ui/Photo.vue'
import ConfirmExit from './ui/ConfirmExit.vue'
import Logo from './ui/Logo.vue'
import TrackMap from './ui/TrackMap.vue'
import Records from './ui/Records.vue'
import Results from './ui/Results.vue'
import DreamResults from './ui/DreamResults.vue'
import Replay from './ui/Replay.vue'

const game = new Session()
provide(sessionKey, game)
const canvas = ref<HTMLCanvasElement>()
const { state, profile, previewTarget, loadingCar } = game
const online = game.online.state
// Use the same viewport as the car, including when the garage stacks in portrait.
const carStage = computed(() => {
  if (state.screen === 'home') return '.home-viewer'
  if (state.screen === 'garage') return game.cabinView.value ? '.cabin-viewer' : '.garage-viewport'
  if (state.screen === 'online') return previewTarget.value
})
const waitingInRoom = computed(
  () => state.screen === 'online' && online.room?.phase === 'waiting' && !online.reconnecting
)
onMounted(() => {
  void game.mount(canvas.value!)
})
onUnmounted(() => game.dispose())
const reload = () => location.reload()
</script>

<template>
  <div
    class="game-shell"
    :class="{ keyboard: state.keyboard, reduced: profile.settings.minimalMotion, unsaved: !state.saving }"
  >
    <Teleport :to="previewTarget ?? 'body'" :disabled="!previewTarget">
      <canvas
        ref="canvas"
        class="game-canvas"
        :aria-label="t('极夜狂飙 3D 赛车', 'NightRush 3D racing game')"
      ></canvas>
    </Teleport>
    <div
      v-if="state.screen === 'loading' || state.screen === 'error'"
      class="loading"
      :class="{ 'load-failed': state.screen === 'error' }"
    >
      <img
        v-if="state.screen === 'loading' && state.loadingCourse !== undefined && !online.room"
        :src="trackCover(state.loadingCourse, profile.event.danger)"
        class="load-cover"
        alt=""
      />
      <Logo />
      <template v-if="state.screen === 'loading'">
        <div v-if="online.room && game.online.voice.state.available" class="loading-voice">
          <RaceVoice />
          <RaceVoice speaker />
        </div>
        <section v-if="online.room && state.loadingCourse !== undefined" class="load-race">
          <TrackMap :index="state.loadingCourse" />
          <div>
            <strong>{{ describe(online.room.setup) }}</strong>
            <span>
              {{ t('已载入', 'Drivers loaded') }} · {{ online.room.members.filter(m => m.loaded).length }} /
              {{ online.room.members.length }}
            </span>
          </div>
        </section>
        <div
          class="load-line"
          role="progressbar"
          :aria-label="t('载入进度', 'Loading progress')"
          :aria-valuenow="Math.round(state.loading * 100)"
        >
          <i :style="{ transform: 'scaleX(' + state.loading + ')' }"></i>
        </div>
        <p role="status">
          {{ state.loadingText }}
          <b aria-hidden="true">{{ Math.round(state.loading * 100) }}%</b>
        </p>
      </template>
      <div class="load-error" v-else data-page role="alert">
        <h2>
          {{
            state.loading === 1
              ? t('游戏画面已中断', 'Graphics interrupted')
              : t('无法启动游戏', 'Unable to start NightRush')
          }}
        </h2>
        <p>{{ state.error }}</p>
        <p v-if="isAndroidApp()">
          {{
            t(
              '请更新 Android 系统 WebView，并确认设备支持 WebGL 2。',
              'Update Android System WebView and check that your device supports WebGL 2.'
            )
          }}
        </p>
        <p v-else>
          {{
            t(
              '请检查显卡驱动与 WebGL 2 硬件加速是否可用。',
              'Check your graphics drivers and enable hardware acceleration for WebGL 2.'
            )
          }}
        </p>
        <button class="action primary" data-default @click="reload">{{ t('重新加载', 'Reload') }}</button>
      </div>
    </div>
    <Home v-else-if="state.screen === 'home'" />
    <Multiplayer v-else-if="state.screen === 'online' || state.screen === 'onlineFinish'" />
    <EventPicker v-else-if="state.screen === 'events'" />
    <Championship v-else-if="state.screen === 'cup'" />
    <Hud v-else-if="state.screen === 'playing'" />
    <Garage v-else-if="state.screen === 'garage'" />
    <Records v-else-if="state.screen === 'records'" />
    <DreamResults v-else-if="state.screen === 'result' && game.race.value?.dream" />
    <Results v-else-if="state.screen === 'result'" />
    <Replay v-else-if="state.screen === 'replay'" />
    <Settings v-else-if="state.screen === 'settings' || state.screen === 'layout'" />
    <Guide v-else-if="state.screen === 'guide'" />
    <PauseMenu v-else-if="state.screen === 'pause'" />
    <Photo v-else-if="state.screen === 'photo'" />
    <ConfirmExit v-else-if="state.screen === 'exit' || state.screen === 'leave' || state.screen === 'resetCup'" />
    <Teleport v-if="carStage" :key="typeof carStage === 'string' ? carStage : 'room'" :to="carStage" defer>
      <Transition name="car-loading" :css="!profile.settings.minimalMotion">
        <p v-if="loadingCar !== null" class="car-loading" role="status" aria-atomic="true">
          {{ t('正在加载', 'Loading') }}
          <b>{{ cars[loadingCar].code }}</b>
          <i aria-hidden="true"></i>
        </p>
      </Transition>
    </Teleport>
    <div v-if="state.toast && state.screen !== 'playing' && !waitingInRoom" role="status" class="toast">
      {{ state.toast }}
    </div>
    <div v-if="!state.saving" class="save-warning" role="alert">
      {{
        t('存储不可用，进度仅保留到关闭游戏', 'Storage unavailable. Progress will be lost when you close the game.')
      }}
    </div>
  </div>
</template>

<style>
.loading {
  --logo-width: clamp(215px, min(52vw, 62vh), 480px);
  position: absolute;
  inset: 0;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  justify-content: safe center;
  align-items: center;
  padding: max(18px, env(safe-area-inset-top)) max(18px, env(safe-area-inset-right))
    max(18px, env(safe-area-inset-bottom)) max(18px, env(safe-area-inset-left));
  background:
    radial-gradient(ellipse at 73% 18%, #193c71aa, transparent 58%),
    radial-gradient(ellipse at 18% 90%, #351b4377, transparent 48%), #070c19;
  overflow: auto;
  z-index: 8;
}
.load-cover,
.loading::before {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: -2;
}
.load-cover {
  object-fit: cover;
  opacity: 0.62;
}
.loading::before {
  content: '';
  z-index: -1;
  background:
    radial-gradient(ellipse at center, #050919e6, #05091967 68%, #0509184a),
    repeating-linear-gradient(120deg, #8099c709 0 1px, transparent 1px 7px);
}
.loading .nightrush {
  width: min(90%, var(--logo-width));
  filter: drop-shadow(0 4px 17px #0207179e);
}
.loading-voice {
  position: absolute;
  top: max(10px, env(safe-area-inset-top));
  right: max(10px, env(safe-area-inset-right));
  display: flex;
  gap: 6px;
  z-index: 1;
}
.loading-voice .icon-button {
  margin: 0;
  min-height: 44px;
  min-width: 44px;
}
.load-race {
  display: flex;
  gap: 1em;
  align-items: center;
  margin-top: clamp(10px, 4vh, 48px);
  font-size: clamp(16px, min(4.6vw, 3.3vh), 34px);
  text-shadow: 0 2px 6px #030716;
}
.load-race .track-map {
  width: min(19vw, 13vh, 160px);
  height: min(19vw, 13vh, 160px);
  flex-shrink: 0;
}
.load-race span {
  display: block;
  margin-top: 0.45em;
  font-size: max(14px, 0.75em);
  color: var(--ice);
}
.load-race + .load-line {
  margin-top: clamp(14px, 3.5vh, 38px);
}
.load-line {
  margin-top: clamp(24px, 6vh, 52px);
  width: min(89%, var(--logo-width));
  height: clamp(5px, 0.75vh, 9px);
  background: #a8bce04f;
  transform: skewX(-23deg);
  mask-image: repeating-linear-gradient(90deg, black 0 calc(5% - 2px), transparent calc(5% - 2px) 5%);
}
.load-line i {
  display: block;
  height: 100%;
  background: var(--acid);
  transform-origin: left;
  transition: transform 0.11s;
}
.loading p {
  margin: 12px 0;
  color: #e4eaff;
  font-size: max(15px, calc(17 * var(--u)));
  letter-spacing: 0.055em;
  line-height: 1.6;
  text-shadow: 0 1px 6px #020719;
}
.loading > p {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.9em;
  min-width: min(89%, var(--logo-width));
  max-width: 100%;
}
.loading p b {
  color: var(--acid);
  font: 700 1em var(--mono);
  letter-spacing: 0;
}
.load-error {
  text-align: center;
  margin-top: clamp(20px, 4vh, 44px);
  max-width: min(96%, 640px);
  overflow-wrap: anywhere;
}
.load-error p {
  letter-spacing: 0;
  color: #ccd7ef;
  margin: 0.6em 0;
}
.load-error .action {
  margin-top: 0.6em;
  min-height: 48px;
}
.load-failed .nightrush {
  width: min(48vw, 40vh, 280px);
}
.car-loading {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  z-index: 2;
  pointer-events: none;
  display: grid;
  grid-template-columns: auto auto;
  align-items: center;
  gap: 0.4em 0.6em;
  padding: 0.55em 1.12em 0.65em 0.9em;
  background: #080f20f2;
  border-left: 3px solid var(--acid);
  clip-path: var(--corners);
  font-size: clamp(14px, calc(17 * var(--u)), 24px);
  font-weight: 700;
  white-space: nowrap;
}
.car-loading b {
  font: 900 italic 1.25em/1 var(--display);
  color: var(--acid);
}
.car-loading i {
  grid-column: 1/-1;
  height: 3px;
  overflow: hidden;
  background: #a8bce04f;
  transform: skewX(-23deg);
  mask-image: repeating-linear-gradient(90deg, black 0 calc(10% - 2px), transparent calc(10% - 2px) 10%);
}
.car-loading i::after {
  content: '';
  display: block;
  width: 40%;
  height: 100%;
  background: var(--acid);
}
.game-shell:not(.reduced) .car-loading i::after {
  animation: car-loading-sweep 0.7s ease-in-out infinite alternate;
}
.car-loading-leave-active {
  transition: opacity 0.12s ease-out;
}
.car-loading-leave-to {
  opacity: 0;
}
@keyframes car-loading-sweep {
  to {
    transform: translateX(150%);
  }
}
.toast {
  position: absolute;
  z-index: 30;
  top: max(3.8vh, env(safe-area-inset-top));
  left: 50%;
  transform: translateX(-50%);
  padding: 0.7em 1.25em;
  width: max-content;
  max-width: min(86vw, 680px);
  text-align: center;
  line-height: 1.45;
  overflow-wrap: anywhere;
  background: #090f1ef5;
  box-shadow: 0 4px 19px #0006;
  border-left: 3px solid var(--acid);
  font-size: max(14px, calc(15 * var(--u)));
  animation: appear 0.21s;
  pointer-events: none;
}
.save-warning {
  position: absolute;
  z-index: 30;
  padding: 3px 8px;
  inset: 0 0 auto;
  background: #180e14f2;
  pointer-events: none;
  text-align: center;
  font: 600 12px/16px var(--ui);
  color: #ffbc91;
}
.unsaved > :is(.page, .loading):not(.hud) {
  top: 22px;
}
.unsaved .toast {
  top: 28px;
}
@media (max-height: 565px) and (min-aspect-ratio: 27/25) {
  .toast {
    top: max(10px, env(safe-area-inset-top));
    max-width: 56vw;
    padding: 0.55em 1em;
  }
  .loading.load-failed {
    flex-direction: row;
    gap: 5vw;
    align-items: safe center;
  }
  .load-failed .load-error {
    margin-top: 0;
    max-width: 60%;
    text-align: left;
  }
  .load-error p {
    font-size: 14px;
  }
}
@media (max-width: 530px) {
  .toast {
    top: max(10vh, env(safe-area-inset-top));
  }
  .save-warning:lang(en) {
    font: 700 13px/16px var(--condensed);
  }
}
</style>
