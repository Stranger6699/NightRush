<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Users,
  Monitor,
  Volume2,
  Gamepad2,
  RotateCcw,
  Check,
  ChevronLeft,
  ChevronRight,
  Play,
  Keyboard,
  MousePointer2,
  Pointer,
} from '@lucide/vue'
import { isEnglish, t } from '../i18n'
import { useSession } from '../session'
import { isAndroidApp } from '../android'
import { defaultSettings, type Settings } from '../game/profile'
import type { LayoutMode } from '../game/controlLayout'
import { songs } from '../audio'
import TopBar from './TopBar.vue'
import LayoutEditor from './LayoutEditor.vue'
import KeyboardBindings from './KeyboardBindings.vue'
const game = useSession()
const s = game.profile.settings
const tab = ref(0)
const tabs = computed(() => [
  { icon: Monitor, name: t('显示与画面', 'Display'), en: 'DISPLAY' },
  { icon: Volume2, name: t('声音与电台', 'Audio'), en: 'AUDIO' },
  { icon: Keyboard, name: t('按键设置', 'Controls'), en: 'CONTROLS' },
  { icon: Gamepad2, name: t('驾驶辅助', 'Driving'), en: 'DRIVING' },
])
const modes = computed(
  () =>
    [
      { mode: 'touch', name: t('触屏布局', 'Touch layout'), icon: Pointer },
      { mode: 'desktop', name: t('桌面布局', 'Desktop layout'), icon: MousePointer2 },
    ] as const
)
function editLayout(mode: LayoutMode) {
  game.state.layoutMode = mode
  game.go('layout')
}
const qualities = computed(
  () =>
    [
      ['auto', t('自动', 'Auto')],
      ['low', t('低', 'Low')],
      ['medium', t('中', 'Med')],
      ['high', t('高', 'High')],
      ['ultra', t('极致', 'Ultra')],
    ] as const
)
const qualityHints = computed(() => ({
  auto: isAndroidApp()
    ? t(
        '优先保证流畅度，根据帧率调整分辨率，关闭动态路面反射。',
        'Adaptive resolution with dynamic road reflections off for smoother play.'
      )
    : t('根据实时帧率调整分辨率。', 'Resolution adjusts to the current frame rate.'),
  low: t('降低渲染分辨率，关闭动态镜面反射。', 'Lower resolution with dynamic reflections off.'),
  medium: t('平衡反射精细度和渲染性能。', 'Balances reflection detail and performance.'),
  high: t('增强路面反射和多重采样抗锯齿。', 'Improved road reflections and multisample anti-aliasing.'),
  ultra: t(
    '提高内部分辨率与反射质量，适合高性能显卡。',
    'Higher internal resolution and finer reflections for powerful GPUs.'
  ),
}))
const toggles = computed(
  () =>
    [
      { key: 'bloom', name: t('霓虹泛光', 'Neon bloom') },
      { key: 'rain', name: t('雨线、雨滴与雨刷', 'Rain and wipers') },
      { key: 'blur', name: t('速度模糊', 'Motion blur') },
      { key: 'shake', name: t('镜头震动', 'Camera shake') },
      { key: 'minimalMotion', name: t('减少动态效果', 'Reduce motion') },
      { key: 'fps', name: t('显示帧率', 'Show FPS') },
    ] as const
)
const volume = computed(
  () =>
    [
      { key: 'volume', name: t('主音量', 'Master volume') },
      { key: 'music', name: t('音乐音量', 'Music volume') },
      { key: 'sound', name: t('音效音量', 'Effects volume') },
    ] as const
)
const reduced = computed(() => s.minimalMotion)
const assists = computed(() => [t('关闭', 'Off'), t('标准', 'Normal'), t('增强', 'Strong')])
const cameras = computed(() => [t('跟车', 'Chase'), t('远景', 'Far'), t('引擎盖', 'Hood'), t('驾驶舱', 'Cockpit')])
const seats = computed(() => [t('开阔', 'Wide'), t('均衡', 'Balanced'), t('沉浸', 'Close')])
const keys: (keyof Settings)[][] = [
  ['quality', 'bloom', 'rain', 'blur', 'shake', 'minimalMotion', 'fps'],
  ['volume', 'music', 'sound', 'muted', 'song'],
  [],
  ['camera', 'seat', 'assist', 'steering', 'stick', 'coach', 'autoGas', 'ghost'],
]
const sensitivities = computed(
  () =>
    [
      {
        key: 'steering',
        name: t('按键与触屏', 'Keys and touch'),
        hint: t('数值越高，打满方向越快', 'Higher values turn the wheels faster'),
      },
      {
        key: 'stick',
        name: t('摇杆灵敏度', 'Stick sensitivity'),
        hint: t('调整小幅转向的响应，保留满舵', 'Adjusts small inputs without limiting full lock'),
      },
    ] as const
)
function chooseTab(index: number) {
  tab.value = index
  game.sound('change')
}
function choose<K extends 'quality' | 'camera' | 'seat' | 'assist'>(key: K, value: Settings[K]) {
  s[key] = value
  game.sound('change')
}
function restore() {
  const defaults = defaultSettings(matchMedia('(prefers-reduced-motion: reduce)').matches)
  for (const key of keys[tab.value]) Object.assign(s, { [key]: defaults[key] })
  game.sound('change')
  game.toast(t('已恢复本页默认设置', 'Tab reset to defaults'))
}
function toggle(
  k: 'shake' | 'blur' | 'rain' | 'bloom' | 'fps' | 'minimalMotion' | 'muted' | 'autoGas' | 'coach' | 'ghost'
) {
  s[k] = !s[k]
  game.sound('change')
}
function disabled(key: string) {
  return reduced.value && ['blur', 'shake'].includes(key)
}
</script>
<template>
  <LayoutEditor v-if="game.state.screen === 'layout'" />
  <main v-else class="page screen shade settings-screen" data-page>
    <TopBar title="游戏设置" en="Settings">
      <button v-if="!game.race.value" class="text-button" @click="game.go('online')">
        <Users />
        {{ t('联机', 'Multiplayer') }}
      </button>
      <button v-if="tab !== 2" class="text-button" @click="restore">
        <RotateCcw />
        {{ t('恢复本页默认', 'Reset tab') }}
      </button>
    </TopBar>
    <section class="preferences">
      <nav :aria-label="t('设置分类', 'Settings tabs')" class="tab-list">
        <button
          v-for="(tabInfo, i) in tabs"
          :key="i"
          :aria-pressed="tab === i"
          :class="{ current: i === tab }"
          :data-default="i === 0 && tab !== 2 ? true : undefined"
          @click="chooseTab(i)"
        >
          <component :is="tabInfo.icon" />
          <span>
            {{ tabInfo.name }}
            <b v-if="!isEnglish">{{ tabInfo.en }}</b>
          </span>
          <ChevronRight class="tab-arrow" />
        </button>
      </nav>
      <div class="pref-box" :key="tab">
        <template v-if="tab === 0">
          <div class="setting-row">
            <span id="language-label">{{ t('界面语言', 'Language') }}</span>
            <div class="segment" role="group" aria-labelledby="language-label">
              <button
                lang="zh-CN"
                :aria-pressed="!isEnglish"
                :class="{ selected: !isEnglish }"
                @click="game.changeLanguage('zh')"
              >
                中文
              </button>
              <button
                lang="en"
                :aria-pressed="isEnglish"
                :class="{ selected: isEnglish }"
                @click="game.changeLanguage('en')"
              >
                English
              </button>
            </div>
          </div>
          <div class="setting-row">
            <span>{{ t('画面质量', 'Quality') }}</span>
            <div class="segment">
              <button
                v-for="q in qualities"
                :key="q[0]"
                :aria-pressed="s.quality === q[0]"
                :class="{ selected: s.quality === q[0] }"
                @click="choose('quality', q[0])"
              >
                {{ q[1] }}
              </button>
            </div>
          </div>
          <p class="pref-text">{{ qualityHints[s.quality] }}</p>
          <div v-if="!isAndroidApp()" class="setting-row">
            <span>{{ t('全屏显示', 'Fullscreen') }}</span>
            <button
              class="toggle"
              role="switch"
              :aria-label="t('全屏显示', 'Fullscreen')"
              :aria-checked="game.state.fullscreen"
              @click="game.full()"
            >
              <i></i>
            </button>
          </div>
          <div v-for="option in toggles" :key="option.key" class="setting-row">
            <span>
              {{ option.name }}
              <small v-if="option.key === 'rain' && reduced">
                {{ t('仅保留静态雨滴和轮胎水雾', 'Static drops and tire spray only') }}
              </small>
              <small v-if="option.key === 'minimalMotion'">
                {{
                  game.race.value?.dream || (!game.race.value && game.profile.event.mode === 'dream')
                    ? t(
                        '固定地平线，关闭坠落镜头，保留方向提示',
                        'Steady horizon and route cues. No falling camera.'
                      )
                    : t(
                        '关闭镜头晃动、雨线、雨刷和动态模糊',
                        'Disables shake, rain streaks, wipers and motion blur'
                      )
                }}
              </small>
            </span>
            <button
              class="toggle"
              role="switch"
              :aria-label="option.name"
              :disabled="disabled(option.key)"
              :aria-checked="s[option.key] && !disabled(option.key)"
              @click="toggle(option.key)"
            >
              <i></i>
            </button>
          </div>
        </template>
        <template v-else-if="tab === 1">
          <div class="setting-row">
            <span>{{ t('静音', 'Mute') }}</span>
            <button
              class="toggle"
              :aria-label="t('静音', 'Mute')"
              role="switch"
              :aria-checked="s.muted"
              @click="toggle('muted')"
            >
              <i></i>
            </button>
          </div>
          <label v-for="v in volume" :key="v.key" class="setting-row">
            <span>{{ v.name }}</span>
            <span class="range-wrap">
              <input
                v-model.number="s[v.key]"
                :aria-label="v.name"
                type="range"
                min="0"
                max="100"
                step="1"
                :style="{ '--level': s[v.key] + '%' }"
                @input="s.muted = false"
                @change="game.sound('select')"
              />
              <b>{{ s[v.key] }}%</b>
            </span>
          </label>
          <h3 class="eyebrow">{{ t('夜驰电台', 'NightRush Radio') }}</h3>
          <div class="song-set">
            <button
              v-for="(song, i) in songs"
              :key="song"
              :class="{ selected: s.song === i }"
              @click="game.cycleSong(i - s.song)"
            >
              <Play v-if="s.song === i" fill="currentColor" />
              <span v-else>0{{ i + 1 }}</span>
              {{ song }}
            </button>
          </div>
          <p v-if="game.state.device !== 'touch'" class="pref-text">
            {{ t('按 N 切换曲目，按 M 切换静音。', 'Press N to skip tracks and M to mute.') }}
          </p>
        </template>
        <template v-else-if="tab === 2">
          <h3 class="eyebrow layout-heading">{{ t('屏幕按键', 'On-screen controls') }}</h3>
          <p class="pref-text">
            {{
              t(
                '拖动按键调整位置，单独设置大小和透明度。',
                'Drag each button into place and adjust its size and opacity.'
              )
            }}
          </p>
          <div class="layout-choices">
            <button
              v-for="{ mode, name, icon } in modes"
              :key="mode"
              :aria-label="name"
              :data-default="mode === game.state.layoutMode ? true : undefined"
              @click="editLayout(mode)"
            >
              <component :is="icon" />
              <span>
                {{ name }}
                <small>
                  {{ Object.keys(game.layouts[mode]).length ? t('已自定义', 'Custom') : t('默认', 'Default') }}
                </small>
              </span>
              <ChevronRight />
            </button>
          </div>
          <KeyboardBindings />
        </template>
        <template v-else>
          <div class="setting-row">
            <span>{{ t('驾驶视角', 'Camera') }}</span>
            <div class="segment">
              <button
                v-for="(m, i) in cameras"
                :key="i"
                :class="{ selected: game.drivingCamera === i }"
                :aria-pressed="game.drivingCamera === i"
                :disabled="i === 3 && !game.state.landscape"
                @click="choose('camera', i)"
              >
                {{ m }}
              </button>
            </div>
          </div>
          <p v-if="!game.state.landscape" class="pref-text">
            {{
              s.camera === 3
                ? t('驾驶舱仅在横屏可用，横屏后自动恢复。', 'Cockpit view will return in landscape.')
                : t('驾驶舱仅在横屏可用。', 'Cockpit view requires landscape.')
            }}
          </p>
          <div v-if="game.drivingCamera === 3" class="setting-row">
            <span>{{ t('座舱视野', 'Cockpit view') }}</span>
            <div class="segment">
              <button
                v-for="(label, i) in seats"
                :key="label"
                :class="{ selected: s.seat === i }"
                :aria-pressed="s.seat === i"
                @click="choose('seat', i)"
              >
                {{ label }}
              </button>
            </div>
          </div>
          <div class="setting-row">
            <span>{{ t('转向辅助', 'Steering assist') }}</span>
            <div class="segment">
              <button
                v-for="(m, i) in assists"
                :key="i"
                :class="{ selected: s.assist === i }"
                @click="choose('assist', i)"
              >
                {{ m }}
              </button>
            </div>
          </div>
          <p class="pref-text">
            {{
              [
                t(
                  '完全由车手控制方向，松开转向后保持当前车头朝向。',
                  'Manual steering. Release to keep your current heading.'
                ),
                t('出弯时轻微回正，便于键盘操作。', 'Gently straightens the car on exit. Good for keyboards.'),
                t(
                  '增强过弯引导，仍需根据弯道控制方向和车速。',
                  'More steering help in corners. You still control your line and speed.'
                ),
              ][s.assist]
            }}
          </p>
          <label v-for="item in sensitivities" :key="item.key" class="setting-row">
            <span>
              {{ item.name }}
              <small>{{ item.hint }}</small>
            </span>
            <span class="range-wrap">
              <input
                v-model.number="s[item.key]"
                :aria-label="item.name"
                type="range"
                min="60"
                max="140"
                step="5"
                :style="{ '--level': (s[item.key] - 60) * 1.25 + '%' }"
              />
              <b>{{ s[item.key] }}%</b>
            </span>
          </label>
          <div class="setting-row">
            <span>
              {{ t('自动油门', 'Auto throttle') }}
              <small>{{ t('按住刹车时临时解除', 'Hold the brake to override') }}</small>
            </span>
            <button
              class="toggle"
              role="switch"
              :aria-label="t('自动油门', 'Auto throttle')"
              :aria-checked="s.autoGas"
              @click="toggle('autoGas')"
            >
              <i></i>
            </button>
          </div>
          <div class="setting-row">
            <span>
              {{ t('尾流练习', 'Slipstream practice') }}
              <small>{{ t('比赛中可跳过跟车引导', 'Skip the tutorial during a race') }}</small>
            </span>
            <button
              class="toggle"
              role="switch"
              :aria-label="t('尾流练习', 'Slipstream practice')"
              :aria-checked="s.coach"
              @click="toggle('coach')"
            >
              <i></i>
            </button>
          </div>
          <div class="setting-row">
            <span>
              {{ t('计时赛幽灵车', 'Time Attack ghost') }}
              <small>{{ t('与本机最佳成绩同跑', 'Race your local best') }}</small>
            </span>
            <button
              class="toggle"
              role="switch"
              :aria-label="t('计时赛幽灵车', 'Time Attack ghost')"
              :aria-checked="s.ghost"
              @click="toggle('ghost')"
            >
              <i></i>
            </button>
          </div>
          <p class="pref-text">
            {{
              t(
                '下次计时挑战生效。隐藏幽灵车仍可在赛后对比分段。',
                'Applies to the next Time Attack. You can still compare splits with the ghost hidden.'
              )
            }}
          </p>
        </template>
      </div>
    </section>
    <footer class="pref-footer">
      <button class="text-button" @click="game.back()">
        <ChevronLeft />
        {{ t('返回', 'Back') }}
      </button>
      <span v-if="game.state.saving">
        <Check />
        {{ t('自动保存', 'Autosave') }}
      </span>
    </footer>
  </main>
</template>
<style>
.preferences {
  flex: 1;
  display: flex;
  gap: calc(44 * var(--u));
  align-self: center;
  width: min(100%, 1126 * var(--u));
  padding: calc(18 * var(--u)) 0;
  min-height: 0;
}
.tab-list {
  width: 27%;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: calc(8 * var(--u));
}
.tab-list button {
  display: flex;
  align-items: center;
  gap: calc(17 * var(--u));
  font-size: max(14px, calc(18 * var(--u)));
  padding: calc(17 * var(--u)) calc(19 * var(--u));
  text-align: left;
  background: #141a2dce;
  color: #bcc6dd;
  letter-spacing: 0.045em;
  font-weight: 730;
  clip-path: var(--corners);
}
.tab-list button:focus-visible {
  box-shadow: inset 0 0 0 2px #fff;
}
.tab-list button.current {
  background: var(--acid);
  color: #0f141e;
}
.tab-list b {
  display: block;
  font: 700 italic max(10px, calc(12 * var(--u))) var(--display);
  letter-spacing: 0.13em;
  margin-top: 0.23em;
  opacity: 0.73;
}
.tab-arrow {
  margin-left: auto;
}
.pref-box {
  flex: 1;
  overflow-y: auto;
  padding: 4px calc(18 * var(--u)) 4px 4px;
  animation: slideup 0.29s;
}
.pref-box h3 {
  margin: 1.6em 0 0.92em;
}
.pref-box .layout-heading {
  margin-top: 0.4em;
}
.layout-choices {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.layout-choices button {
  display: flex;
  align-items: center;
  gap: 0.9em;
  background: linear-gradient(110deg, #283453eb, #171f34eb);
  border-left: 3px solid var(--acid);
  padding: 0.95em;
  font-size: max(14px, calc(17 * var(--u)));
  font-weight: 700;
  text-align: left;
}
.layout-choices svg:first-child {
  width: 1.52em;
  height: 1.52em;
  color: var(--acid);
}
.layout-choices svg:last-child {
  margin-left: auto;
}
.layout-choices small {
  display: block;
  font-size: 0.83em;
  margin-top: 0.12em;
  font-weight: 500;
  color: #bac6df;
}
@media (hover: hover) {
  .layout-choices button:hover {
    background: #2b3857;
    color: var(--acid);
  }
}
@media (max-width: 660px) {
  .settings-screen .layout-choices button {
    font-size: 13px;
    gap: 0.6em;
    padding: 0.82em 0.62em;
  }
  .settings-screen .layout-choices svg:last-child,
  .settings-screen .tab-list svg {
    display: none;
  }
}
@media (max-aspect-ratio: 27/25) and (max-width: 660px) {
  .settings-screen .tab-list button {
    font-size: clamp(11px, 3.2vw, 15px);
  }
}
@media (max-height: 360px) {
  .settings-screen .tab-list button {
    padding-block: 0.45em;
    min-height: 38px;
  }
  .settings-screen .tab-list b {
    display: none;
  }
}
.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1em;
  min-height: calc(66 * var(--u));
  border-top: 1px solid var(--line);
  font-weight: 610;
  font-size: max(13px, calc(17 * var(--u)));
  letter-spacing: 0.045em;
}
.setting-row:first-child {
  border-top: 0;
}
.setting-row small {
  font-weight: 440;
  color: #adb5cd;
  font-size: max(11px, calc(13 * var(--u)));
  margin-left: 1.53em;
}
.setting-row .segment button {
  padding: 0 calc(18 * var(--u));
}
.setting-row .segment button:disabled {
  opacity: 0.38;
  cursor: default;
}
.setting-row:has(.range-wrap) small {
  display: block;
  margin: 3px 0 0;
  letter-spacing: 0;
}
.pref-text {
  font-size: max(12px, calc(14 * var(--u)));
  color: #acb7d2;
  letter-spacing: 0.02em;
  margin: 0 0 1.041em;
}
.toggle {
  width: calc(61 * var(--u));
  height: max(28px, calc(32 * var(--u)));
  padding: 4px;
  background: #333e54;
  border: 1px solid #5b6880;
  position: relative;
  transform: skewX(-8deg);
}
.toggle i {
  width: 46%;
  height: 100%;
  display: block;
  background: #eef4ff;
  transition: transform 0.15s;
}
.toggle[aria-checked='true'] {
  background: var(--acid);
  border-color: var(--acid);
}
.toggle[aria-checked='true'] i {
  transform: translateX(117%);
  background: #080f1b;
}
.range-wrap {
  width: 61%;
  display: flex;
  gap: calc(15 * var(--u));
  align-items: center;
  justify-content: flex-end;
}
.range-wrap input {
  cursor: pointer;
  appearance: none;
  flex: 1;
  background: linear-gradient(to right, var(--acid) 0 var(--level), #34415b var(--level) 100%);
  height: 5px;
  min-width: 0;
}
.range-wrap input::-webkit-slider-thumb {
  appearance: none;
  width: 12px;
  height: 23px;
  background: #fcfcff;
  transform: skewX(-12deg);
}
@media (pointer: coarse) {
  .range-wrap input {
    height: 38px;
    background-size: 100% 5px;
    background-position: center;
    background-repeat: no-repeat;
    touch-action: pan-y;
  }
}
.range-wrap b {
  width: 3.9em;
  text-align: right;
  font: 600 1em var(--mono);
}
.song-set {
  display: flex;
  flex-direction: column;
  margin: 0 0 1.4em;
  gap: 4px;
}
.song-set button {
  display: flex;
  align-items: center;
  gap: 1em;
  text-align: left;
  background: #202942a3;
  color: #bac8dd;
  padding: 0.84em 1em;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  font: 700 italic max(13px, calc(16 * var(--u))) var(--display);
}
.song-set button.selected {
  background: #d6ff201c;
  color: var(--acid);
}
.song-set button svg,
.song-set span {
  width: 1.25em;
}
.pref-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.pref-footer > span {
  font-size: max(12px, calc(14 * var(--u)));
  color: var(--soft);
  display: flex;
  align-items: center;
  gap: 0.65em;
}
.pref-footer > span svg {
  width: 1.2em;
  color: var(--acid);
}
.setting-row:lang(en) {
  letter-spacing: 0;
}
@media (max-width: 740px) {
  .pref-box .setting-row:lang(en) .segment button {
    padding-inline: 0.5em;
  }
  .pref-box .setting-row:lang(en):has(.segment) {
    flex-wrap: wrap;
    padding-block: 6px;
  }
  .setting-row:lang(en) small {
    display: block;
    margin: 2px 0;
  }
}
@media (max-width: 480px) {
  .pref-box .setting-row:lang(en):has(.range-wrap) {
    flex-wrap: wrap;
    padding-block: 0.65em;
  }
  .pref-box .setting-row:lang(en) .range-wrap {
    flex: 1 0 100%;
  }
}
</style>
