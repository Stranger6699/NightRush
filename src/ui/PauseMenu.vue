<script setup lang="ts">
import { Play, RotateCcw, Camera, Settings, Keyboard, LogOut } from '@lucide/vue'
import { useSession } from '../session'
import { modes } from '../game/catalog'
import { timeText } from '../game/math'
import MenuList from './MenuList.vue'
const game = useSession()
const race = game.race.value!
const menu = [
  { icon: Play, label: '继续比赛', run: () => game.resume() },
  { icon: RotateCcw, label: '重新开始', run: () => game.start() },
  { icon: Camera, label: '拍照模式', run: () => game.go('photo') },
  { icon: Settings, label: '游戏设置', run: () => game.go('settings') },
  { icon: Keyboard, label: '操作指南', run: () => game.go('guide') },
  { icon: LogOut, label: '退出比赛', run: () => game.go('leave') },
]
</script>
<template>
  <main class="page pause-menu" data-page>
    <section>
      <div class="english acid">{{ game.inCup ? '锦标赛 · 第 ' + (race.setup.course + 1) + ' 站' : 'PAUSED' }}</div>
      <h1>比赛暂停</h1>
      <p>
        {{ race.track.course.name }} · {{ modes.find(m => m.id === race.setup.mode)?.name }}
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
</style>
