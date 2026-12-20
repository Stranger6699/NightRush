<script setup lang="ts">
import { computed } from 'vue'
import {
  Users,
  Languages,
  CarFront,
  ChevronLeft,
  ChevronRight,
  Trophy,
  IdCard,
  Settings,
  LogOut,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Keyboard,
  BookOpen,
  Music2,
  SkipForward,
} from '@lucide/vue'
import { t, isEnglish, playerName } from '../i18n'
import { useSession } from '../session'
import { isAndroidApp } from '../android'
import { level } from '../game/profile'
import { cars } from '../game/catalog'
import { two } from '../game/math'
import { songs } from '../audio'
import MenuList from './MenuList.vue'
import Logo from './Logo.vue'
import Flag from './Flag.vue'
const game = useSession()
const { state, profile: p } = game
const car = computed(() => cars[p.car])
const menu = computed(() => [
  { icon: Flag, label: t('开始竞速', 'Race'), run: () => game.go('events') },
  {
    icon: Trophy,
    label: t('巡回锦标赛', 'Grand Prix'),
    run: () => game.go('cup'),
    sub: p.cup && p.cup.rounds.length < 4 ? 'R' + two(p.cup.rounds.length + 1) : '',
  },
  { icon: CarFront, label: t('我的车库', 'Garage'), run: () => game.go('garage') },
  { icon: Users, label: t('多人联机', 'Multiplayer'), run: () => game.go('online') },
  { icon: IdCard, label: t('车手档案', 'Driver Profile'), run: () => game.go('records') },
  { icon: Settings, label: t('游戏设置', 'Settings'), run: () => game.go('settings') },
  ...(game.desktop ? [{ icon: LogOut, label: t('退出游戏', 'Quit'), run: () => game.go('exit') }] : []),
])
</script>
<template>
  <main class="home page" data-page>
    <header class="home-header">
      <button class="identity" :aria-label="t('打开车手档案', 'Open driver profile')" @click="game.go('records')">
        <span class="portrait"></span>
        <span class="identity-copy">
          <span>
            <b>{{ playerName(p.name) }}</b>
            <em>LV. {{ two(level(p)) }}</em>
          </span>
          <span class="level-line"><i :style="{ width: (p.xp % 1000) / 10 + '%' }"></i></span>
        </span>
      </button>
      <div class="home-tools">
        <button
          class="icon-button language-toggle"
          :title="t('切换至英文', 'Switch to Chinese')"
          @click="game.changeLanguage(isEnglish ? 'zh' : 'en')"
        >
          <Languages aria-hidden="true" />
          <span :lang="isEnglish ? 'zh-CN' : 'en'">{{ t('English', '中文') }}</span>
        </button>
        <button
          class="icon-button"
          :aria-label="t('操作指南', 'How to Play')"
          :title="t('操作指南 (H)', 'How to Play (H)')"
          @click="game.go('guide')"
        >
          <BookOpen v-if="state.device === 'touch'" />
          <Keyboard v-else />
        </button>
        <button
          class="icon-button"
          :aria-label="p.settings.muted ? t('打开声音', 'Unmute') : t('静音', 'Mute')"
          :title="(p.settings.muted ? t('打开声音', 'Unmute') : t('静音', 'Mute')) + ' (M)'"
          @click="game.mute()"
        >
          <VolumeX v-if="p.settings.muted || !p.settings.volume" />
          <Volume2 v-else />
        </button>
        <button
          v-if="!isAndroidApp()"
          class="icon-button"
          :aria-label="state.fullscreen ? t('退出全屏', 'Exit fullscreen') : t('全屏', 'Fullscreen')"
          :title="(state.fullscreen ? t('退出全屏', 'Exit fullscreen') : t('全屏', 'Fullscreen')) + ' (F)'"
          @click="game.full()"
        >
          <Minimize v-if="state.fullscreen" />
          <Maximize v-else />
        </button>
      </div>
    </header>
    <section class="home-left">
      <div class="wordmark">
        <Logo />
        <div v-if="!isEnglish" class="home-cn">
          <i></i>
          <h1>极夜狂飙</h1>
          <i></i>
        </div>
      </div>
      <MenuList :items="menu" />
    </section>
    <section class="quick-car" :aria-label="t('当前座驾', 'Current car')">
      <button class="car-step" :aria-label="t('上一辆赛车', 'Previous car')" @click="game.cycleCar(-1)">
        <ChevronLeft />
      </button>
      <button class="quick-details" :aria-label="t('改装当前赛车', 'Customize car')" @click="game.go('garage')">
        <span>
          {{ car.make }}
          <b>{{ car.code }}</b>
        </span>
        <span class="car-dots"><i v-for="(_, i) in cars" :key="i" :class="{ on: i === p.car }"></i></span>
      </button>
      <button class="car-step" :aria-label="t('下一辆赛车', 'Next car')" @click="game.cycleCar(1)">
        <ChevronRight />
      </button>
    </section>
    <footer class="home-footer">
      <div v-if="state.device === 'keys'" class="hints">
        <span>
          <kbd>↑</kbd>
          <kbd>↓</kbd>
          {{ t('选择', 'Select') }}
        </span>
        <span>
          <kbd>Enter</kbd>
          {{ t('确认', 'Confirm') }}
        </span>
        <span>
          <kbd>Space</kbd>
          {{ t('快速比赛', 'Quick Race') }}
        </span>
      </div>
      <div v-else-if="state.device === 'pad'" class="hints">
        <span>
          <kbd>{{ t('十字键', 'D-pad') }}</kbd>
          {{ t('选择', 'Select') }}
        </span>
        <span>
          <kbd>A</kbd>
          {{ t('确认', 'Confirm') }}
        </span>
        <span>
          <kbd>Start</kbd>
          {{ t('快速比赛', 'Quick Race') }}
        </span>
      </div>
      <button v-else class="text-button" @click="game.start()">{{ t('快速比赛', 'Quick Race') }}</button>
      <button
        class="station"
        :title="t('切换音乐 (N)', 'Next track (N)')"
        :aria-label="t('切换音乐', 'Next track')"
        @click="game.cycleSong()"
      >
        <span
          v-if="state.audioReady && !p.settings.muted && p.settings.volume && p.settings.music"
          class="equalizer"
        >
          <i v-for="i in 5" :key="i"></i>
        </span>
        <Music2 v-else />
        <span>{{ songs[p.settings.song] }}</span>
        <SkipForward class="next" />
      </button>
    </footer>
  </main>
</template>
<style>
.home {
  background:
    linear-gradient(90deg, #060814f5 0%, #060915ce 18%, #0609148b 29%, #080d171c 46%, transparent 65%),
    linear-gradient(0deg, #040613de, transparent 23%, transparent 83%, #0708174a);
  display: flex;
  flex-direction: column;
  justify-content: center;
}
.home-header,
.home-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  position: absolute;
  left: var(--gutter);
  right: var(--gutter);
}
.home-header {
  top: var(--edge);
}
.home-tools {
  flex: none;
  display: flex;
  gap: calc(8 * var(--u));
}
.home-header .home-tools .language-toggle {
  white-space: nowrap;
  display: flex;
  width: auto;
  gap: 0.45em;
  padding-inline: 0.8em;
  font-weight: 700;
  font-size: max(12px, calc(15 * var(--u)));
}
@media (max-width: 480px) {
  .language-toggle svg {
    display: none;
  }
  .home-header .identity {
    min-width: 0;
  }
  .home-header {
    gap: 8px;
  }
  .home-header .identity-copy {
    grid-template-columns: minmax(0, 1fr);
    min-width: 0;
  }
  .home-header .identity-copy > span {
    min-width: 0;
    gap: 5px;
  }
  .home-header .identity-copy b {
    font-size: 12px;
    letter-spacing: 0;
  }
  .home-header .home-tools .language-toggle {
    padding-inline: 0.5em;
  }
}
.identity {
  display: flex;
  align-items: center;
  gap: calc(13 * var(--u));
  height: calc(48 * var(--u));
}
.portrait {
  display: block;
  width: calc(49 * var(--u));
  height: calc(49 * var(--u));
  background-image: url('/art/billboards.png');
  background-size: 400% auto;
  background-position: 100% 34%;
  clip-path: polygon(0 0, 100% 0, 100% 80%, 80% 100%, 0 100%);
  box-shadow: inset 0 -2px var(--acid);
}
.identity-copy {
  display: grid;
  gap: calc(8 * var(--u));
  text-align: left;
  min-width: calc(151 * var(--u));
}
.identity-copy > span {
  display: flex;
  align-items: baseline;
  gap: 1.55em;
  justify-content: space-between;
}
.identity-copy b {
  font-size: calc(17 * var(--u));
  font-weight: 760;
  letter-spacing: 0.08em;
}
.identity-copy em {
  font: 900 italic max(12px, calc(14 * var(--u))) var(--display);
  color: var(--acid);
}
.level-line {
  height: 3px;
  background: #b7c0d441;
  transform: skewX(-16deg);
}
.level-line i {
  display: block;
  height: 100%;
  background: var(--acid);
  box-shadow: 0 0 12px #d8fd1280;
}
.home-left {
  width: max-content;
  margin-left: calc(var(--gutter) + min(2.13vw, 32 * var(--u)));
  margin-top: 1.6vh;
  position: relative;
}
.wordmark {
  width: min(33vw, 450 * var(--u));
  margin-left: calc(-5 * var(--u));
  margin-bottom: min(5.1vh, 46 * var(--u));
  color: var(--acid);
  filter: drop-shadow(0 9px 22px #0005);
}
.nightrush {
  display: block;
  width: 100%;
  overflow: visible;
  color: var(--acid);
}
.home-cn {
  margin-top: calc(8 * var(--u));
  display: flex;
  align-items: center;
  gap: calc(17 * var(--u));
  width: 87%;
}
.home-cn h1 {
  font-size: calc(26 * var(--u));
  letter-spacing: 0.5em;
  padding-left: 0.5em;
  font-weight: 910;
  white-space: nowrap;
  line-height: 1.34;
  color: #f7f9ff;
  transform: skewX(-11deg);
}
.home-cn i {
  background: linear-gradient(90deg, #e5e9fcaa, #eaedff24);
  height: 2px;
  flex: 1;
}
.home-cn i:first-child {
  transform: rotate(180deg);
}
.quick-car {
  position: absolute;
  bottom: 11.4%;
  left: 64.5%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: calc(9 * var(--u));
  text-shadow: 0 3px 6px #030612;
}
.quick-details {
  display: flex;
  align-items: center;
  flex-direction: column;
  gap: calc(8 * var(--u));
  font: 900 italic calc(22 * var(--u)) / 1 var(--display);
  letter-spacing: 0.04em;
  white-space: nowrap;
  text-shadow:
    0 1px 8px #000,
    0 2px 18px #000b;
}
.quick-details b {
  color: var(--acid);
  font-weight: inherit;
}
.car-step {
  width: calc(44 * var(--u));
  height: calc(46 * var(--u));
  display: grid;
  place-items: center;
  filter: drop-shadow(0 1px 5px black);
}
.car-step svg {
  width: calc(23 * var(--u));
  height: calc(23 * var(--u));
}
.car-dots {
  display: flex;
  gap: 4px;
  transform: skewX(-27deg);
}
.car-dots i {
  width: calc(21 * var(--u));
  height: 3px;
  background: #eef1ff66;
}
.car-dots .on {
  background: var(--acid);
}
.home-footer {
  bottom: calc(var(--edge) * 0.73);
}
.hints {
  display: flex;
  align-items: center;
  gap: calc(26 * var(--u));
  color: #ccd2df;
  font-size: max(12px, calc(13 * var(--u)));
  font-weight: 530;
  letter-spacing: 0.045em;
}
.hints > span {
  display: flex;
  align-items: center;
  gap: 4px;
}
.hints kbd:last-child {
  margin-right: calc(5 * var(--u));
}
.station {
  display: flex;
  align-items: center;
  gap: calc(11 * var(--u));
  min-height: 40px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  font: 700 italic max(12px, calc(14 * var(--u))) var(--display);
  text-shadow: 0 2px 8px #000;
}
.station svg {
  width: calc(19 * var(--u));
  color: var(--acid);
}
.station svg.next {
  width: calc(15 * var(--u));
  color: #fff;
  opacity: 0.65;
  margin-left: calc(6 * var(--u));
}
.equalizer {
  display: flex;
  align-items: center;
  gap: 2px;
}
.equalizer i {
  width: calc(2.4 * var(--u));
  height: calc(18 * var(--u));
  background: var(--acid);
  animation: bar 0.86s ease-in-out infinite alternate;
}
.equalizer i:nth-child(2) {
  animation-delay: -0.3s;
}
.equalizer i:nth-child(3) {
  animation-delay: -0.72s;
}
.equalizer i:nth-child(4) {
  animation-delay: -0.47s;
}
.equalizer i:nth-child(5) {
  animation-delay: -0.19s;
}
@keyframes bar {
  from {
    transform: scaleY(0.22);
  }
  to {
    transform: scaleY(1);
  }
}
@media (hover: hover) {
  .car-step:hover,
  .station:hover,
  .quick-details:hover,
  .identity:hover {
    color: var(--acid);
  }
}
</style>
