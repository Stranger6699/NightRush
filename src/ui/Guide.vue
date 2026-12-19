<script setup lang="ts">
import { computed } from 'vue'
import { useSession } from '../session'
import { Keyboard, Gamepad2, ChevronRight } from '@lucide/vue'
import TopBar from './TopBar.vue'
import DrivingIcon from './DrivingIcon.vue'
const game = useSession()
const touch = computed(() => game.state.device === 'touch')
const rows = [
  ['gas', '油门加速', 'W / ↑', 'RT / A', '按住右下方的油门'],
  ['brake', '刹车', 'S / ↓', 'LT', '停稳后继续按住可倒车'],
  ['steer', '左右转向', 'A D / ← →', '左摇杆', '按住箭头，左右滑动换向'],
  ['handbrake', '手刹漂移', 'Space', 'X', '转向时按住漂移'],
  ['nitro', '氮气加速', 'Shift', 'LB', '按住氮气喷射'],
  ['rear', '按住后视', 'Q', 'RB', '松开后回到原视角'],
  ['camera', '切换镜头', 'C', 'Y', '轻点镜头切换视角'],
  ['skip', '跳过练习', 'H', '方向键 ↑', '点练习提示旁的跳过图标'],
  ['reset', '车辆复位', 'R', 'View', '发车后轻点复位'],
  ['pause', '暂停 / 继续', 'Esc / P', 'Menu', '点暂停，再选继续比赛'],
] as const
</script>
<template>
  <main class="page screen shade guide" data-page>
    <TopBar title="操作指南" en="How to play">
      <span class="guide-cabin">横屏可切至驾驶舱</span>
    </TopBar>
    <div class="guide-content" data-scroll="page">
      <section class="key-table" :class="{ 'touch-guide': touch }">
        <div>
          <b>驾驶操作</b>
          <b v-if="touch">触屏 · 支持多指操作</b>
          <template v-else>
            <b>
              <Keyboard />
              键盘
            </b>
            <b>
              <Gamepad2 />
              手柄
            </b>
          </template>
        </div>
        <div v-for="[icon, label, key, pad, gesture] in rows" :key="icon">
          <span class="drive-legend">
            <DrivingIcon :name="icon" :data-action="icon" />
            <span>
              {{ label }}
              <small v-if="icon === 'brake' && !touch">按住倒车</small>
            </span>
          </span>
          <span v-if="touch">{{ gesture }}</span>
          <template v-else>
            <span>
              <kbd>{{ key }}</kbd>
            </span>
            <span>{{ pad }}</span>
          </template>
        </div>
      </section>
      <section class="tips">
        <div
          v-for="(pair, index) in [
            ['完美起步', '最后一灯变黄时首次踩下油门，保持到绿灯。抓住这 0.20 秒，免费加速 0.6 秒。'],
            ['尾流超车', '跟在前车正后方，氮气表亮起时开始充能。切到一侧再喷射，青色加速带也能补能。'],
            [
              '漂移出弯',
              '按住手刹有效漂移 0.6 秒，松开后 0.4 秒内回正到 8° 以内。反打可续连击，重撞只保留三成分数。',
            ],
            [
              '回放与拍照',
              touch
                ? '在回放中选「关键时刻」。从暂停菜单或回放进入拍照模式，拖动旋转，双指缩放。'
                : '点计时结算的红色分段回看失时处，或在回放中选「关键时刻」。按 V 拍照，拖动旋转，按 X 保存。',
            ],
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
      <span>横屏可切换驾驶舱。触屏可同时按下多个按钮，拇指在左右箭头间滑动即可换向。</span>
      <button class="action primary" data-default @click="game.back()">
        知道了
        <ChevronRight />
      </button>
    </footer>
  </main>
</template>
<style>
.guide-cabin {
  display: none;
  font-size: 12px;
  color: var(--soft);
}
.guide-content {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 1.24fr 1fr;
  gap: 6vw;
  align-items: safe center;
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
.key-table.touch-guide > div {
  grid-template-columns: 40% 1fr;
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
.drive-legend {
  display: flex;
  align-items: center;
  gap: 0.52em;
  text-wrap: balance;
  line-height: 1.15;
}
.drive-legend svg {
  width: 1.34em;
  height: 1.34em;
}
.drive-legend small {
  display: inline-block;
  color: #c3d0ea;
  font-size: 0.9em;
  white-space: nowrap;
}
.drive-legend [data-action='gas'] {
  color: var(--acid);
}
.drive-legend [data-action='brake'] {
  color: #ff9699;
}
.drive-legend [data-action='nitro'] {
  color: var(--ice);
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
