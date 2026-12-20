<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import {
  Check,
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
import { t } from '../i18n'
import { mod } from '../game/math'
import { focusPrimary } from '../game/controls'
import {
  defaultControl,
  layoutControls,
  limits,
  normalizedCenter,
  saveLayouts,
  type Control,
  type ControlId,
  type Layout,
} from '../game/controlLayout'
import DriveControls from './DriveControls.vue'
import { bounds } from './useControlLayout'

const game = useSession()
const mode = game.state.layoutMode
const touch = mode === 'touch'
const steering = game.profile.settings.touchSteering
const ids = layoutControls(mode, steering)
const preview = ref<HTMLElement>()
const hidden = ref(false)
function toggleTools() {
  hidden.value = !hidden.value
  void nextTick(focusPrimary)
}
const selected = ref<ControlId>('gas')
// Edits replace individual entries. Until Save, the session's layout stays untouched.
const draft = ref<Layout>({ ...game.layouts[mode] })
const current = computed<Control>(() => draft.value[selected.value] ?? defaultControl)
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
}
function cycle(step: number) {
  select(ids[mod(ids.indexOf(selected.value) + step, ids.length)])
}
function change(edit: Partial<Control>) {
  const next = { ...current.value, ...edit }
  // Place this button last so existing neighbours stay put while dragging.
  if (edit.opacity === undefined) delete draft.value[selected.value]
  if (next.center || next.size !== 100 || next.opacity !== 100) draft.value[selected.value] = next
  else delete draft.value[selected.value]
}
function area() {
  return bounds(preview.value!.querySelector('.control-area')!)
}
function togglePosition() {
  if (position.value) position.value = undefined
  else {
    const button = preview.value!.querySelector('[aria-pressed="true"]')!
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

let drag: { id: number; dx: number; dy: number; x: number; y: number; moved: boolean } | undefined
function begin(e: PointerEvent) {
  const button = (e.target as Element).closest<HTMLElement>('[data-control]')
  if (!button || drag || e.button !== 0) return
  select(button.dataset.control as ControlId)
  const { x, y } = bounds(button)
  button.setPointerCapture(e.pointerId)
  drag = { id: e.pointerId, dx: x - e.clientX, dy: y - e.clientY, x: e.clientX, y: e.clientY, moved: false }
}
function move(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return
  if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 3) return
  drag.moved = true
  change({ center: normalizedCenter(e.clientX + drag.dx, e.clientY + drag.dy, area()) })
}
function end(e: PointerEvent) {
  if (drag?.id === e.pointerId) drag = undefined
}
function pick(e: MouseEvent) {
  const id = (e.target as HTMLElement).dataset.control as ControlId | undefined
  if (id && e.detail === 0) select(id)
}
function restore(all: boolean) {
  for (const id of all ? ids : [selected.value]) delete draft.value[id]
  position.value = undefined
  game.sound('change')
}
function save() {
  game.layouts[mode] = draft.value
  const saved = saveLayouts(game.layouts)
  game.back()
  game.toast(
    saved
      ? t('按键布局已保存', 'Layout saved')
      : t('无法保存布局，本次游戏内有效', 'Layout changed for this session only.')
  )
}
</script>

<template>
  <main class="page layout-editor" :class="{ 'preview-only': hidden }" data-page @contextmenu.prevent>
    <!-- Handle drags entirely with pointer events. Otherwise a fast touch drag
         can suppress the following toolbar tap in Chromium. -->
    <div
      ref="preview"
      class="page hud"
      :class="{ touch }"
      @touchstart.prevent
      @pointerdown.capture.stop.prevent="begin"
      @pointermove="move"
      @pointerup="end"
      @pointercancel="end"
      @lostpointercapture="end"
      @click.capture.stop.prevent="pick"
    >
      <div class="hud-tr" aria-hidden="true"><button class="icon-button" disabled></button></div>
      <DriveControls
        :touch="touch"
        :layout="draft"
        :editing="selected"
        :starting="false"
        :launch="false"
        :boost="false"
        :charge="75"
        :wrong="false"
        :reverse="false"
      />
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
    <header v-else class="layout-toolbar">
      <button
        class="icon-button"
        :aria-label="t('取消', 'Cancel')"
        :title="t('取消', 'Cancel')"
        @click="game.back()"
      >
        <X />
      </button>
      <div class="layout-title">
        <h1>{{ touch ? t('触屏布局', 'Touch layout') : t('桌面布局', 'Desktop layout') }}</h1>
        <p>{{ t('拖动按键调整位置', 'Drag a button to move it') }}</p>
      </div>
      <button
        class="icon-button hide-layout-tools"
        :aria-label="t('隐藏工具栏', 'Hide toolbar')"
        :title="t('隐藏工具栏', 'Hide toolbar')"
        @click="toggleTools"
      >
        <Eye />
      </button>
      <section class="layout-tools">
        <div class="layout-pick">
          <button :aria-label="t('上一按键', 'Previous button')" @click="cycle(-1)"><ChevronLeft /></button>
          <strong aria-live="polite">{{ names[selected] }}</strong>
          <button data-default :aria-label="t('下一按键', 'Next button')" @click="cycle(1)">
            <ChevronRight />
          </button>
        </div>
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
          :aria-label="t('还原此键', 'Reset this button')"
          :title="t('还原此键', 'Reset this button')"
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
            />
          </span>
        </label>
      </section>
      <button
        class="text-button"
        :aria-label="t('恢复默认', 'Reset all')"
        :title="t('恢复默认', 'Reset all')"
        @click="restore(true)"
      >
        <RotateCcw />
        <span>{{ t('恢复默认', 'Reset all') }}</span>
      </button>
      <button class="action primary" @click="save">
        <Check />
        {{ t('保存布局', 'Save layout') }}
      </button>
    </header>
  </main>
</template>

<style>
/* Reserve the toolbar strip for race information on the HUD as well. */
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
  top: max(5px, env(safe-area-inset-top));
  left: max(8px, env(safe-area-inset-left));
}
.layout-editor .hud-tr {
  visibility: hidden;
}
.layout-editor .drive-controls [data-control] {
  cursor: grab;
}
.layout-editor .drive-controls [data-control]:active {
  cursor: grabbing;
}
.layout-editor:not(.preview-only) .drive-controls [aria-pressed='true'] {
  outline: 2px solid var(--acid);
  outline-offset: 4px;
  box-shadow: 0 0 22px #d4ff2038;
}
.layout-toolbar {
  position: relative;
  z-index: 3;
  display: flex;
  height: calc(var(--layout-top) - 6px);
  padding: env(safe-area-inset-top) max(1.65vw, env(safe-area-inset-right)) 0 max(1.65vw, env(safe-area-inset-left));
  align-items: center;
  gap: clamp(10px, 1.3vw, 26px);
  background: #080d1bf5;
  border-bottom: 1px solid var(--line);
  box-shadow: 0 6px 25px #03081447;
  white-space: nowrap;
}
.layout-title h1 {
  font-size: clamp(16px, 1.4vw, 26px);
  font-weight: 820;
  transform: skewX(-8deg);
}
.layout-title p {
  color: var(--soft);
  font-size: clamp(11px, 0.95vw, 15px);
}
.layout-tools,
.layout-pick {
  display: flex;
  align-items: center;
}
.layout-tools {
  flex: 1;
  gap: 6px;
  justify-content: center;
}
.layout-pick {
  background: #1b253b;
  border-bottom: 2px solid var(--acid);
}
.layout-pick button {
  display: grid;
  place-items: center;
  width: max(44px, calc(44 * var(--u)));
  height: max(44px, calc(44 * var(--u)));
}
.layout-pick strong {
  text-align: center;
  width: 5em;
  color: var(--acid);
  font-size: clamp(13px, 1.13vw, 18px);
}
.layout-toolbar .text-button {
  min-height: 44px;
  min-width: 44px;
}
.layout-pick strong:lang(en) {
  font: 700 clamp(15px, 1.3vw, 22px) var(--condensed);
  width: 4.55em;
}
.layout-slider {
  display: flex;
  position: relative;
  justify-content: space-between;
  align-items: flex-start;
  height: clamp(44px, 6.45vh, 63px);
  flex: 1;
  max-width: 16vw;
  margin-left: clamp(8px, 1.2vw, 23px);
  font-size: clamp(12px, 1.05vw, 17px);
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
.layout-toolbar :is(.layout-pick button, .text-button):active {
  background: #ffffff19;
}
.layout-title p {
  font-size: clamp(12px, 1vw, 16px);
}
@media (max-width: 980px) {
  .layout-slider {
    font-size: 13px;
  }
  .layout-slider:lang(en) {
    font: 700 14px var(--condensed);
  }
  .layout-slider b:lang(en) {
    font-size: 12px;
  }
}
@media (max-width: 1200px) {
  .layout-toolbar .action {
    font-size: 14px;
    padding-inline: 1em;
  }
}
@media (min-width: 820px) and (max-width: 1050px) {
  .layout-title p,
  .layout-toolbar .text-button svg,
  .layout-toolbar .action svg {
    display: none;
  }
  .layout-toolbar {
    gap: 8px;
  }
  .layout-tools {
    min-width: 0;
  }
  .layout-slider {
    min-width: 0;
  }
}
@media (max-width: 819px) {
  .layout-toolbar {
    flex-wrap: wrap;
    align-content: center;
    gap: 4px 14px;
  }
  .layout-toolbar .action {
    height: 40px;
  }
  .layout-title {
    flex: 1;
  }
  .layout-tools {
    order: 1;
    flex-basis: 100%;
  }
  .layout-slider {
    max-width: 24vw;
  }
}
@media (max-width: 499px) {
  .layout-toolbar {
    gap: 5px 9px;
    padding-inline: max(9px, env(safe-area-inset-left)) max(9px, env(safe-area-inset-right));
  }
  .layout-tools {
    display: grid;
    grid-template-columns: 1fr auto auto;
    grid-template-rows: 46px auto;
    gap: 6px;
  }
  .layout-pick {
    justify-content: space-between;
  }
  .layout-slider {
    grid-column: 1 / -1;
    grid-row: 2;
    margin: 0;
    width: 47%;
    max-width: none;
  }
  .layout-slider:last-child {
    justify-self: end;
  }
  .layout-title p,
  .layout-toolbar .text-button svg,
  .layout-toolbar .action svg {
    display: none;
  }
  .layout-toolbar .action {
    padding-inline: 0.75em;
    font-size: 13px;
  }
}
@media (max-width: 375px) {
  .layout-toolbar {
    gap: 5px;
  }
  .layout-title h1 {
    font-size: 13px;
  }
  .layout-toolbar .action {
    padding-inline: 0.5em;
    letter-spacing: 0;
  }
}
@media (max-width: 460px), (min-width: 820px) and (max-width: 960px) {
  .layout-toolbar:lang(en) .layout-title {
    display: none;
  }
  .layout-toolbar:lang(en) .hide-layout-tools {
    margin-right: auto;
  }
}
@media (max-width: 520px), (min-width: 820px) and (max-width: 960px) {
  .layout-toolbar .text-button svg {
    display: block;
  }
  .layout-toolbar .text-button {
    justify-content: center;
  }
  .layout-toolbar .text-button span {
    display: none;
  }
}
@media (max-height: 315px) and (max-width: 819px) {
  .layout-toolbar {
    height: auto;
    padding-block: 4px;
  }
}
</style>
