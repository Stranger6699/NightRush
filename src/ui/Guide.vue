<script setup lang="ts">
import { computed } from 'vue'
import { t } from '../i18n'
import { useSession } from '../session'
import { keyLabel } from '../game/keyBindings'
import { Keyboard, Gamepad2, ChevronRight } from '@lucide/vue'
import TopBar from './TopBar.vue'
import DrivingIcon from './DrivingIcon.vue'
const game = useSession()
const touch = computed(() => game.state.device === 'touch')
const rows = [
  ['gas', t('油门加速', 'Throttle'), keyLabel('gas') + ' / ↑', 'RT / A', t('按住油门加速', 'Hold the throttle')],
  [
    'brake',
    t('刹车', 'Brake'),
    keyLabel('brake') + ' / ↓',
    'LT',
    t('停稳后继续按住可倒车', 'Keep holding to reverse'),
  ],
  [
    'steer',
    t('左右转向', 'Steer'),
    keyLabel('left') + ' ' + keyLabel('right') + ' / ← →',
    t('左摇杆', 'Left stick'),
    t('按住箭头，左右滑动换向', 'Slide between arrows to steer'),
  ],
  [
    'handbrake',
    t('手刹漂移', 'Drift'),
    keyLabel('handbrake'),
    'X',
    t('转向时按住漂移', 'Hold Drift while turning'),
  ],
  ['nitro', t('氮气加速', 'Nitro'), keyLabel('nitro'), 'LB', t('按住氮气喷射', 'Hold Nitro to boost')],
  ['rear', t('按住后视', 'Look back'), keyLabel('rear'), 'RB', t('松开后回到原视角', 'Release to face forward')],
  ['camera', t('切换镜头', 'Camera'), 'C', 'Y', t('轻点镜头切换视角', 'Tap to switch views')],
  [
    'skip',
    t('跳过练习', 'Skip tip'),
    'H',
    t('方向键 ↑', 'D-pad ↑'),
    t('点练习提示旁的跳过图标', 'Tap Skip beside the prompt'),
  ],
  ['reset', t('车辆复位', 'Reset'), 'R', 'View', t('发车后轻点复位', 'Tap Reset after the start')],
  [
    'pause',
    t('暂停 / 继续', 'Pause / Resume'),
    'Esc / P',
    'Menu',
    t('点暂停，再选继续比赛', 'Tap Pause, then Resume'),
  ],
] as const
</script>
<template>
  <main class="page screen shade guide" data-page>
    <TopBar title="操作指南" en="How to Play">
      <span class="guide-cabin">{{ t('横屏可切至驾驶舱', 'Cockpit in landscape') }}</span>
    </TopBar>
    <div class="guide-content" data-scroll="page">
      <section class="key-table" :class="{ 'touch-guide': touch }">
        <div>
          <b>{{ t('驾驶操作', 'Controls') }}</b>
          <b v-if="touch">{{ t('触屏 · 支持多指操作', 'Multi-touch') }}</b>
          <template v-else>
            <b>
              <Keyboard />
              {{ t('键盘', 'Keyboard') }}
            </b>
            <b>
              <Gamepad2 />
              {{ t('手柄', 'Gamepad') }}
            </b>
          </template>
        </div>
        <div v-for="[icon, label, key, pad, gesture] in rows" :key="icon">
          <span class="drive-legend">
            <DrivingIcon :name="icon" :data-action="icon" />
            <span>
              {{ label }}
              <small v-if="icon === 'brake' && !touch">{{ t('按住倒车', 'Hold to reverse') }}</small>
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
            [
              t('完美起步', 'Perfect Start'),
              t(
                '最后一灯变黄时首次踩下油门，保持到绿灯。抓住这 0.20 秒，免费加速 0.6 秒。',
                'Hit the throttle when the last light turns yellow and hold until green. Nail the 0.20s window for a free 0.6s boost.'
              ),
            ],
            [
              t('尾流超车', 'Slipstream'),
              t(
                '跟在前车正后方，氮气表亮起时开始充能。切到一侧再喷射，青色加速带也能补能。',
                'Follow a car closely until your nitro gauge lights up. Pull alongside and boost past. Cyan pads refill nitro too.'
              ),
            ],
            [
              t('漂移出弯', 'Perfect Exit'),
              t(
                '按住手刹有效漂移 0.6 秒，松开后 0.4 秒内回正到 8° 以内。反打可续连击，重撞只保留三成分数。',
                'Drift with the handbrake for 0.6s. Release and straighten to within 8° of the road in 0.4s. Countersteer to chain drifts. Hard hits cost 70% of your combo.'
              ),
            ],
            [
              t('回放与拍照', 'Replays and Photos'),
              touch
                ? t(
                    '在回放中选「关键时刻」。从暂停菜单或回放进入拍照模式，拖动旋转，双指缩放。',
                    'Select Highlights in a replay. Open Photo Mode from a replay or the pause menu. Drag to orbit and pinch to zoom.'
                  )
                : t(
                    '点计时结算的红色分段回看失时处，或在回放中选「关键时刻」。按 V 拍照，拖动旋转，按 X 保存。',
                    'Select the red split in Time Attack results to review lost time, or see Highlights in a replay. Press V for Photo Mode, drag to orbit and press X to save.'
                  ),
            ],
            [
              t('梦境赛车', 'Dream Race'),
              t(
                '驾驶首页选定的赛车，与五名 AI 车手竞速，固定三圈。上墙或倒挂时，左右仍以车手为准。各赛道断口位置不同，末圈第一处靠右，第二处可走两侧，左侧有加速带。沿实线通过，别在断口中换道。救援时对手仍在前进。',
                'Race five AI drivers in the car selected on the main menu. Every race lasts three laps. Steer relative to your car, even upside down. Gaps vary by track. On lap three, keep right at the first gap. Take either side at the second, with a boost pad on the left. Follow the solid lines without changing lanes. Rivals keep racing during rescues.'
              ),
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
      <span>
        {{
          t(
            '横屏可切换驾驶舱。触屏可同时按下多个按钮，拇指在左右箭头间滑动即可换向。',
            'Cockpit view requires landscape. Hold multiple controls at once and slide between arrows to steer.'
          )
        }}
      </span>
      <button class="action primary" data-default @click="game.back()">
        {{ t('知道了', 'Got it') }}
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
  white-space: nowrap;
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
.key-table:lang(en) > div {
  min-height: min(3.1em, 44px);
  height: auto;
  padding-block: 0.25em;
  column-gap: 4px;
}
.tips:lang(en) p {
  line-height: 1.45;
  letter-spacing: 0;
}
@media (max-width: 740px) {
  .key-table:lang(en) > div {
    padding-inline: 3px;
    font-size: 12px;
    grid-template-columns: 1.1fr 1fr 0.8fr;
  }
  .key-table.touch-guide:lang(en) > div {
    grid-template-columns: 38% 1fr;
  }
  .key-table:lang(en) b svg {
    display: none;
  }
}
</style>
