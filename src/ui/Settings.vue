<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  Users,
  Monitor,
  Volume2,
  Gamepad2,
  RotateCcw,
  Check,
  Undo2,
  ChevronRight,
  Play,
  VolumeX,
  Keyboard,
  MousePointer2,
  Pointer,
} from '@lucide/vue'
import { isEnglish, t } from '../i18n'
import { useSession } from '../session'
import { isAndroidApp } from '../android'
import { defaultSettings, frameLimits, type Settings } from '../game/profile'
import { activeLayout, layoutItems, type LayoutMode } from '../game/controlLayout'
import { songs } from '../audio'
import TopBar from './TopBar.vue'
import SettingToggle from './SettingToggle.vue'
import MenuScroll from './MenuScroll.vue'
import { vTouchRange } from './touchRange'
import LayoutEditor from './LayoutEditor.vue'
import KeyboardBindings from './KeyboardBindings.vue'
const game = useSession()
const shortcuts = game.state.device !== 'touch'
const s = game.profile.settings
const tab = ref(0)
const tabs = computed(() => [
  { icon: Monitor, name: t('显示与画面', 'Display'), short: '画面', en: 'DISPLAY' },
  { icon: Volume2, name: t('声音与电台', 'Audio'), short: '声音', en: 'AUDIO' },
  { icon: Keyboard, name: t('按键设置', 'Controls'), short: '按键', en: 'CONTROLS' },
  { icon: Gamepad2, name: t('驾驶辅助', 'Driving'), short: '辅助', en: 'DRIVING' },
])
const touchModes = computed(() => ({
  arrows: {
    name: t('方向按键', 'Arrows'),
    hint: t(
      '按住箭头转向，滑到另一侧箭头换向。',
      'Hold an arrow to steer. Slide to the other arrow to switch sides.'
    ),
  },
  stick: {
    name: t('虚拟摇杆', 'Virtual stick'),
    hint: t(
      '左右拨动摇杆，离中心越远转弯越急，松手回正。',
      'Move the stick farther from center for a tighter turn. Release to center.'
    ),
  },
  swipe: {
    name: t('滑动转向', 'Swipe'),
    hint: t(
      '从左半屏空白处或滑动区左右拖动，滑得越远转弯越急，松手回正。',
      'Drag from a clear spot on the left or the swipe pad. Slide farther for tighter turns. Lift to center.'
    ),
  },
}))
const modes = computed(
  () =>
    [
      { mode: 'touch', online: false, name: t('触屏布局', 'Touch layout'), icon: Pointer },
      { mode: 'desktop', online: false, name: t('桌面布局', 'Desktop layout'), icon: MousePointer2 },
      { mode: 'touch', online: true, name: t('联机触屏布局', 'Online touch layout'), icon: Pointer },
      { mode: 'desktop', online: true, name: t('联机桌面布局', 'Online desktop layout'), icon: MousePointer2 },
    ] as const
)
function layoutStatus(mode: LayoutMode, online: boolean) {
  if (online && !game.layouts.online?.[mode]) return t('沿用单机', 'Same as solo')
  const layout = activeLayout(game.layouts, mode, online)
  return layoutItems(mode, s.touchSteering, online).some(id => layout[id])
    ? t('已自定义', 'Custom')
    : t('默认', 'Default')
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
const reducedHint = computed(() => {
  const mode = game.race.value?.setup.mode ?? game.profile.event.mode
  if (mode === 'dream')
    return t('固定地平线，关闭坠落镜头，保留方向提示', 'Steady horizon and route cues. No falling camera.')
  if (mode === 'rift')
    return t('减弱裂痕动效，保留穿越和路线提示', 'Reduce rift effects and keep crossings and route cues.')
  return t('关闭镜头晃动、雨线、雨刷和动态模糊', 'Disables shake, rain streaks, wipers and motion blur')
})
const lockHint = computed(() =>
  s.minimalMotion ? t('已随「减少动态效果」关闭', 'Disabled by Reduce motion') : undefined
)
const toggles = computed(
  () =>
    [
      { key: 'bloom', name: t('霓虹泛光', 'Neon bloom') },
      {
        key: 'rain',
        name: t('雨线、雨滴与雨刷', 'Rain and wipers'),
        hint: s.minimalMotion ? t('仅保留静态雨滴和轮胎水雾', 'Static drops and tire spray only') : undefined,
      },
      { key: 'blur', name: t('速度模糊', 'Motion blur'), hint: lockHint.value, disabled: s.minimalMotion },
      { key: 'shake', name: t('镜头震动', 'Camera shake'), hint: lockHint.value, disabled: s.minimalMotion },
      { key: 'minimalMotion', name: t('减少动态效果', 'Reduce motion'), hint: reducedHint.value },
      { key: 'fps', name: t('显示帧率', 'Show FPS') },
    ] as const
)
const driving = computed(
  () =>
    [
      {
        key: 'autoGas',
        name: t('自动油门', 'Auto throttle'),
        hint: t('按住刹车时临时解除', 'Hold the brake to override'),
      },
      {
        key: 'coach',
        name: t('尾流练习', 'Slipstream practice'),
        hint: t('比赛中可跳过跟车引导', 'Skip the tutorial during a race'),
      },
      {
        key: 'ghost',
        name: t('计时赛幽灵车', 'Time Attack ghost'),
        hint: t('与本机最佳成绩同跑', 'Race your local best'),
      },
    ] as const
)
const volume = computed(
  () =>
    [
      { key: 'volume', name: t('主音量', 'Master volume') },
      { key: 'music', name: t('音乐音量', 'Music volume') },
      { key: 'sound', name: t('音效音量', 'Effects volume') },
      { key: 'voice', name: t('路书语音', 'Co-driver voice') },
    ] as const
)
const previewBlocked = computed(() => {
  if (s.muted) return t('取消静音后可试听。', 'Unmute to preview.')
  if (!s.volume) return t('调高主音量后可试听。', 'Raise the master volume to preview.')
  if (!s.voice) return t('路书语音已关闭，调高音量即可开启。', 'Raise the co-driver volume to enable calls.')
  return ''
})
const assists = computed(() => [t('关闭', 'Off'), t('标准', 'Normal'), t('增强', 'Strong')])
const cameras = computed(() => [t('跟车', 'Chase'), t('远景', 'Far'), t('引擎盖', 'Hood'), t('驾驶舱', 'Cockpit')])
const seats = computed(() => [t('开阔', 'Wide'), t('均衡', 'Balanced'), t('沉浸', 'Close')])
const keys: (keyof Settings)[][] = [
  ['quality', 'frameLimit', 'bloom', 'rain', 'blur', 'shake', 'minimalMotion', 'fps'],
  ['volume', 'music', 'sound', 'voice', 'muted', 'song'],
  [],
  ['camera', 'seat', 'assist', 'steering', 'stick', 'coach', 'autoGas', 'ghost'],
]
const sensitivities = computed(
  () =>
    [
      {
        key: 'steering',
        name: t('按键灵敏度', 'Button sensitivity'),
        hint: t('按键或触屏箭头打满方向的速度', 'How fast keys and arrows reach full lock'),
      },
      {
        key: 'stick',
        name: t('摇杆灵敏度', 'Stick sensitivity'),
        hint: t('手柄摇杆、虚拟摇杆和滑动转向的微调响应', 'Fine steering with either stick or a swipe'),
      },
    ] as const
)
const undo = ref<Partial<Settings>>()
watch(
  s,
  () => {
    undo.value = undefined
  },
  { flush: 'sync' }
)
function chooseTab(index: number) {
  if (tab.value === index) return
  if (tab.value === 1) game.stopVoice()
  undo.value = undefined
  tab.value = index
  game.sound('change')
}
function choose<K extends 'quality' | 'frameLimit' | 'camera' | 'seat' | 'assist' | 'touchSteering'>(
  key: K,
  value: Settings[K]
) {
  s[key] = value
  game.sound('change')
}
function restore() {
  if (undo.value) {
    Object.assign(s, undo.value)
    game.toast(t('已撤销重置', 'Reset undone'))
  } else {
    const defaults = defaultSettings(matchMedia('(prefers-reduced-motion: reduce)').matches)
    const changed = keys[tab.value].filter(key => s[key] !== defaults[key])
    if (changed.length) {
      const previous = Object.fromEntries(changed.map(key => [key, s[key]]))
      for (const key of changed) Object.assign(s, { [key]: defaults[key] })
      undo.value = previous
    }
    game.toast(t('已恢复本页默认设置', 'Tab reset to defaults'))
  }
  game.sound('change')
}
function toggle(
  k: 'shake' | 'blur' | 'rain' | 'bloom' | 'fps' | 'minimalMotion' | 'muted' | 'autoGas' | 'coach' | 'ghost'
) {
  s[k] = !s[k]
  game.sound('change')
}
</script>

<template>
  <LayoutEditor v-if="game.state.screen === 'layout'" />
  <main v-else class="page screen shade settings-screen" data-page>
    <TopBar title="游戏设置" en="Settings">
      <button
        v-if="!game.race.value"
        class="text-button goto-online"
        :aria-label="t('联机', 'Multiplayer')"
        @click="game.go('online')"
      >
        <Users />
        <span>{{ t('联机', 'Multiplayer') }}</span>
      </button>
      <button
        v-if="tab !== 2"
        class="text-button restore-tab"
        :class="{ acid: undo }"
        :aria-label="undo ? t('撤销重置', 'Undo reset') : t('恢复本页默认', 'Reset tab')"
        @click="restore"
      >
        <Undo2 v-if="undo" />
        <RotateCcw v-else />
        <span class="restore-name">{{ undo ? t('撤销重置', 'Undo reset') : t('恢复本页默认', 'Reset tab') }}</span>
        <span class="restore-short">{{ undo ? t('撤销', 'Undo') : t('重置', 'Reset') }}</span>
      </button>
    </TopBar>
    <section class="preferences">
      <nav :aria-label="t('设置分类', 'Settings tabs')" class="tab-list">
        <button
          v-for="(tabInfo, i) in tabs"
          :key="i"
          :aria-pressed="tab === i"
          :aria-label="tabInfo.name"
          :class="{ current: i === tab }"
          :data-default="i === tab && tab !== 2 ? true : undefined"
          @click="chooseTab(i)"
        >
          <component :is="tabInfo.icon" />
          <span>
            {{ tabInfo.name }}
            <b v-if="!isEnglish" aria-hidden="true">{{ tabInfo.en }}</b>
          </span>
          <span v-if="!isEnglish" class="short-tab">{{ tabInfo.short }}</span>
          <ChevronRight class="tab-arrow" />
        </button>
        <span v-if="game.state.saving" class="save-indicator">
          <Check />
          {{ t('自动保存', 'Autosave') }}
        </span>
      </nav>
      <MenuScroll class="pref-box" :key="tab">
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
            <span id="quality-label">{{ t('画面质量', 'Quality') }}</span>
            <div class="segment" role="group" aria-labelledby="quality-label" aria-describedby="quality-hint">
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
          <p id="quality-hint" class="pref-text" aria-live="polite">{{ qualityHints[s.quality] }}</p>
          <div class="setting-row">
            <span id="frame-limit-label">{{ t('比赛帧率上限', 'Race FPS limit') }}</span>
            <div
              class="segment frame-limit"
              role="group"
              aria-labelledby="frame-limit-label"
              aria-describedby="frame-limit-hint"
            >
              <button
                v-for="limit in frameLimits"
                :key="limit"
                :aria-label="limit ? limit + ' FPS' : undefined"
                :aria-pressed="s.frameLimit === limit"
                :class="{ selected: s.frameLimit === limit }"
                @click="choose('frameLimit', limit)"
              >
                {{ limit || t('不限', 'Uncapped') }}
              </button>
            </div>
          </div>
          <p id="frame-limit-hint" class="pref-text">
            {{ t('适用于比赛、回放、拍照和结算。', 'Applies to races, replays, photos and results.') }}
          </p>
          <SettingToggle
            v-if="!isAndroidApp()"
            :name="t('全屏显示', 'Fullscreen')"
            :checked="game.state.fullscreen"
            @click="game.full()"
          />
          <SettingToggle
            v-for="{ key, ...option } in toggles"
            :key="key"
            v-bind="option"
            :checked="s[key]"
            @click="toggle(key)"
          />
        </template>
        <template v-else-if="tab === 1">
          <SettingToggle :name="t('静音', 'Mute')" :checked="s.muted" @click="toggle('muted')" />
          <label v-for="v in volume" :key="v.key" class="setting-row">
            <span>{{ v.name }}</span>
            <span class="range-wrap">
              <input
                v-model.number="s[v.key]"
                data-focus-row
                :aria-label="v.name"
                :aria-describedby="v.key === 'voice' ? 'voice-hint' : undefined"
                :aria-valuetext="s[v.key] + '%'"
                v-touch-range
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
          <button
            class="voice-preview"
            data-focus-row
            aria-labelledby="preview-label"
            aria-describedby="voice-hint"
            :disabled="!!previewBlocked"
            @click="game.previewVoice()"
          >
            <span id="voice-hint">
              {{
                previewBlocked ||
                t('提前播报弯道方向和急缓，调至 0% 关闭。', 'Hear turns ahead. Set to 0% to mute calls.')
              }}
            </span>
            <span id="preview-label">
              <VolumeX v-if="previewBlocked" />
              <Play v-else fill="currentColor" />
              {{ t('试听路书', 'Preview call') }}
            </span>
          </button>
          <h3 id="radio-label" class="eyebrow">{{ t('夜驰电台', 'NightRush Radio') }}</h3>
          <div class="song-set" role="group" aria-labelledby="radio-label">
            <button
              v-for="(song, i) in songs"
              :key="song"
              :class="{ selected: s.song === i }"
              :aria-pressed="s.song === i"
              :aria-label="song"
              @click="game.cycleSong(i - s.song)"
            >
              <VolumeX v-if="s.song === i && (s.muted || !s.volume || !s.music)" />
              <Play v-else-if="s.song === i" fill="currentColor" />
              <span v-else>0{{ i + 1 }}</span>
              {{ song }}
            </button>
          </div>
          <p v-if="shortcuts" class="pref-text">
            {{ t('按 N 切换曲目，按 M 切换静音。', 'Press N to skip tracks and M to mute.') }}
          </p>
        </template>
        <template v-else-if="tab === 2">
          <div class="setting-row touch-steering">
            <span id="touch-steering-label">{{ t('触屏转向', 'Touch steering') }}</span>
            <div
              class="segment"
              role="group"
              aria-labelledby="touch-steering-label"
              aria-describedby="touch-steering-hint"
            >
              <button
                v-for="(option, mode) in touchModes"
                :key="mode"
                :aria-pressed="s.touchSteering === mode"
                :class="{ selected: s.touchSteering === mode }"
                @click="choose('touchSteering', mode)"
              >
                {{ option.name }}
              </button>
            </div>
          </div>
          <p id="touch-steering-hint" class="pref-text" aria-live="polite">
            {{ touchModes[s.touchSteering].hint }}
          </p>
          <h3 class="eyebrow layout-heading">{{ t('按键与比赛界面', 'Controls and HUD') }}</h3>

          <div class="layout-choices">
            <button
              v-for="{ mode, name, icon, online } in modes"
              :key="name"
              :class="{ 'online-layout': online }"
              :aria-label="name"
              :data-default="(mode === game.state.layoutMode && online === game.state.layoutOnline) || undefined"
              @click="game.editLayout(mode, online)"
            >
              <component :is="icon" />
              <span>
                {{ name }}
                <small>{{ layoutStatus(mode, online) }}</small>
              </span>
              <ChevronRight />
            </button>
          </div>
          <p class="pref-text">
            {{
              t(
                '拖动按键、地图和仪表盘等界面元素，分别调整大小和不透明度。',
                'Move buttons, the map and other HUD items. Adjust size and opacity for each.'
              )
            }}
          </p>
          <KeyboardBindings />
        </template>
        <template v-else>
          <div class="setting-row">
            <span id="camera-label">{{ t('驾驶视角', 'Camera') }}</span>
            <div class="segment" role="group" aria-labelledby="camera-label">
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
            <span id="seat-label">{{ t('座舱视野', 'Cockpit view') }}</span>
            <div class="segment" role="group" aria-labelledby="seat-label">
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
            <span id="assist-label">{{ t('转向辅助', 'Steering assist') }}</span>
            <div class="segment" role="group" aria-labelledby="assist-label" aria-describedby="assist-hint">
              <button
                v-for="(m, i) in assists"
                :key="i"
                :class="{ selected: s.assist === i }"
                :aria-pressed="s.assist === i"
                @click="choose('assist', i)"
              >
                {{ m }}
              </button>
            </div>
          </div>
          <p id="assist-hint" class="pref-text" aria-live="polite">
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
          <label v-for="item in sensitivities" :key="item.key" class="setting-row sensitivity">
            <span>
              {{ item.name }}
              <small>{{ item.hint }}</small>
            </span>
            <span class="range-wrap">
              <input
                v-model.number="s[item.key]"
                :aria-label="item.name"
                :aria-valuetext="s[item.key] + '%'"
                v-touch-range
                type="range"
                min="60"
                max="140"
                step="5"
                :style="{ '--level': (s[item.key] - 60) * 1.25 + '%' }"
              />
              <b>{{ s[item.key] }}%</b>
            </span>
          </label>
          <SettingToggle
            v-for="item in driving"
            :key="item.key"
            :name="item.name"
            :hint="item.hint"
            :checked="s[item.key]"
            @click="toggle(item.key)"
          />
          <p class="pref-text">
            {{
              t(
                '下次计时挑战生效。隐藏幽灵车仍可在赛后对比分段。',
                'Applies to the next Time Attack. You can still compare splits with the ghost hidden.'
              )
            }}
          </p>
        </template>
      </MenuScroll>
    </section>
  </main>
</template>
<style>
.settings-screen {
  --pref-size: max(16px, 17 * var(--u));
  --pref-help: max(14px, 14 * var(--u));
}
.settings-screen .text-button {
  min-height: 48px;
  min-width: 48px;
  justify-content: center;
  padding-inline: 0.45em;
  font-size: var(--pref-help);
}
.settings-screen .topbar .text-button {
  background: #18253ccc;
  border: 1px solid var(--line);
  padding: 0.45em 0.8em;
  white-space: nowrap;
}
.preferences {
  flex: 1;
  display: flex;
  gap: clamp(16px, 3vw, 54px);
  align-self: center;
  width: min(100%, max(1060px, 1136 * var(--u)));
  min-height: 0;
  padding-block: clamp(0px, 5vh - 28px, 2vh);
}
.tab-list {
  width: 25%;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: clamp(7px, 1.4vh, 14px);
}
.tab-list button {
  display: flex;
  align-items: center;
  gap: 0.8em;
  padding: 0.95em;
  font-size: max(15px, 18 * var(--u));
  text-align: left;
  background: linear-gradient(100deg, #243453bc, #18263dc9);
  color: #c5cfe5;
  font-weight: 710;
  clip-path: var(--corners);
  min-height: 48px;
  flex: none;
}
.tab-list button.current {
  background: var(--acid);
  color: #0f141e;
}
.tab-list button:focus-visible {
  box-shadow: inset 0 0 0 2px #fff;
}
.tab-list b {
  display: block;
  font: 700 italic max(11px, 12 * var(--u)) var(--display);
  letter-spacing: 0.11em;
  margin-top: 0.26em;
  opacity: 0.77;
}
.short-tab,
.restore-short {
  display: none;
}
.tab-arrow {
  margin-left: auto;
}
.save-indicator {
  color: var(--soft);
  display: flex;
  align-items: center;
  gap: 0.5em;
  font-size: var(--pref-help);
  margin-top: auto;
  padding: 0.2em 0.4em;
}
.save-indicator svg {
  color: var(--acid);
  height: 1.2em;
  width: 1.2em;
}
.pref-box {
  container: preferences / inline-size;
  padding: 5px max(5px, 20 * var(--u)) 5px 5px;
  scrollbar-gutter: stable;
  animation: appear 0.18s var(--ease);
}
.pref-box h3 {
  margin: 1.2em 0 0.75em;
  color: #e2ecff;
  font-size: var(--pref-size);
}
.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  min-height: max(60px, 66 * var(--u));
  padding: 0.46em 0.36em;
  border-top: 1px solid var(--line);
  font-weight: 650;
  font-size: var(--pref-size);
}
.setting-row:first-child {
  padding-top: 0;
  border-top: 0;
}
.setting-row small,
.pref-text {
  font-weight: 470;
  color: #bac7e0;
  font-size: var(--pref-help);
  line-height: 1.5;
}
.setting-row small {
  display: block;
  margin-top: 0.18em;
}
.pref-text {
  margin: 0 0 0.8em;
  padding-inline: 0.36em;
}
.setting-row:has(.segment) {
  flex-wrap: wrap;
}
.setting-row .segment {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  gap: 5px;
  padding: 3px;
}
.setting-row .segment button {
  font-size: max(15px, 16 * var(--u));
  min-height: max(48px, 42 * var(--u));
  min-width: 48px;
  padding: 0 1.12em;
}
.setting-row .segment button:disabled {
  opacity: 0.56;
  cursor: default;
}
.setting-row .frame-limit {
  width: min(100%, 22em);
  grid-template-columns: repeat(4, 1fr) minmax(max-content, 1.5fr);
}
.setting-row .frame-limit button {
  padding-inline: 0.4em;
  font-variant-numeric: tabular-nums;
}
.range-wrap {
  flex: 0 0 62%;
  display: flex;
  gap: 8px;
  align-items: center;
  min-width: 0;
}
.range-wrap input {
  cursor: pointer;
  appearance: none;
  flex: 1;
  min-width: 0;
  height: 48px;
  margin: 0;
  background: linear-gradient(to right, var(--acid) 0 var(--level), #465675 var(--level) 100%) center/100% 6px
    no-repeat;
  touch-action: pan-y;
}
.range-wrap input::-webkit-slider-thumb {
  appearance: none;
  width: 19px;
  height: 27px;
  background: #f3f8ff;
  transform: skewX(-9deg);
  box-shadow: 0 1px 5px #0007;
}
.range-wrap input::-moz-range-thumb {
  width: 19px;
  height: 27px;
  background: #f3f8ff;
  transform: skewX(-9deg);
}
.range-wrap b {
  width: 3.45em;
  text-align: right;
  font: 700 1em var(--mono);
}
.range-wrap:focus-within b {
  color: var(--acid);
}
.voice-preview {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1em;
  width: 100%;
  min-height: 48px;
  padding: 0.55em 0.85em;
  background: #202942a3;
  color: #bac7e0;
  font-size: var(--pref-help);
  line-height: 1.5;
  text-align: left;
}
.voice-preview:disabled {
  opacity: 1;
}
#preview-label {
  flex: none;
  display: flex;
  align-items: center;
  gap: 0.5em;
  font-weight: 700;
}
.voice-preview:enabled #preview-label {
  color: var(--acid);
}
.song-set {
  display: flex;
  flex-direction: column;
  margin: 0 0 0.85em;
  gap: 7px;
}
.song-set button {
  display: flex;
  align-items: center;
  gap: 1em;
  text-align: left;
  background: #202942a3;
  border-left: 3px solid transparent;
  color: #c9d5e8;
  min-height: 50px;
  padding: 0.84em 1em;
  letter-spacing: 0.055em;
  text-transform: uppercase;
  font: 700 italic max(14px, 16 * var(--u)) var(--display);
}
.song-set button.selected {
  background: linear-gradient(100deg, #d6ff2024, #d6ff200b);
  border-color: var(--acid);
  color: var(--acid);
}
.song-set button svg,
.song-set span {
  width: 1.28em;
}
.layout-choices {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.layout-choices + .pref-text {
  margin-top: 0.5em;
}
.layout-choices button {
  display: flex;
  align-items: center;
  gap: 0.8em;
  background: linear-gradient(110deg, #283453eb, #171f34eb);
  border-left: 3px solid var(--acid);
  padding: 0.85em;
  min-height: 64px;
  font-size: var(--pref-size);
  font-weight: 700;
  text-align: left;
}
.layout-choices svg:first-child {
  width: 1.4em;
  height: 1.4em;
  color: var(--acid);
}
.layout-choices .online-layout {
  border-left-color: var(--ice);
}
.layout-choices .online-layout svg:first-child {
  color: var(--ice);
}
.layout-choices svg:last-child {
  margin-left: auto;
}
.layout-choices small {
  display: block;
  font-size: var(--pref-help);
  margin-top: 0.1em;
  font-weight: 500;
  color: #bac6df;
}
@media (hover: hover) {
  .tab-list button:not(.current):hover,
  .layout-choices button:hover,
  .voice-preview:enabled:hover,
  .song-set button:not(.selected):hover {
    background: #2b3857;
    color: var(--acid);
  }
}
@container preferences (max-width: 555px) {
  .setting-row {
    padding-inline: 2px;
  }
  .setting-row .segment button {
    padding-inline: 0.64em;
  }
  .pref-box h3 {
    margin: 0.9em 0 0.5em;
  }
  .sensitivity {
    flex-wrap: wrap;
    gap: 0;
  }
  .sensitivity .range-wrap {
    flex-basis: 100%;
  }
  .layout-choices button {
    gap: 0.5em;
    padding: 0.6em;
  }
}
@container preferences (max-width: 420px) {
  .setting-row .segment button {
    padding-inline: 0.45em;
    font-size: 14px;
  }
  .setting-row.touch-steering .segment {
    width: 100%;
  }
  .range-wrap {
    flex-basis: 55%;
  }
  .layout-choices svg:last-child {
    display: none;
  }
}
@container preferences (max-width: 375px) {
  .setting-row .segment:not([aria-labelledby='language-label']) {
    width: 100%;
  }
  .setting-row:has(.range-wrap) {
    flex-wrap: wrap;
    gap: 0;
  }
  .range-wrap {
    flex-basis: 100%;
  }
}
@container preferences (max-width: 308px) {
  .setting-row .segment {
    gap: 2px;
    padding: 0;
    border: 0;
  }
  .setting-row .segment button {
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .setting-row .segment button {
    min-width: 44px;
    padding-inline: 0.2em;
  }
  .layout-choices {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 900px), (max-height: 565px) {
  .settings-screen .topbar > b,
  .tab-list b,
  .tab-arrow {
    display: none;
  }
  .tab-list button {
    gap: 0.5em;
    padding: 0.7em;
    min-height: clamp(52px, 15vh, 66px);
  }
}
@media (max-height: 354px) {
  .layout-heading,
  .save-indicator {
    display: none;
  }
}
@media (max-width: 705px) {
  .tab-list button {
    padding-inline: 0;
    justify-content: center;
  }
}
@media (max-width: 610px) {
  .tab-list svg {
    display: none;
  }
}
@media (max-width: 539px) {
  .preferences {
    flex-direction: column;
    gap: 12px;
    padding: 0;
  }
  .settings-screen .topbar {
    gap: 6px;
  }
  .settings-screen .topbar .text-button {
    padding-inline: 0.45em;
  }
  .tab-list {
    flex-direction: row;
    flex: none;
    width: 100%;
    gap: 5px;
  }
  .tab-list button {
    flex: 1;
    min-height: 50px;
    font-size: clamp(14px, 3.6vw, 16px);
    text-align: center;
    clip-path: none;
  }
  .save-indicator {
    display: none;
  }
}
@media (max-width: 455px) {
  .goto-online span,
  .restore-tab svg {
    display: none;
  }
}
@media (max-width: 380px) {
  .tab-list span:has(+ .short-tab) {
    display: none;
  }
  .short-tab {
    display: block;
    font-size: 16px;
  }
  .restore-name {
    display: none;
  }
  .restore-short {
    display: inline;
  }
  .tab-list button:lang(en) {
    font: 700 16px var(--condensed);
  }
}
</style>
