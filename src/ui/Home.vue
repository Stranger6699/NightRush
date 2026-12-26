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
  Zap,
  BookOpen,
  Music2,
  SkipForward,
  Rotate3d,
} from '@lucide/vue'
import { t, isEnglish, label, playerName } from '../i18n'
import { useSession } from '../session'
import { isAndroidApp } from '../android'
import { level } from '../game/profile'
import { cars, courses, modes, standardCourses } from '../game/catalog'
import { two } from '../game/math'
import { songs } from '../audio'
import MenuList from './MenuList.vue'
import OrbitSurface from './OrbitSurface.vue'
import Logo from './Logo.vue'
import Flag from './Flag.vue'
const game = useSession()
const { state, profile: p } = game
const car = computed(() => cars[p.car])
const eventLabel = computed(() =>
  [
    p.event.mode === 'rift' ? t('随机赛道', 'Random tracks') : label(courses[p.event.course].name),
    label(p.event.danger ? '危险模式' : modes.find(m => m.id === p.event.mode)?.name),
  ].join(' · ')
)
const menu = computed(() =>
  [
    { icon: Flag, zh: '开始竞速', en: 'Race', run: () => game.go('events') },
    {
      icon: Trophy,
      zh: '巡回锦标赛',
      en: 'Grand Prix',
      run: () => game.go('cup'),
      sub: p.cup && p.cup.rounds.length < standardCourses.length ? 'R' + two(p.cup.rounds.length + 1) : '',
    },
    { icon: CarFront, zh: '我的车库', en: 'Garage', run: () => game.go('garage') },
    { icon: Users, zh: '多人联机', en: 'Multiplayer', run: () => game.go('online') },
    { icon: IdCard, zh: '车手档案', en: 'Driver Profile', run: () => game.go('records') },
    { icon: Settings, zh: '游戏设置', en: 'Settings', run: () => game.go('settings') },
    ...(game.desktop ? [{ icon: LogOut, zh: '退出游戏', en: 'Quit', run: () => game.go('exit') }] : []),
  ].map(({ zh, en, ...item }) => ({
    ...item,
    label: t(zh, en),
    caption: isEnglish.value || ('sub' in item && item.sub) ? '' : en,
  }))
)
</script>
<template>
  <main class="home page" data-page>
    <div class="home-viewer">
      <OrbitSurface @pointerdown.prevent />
      <span class="home-rotate-hint">
        <Rotate3d aria-hidden="true" />
        {{ state.device === 'pad' ? t('Y 切换视角', 'Y Cycle view') : t('拖动调整视角', 'Drag to rotate or tilt') }}
      </span>
    </div>
    <header class="home-header">
      <button class="identity" :aria-label="t('打开车手档案', 'Open driver profile')" @click="game.go('records')">
        <span class="portrait" aria-hidden="true"></span>
        <span class="identity-copy">
          <span>
            <b :title="playerName(p.name)">{{ playerName(p.name) }}</b>
            <em>LV. {{ two(level(p)) }}</em>
          </span>
          <span class="identity-xp">
            <span class="level-line"><i :style="{ width: (p.xp % 1000) / 10 + '%' }"></i></span>
            <small>{{ p.xp % 1000 }} / 1000 XP</small>
          </span>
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
          class="icon-button help-button"
          :aria-label="t('操作指南', 'How to Play')"
          :title="t('操作指南 (H)', 'How to Play (H)')"
          @click="game.go('guide')"
        >
          <BookOpen />
          <span class="help-label">{{ t('指南', 'Guide') }}</span>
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
      <button
        class="car-info"
        :aria-label="t('改装当前赛车', 'Customize car')"
        :title="t('前往车库', 'Open Garage')"
        @click="game.go('garage')"
      >
        <span :key="car.code" class="car-description" aria-live="polite" aria-atomic="true">
          <span class="quick-details">
            {{ car.make }}
            <b>{{ car.code }}</b>
          </span>
          <span class="car-spec">
            <span v-if="!isEnglish">{{ car.name }}</span>
            <span>{{ label(car.style) }}</span>
            <span class="numeric">{{ car.drive }}</span>
            <span class="numeric">{{ car.top }} km/h</span>
          </span>
        </span>
        <span class="car-dots" aria-hidden="true">
          <i v-for="(_, i) in cars" :key="i" :class="{ on: i === p.car }"></i>
        </span>
      </button>
      <button class="car-step" :aria-label="t('下一辆赛车', 'Next car')" @click="game.cycleCar(1)">
        <ChevronRight />
      </button>
    </section>
    <footer class="home-footer">
      <div class="hints">
        <template v-if="state.device === 'keys'">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd>
            {{ t('选择', 'Select') }}
          </span>
          <span>
            <kbd>←</kbd>
            <kbd>→</kbd>
            {{ t('换车', 'Car') }}
          </span>
          <span>
            <kbd>Enter</kbd>
            {{ t('确认', 'Confirm') }}
          </span>
        </template>
        <template v-else-if="state.device === 'pad'">
          <span>
            <kbd>{{ t('十字键', 'D-pad') }}</kbd>
            {{ t('选择 / 换车', 'Select / Car') }}
          </span>
          <span>
            <kbd>A</kbd>
            {{ t('确认', 'Confirm') }}
          </span>
        </template>
        <button
          class="home-quick"
          :aria-label="t('快速比赛', 'Quick Race')"
          :aria-description="eventLabel"
          :title="eventLabel"
          @click="game.start()"
        >
          <Zap v-if="state.device === 'touch'" />
          <kbd v-else>{{ state.device === 'keys' ? 'Space' : 'Start' }}</kbd>
          {{ t('快速比赛', 'Quick Race') }}
          <span>{{ eventLabel }}</span>
        </button>
      </div>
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
        <span :key="p.settings.song" class="song-title" aria-live="polite">{{ songs[p.settings.song] }}</span>
        <SkipForward class="next" />
      </button>
    </footer>
  </main>
</template>
<style>
.home {
  --bar: max(44px, calc(50 * var(--u)));
  --foot: max(52px, 8vh);
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: var(--bar) minmax(0, 1fr) var(--foot);
  padding: var(--edge) max(var(--gutter), env(safe-area-inset-right)) env(safe-area-inset-bottom) var(--gutter);
  background:
    linear-gradient(90deg, #060914f2, #080d1cca 20%, #080d1c62 34%, transparent 54%),
    linear-gradient(0deg, #040717ed, #06081880 12%, transparent 28%, transparent 77%, #04061775);
}
.home-viewer {
  position: absolute;
  inset: calc(var(--edge) + var(--bar)) 0 calc(var(--foot) + env(safe-area-inset-bottom)) 33%;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding-top: 12vh;
}
.home-rotate-hint {
  display: flex;
  align-items: center;
  gap: 0.55em;
  padding: 0.35em 0.85em;
  font-size: max(12px, calc(14 * var(--u)));
  color: #e0e5f5;
  background: #080b15ad;
  pointer-events: none;
}
.home-rotate-hint svg {
  width: 1.3em;
  height: 1.3em;
  color: var(--acid);
}
.home-viewer:active .home-rotate-hint {
  visibility: hidden;
}
.home-header,
.home-footer,
.home-tools,
.identity,
.identity-copy > span,
.home-quick,
.quick-car,
.car-spec {
  display: flex;
  align-items: center;
}
.home-header,
.home-footer,
.identity-copy > span {
  justify-content: space-between;
}
.home-header,
.home-footer {
  gap: 10px;
  position: relative;
  z-index: 1;
}
.home-header {
  container: home-actions / inline-size;
}
.home-tools {
  gap: max(6px, calc(9 * var(--u)));
}
.home-tools .icon-button {
  min-width: 44px;
  min-height: 44px;
  background-color: #0a1224cb;
}
.home-tools :is(.language-toggle, .help-button) {
  width: auto;
  display: flex;
  gap: 0.5em;
  padding-inline: 0.95em;
  font-size: max(13px, calc(15 * var(--u)));
  font-weight: 700;
  white-space: nowrap;
}
.identity {
  position: relative;
  min-width: 0;
  gap: calc(14 * var(--u));
  min-height: 44px;
}
.identity-copy {
  display: grid;
  gap: max(4px, calc(5 * var(--u)));
  min-width: 0;
  width: max-content;
  grid-template-columns: minmax(0, 1fr);
}
.identity-copy > span {
  gap: 1em;
  min-width: 0;
}
.identity-copy b {
  max-width: 13em;
  font-size: max(14px, calc(18 * var(--u)));
  letter-spacing: 0.04em;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.identity-copy em {
  flex: none;
  font: 900 italic max(12px, calc(15 * var(--u))) var(--display);
  color: var(--acid);
}
.identity-xp small {
  font: 500 max(11px, calc(12 * var(--u))) var(--mono);
  white-space: nowrap;
  color: #c2cee4;
}
.identity-xp .level-line {
  width: calc(112 * var(--u));
}
.home-left {
  display: flex;
  flex-direction: column;
  justify-content: safe center;
  gap: min(3.6vh, calc(32 * var(--u)));
  min-height: 0;
  width: min(34vw, calc(467 * var(--u)));
  padding-inline: calc(15 * var(--u));
  overflow-y: auto;
  overflow-x: hidden;
}
.wordmark {
  width: min(100%, 49vh);
  flex: none;
  margin-left: calc(-5 * var(--u));
  filter: drop-shadow(0 6px 16px #0005);
}
.home-cn {
  margin-top: 0.8vh;
  width: 96%;
  display: flex;
  align-items: center;
  gap: calc(16 * var(--u));
  color: #f7f9ff;
}
.home-cn h1 {
  font-size: calc(25 * var(--u));
  letter-spacing: 0.48em;
  padding-left: 0.48em;
  line-height: 1.28;
  font-weight: 900;
  transform: skewX(-11deg);
  white-space: nowrap;
}
.home-cn i {
  flex: 1;
  height: 2px;
  background: linear-gradient(90deg, #e5e9fcaa, #eaedff17);
}
.home-cn i:first-child {
  transform: rotate(180deg);
}
.home .menu-list {
  gap: min(0.78vh, 10px);
  width: min(100% - 12px, calc(384 * var(--u)));
}
.home .stack-item {
  height: max(44px, min(6.65vh, calc(56 * var(--u))));
  font-size: max(16px, calc(20 * var(--u)));
  gap: calc(16 * var(--u));
  padding-inline: calc(27 * var(--u));
}
.home .menu-list:has(:nth-child(7)) .stack-item {
  height: min(6.05vh, calc(51 * var(--u)));
}
.quick-car {
  position: absolute;
  bottom: calc(var(--foot) + 2vh + env(safe-area-inset-bottom));
  left: 65%;
  transform: translateX(-50%);
  gap: calc(24 * var(--u));
}
.car-info {
  display: grid;
  width: max(202px, calc(270 * var(--u)));
  min-height: 44px;
  align-content: center;
  gap: calc(11 * var(--u));
  text-shadow:
    0 1px 6px #000,
    0 1px 10px #01040c;
}
.car-description {
  display: grid;
  gap: calc(6 * var(--u));
  white-space: nowrap;
  animation: car-label-in 0.2s var(--ease);
}
.quick-details {
  font: 900 italic max(18px, calc(29 * var(--u))) / 1 var(--display);
  letter-spacing: 0.02em;
}
.quick-details b {
  color: var(--acid);
}
.car-spec {
  justify-content: center;
  color: #e2e9fa;
  font-size: max(12px, calc(14 * var(--u)));
  font-weight: 620;
}
.car-spec span + span::before {
  content: '';
  display: inline-block;
  width: 1px;
  height: 0.75em;
  background: #9eadcbba;
  margin-inline: 0.85em;
  transform: skewX(-15deg);
}
.car-dots {
  display: flex;
  gap: 4px;
  transform: skewX(-25deg);
}
.car-dots i {
  flex: 1;
  height: max(3px, calc(4 * var(--u)));
  background: #b4c3e069;
}
.car-dots .on {
  background: var(--acid);
  box-shadow: 0 0 8px #dbff3945;
}
.car-step {
  width: calc(46 * var(--u));
  height: calc(46 * var(--u));
  min-width: 44px;
  min-height: 44px;
  display: grid;
  place-items: center;
  background: #070d1b8f;
  border: 1px solid #bed5ff45;
  transform: skewX(-10deg);
}
.car-step svg {
  width: max(19px, calc(23 * var(--u)));
  height: max(19px, calc(23 * var(--u)));
  transform: skewX(10deg);
}
.home-footer {
  border-top: 1px solid #b2c4ec35;
}
.home-quick {
  min-height: 44px;
  font-weight: 700;
  color: var(--text);
  font-size: max(13px, calc(14 * var(--u)));
}
.home-quick span {
  margin-left: 0.7em;
  font-weight: 500;
  color: #bac7df;
  padding-left: 1em;
  border-left: 1px solid #8da1cc66;
}
.home-quick svg {
  color: var(--acid);
  fill: currentColor;
}
.station {
  display: flex;
  align-items: center;
  gap: calc(11 * var(--u));
  min-height: 44px;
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
@keyframes car-label-in {
  from {
    opacity: 0.4;
    transform: translateY(4px);
  }
}
.song-title {
  animation: appear 0.2s;
}
@media (hover: hover) {
  .car-step:hover,
  .home-tools .icon-button:hover {
    background: #121e32;
    border-color: var(--acid);
    color: var(--acid);
  }
  .station:hover,
  .car-info:hover,
  .identity:hover,
  .home-quick:hover {
    color: var(--acid);
  }
}
@media (max-width: 1080px), (max-height: 610px) {
  .home .stack-caption {
    display: none;
  }
  .home .stack-caption + .stack-next {
    margin-left: auto;
  }
  .home-quick span {
    display: none;
  }
  .identity-copy > span {
    gap: 0.55em;
  }
  .identity-xp .level-line {
    width: 82px;
  }
  .car-spec {
    font-size: 11px;
  }
  .car-spec span + span::before {
    margin-inline: 0.55em;
  }
}
@media (max-width: 820px), (max-height: 565px) {
  .home-tools .help-label,
  .identity-xp small,
  .home .hints > span {
    display: none;
  }
  .home-tools .help-button {
    width: 44px;
    justify-content: center;
    padding: 0;
  }
  .identity-xp .level-line {
    width: 100%;
  }
  .identity {
    gap: 8px;
  }
  .home .station {
    font-size: 11px;
    min-height: 44px;
    gap: 7px;
  }
  .home .station svg {
    width: 16px;
  }
  .home .station .next {
    width: 13px;
    margin: 0;
  }
  .home .stack-item {
    font-size: 15px;
  }
  .home-cn h1 {
    font-size: clamp(14px, 2.3vh, 20px);
  }
  .quick-car {
    gap: 10px;
  }
}
@media (max-aspect-ratio: 27/25) {
  .home {
    --bar: clamp(44px, 5.5vh, 60px);
    --foot: max(52px, 7.45vh);
    background: linear-gradient(#05091ac9, transparent 26%, transparent 40%, #05081598 55%, #060a18f2 91%);
  }
  .home-viewer {
    inset: 24% 0 43%;
    padding-top: 2vh;
  }
  .home-left {
    width: 100%;
    align-items: center;
    justify-content: space-between;
    padding: 2.4vh 0 2vh;
    gap: 0;
  }
  .home .wordmark {
    width: min(62vw, 27vh);
    margin-left: 0;
  }
  .home-cn {
    margin-top: 0.55vh;
  }
  .quick-car {
    left: 50%;
    bottom: auto;
    top: 50.8%;
    transform: translate(-50%, -50%);
    gap: max(10px, 3vw);
  }
  .home .menu-list {
    width: min(94%, 430px);
    gap: min(0.7vh, 7px);
  }
  .home .stack-item {
    height: clamp(44px, 5.2vh, 64px);
    font-size: clamp(16px, 2vh, 22px);
    padding-inline: 8%;
  }
  .home .menu-list:has(:nth-child(7)) .stack-item {
    height: min(4.38vh, 58px);
  }
  .home .station {
    letter-spacing: 0.05em;
  }
  .home .car-info {
    gap: 6px;
  }
  .home .hints > span,
  .home-quick span {
    display: none;
  }
}
@media (min-aspect-ratio: 3/5) and (max-aspect-ratio: 27/25) {
  .home-viewer {
    top: 20%;
    justify-content: flex-end;
    padding: 0 var(--gutter);
  }
}
@media (max-width: 560px) {
  .home-header {
    gap: 6px;
  }
  .home-tools {
    gap: 4px;
  }
  .home-tools .language-toggle {
    padding-inline: 0.5em;
    font-size: 12px;
  }
  .home-tools .language-toggle svg {
    display: none;
  }
  .identity-copy b {
    font-size: 13px;
  }
  .identity-copy em {
    font-size: 11px;
  }
  .identity-copy > span {
    gap: 4px;
  }
  .home .portrait {
    width: 36px;
    height: 36px;
  }
  .home .identity {
    gap: 6px;
  }
}
@media (max-width: 385px) {
  .identity-copy em {
    display: none;
  }
  .home .station {
    font-size: 10px;
  }
  .home .station .next {
    display: none;
  }
  .quick-car {
    gap: 6px;
  }
  .home .car-info {
    width: clamp(138px, calc(100vw - 2 * var(--gutter) - 110px), 202px);
  }
  .home .quick-details {
    font-size: 16px;
  }
  .home .car-spec span:first-child:not(.numeric),
  .home .car-spec span:nth-child(2)::before {
    display: none;
  }
  .home-quick {
    font-size: 12px;
  }
  .home-quick kbd {
    font-size: 10px;
    padding-inline: 3px;
  }
}
@media (max-aspect-ratio: 27/25) and (max-height: 819px),
  (max-aspect-ratio: 27/25) and (min-width: 530px),
  (min-aspect-ratio: 27/25) and (max-height: 565px) {
  .home .menu-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    container: menu-actions / inline-size;
    gap: max(5px, 1vh) max(7px, 1vw);
    width: min(96%, 464px);
  }
  .home .stack-item,
  .home .menu-list:has(:nth-child(7)) .stack-item {
    height: clamp(44px, 8vh, 60px);
    gap: 0.55em;
    letter-spacing: 0.03em;
    padding-inline: 1.2em;
    font-size: clamp(14px, 3.7vw, 18px);
  }
  .home .stack-caption,
  .home .stack-next,
  .home .stack-item small {
    display: none;
  }
  .home .menu-list {
    --stack-step: 0px;
  }
  .home .stack-item:lang(en) {
    font-family: var(--condensed);
    font-size: clamp(16px, 4.3vw, 20px);
    letter-spacing: 0;
  }
  .home .menu-list:has(:nth-child(7)) .stack-item:first-child {
    grid-column: 1/-1;
  }
}
/* On a phone keep the actions on the left, with the car controls under the
   right thumb. The entire footer sits above the gesture area. */
@media (min-aspect-ratio: 27/25) and (max-height: 565px) {
  .home {
    --bar: 44px;
    --foot: clamp(56px, 16vh, 72px);
    --edge: max(6px, env(safe-area-inset-top));
    grid-template-columns: min(44%, 464px) minmax(0, 1fr);
    background:
      linear-gradient(90deg, #050913ed, #060a1ad9 18%, #070c1b67 36%, transparent 56%),
      linear-gradient(0deg, #040716fa, #060b1bd6 14%, transparent 31%, transparent 70%, #06081883);
  }
  .home-viewer {
    left: 44%;
    padding-top: 3vh;
  }
  .home-header {
    grid-column: 2;
    grid-row: 1;
    justify-content: flex-end;
    gap: clamp(12px, 2vw, 26px);
  }
  .home-header .identity {
    max-width: min(27vw, 245px);
    text-shadow: 0 1px 4px #050915;
  }
  .home .portrait {
    height: 38px;
    width: 38px;
  }
  .home-left {
    grid-column: 1;
    grid-row: 1 / 3;
    container-type: size;
    width: 100%;
    align-items: center;
    gap: 2vh;
    padding-inline: 5px;
  }
  /* The wordmark takes the remaining height, keeping the SVG's own aspect
     ratio while protecting all three rows of touch targets. */
  .home .wordmark {
    display: flex;
    flex-direction: column;
    align-items: center;
    width: clamp(150px, 66%, 320px);
    margin: 0;
    min-height: 0;
    flex-shrink: 1;
  }
  .wordmark .nightrush {
    min-height: 0;
  }
  .home .menu-list {
    flex-shrink: 0;
  }
  .home-cn h1 {
    font-size: clamp(14px, 3.4vh, 18px);
  }
  .home-cn {
    margin-top: 3px;
    gap: 11px;
  }
  .home .stack-item,
  .home .menu-list:has(:nth-child(7)) .stack-item {
    font-size: clamp(15px, 1.97vw, 18px);
    height: clamp(44px, 13.34vh, 57px);
    padding-inline: 11%;
  }
  .home .stack-item:lang(en) {
    font-size: clamp(16px, 2.1vw, 20px);
  }
  .home .stack-ico {
    height: 1.2em;
    width: 1.2em;
  }
  .home .menu-list:has(:nth-child(7)) .stack-item {
    height: max(31px, 8.4vh);
  }
  @container (max-height: 270px) {
    .home .menu-list {
      row-gap: 4px;
    }
    .home-cn h1 {
      font-size: 13px;
    }
  }
  @container (max-height: 244px) {
    .home-cn {
      display: none;
    }
  }
  .home-footer {
    grid-row: 3;
    grid-column: 1;
    justify-content: flex-start;
    gap: 2vw;
  }
  .home-quick {
    font-size: 14px;
    gap: 6px;
  }
  .home-quick:has(svg) {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0 8px;
    align-content: center;
    text-align: left;
  }
  .home-quick svg {
    grid-row: 1/3;
    height: 21px;
    width: 21px;
  }
  .home-quick:has(svg) span {
    display: block;
    padding: 0;
    margin: 0;
    border: 0;
    font-size: 11px;
    letter-spacing: 0;
  }
  .home .station {
    gap: 7px;
    font-size: 11px;
    line-height: 1.12;
    letter-spacing: 0.03em;
    text-align: left;
    min-width: 44px;
  }
  .station .song-title {
    font: 700 13px/1 var(--condensed);
    white-space: nowrap;
  }
  .quick-car {
    position: static;
    grid-column: 2;
    grid-row: 3;
    justify-content: center;
    border-top: 1px solid #b2c4ec35;
    transform: none;
    gap: clamp(8px, 2.5vw, 32px);
  }
  .car-info {
    width: clamp(175px, 24vw, 250px);
    gap: 4px;
  }
  .car-description {
    gap: 3px;
  }
  .quick-details {
    font-size: clamp(17px, 2.22vw, 22px);
  }
  .car-spec {
    font-size: 11px;
  }
  .car-dots {
    gap: 3px;
  }
  .car-dots i {
    height: 2px;
  }
}
@media (max-height: 565px) and (min-aspect-ratio: 27/25) and (max-width: 760px) {
  .home .station .song-title {
    display: none;
  }
  .home .station {
    justify-content: center;
  }
  .car-spec span + span::before {
    margin-inline: 0.36em;
  }
  .quick-car {
    gap: 9px;
  }
  .home-quick:has(svg) span {
    font-size: 12px;
  }
  .home-tools .language-toggle svg {
    display: none;
  }
  .home-header .home-tools .language-toggle {
    padding: 0 0.5em;
  }
  .home-header .home-tools {
    gap: 4px;
  }
  .home-header .identity-copy em {
    display: none;
  }
  .home .station {
    min-width: 48px;
  }
  .home-header {
    gap: 8px;
  }
}
@media (max-height: 565px) and (min-aspect-ratio: 27/25) and (max-width: 620px) {
  .home .menu-list {
    width: 99%;
  }
  .home .car-info {
    width: 145px;
  }
  .home-header .identity {
    gap: 5px;
  }
  .home .portrait {
    width: 34px;
    height: 34px;
  }
  .home .car-spec span:first-child:not(.numeric) {
    display: none;
  }
  .home .car-spec span:nth-child(2)::before {
    display: none;
  }
  .home-quick:has(svg) span {
    display: none;
  }
}
@media (min-width: 530px) and (max-aspect-ratio: 27/25) {
  .home .menu-list {
    width: min(90%, 580px);
    gap: 10px;
  }
  .home .stack-item {
    padding-inline: 14%;
    gap: 1em;
  }
  .home-left {
    padding-bottom: 4vh;
  }
  .quick-car {
    top: 59%;
  }
}
@media (max-height: 819px) and (max-aspect-ratio: 27/25) {
  .home .menu-list {
    margin-bottom: 2vh;
  }
  .quick-car {
    top: 56%;
  }
}
@media (max-height: 660px) and (max-aspect-ratio: 27/25) {
  .home .menu-list {
    margin-bottom: 0;
  }
  .quick-car {
    top: 53%;
  }
  .car-spec {
    display: none;
  }
  .home .wordmark {
    width: 25vh;
  }
}
@container home-actions (max-width:255px) {
  .home .identity {
    min-width: 44px;
    justify-content: center;
  }
  .home-header:has(.home-tools > :nth-child(4)) .identity-copy {
    display: none;
  }
  .home-header .home-tools .language-toggle {
    padding-inline: 0.28em;
  }
}
/* On narrow columns, give the label the space inside the sloping edges. */
@container menu-actions (max-width:285px) {
  .home .menu-list .stack-item {
    padding-inline: 0.76em;
    gap: 0.42em;
    letter-spacing: 0;
    font-size: 14px;
  }
  .home .menu-list .stack-item:lang(en) {
    font-size: 15px;
  }
  .home .menu-list .stack-ico {
    width: 16px;
    height: 16px;
  }
}
@container menu-actions (max-width:237px) {
  .home .menu-list .stack-item {
    padding: 0;
    justify-content: center;
    font-size: 15px;
  }
  .home .menu-list .stack-item:lang(en) {
    font-size: 16px;
  }
  .home .menu-list .stack-ico {
    display: none;
  }
}
</style>
