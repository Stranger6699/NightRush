<script setup lang="ts">
import { onMounted, onUnmounted, provide, ref } from 'vue'
import { t } from './i18n'
import { Session, sessionKey } from './session'
import { isAndroidApp } from './android'
import Home from './ui/Home.vue'
import Multiplayer from './ui/Multiplayer.vue'
import EventPicker from './ui/EventPicker.vue'
import Championship from './ui/Championship.vue'
import Hud from './ui/Hud.vue'
import Garage from './ui/Garage.vue'
import Settings from './ui/Settings.vue'
import Guide from './ui/Guide.vue'
import PauseMenu from './ui/PauseMenu.vue'
import Photo from './ui/Photo.vue'
import ConfirmExit from './ui/ConfirmExit.vue'
import Logo from './ui/Logo.vue'
import Records from './ui/Records.vue'
import Results from './ui/Results.vue'
import DreamResults from './ui/DreamResults.vue'
import Replay from './ui/Replay.vue'

const game = new Session()
provide(sessionKey, game)
const canvas = ref<HTMLCanvasElement>()
const { state, profile } = game
onMounted(() => {
  void game.mount(canvas.value!)
})
onUnmounted(() => game.dispose())
const reload = () => location.reload()
</script>

<template>
  <div class="game-shell" :class="{ keyboard: state.keyboard, reduced: profile.settings.minimalMotion }">
    <canvas
      ref="canvas"
      class="game-canvas"
      :aria-label="t('极夜狂飙 3D 赛车', 'NightRush 3D racing game')"
    ></canvas>
    <div v-if="state.screen === 'loading' || state.screen === 'error'" class="loading">
      <Logo />
      <template v-if="state.screen === 'loading'">
        <div class="load-line"><i :style="{ transform: 'scaleX(' + state.loading + ')' }"></i></div>
        <p role="status">
          {{ state.loadingText }}
          <b>{{ Math.round(state.loading * 100) }}%</b>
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
    <Multiplayer v-else-if="state.screen === 'online'" />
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
    <div v-if="state.toast && state.screen !== 'playing'" role="status" class="toast">{{ state.toast }}</div>
    <div v-if="!state.saving" class="save-warning">
      {{
        t('存储不可用，进度仅保留到关闭游戏', 'Storage unavailable. Progress will be lost when you close the game.')
      }}
    </div>
  </div>
</template>

<style>
.loading {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  background: radial-gradient(ellipse at 53% 45%, #1b2043, transparent 64%), #080b15;
  z-index: 8;
}
.loading .nightrush {
  width: min(62vw, 360 * var(--u));
}
.load-line {
  margin-top: calc(39 * var(--u));
  background: #323852;
  width: min(56vw, 315 * var(--u));
  height: 3px;
  transform: skewX(-23deg);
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
  color: #c5d3e9;
  letter-spacing: 0.1em;
  font-size: 14px;
}
.loading p b {
  color: var(--acid);
  font: 600 14px var(--mono);
  margin-left: 0.8em;
}
.load-error {
  text-align: center;
  margin-top: 40px;
  max-width: 80%;
}
.toast {
  position: absolute;
  z-index: 30;
  bottom: 5.4%;
  left: 50%;
  transform: translateX(-50%);
  padding: 0.8em 1.5em;
  white-space: nowrap;
  background: #090e19ed;
  box-shadow: 0 4px 19px #0006;
  border-left: 3px solid var(--acid);
  font-size: max(13px, calc(15 * var(--u)));
  animation: appear 0.21s;
  pointer-events: none;
}
.save-warning {
  position: absolute;
  z-index: 30;
  background: #090d17d9;
  padding: 4px 11px;
  pointer-events: none;
  font: 500 12px var(--mono);
  top: 0;
  left: 0;
  color: #ffa378;
}
</style>
