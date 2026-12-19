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
        {{ label(race.track.course.name) }} · {{ label(modes.find(m => m.id === race.setup.mode)?.name) }}
        <span>{{ timeText(race.elapsed) }}</span>
      </p>
      <MenuList :items="menu" />
    </section>
  </main>
</template>
<style>
.pause-menu {
  display: flex;
  align-items: center;
  padding-left: 8vw;
  background: linear-gradient(90deg, #050916f9, #050916e6 20%, #0509167a 51%, #06091844 97%);
  backdrop-filter: blur(4px);
}
.pause-menu .english {
  letter-spacing: 0.29em;
  font-size: calc(19 * var(--u));
}
.pause-menu h1 {
  font-size: calc(56 * var(--u));
  line-height: 1.41;
  letter-spacing: 0.06em;
  transform: skewX(-10deg);
}
.pause-menu p {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1em;
  width: calc(343 * var(--u));
  font-size: max(12px, calc(14 * var(--u)));
  color: #c6cee6;
  letter-spacing: 0.03em;
  white-space: nowrap;
  margin: calc(9 * var(--u)) 0 calc(33 * var(--u));
}
.pause-menu p span {
  font-family: var(--mono);
  color: white;
}
.pause-menu:lang(en) h1 {
  font-family: var(--display);
  font-weight: 900;
  letter-spacing: 0.015em;
}
.pause-menu:lang(en) p {
  min-width: min(78vw, 255px);
  letter-spacing: normal;
  gap: 0.45em;
}
</style>
