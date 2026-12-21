<script setup lang="ts">
import { computed } from 'vue'
import { Play, RotateCcw, Camera, Settings, Keyboard, LogOut } from '@lucide/vue'
import { useSession } from '../session'
import { isEnglish, label, t } from '../i18n'
import { modes } from '../game/catalog'
import { timeText } from '../game/math'
import MenuList from './MenuList.vue'
const game = useSession()
const race = game.race.value!
const menu = computed(() => [
  { icon: Play, label: t('继续比赛', 'Resume'), run: () => game.resume() },
  { icon: RotateCcw, label: t('重新开始', 'Restart'), run: () => game.start() },
  { icon: Camera, label: t('拍照模式', 'Photo Mode'), run: () => game.go('photo') },
  { icon: Settings, label: t('游戏设置', 'Settings'), run: () => game.go('settings') },
  { icon: Keyboard, label: t('操作指南', 'How to Play'), run: () => game.go('guide') },
  { icon: LogOut, label: t('退出比赛', 'Quit Race'), run: () => game.go('leave') },
])
</script>
<template>
  <main class="page pause-menu" data-page>
    <section>
      <div v-if="game.inCup" class="english acid">
        {{ t('锦标赛 · 第 ' + (race.setup.course + 1) + ' 站', 'Grand Prix · Round ' + (race.setup.course + 1)) }}
      </div>
      <div v-else-if="!isEnglish" class="english acid">PAUSED</div>
      <h1>{{ t('比赛暂停', 'Paused') }}</h1>
      <p>
        <span>
          {{ label(race.track.course.name) }} ·
          {{ label(race.storm ? '危险模式' : modes.find(m => m.id === race.setup.mode)?.name) }}
        </span>
        <time>{{ timeText(race.elapsed) }}</time>
      </p>
      <MenuList :items="menu" />
    </section>
  </main>
</template>
<style>
.pause-menu {
  --side: min(8vw, calc(132 * var(--u)));
  display: flex;
  align-items: safe center;
  overflow: auto;
  padding: max(14px, env(safe-area-inset-top)) max(var(--side), env(safe-area-inset-right))
    max(14px, env(safe-area-inset-bottom)) max(var(--side), env(safe-area-inset-left));
  background: linear-gradient(90deg, #050916f9, #050916e6 20%, #0509168c 51%, #0609183d 97%);
  backdrop-filter: blur(3px);
}
.pause-menu section {
  width: min(100%, max(316px, calc(370 * var(--u))));
}
.pause-menu .english {
  font-size: clamp(13px, 2.15vh, 22px);
  letter-spacing: 0.2em;
}
.pause-menu h1 {
  font-size: clamp(32px, 6.6vh, 92px);
  line-height: 1.32;
  letter-spacing: 0.06em;
  transform: skewX(-10deg);
}
.pause-menu:lang(en) h1 {
  font-family: var(--display);
  font-style: italic;
  font-weight: 900;
  transform: none;
  letter-spacing: 0;
}
.pause-menu p {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.9em;
  margin: 0.6em 0 3vh;
  font-size: max(14px, calc(16 * var(--u)));
  color: #cfdbf0;
}
.pause-menu time {
  color: white;
  font: 700 1em var(--mono);
}
.pause-menu .menu-list {
  width: 100%;
  gap: clamp(5px, 0.84vh, 12px);
}
.pause-menu .stack-item {
  min-height: 44px;
  font-size: clamp(16px, 2.38vh, 30px);
  height: clamp(44px, 7.1vh, 92px);
  padding-inline: 1.45em;
  gap: 1em;
}
@media (max-aspect-ratio: 27/25) {
  .pause-menu {
    justify-content: center;
    background: linear-gradient(#060b19c2, #050817ed);
  }
  .pause-menu section {
    width: min(100%, 460px);
  }
}
@media (min-aspect-ratio: 27/25) and (max-height: 565px) {
  .pause-menu {
    --side: 6.5vw;
  }
  .pause-menu section {
    width: min(100%, clamp(348px, 54vw, 560px));
  }
  .pause-menu h1 {
    font-size: clamp(28px, 8.6vh, 48px);
  }
  .pause-menu p {
    margin: 0.24em 0 4vh;
    font-size: clamp(14px, 3.9vh, 17px);
  }
  .pause-menu .menu-list {
    --stack-step: 0px;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: clamp(6px, 1.6vh, 10px) clamp(7px, 1.3vw, 14px);
  }
  .pause-menu .stack-item {
    height: clamp(46px, 14.4vh, 67px);
    font-size: clamp(15px, 2vw, 20px);
    padding-inline: 13%;
    letter-spacing: 0.06em;
    gap: 0.8em;
  }
  .pause-menu .stack-item:lang(en) {
    letter-spacing: 0;
    gap: 0.6em;
  }
  .pause-menu .stack-next {
    display: none;
  }
}
@media (max-height: 300px) and (min-aspect-ratio: 27/25) {
  .pause-menu {
    padding-block: max(6px, env(safe-area-inset-top)) max(6px, env(safe-area-inset-bottom));
  }
  .pause-menu p {
    margin-bottom: 6px;
  }
  .pause-menu .stack-item {
    height: 44px;
  }
}
</style>
