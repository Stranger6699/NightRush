<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Move,
  RotateCcw,
  SlidersHorizontal,
  Undo2,
  X,
  Eye,
  EyeOff,
} from '@lucide/vue'
import { useSession } from '../session'
import { playerName, t } from '../i18n'
import { mod } from '../game/math'
import { Race } from '../game/race'
import { Prediction } from '../net/prediction'
import { carIds, defaultSetup } from '../net/protocol'
import { focusPrimary } from '../game/controls'
import {
  activeLayout,
  controlDefault,
  isHud,
  layoutItems,
  limits,
  normalizedCenter,
  saveLayouts,
  type Control,
  type ControlId,
  type Layout,
} from '../game/controlLayout'
import Hud from './Hud.vue'
import { bounds } from './useControlLayout'

const game = useSession()
const mode = game.state.layoutMode
const online = game.state.layoutOnline
const touch = mode === 'touch'
const steering = game.profile.settings.touchSteering
const ids = layoutItems(mode, steering, online)
const title = online
  ? touch
    ? t('联机触屏布局', 'Online touch layout')
    : t('联机桌面布局', 'Online desktop layout')
  : touch
    ? t('触屏布局', 'Touch layout')
    : t('桌面布局', 'Desktop layout')
// Preview a full room from Settings, or use the current roster from the race
// menu. The preview never advances the simulation or joins a voice channel.
function sampleRace() {
  if (!online) return new Race({ mode: 'race', course: 0, laps: 2, difficulty: 1 }, 0)
  const { room, playerId } = game.online.state
  const members =
    room?.members ??
    [playerName(game.profile.name), 'SORA', 'BLAZE', 'RIN', 'KAI'].map((name, i) => ({
      playerId: 'sample' + i,
      name,
      seat: i + 1,
      car: carIds[i],
      ready: true,
      loaded: true,
      online: true,
      ping: 0,
    }))
  return new Prediction(defaultSetup, members, room ? playerId : members[0].playerId).race
}
const race = sampleRace()
race.elapsed = race.timeInLap = 35.12
race.turn = { s: 0, k: 1, grade: 2, distance: 120 }
race.position = race.all.length
race.all.forEach((car, i) => {
  car.place(0.7 * race.track.length + i * 32)
  if (car.online) {
    car.online.rank = race.all.length - i
    car.online.distance = car.s
  }
})
Object.assign(race.player, { speed: 45, gear: 4, rpm: 0.68, nitro: 75 })
const preview = ref<HTMLElement>()
const toolbar = ref<HTMLElement>()
const hidden = ref(false)
const moving = ref(false)
const picking = ref(false)
const toolOffset = ref('')
function toggleTools() {
  hidden.value = !hidden.value
  void nextTick(() => {
    placeTools()
    focusPrimary()
  })
}
const selected = ref<ControlId>('map')
// Edits replace individual entries. Until Save, the session's layout stays untouched.
const draft = ref<Layout>({ ...activeLayout(game.layouts, mode, online) })
let followSolo = online && !game.layouts.online?.[mode]
const defaults = computed(() => controlDefault(selected.value, online))
const current = computed<Control>(() => draft.value[selected.value] ?? defaults.value)
const position = ref<Control['center']>()
const names: Record<ControlId, string> = {
  gas: t('油门', 'Throttle'),
  brake: t('刹车', 'Brake'),
  left: t('左转', 'Steer left'),
  right: t('右转', 'Steer right'),
  steer: steering === 'stick' ? t('虚拟摇杆', 'Stick') : t('滑动区', 'Swipe'),
  handbrake: t('漂移', 'Drift'),
  nitro: t('氮气', 'Nitro'),
  camera: t('镜头', 'View'),
  rear: t('后视', 'Rear'),
  reset: t('复位', 'Reset'),
  photo: t('拍照', 'Photo'),
  map: t('小地图', 'Map'),
  instrument: t('仪表盘', 'Gauges'),
  rank: t('排名与圈数', 'Position'),
  roster: online ? t('队友榜', 'Team list') : t('车手榜', 'Standings'),
  progress: t('进度条', 'Progress'),
  timing: t('计时', 'Timer'),
  pause: online ? t('比赛菜单', 'Race menu') : t('暂停', 'Pause'),
  voice: t('我的麦克风', 'My mic'),
  speaker: t('队友扬声器', 'Team speaker'),
  guidance: t('路线提示', 'Pace notes'),
  fps: t('帧率', 'FPS'),
  drift: t('得分与超车', 'Race calls'),
  ready: t('起步倒计时', 'Countdown'),
  coach: t('尾流练习', 'Slipstream'),
  fold: t('收起按键', 'Collapse'),
}
const sliders = computed(() =>
  position.value
    ? [
        { label: t('水平位置', 'Horizontal'), value: Math.round(position.value.x * 100), min: 0, max: 100 },
        { label: t('垂直位置', 'Vertical'), value: Math.round(position.value.y * 100), min: 0, max: 100 },
      ]
    : (['size', 'opacity'] as const).map(key => ({
        label: key === 'size' ? t('大小', 'Size') : t('不透明度', 'Opacity'),
        value: current.value[key],
        min: limits[key][0],
        max: limits[key][1],
      }))
)

function select(id: ControlId) {
  if (id !== selected.value) game.sound('move')
  selected.value = id
  position.value = undefined
  if (picking.value) togglePicker()
  void nextTick(placeTools)
}
function togglePicker() {
  picking.value = !picking.value
  void nextTick(focusPrimary)
}
function selectedItem() {
  return preview.value?.querySelector<HTMLElement>('[data-control="' + selected.value + '"]')
}
// Keep the selected item visible without shrinking the preview or its hit targets.
function placeTools() {
  const el = selectedItem()
  if (!el || !toolbar.value) return
  const item = bounds(el)
  const { offsetWidth: width, offsetHeight: height, offsetLeft: x, offsetTop: y } = toolbar.value
  const covers =
    Math.abs(item.x - x) < (item.width + width) / 2 + 6 && Math.abs(item.y - y) < (item.height + height) / 2 + 6
  if (!covers) {
    toolOffset.value = ''
    return
  }
  const safe = bounds(preview.value!.querySelector('.hud-area')!)
  if (height > safe.height / 2) {
    const side = item.x > safe.x ? -1 : 1
    toolOffset.value = `${safe.x - x + (side * (safe.width - width)) / 2}px 0`
  } else {
    const side = item.y > safe.y ? -1 : 1
    toolOffset.value = `0 ${safe.y - y + (side * (safe.height - height)) / 2}px`
  }
}
const resize = new ResizeObserver(placeTools)
onMounted(() => resize.observe(preview.value!.querySelector('.hud-area')!))
onUnmounted(() => resize.disconnect())
function cycle(step: number) {
  select(ids[mod(ids.indexOf(selected.value) + step, ids.length)])
}
function change(edit: Partial<Control>) {
  followSolo = false
  const next = { ...current.value, ...edit }
  // Place this item last so existing neighbours stay put while dragging.
  if (edit.opacity === undefined) delete draft.value[selected.value]
  if (next.center || next.size !== defaults.value.size || next.opacity !== defaults.value.opacity)
    draft.value[selected.value] = next
  else delete draft.value[selected.value]
}
function area() {
  return bounds(preview.value!.querySelector(isHud(selected.value) ? '.hud-area' : '.control-area')!)
}
function togglePosition() {
  if (position.value) position.value = undefined
  else {
    const button = selectedItem()
    if (!button?.offsetWidth) return
    const { x, y } = bounds(button)
    position.value = normalizedCenter(x, y, area())
  }
}
function adjust(index: number, event: Event) {
  const value = (event.target as HTMLInputElement).valueAsNumber
  if (position.value) {
    position.value = { ...position.value, [index ? 'y' : 'x']: value / 100 }
    change({ center: position.value })
  } else change({ [index ? 'opacity' : 'size']: value })
}

let drag: { id: number; dx: number; dy: number; x: number; y: number } | undefined
function begin(e: PointerEvent) {
  const button = (e.target as Element).closest<HTMLElement>('[data-control]')
  if (!button || drag || e.button !== 0) return
  select(button.dataset.control as ControlId)
  const { x, y } = bounds(button)
  button.setPointerCapture(e.pointerId)
  drag = { id: e.pointerId, dx: x - e.clientX, dy: y - e.clientY, x: e.clientX, y: e.clientY }
}
function move(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return
  if (!moving.value && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 3) return
  moving.value = true
  change({ center: normalizedCenter(e.clientX + drag.dx, e.clientY + drag.dy, area()) })
}
function end(e: PointerEvent) {
  if (drag?.id !== e.pointerId) return
  drag = undefined
  moving.value = false
  void nextTick(placeTools)
}
function pick(e: MouseEvent) {
  const id = (e.target as HTMLElement).dataset.control as ControlId | undefined
  if (id && e.detail === 0) select(id)
}
function restore(all: boolean) {
  followSolo = false
  for (const id of all ? ids : [selected.value]) delete draft.value[id]
  position.value = undefined
  game.sound('change')
  void nextTick(placeTools)
}
function useSolo() {
  draft.value = { ...game.layouts[mode] }
  followSolo = true
  select('map')
}
function save() {
  if (!online) game.layouts[mode] = draft.value
  else if (followSolo) delete game.layouts.online?.[mode]
  else {
    game.layouts.online ??= {}
    game.layouts.online[mode] = draft.value
  }
  const saved = saveLayouts(game.layouts)
  game.back()
  game.toast(
    saved
      ? t('布局已保存', 'Layout saved')
      : t('无法保存布局，本次游戏内有效', 'Layout changed for this session only.')
  )
}
</script>

<template>
  <main class="page layout-editor" :class="{ 'preview-only': hidden, moving }" data-page @contextmenu.prevent>
    <!-- Handle drags entirely with pointer events. Otherwise a fast touch drag
         can suppress the following toolbar tap in Chromium. -->
    <div
      ref="preview"
      :inert="picking"
      :aria-hidden="picking || undefined"
      @touchstart.prevent
      @pointerdown.capture.stop.prevent="begin"
      @pointermove="move"
      @pointerup="end"
      @pointercancel="end"
      @lostpointercapture="end"
      @click.capture.stop.prevent="pick"
    >
      <Hud :preview="{ touch, race, layout: draft, selected, names }" />
    </div>
    <button
      v-if="hidden"
      data-default
      class="icon-button show-layout-tools"
      :aria-label="t('显示工具栏', 'Show toolbar')"
      @click="toggleTools"
    >
      <EyeOff />
    </button>
    <header
      v-else-if="!picking"
      ref="toolbar"
      class="layout-toolbar"
      :style="{ translate: toolOffset }"
      :aria-label="title"
    >
      <button
        class="icon-button"
        :aria-label="t('取消', 'Cancel')"
        :title="t('取消', 'Cancel')"
        @click="game.back()"
      >
        <X />
      </button>
      <button
        class="icon-button hide-layout-tools"
        :aria-label="t('隐藏工具栏', 'Hide toolbar')"
        :title="t('隐藏工具栏', 'Hide toolbar')"
        @click="toggleTools"
      >
        <Eye />
      </button>
      <div class="layout-pick">
        <button :aria-label="t('上一项', 'Previous item')" @click="cycle(-1)"><ChevronLeft /></button>
        <button
          class="pick-current"
          data-default
          :aria-label="t('选择界面元素', 'Choose an item')"
          @click="togglePicker"
        >
          <strong aria-live="polite">{{ names[selected] }}</strong>
          <ChevronDown />
        </button>
        <button :aria-label="t('下一项', 'Next item')" @click="cycle(1)">
          <ChevronRight />
        </button>
      </div>
      <button
        class="icon-button"
        :aria-label="t('恢复默认', 'Reset all')"
        :title="t('恢复默认', 'Reset all')"
        @click="restore(true)"
      >
        <RotateCcw />
      </button>
      <button class="action primary" :aria-label="t('保存布局', 'Save layout')" @click="save">
        <Check />
        <span>{{ t('保存布局', 'Save layout') }}</span>
      </button>
      <section class="layout-tools">
        <button
          class="icon-button"
          :aria-label="position ? t('调整大小和透明度', 'Size and opacity') : t('微调位置', 'Fine-tune position')"
          :title="position ? t('调整大小和透明度', 'Size and opacity') : t('微调位置', 'Fine-tune position')"
          :aria-pressed="!!position"
          @click="togglePosition"
        >
          <SlidersHorizontal v-if="position" />
          <Move v-else />
        </button>
        <button
          class="icon-button"
          :aria-label="t('还原此项', 'Reset item')"
          :title="t('还原此项', 'Reset item')"
          :disabled="!draft[selected]"
          @click="restore(false)"
        >
          <Undo2 />
        </button>
        <label class="layout-slider" v-for="({ label, min, max, value }, index) in sliders" :key="index">
          {{ label }}
          <b>{{ value }}%</b>
          <span class="range-wrap">
            <input
              type="range"
              :aria-label="label"
              :min="min"
              :max="max"
              :step="position ? 1 : 5"
              :value="value"
              :style="{ '--level': ((value - min) / (max - min)) * 100 + '%' }"
              @input="adjust(index, $event)"
              @change="placeTools"
            />
          </span>
        </label>
      </section>
    </header>
    <section
      v-else
      class="layout-picker"
      role="dialog"
      aria-modal="true"
      :aria-label="t('选择界面元素', 'Choose an item')"
    >
      <header>
        <h1>{{ title }}</h1>
        <button v-if="online" class="text-button acid" @click="useSolo">
          {{ t('沿用单机布局', 'Use solo layout') }}
        </button>
        <span v-else>{{ t('选择后可拖动或微调位置', 'Select an item, then drag or fine-tune it') }}</span>
        <button data-cancel class="icon-button" :aria-label="t('返回', 'Back')" @click="togglePicker"><X /></button>
      </header>
      <button
        v-for="id in ids"
        :key="id"
        :data-default="id === selected ? true : undefined"
        :aria-pressed="id === selected"
        :class="{ edited: draft[id] }"
        @click="select(id)"
      >
        {{ names[id] }}
      </button>
    </section>
  </main>
</template>

<style>
/* Preserve the original coordinate space of previously saved driving buttons. */
.hud,
.layout-editor {
  --layout-top: calc(env(safe-area-inset-top) + clamp(72px, 10vh, 98px));
}
@media (max-width: 819px) {
  .hud,
  .layout-editor {
    --layout-top: calc(env(safe-area-inset-top) + 112px);
  }
}
@media (max-width: 499px) and (min-height: 316px) {
  .hud,
  .layout-editor {
    --layout-top: calc(env(safe-area-inset-top) + 158px);
  }
}
@media (min-width: 820px) and (max-height: 600px), (max-height: 315px) and (orientation: landscape) {
  .hud,
  .layout-editor {
    --layout-top: calc(env(safe-area-inset-top) + 58px);
  }
}
.layout-editor {
  background:
    linear-gradient(#a8c8ff0e 1px, transparent 1px) center / 32px 32px,
    linear-gradient(90deg, #a8c8ff0e 1px, transparent 1px) center / 32px 32px,
    #050a18a6;
}
.layout-editor.preview-only {
  background: none;
}
.show-layout-tools {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
}
.layout-editor .hud [data-control] {
  pointer-events: auto;
  touch-action: none;
  cursor: grab;
  transition: none;
}
.layout-editor .hud [data-control]:active {
  cursor: grabbing;
}
.layout-editor:not(.preview-only) .hud [data-control][aria-pressed='true'] {
  outline: 2px solid var(--acid);
  outline-offset: 4px;
  box-shadow: 0 0 22px #d4ff2038;
}
.layout-editor .race-line::before {
  content: '';
  position: absolute;
  inset: -12px 0;
}
.layout-editor .fps {
  /* The progress bar has a larger touch target than its visible line. */
  z-index: 1;
}
.layout-editor .turn,
.layout-editor .ready b {
  animation: none;
}
.layout-editor.moving :is(.layout-toolbar, .show-layout-tools) {
  visibility: hidden;
}
.layout-toolbar,
.layout-picker {
  position: absolute;
  z-index: 3;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  display: grid;
  align-items: center;
  grid-template-columns: auto auto 1fr auto auto;
  gap: 10px 6px;
  padding: 12px;
  width: clamp(420px, 48vw, 590px);
  max-width: calc(100% - 16px);
  background: linear-gradient(120deg, #18223afa, #080d1bfa 75%);
  border: 1px solid #8da7ce66;
  border-radius: 10px;
  box-shadow: 0 6px 25px #03081466;
  white-space: nowrap;
}
.layout-tools,
.layout-pick {
  display: flex;
  align-items: center;
}
.layout-tools {
  grid-column: 1 / -1;
  gap: 6px;
}
.layout-pick {
  background: #22324c;
  border-bottom: 2px solid var(--acid);
}
.layout-pick button,
.layout-editor .icon-button {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
}
.layout-pick .pick-current {
  display: flex;
  flex: 1;
  justify-content: center;
  gap: 4px;
  color: var(--acid);
  font-size: clamp(13px, 1.2vw, 17px);
}
.layout-pick .pick-current svg {
  width: 14px;
}
.layout-toolbar .action {
  font-size: 14px;
  padding: 0 12px;
  height: 44px;
  min-width: 44px;
}
.layout-pick strong:lang(en),
.layout-picker > button:lang(en) {
  font: 700 clamp(15px, 1.3vw, 21px) var(--condensed);
}
.layout-slider {
  display: flex;
  position: relative;
  justify-content: space-between;
  align-items: flex-start;
  height: 44px;
  flex: 1;
  min-width: 0;
  margin-left: 10px;
  font-size: clamp(12px, 1.05vw, 16px);
  font-weight: 650;
}
.layout-slider b {
  font: 700 1em/1.35 var(--mono);
  color: var(--acid);
}
.layout-slider .range-wrap {
  position: absolute;
  inset: 0;
  width: 100%;
}
.layout-slider .range-wrap input {
  margin: 0;
  width: 100%;
  height: 100%;
  padding: 1.2em 0 0;
  background-size: 100% 5px;
  background-position: center calc(50% + 0.6em);
  background-repeat: no-repeat;
  touch-action: none;
}
.layout-slider .range-wrap input::-webkit-slider-thumb {
  transform: none;
  height: 23px;
}
.layout-pick button:active {
  background: #ffffff19;
}
.layout-picker {
  width: min(92vw, 650px);
  max-height: 96vh;
  overflow-y: auto;
  grid-template-columns: repeat(5, 1fr);
  gap: 5px;
  padding: 10px;
}
.layout-picker header {
  display: flex;
  align-items: center;
  grid-column: 1 / -1;
  gap: 12px;
}
.layout-picker header span {
  font-size: 12px;
  color: var(--soft);
  white-space: normal;
}
.layout-picker h1 {
  font-size: 16px;
}
.layout-picker header .icon-button {
  margin-left: auto;
}
.layout-picker > button {
  position: relative;
  background: #22304a;
  height: 44px;
  border-radius: 3px;
  font-size: 14px;
}
.layout-picker > button.edited::before {
  content: '';
  position: absolute;
  width: 5px;
  height: 5px;
  top: 5px;
  right: 5px;
  background: var(--ice);
  border-radius: 50%;
}
.layout-picker > button[aria-pressed='true'] {
  box-shadow: inset 0 -2px var(--acid);
}
@media (max-width: 960px) {
  .layout-toolbar {
    padding: 8px;
    gap: 6px;
  }
  .layout-toolbar .action svg {
    display: none;
  }
  .layout-slider:lang(en) {
    font: 700 14px var(--condensed);
  }
  .layout-slider b:lang(en) {
    font-size: 12px;
  }
}
@media (max-width: 759px) {
  .layout-toolbar {
    width: 362px;
    gap: 6px 4px;
  }
  .layout-toolbar .action {
    padding: 0;
  }
  .layout-toolbar .action svg {
    display: block;
  }
  .layout-toolbar .action span {
    display: none;
  }
}
/* Leave both thumbs free on phones with a single row of pedals. */
@media (min-width: 551px) and (max-width: 719px) and (orientation: landscape) {
  .layout-toolbar {
    left: 60.5%;
    width: clamp(204px, 36vw, 264px);
    grid-template-columns: repeat(4, 1fr);
    justify-items: center;
    gap: 4px;
  }
  .layout-pick {
    grid-area: 2 / 1 / 3 / -1;
    width: 100%;
  }
  .layout-tools {
    width: 100%;
    display: grid;
    grid-template-columns: 44px 1fr;
    grid-auto-flow: column;
    grid-template-rows: 44px 44px;
    gap: 4px;
  }
}
@media (max-width: 499px) {
  .layout-picker {
    grid-template-columns: repeat(3, 1fr);
  }
  .layout-pick button,
  .layout-toolbar .icon-button {
    width: 35px;
  }
  .layout-toolbar .pick-current svg {
    display: none;
  }
}
</style>
