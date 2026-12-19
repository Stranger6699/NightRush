<script setup lang="ts">
import { computed, ref } from 'vue'
import { Monitor, Volume2, Gamepad2, RotateCcw, Check, ChevronLeft, ChevronRight, Play } from '@lucide/vue'
import { useSession } from '../session'
import { isAndroidApp } from '../android'
import { defaultSettings, type Settings } from '../game/profile'
import { songs } from '../audio'
import TopBar from './TopBar.vue'
const game = useSession()
const s = game.profile.settings
const tab = ref(0)
const tabs = [
  { icon: Monitor, name: '显示与画面', en: 'DISPLAY' },
  { icon: Volume2, name: '声音与电台', en: 'AUDIO' },
  { icon: Gamepad2, name: '驾驶辅助', en: 'DRIVING' },
]
const qualities = [
  ['auto', '自动'],
  ['low', '低'],
  ['medium', '中'],
  ['high', '高'],
  ['ultra', '极致'],
] as const
const qualityHints = {
  auto: isAndroidApp() ? '优先保证流畅度，根据帧率调整分辨率，关闭动态路面反射。' : '根据实时帧率调整分辨率。',
  low: '降低渲染分辨率，关闭动态镜面反射。',
  medium: '平衡反射精细度和渲染性能。',
  high: '增强路面反射和多重采样抗锯齿。',
  ultra: '提高内部分辨率与反射质量，适合高性能显卡。',
}
const toggles = [
  { key: 'bloom', name: '霓虹泛光' },
  { key: 'rain', name: '雨线、雨滴与雨刷' },
  { key: 'blur', name: '速度模糊' },
  { key: 'shake', name: '镜头震动' },
  { key: 'minimalMotion', name: '减少动态效果' },
  { key: 'fps', name: '显示帧率' },
] as const
const volume = [
  { key: 'volume', name: '主音量' },
  { key: 'music', name: '音乐音量' },
  { key: 'sound', name: '音效音量' },
] as const
const reduced = computed(() => s.minimalMotion)
const assists = ['关闭', '标准', '增强']
const cameras = ['跟车', '远景', '引擎盖', '驾驶舱']
const seats = ['开阔', '均衡', '沉浸']
const keys: (keyof Settings)[][] = [
  ['quality', 'bloom', 'rain', 'blur', 'shake', 'minimalMotion', 'fps'],
  ['volume', 'music', 'sound', 'muted', 'song'],
  ['camera', 'seat', 'assist', 'steering', 'stick', 'coach', 'autoGas', 'ghost'],
]
const sensitivities = [
  { key: 'steering', name: '按键与触屏', hint: '数值越高，打满方向越快' },
  { key: 'stick', name: '摇杆灵敏度', hint: '调整小幅转向的响应，保留满舵' },
] as const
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
  game.toast('已恢复本页默认设置')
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
  <main class="page screen shade settings-screen" data-page>
    <TopBar title="游戏设置" en="Settings">
      <button class="text-button" @click="restore">
        <RotateCcw />
        恢复本页默认
      </button>
    </TopBar>
    <section class="preferences">
      <nav aria-label="设置分类" class="tab-list">
        <button
          v-for="(t, i) in tabs"
          :key="i"
          :aria-pressed="tab === i"
          :class="{ current: i === tab }"
          :data-default="i === 0 ? true : undefined"
          @click="chooseTab(i)"
        >
          <component :is="t.icon" />
          <span>
            {{ t.name }}
            <b>{{ t.en }}</b>
          </span>
          <ChevronRight class="tab-arrow" />
        </button>
      </nav>
      <div class="pref-box" :key="tab">
        <template v-if="tab === 0">
          <div class="setting-row">
            <span>画面质量</span>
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
            <span>全屏显示</span>
            <button
              class="toggle"
              role="switch"
              aria-label="全屏显示"
              :aria-checked="game.state.fullscreen"
              @click="game.full()"
            >
              <i></i>
            </button>
          </div>
          <div v-for="t in toggles" :key="t.key" class="setting-row">
            <span>
              {{ t.name }}
              <small v-if="t.key === 'rain' && reduced">仅保留静态雨滴和轮胎水雾</small>
              <small v-if="t.key === 'minimalMotion'">关闭镜头晃动、雨线、雨刷和动态模糊</small>
            </span>
            <button
              class="toggle"
              role="switch"
              :aria-label="t.name"
              :disabled="disabled(t.key)"
              :aria-checked="s[t.key] && !disabled(t.key)"
              @click="toggle(t.key)"
            >
              <i></i>
            </button>
          </div>
        </template>
        <template v-else-if="tab === 1">
          <div class="setting-row">
            <span>静音</span>
            <button class="toggle" aria-label="静音" role="switch" :aria-checked="s.muted" @click="toggle('muted')">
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
          <h3 class="eyebrow">夜驰电台</h3>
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
          <p v-if="game.state.device !== 'touch'" class="pref-text">按 N 切换曲目，按 M 切换静音。</p>
        </template>
        <template v-else>
          <div class="setting-row">
            <span>驾驶视角</span>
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
            驾驶舱仅在横屏可用{{ s.camera === 3 ? '，横屏后自动恢复' : '' }}。
          </p>
          <div v-if="game.drivingCamera === 3" class="setting-row">
            <span>座舱视野</span>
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
            <span>转向辅助</span>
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
                '完全由车手控制方向，松开转向后保持当前车头朝向。',
                '出弯时轻微回正，便于键盘操作。',
                '增强过弯引导，仍需根据弯道控制方向和车速。',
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
              自动油门
              <small>按住刹车时临时解除</small>
            </span>
            <button
              class="toggle"
              role="switch"
              aria-label="自动油门"
              :aria-checked="s.autoGas"
              @click="toggle('autoGas')"
            >
              <i></i>
            </button>
          </div>
          <div class="setting-row">
            <span>
              尾流练习
              <small>比赛中可跳过跟车引导</small>
            </span>
            <button
              class="toggle"
              role="switch"
              aria-label="尾流练习"
              :aria-checked="s.coach"
              @click="toggle('coach')"
            >
              <i></i>
            </button>
          </div>
          <div class="setting-row">
            <span>
              计时赛幽灵车
              <small>与本机最佳成绩同跑</small>
            </span>
            <button
              class="toggle"
              role="switch"
              aria-label="计时赛幽灵车"
              :aria-checked="s.ghost"
              @click="toggle('ghost')"
            >
              <i></i>
            </button>
          </div>
          <p class="pref-text">下次计时挑战生效。隐藏幽灵车仍可在赛后对比分段。</p>
        </template>
      </div>
    </section>
    <footer class="pref-footer">
      <button class="text-button" @click="game.back()">
        <ChevronLeft />
        返回
      </button>
      <span v-if="game.state.saving">
        <Check />
        自动保存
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
</style>
