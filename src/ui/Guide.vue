<script setup lang="ts">
import { computed, ref } from 'vue'
import { t } from '../i18n'
import { useSession } from '../session'
import { keyLabel } from '../game/keyBindings'
import { Keyboard, Gamepad2, ChevronRight, Pointer, Lightbulb } from '@lucide/vue'
import TopBar from './TopBar.vue'
import MenuScroll from './MenuScroll.vue'
import { useCompactMenu } from './useCompactMenu'
import DrivingIcon from './DrivingIcon.vue'
const game = useSession()
// Pick the initial device once. A finger, key or gamepad used to scroll shouldn't
// replace the instructions while the driver is reading them.
const touch = ref(game.state.device === 'touch')
const compact = useCompactMenu()
const tips = ref(false)
const tipsOnly = computed(() => compact.value && tips.value)
function chooseGuide(page: 'touch' | 'keys' | 'tips') {
  tips.value = page === 'tips'
  if (!tips.value) touch.value = page === 'touch'
  game.sound('change')
}
const note = computed(() =>
  touch.value
    ? t(
        '横屏可切换驾驶舱。支持多指操作，转向方式可在「设置 → 按键设置」切换。',
        'Landscape cockpit. Multi-touch supported. Set steering in Settings → Controls.'
      )
    : t(
        '横屏可切换驾驶舱。在「游戏设置 → 按键设置」调整键盘映射。',
        'Use cockpit view in landscape. Change your keyboard bindings in Settings → Controls.'
      )
)
const steeringGesture = {
  arrows: t('按住箭头，左右滑动换向', 'Slide between arrows to steer'),
  stick: t('左右拨动摇杆，松手回正', 'Move the stick left or right. Release to center.'),
  swipe: t('左半屏左右滑动，松手回正', 'Drag on the left half. Release to center.'),
}[game.profile.settings.touchSteering]
const rows = [
  [
    'gas',
    t('油门加速', 'Throttle'),
    keyLabel('gas') + ' / ↑',
    'RT / A',
    game.profile.settings.autoGas
      ? t('自动加速，刹车优先', 'Auto throttle. Brake to override.')
      : t('按住油门加速', 'Hold the throttle'),
  ],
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
    steeringGesture,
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
    t('暂停/继续', 'Pause / Resume'),
    'Esc / P',
    'Menu',
    t('点暂停，再选继续比赛', 'Tap Pause, then Resume'),
  ],
] as const
</script>
<template>
  <main class="page screen shade guide" :class="{ 'compact-guide': compact }" data-page>
    <TopBar title="操作指南" en="How to Play">
      <nav class="segment guide-modes" :aria-label="t('指南分类', 'Guide sections')">
        <button
          :class="{ selected: touch && !tipsOnly }"
          :aria-pressed="touch && !tipsOnly"
          :data-default="compact && touch && !tipsOnly ? true : undefined"
          @click="chooseGuide('touch')"
        >
          <Pointer />
          {{ t('触屏', 'Touch') }}
        </button>
        <button
          :class="{ selected: !touch && !tipsOnly }"
          :aria-pressed="!touch && !tipsOnly"
          :data-default="compact && !touch && !tipsOnly ? true : undefined"
          @click="chooseGuide('keys')"
        >
          <Keyboard />
          {{ t('键盘 / 手柄', 'Keys / Pad') }}
        </button>
        <button
          v-if="compact"
          :class="{ selected: tipsOnly }"
          :aria-pressed="tipsOnly"
          :data-default="tipsOnly ? true : undefined"
          @click="chooseGuide('tips')"
        >
          <Lightbulb />
          {{ t('驾驶技巧', 'Tips') }}
        </button>
      </nav>
    </TopBar>
    <MenuScroll class="guide-content" data-scroll="page" :key="tipsOnly ? 'tips' : touch ? 'touch' : 'keys'">
      <section v-if="!tipsOnly" class="key-table" :class="{ 'touch-guide': touch }">
        <div>
          <b>{{ t('驾驶操作', 'Controls') }}</b>
          <b v-if="touch">
            <Pointer />
            {{ t('触屏 · 支持多指操作', 'Multi-touch') }}
          </b>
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
      <section v-if="!compact || tipsOnly" class="tips">
        <div
          v-for="(pair, index) in [
            [
              t('完美起步', 'Perfect Start'),
              t(
                '最后一盏灯变黄后 0.20 秒内首次踩下油门，保持到绿灯，可加速 0.6 秒。',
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
                '驾驶首页选定的赛车与五名 AI 车手跑三圈。上墙、倒挂时仍以车手的左右为准。各赛道断口位置不同。末圈第一个断口靠右，第二个两侧都能走，左侧有加速带。沿实线开，过断口别换道。救援时对手仍在前进。',
                'Race five AI drivers for three laps in the car selected on the main menu. Steer relative to your car, even upside down. Gaps vary by track. On lap three, stay right at the first gap. Take either side at the second. The left lane has a boost pad. Follow the solid lines and hold your lane. Rivals keep racing during rescues.'
              ),
            ],
            [
              t('破碎空间', 'Shattered Space'),
              t(
                '从五条赛道随机起步。每圈穿越两次，每次都从其他四条赛道中随机抽取，第二次也可能回到起点所在的赛道。在本圈 30% 处穿越，就从新赛道的 30% 处继续，保留车速和氮气。路旁裂痕只展示其他赛道。联机时全员共用一条路线。',
                'Start on any of five tracks. Each of the two rifts per lap picks one of the other four tracks at random. The second can take you back to the first track. Enter at 30% and arrive at 30% with speed and nitro intact. Roadside rifts are windows only. Everyone in a room follows the same route.'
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
      <p v-if="compact && !tipsOnly" class="guide-note">{{ note }}</p>
    </MenuScroll>
    <footer v-if="!compact" class="guide-footer">
      <span>{{ note }}</span>
      <button class="action primary" data-default @click="game.back()">
        {{ t('知道了', 'Got it') }}
        <ChevronRight />
      </button>
    </footer>
  </main>
</template>
<style>
.guide-modes button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5em;
  min-height: max(48px, 40 * var(--u));
  min-width: 72px;
}
.guide-modes {
  gap: 6px;
}
.guide-modes svg {
  width: 1.2em;
  height: 1.2em;
}
.guide .menu-scroll {
  width: min(100%, 1280 * var(--u));
  align-self: center;
}
.guide-content {
  display: grid;
  grid-template-columns: minmax(0, 1.12fr) minmax(0, 1fr);
  gap: min(4vw, 64 * var(--u));
  align-items: safe center;
  scroll-padding: 6px;
  animation: appear 0.18s var(--ease);
}
.key-table > div {
  display: grid;
  grid-template-columns: 1.18fr 1.05fr 0.82fr;
  align-items: center;
  gap: 0.65em;
  padding: 0.3em 0.94em;
  min-height: max(38px, 50 * var(--u));
  border-bottom: 1px solid var(--line);
  font-size: max(14px, 16 * var(--u));
  color: #c3d1e7;
}
.key-table > div:first-child {
  color: var(--acid);
  border-bottom-color: #d9ff233d;
  background: linear-gradient(95deg, #d9ff231c, #d9ff230a);
}
.key-table.touch-guide > div {
  grid-template-columns: 38% 1fr;
  text-wrap: balance;
}
.key-table b,
.drive-legend {
  display: flex;
  align-items: center;
  gap: 0.6em;
}
.key-table svg {
  width: 1.28em;
  height: 1.28em;
}
.drive-legend {
  color: var(--text);
  font-weight: 650;
  line-height: 1.25;
}
.drive-legend small {
  display: inline-block;
  color: var(--soft);
  font-size: 0.85em;
  font-weight: 500;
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
  font-size: max(12px, 14 * var(--u));
  padding: 0.05em 0.7em;
}
.tips {
  display: grid;
  gap: max(14px, 20 * var(--u));
}
.tips > div {
  display: flex;
  gap: 1em;
}
.tips strong {
  font: 900 italic max(20px, 25 * var(--u)) var(--display);
  color: var(--acid);
}
.tips h2 {
  font-size: max(16px, 20 * var(--u));
  letter-spacing: 0.05em;
}
.tips p,
.guide-footer span,
.guide-note {
  line-height: 1.6;
  color: #c2cde3;
  font-size: max(14px, 15 * var(--u));
}
.tips p {
  margin-top: 0.36em;
  text-wrap: pretty;
}
.guide-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
}
.compact-guide .guide-content {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 12px;
  justify-content: safe center;
}
.compact-guide .menu-scroll {
  width: min(100%, 860px);
}
.compact-guide .key-table,
.compact-guide .tips {
  flex: none;
}
.compact-guide .key-table > div {
  min-height: 48px;
  font-size: 15px;
}
.guide-note {
  font-size: 14px;
  color: #b1bfd9;
}
.compact-guide .tips > div {
  padding-bottom: 12px;
  border-bottom: 1px solid var(--line);
}
@media (max-width: 730px), (max-height: 565px) {
  .guide-modes {
    padding: 0;
    gap: 6px;
    border: none;
  }
  .guide-modes button {
    font-size: 14px;
    padding-inline: 0.88em;
  }
  .guide-modes button:nth-child(2) {
    flex-grow: 1.25;
  }
}
@media (max-width: 539px) {
  .guide .topbar {
    flex-wrap: wrap;
    row-gap: 10px;
  }
  .guide-modes {
    flex: 1 0 100%;
  }
  .guide-modes button {
    padding-inline: 0.4em;
    font-size: 14px;
    white-space: normal;
  }
  .compact-guide .key-table > div {
    grid-template-columns: minmax(0, 1.16fr) minmax(0, 1fr) minmax(0, 0.84fr);
    padding: 0.45em 0.2em;
    gap: 0.34em;
    font-size: 13px;
  }
  .compact-guide .key-table.touch-guide > div {
    grid-template-columns: 39% 1fr;
    font-size: 14px;
  }
  .key-table kbd {
    padding-inline: 0.32em;
    text-wrap: balance;
  }
  .key-table b svg {
    display: none;
  }
  .guide-modes button {
    min-width: 0;
  }
  .key-table kbd {
    white-space: normal;
    overflow-wrap: anywhere;
  }
}
@media (max-width: 400px), (max-width: 619px) and (orientation: landscape) {
  .guide-modes svg {
    display: none;
  }
  .drive-legend {
    gap: 0.3em;
  }
}
@media (min-width: 540px) {
  .compact-guide .touch-guide {
    display: grid;
    grid-auto-flow: column;
    grid-template-rows: repeat(5, auto);
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: 3vw;
  }
  .compact-guide .touch-guide > div:first-child {
    display: none;
  }
  .compact-guide .touch-guide > div {
    grid-template-columns: minmax(96px, 35%) minmax(0, 1fr);
    min-height: clamp(42px, 12.3vh, 68px);
    font-size: clamp(14px, 1.85vw, 17px);
    gap: 0.55em;
    padding: 0.27em 0.1em;
    line-height: 1.35;
  }
  .compact-guide .tips {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px 3vw;
  }
  .compact-guide .tips > div {
    gap: 0.65em;
  }
  .compact-guide .tips > div:last-child {
    grid-column: 1/-1;
  }
  .compact-guide .tips p {
    line-height: 1.45;
  }
}
</style>
