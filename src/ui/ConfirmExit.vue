<script setup lang="ts">
import { useSession } from '../session'
import { DoorOpen } from '@lucide/vue'
const game = useSession()
const exit = game.state.screen === 'exit'
const reset = game.state.screen === 'resetCup'
</script>
<template>
  <main class="page confirm" data-page role="alertdialog" aria-labelledby="confirm-title">
    <section>
      <DoorOpen />
      <h1 id="confirm-title">{{ exit ? '退出游戏？' : reset ? '重置当前赛季？' : '退出本场比赛？' }}</h1>
      <p v-if="exit">{{ game.state.saving ? '进度已在本机保存。' : '本机存档不可用，退出后将丢失本次进度。' }}</p>
      <p v-else-if="reset">将清空本赛季的积分和分站进度。车手经验、历届冠军和赛道纪录都会保留。</p>
      <p v-else-if="game.inCup">本场比赛尚未结束。已完成的分站积分会保留，你可以稍后再挑战本站。</p>
      <p v-else>本场比赛尚未结束，成绩不会计入车手档案。</p>
      <div>
        <button class="action primary" data-default @click="game.back()">取消</button>
        <button v-if="exit" class="action" @click="game.quit()">退出游戏</button>
        <button v-else-if="reset" class="action danger" @click="game.resetCup()">确认重置</button>
        <button v-else-if="game.inCup" class="action" @click="game.leave('cup')">返回锦标赛</button>
        <button v-else class="action" @click="game.leave('events')">返回赛事选择</button>
      </div>
    </section>
  </main>
</template>
<style>
.confirm {
  display: grid;
  place-items: center;
  background: #030613aa;
  backdrop-filter: blur(7px);
}
.confirm section {
  padding: calc(42 * var(--u));
  background: #121829;
  clip-path: var(--cut);
  min-width: min(460px, 92vw);
  max-width: 94vw;
}
.confirm section > svg {
  color: var(--acid);
  width: calc(38 * var(--u));
  height: calc(38 * var(--u));
  margin-bottom: 1em;
}
.confirm h1 {
  letter-spacing: 0.03em;
  font-size: calc(29 * var(--u));
}
.confirm p {
  color: #c4cde0;
  margin: 1em 0 2em;
}
.confirm section > div {
  display: flex;
  gap: 12px;
}
.confirm .action {
  flex: 1;
  padding: 0 1.22em;
}
</style>
