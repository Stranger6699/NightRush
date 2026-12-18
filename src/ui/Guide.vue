<script setup lang="ts">
import { useSession } from '../session'
import { Keyboard, Gamepad2, ChevronRight } from '@lucide/vue'
import TopBar from './TopBar.vue'
const game = useSession()
const rows = [
  ['加速', 'W / ↑', 'RT / A'],
  ['刹车 · 按住倒车', 'S / ↓', 'LT'],
  ['转向', 'A D / ← →', '左摇杆'],
  ['手刹漂移', 'Space', 'X'],
  ['氮气加速', 'Shift', 'LB'],
  ['向后看', 'Q', 'RB'],
  ['切换视角', 'C', 'Y'],
  ['车辆复位', 'R', 'View'],
  ['暂停 / 继续', 'Esc / P', 'Menu'],
]
</script>
<template>
  <main class="page screen shade guide" data-page>
    <TopBar title="操作指南" en="How to play" />
    <div class="guide-content">
      <section class="key-table">
        <div>
          <b>驾驶操作</b>
          <b>
            <Keyboard />
            键盘
          </b>
          <b>
            <Gamepad2 />
            手柄
          </b>
        </div>
        <div v-for="row in rows" :key="row[0]">
          <span>{{ row[0] }}</span>
          <span>
            <kbd>{{ row[1] }}</kbd>
          </span>
          <span>{{ row[2] }}</span>
        </div>
      </section>
      <section class="tips">
        <div
          v-for="(pair, index) in [
            ['过弯与漂移', '黄箭头指向出弯方向。入弯前收油或点刹，打方向时按住手刹甩尾，出弯松开并回正。'],
            ['氮气与尾流', '压过青色加速带可补充氮气。漂移或贴近前车跟跑也会充能，出弯时再加速。'],
            ['连击与计时', '漂移时变向可以延续连击，重撞只保留三成分数。计时挑战会保存最快一圈的幽灵车。'],
            ['回放与拍照', '完赛后可回放。比赛或回放中按 V 拍照，拖动旋转，滚轮或双指缩放，按 X 保存。'],
          ]"
          :key="pair[0]"
        >
          <strong>0{{ index + 1 }}</strong>
          <div>
            <h2>{{ pair[0] }}</h2>
            <p>{{ pair[1] }}</p>
          </div>
        </div>
      </section>
    </div>
    <footer class="guide-footer">
      <span>触屏设备可使用虚拟按键，横屏体验更佳。</span>
      <button class="action primary" data-default @click="game.back()">
        知道了
        <ChevronRight />
      </button>
    </footer>
  </main>
</template>
<style>
.guide-content {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 1.24fr 1fr;
  gap: 6vw;
  align-items: center;
  overflow-y: auto;
  width: min(100%, 1190 * var(--u));
  margin: auto;
}
.key-table > div {
  display: grid;
  grid-template-columns: 1.1fr 1fr 0.75fr;
  align-items: center;
  padding: 0 0.94em;
  height: calc(52 * var(--u));
  border-bottom: 1px solid var(--line);
  font-size: max(13px, calc(16 * var(--u)));
}
.key-table > div:first-child {
  color: var(--acid);
  background: #d9ff2312;
  border: 0;
}
.key-table b {
  display: flex;
  align-items: center;
  gap: 8px;
}
.key-table b svg {
  width: 1.27em;
  height: 1.27em;
}
.key-table kbd {
  font-size: max(12px, calc(14 * var(--u)));
  padding: 0 0.76em;
}
.tips {
  display: grid;
  gap: calc(29 * var(--u));
}
.tips > div {
  display: flex;
  gap: calc(18 * var(--u));
}
.tips strong {
  font: 900 italic calc(25 * var(--u)) var(--display);
  color: var(--acid);
}
.tips h2 {
  font-size: max(15px, calc(21 * var(--u)));
  letter-spacing: 0.06em;
}
.tips p,
.guide-footer span {
  margin-top: 0.57em;
  line-height: 1.78;
  color: #bfcae0;
  letter-spacing: 0.02em;
  font-size: max(13px, calc(15 * var(--u)));
}
.guide-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
}
</style>
