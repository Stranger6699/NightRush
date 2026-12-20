<script setup lang="ts">
import { computed, ref } from 'vue'
import { Camera, ChevronDown, ChevronUp } from '@lucide/vue'
import { useSession } from '../session'
import { t } from '../i18n'
import type { Button } from '../game/controls'
import type { ControlId, Layout } from '../game/controlLayout'
import { keyLabel, keyShortcut } from '../game/keyBindings'
import { useControlLayout } from './useControlLayout'
import DrivingIcon from './DrivingIcon.vue'
import TouchSteering from './TouchSteering.vue'

const props = defineProps<{
  touch: boolean
  layout: Layout
  editing?: ControlId
  starting: boolean
  launch: boolean
  boost: boolean
  charge: number
  wrong: boolean
  reverse: boolean
}>()
const game = useSession()
const { held, profile, state } = game
const controls = ref<HTMLElement>()
const pad = computed(() => !props.editing && state.device === 'pad')
const folded = computed(() => !props.editing && !props.touch && state.driveKeysHidden)
const steering = computed(() => (props.touch ? profile.settings.touchSteering : 'arrows'))
const styles = useControlLayout(
  controls,
  () => props.layout,
  () => [props.touch, pad.value, folded.value, steering.value].join('/')
)
const automatic = computed(() => !props.editing && profile.settings.autoGas && !props.starting)
const foldLabel = computed(() =>
  state.driveKeysHidden ? t('展开驾驶按键', 'Show driving controls') : t('收起驾驶按键', 'Hide driving controls')
)
const rearHint = computed(() => t('按住后视，松开恢复视角', 'Hold to look back, release to face forward'))
const arrows = { side: 'left', buttons: ['left', 'right'] } as const
const pedals = { side: 'right', buttons: ['brake', 'gas', 'handbrake', 'nitro'] } as const
const groups = computed(() => (steering.value === 'arrows' ? [arrows, pedals] : [pedals]))
type Pedal = Exclude<Button, 'rear'>
const inputs = computed(
  () =>
    ({
      left: { label: t('左转', 'Steer left'), pad: 'LS' },
      right: { label: t('右转', 'Steer right'), pad: 'LS' },
      brake: { label: t('刹车', 'Brake'), pad: 'LT' },
      gas: { label: t('油门', 'Throttle'), pad: 'RT' },
      handbrake: { label: t('漂移', 'Drift'), pad: 'X' },
      nitro: { label: t('氮气', 'Nitro'), pad: 'LB' },
    }) satisfies Record<Pedal, { label: string; pad: string }>
)
function description(id: Pedal) {
  if (id === 'brake') return t('按住刹车，停稳后继续按住可倒车', 'Hold to brake. Keep holding to reverse.')
  if (id === 'gas')
    return automatic.value
      ? t('自动油门已开启，刹车优先', 'Auto throttle is on. Braking overrides it.')
      : t('按住油门', 'Hold to accelerate')
  if (id === 'nitro')
    return t('按住喷射氮气，剩余 ' + props.charge + '%', 'Hold to boost, ' + props.charge + '% nitro left')
  if (id === 'handbrake') return t('按住漂移', 'Hold to drift')
  if (props.touch)
    return t('按住转向，滑到另一侧箭头换向', 'Hold to steer. Slide to the other arrow to change direction.')
  return id === 'left' ? t('按住左转', 'Hold to steer left') : t('按住右转', 'Hold to steer right')
}
function pedalText(id: Pedal) {
  if (id === 'brake' && props.reverse) return t('倒车', 'Reverse')
  if (id === 'gas' && automatic.value) return t('自动', 'Auto')
  return inputs.value[id].label
}
function slideSteering(e: PointerEvent) {
  if (e.pointerType !== 'touch') return
  const direction = document.elementFromPoint(e.clientX, e.clientY)?.getAttribute('data-steer')
  if (direction === 'left' || direction === 'right') game.hold(e, direction)
}
</script>

<template>
  <div
    ref="controls"
    class="drive-controls"
    :class="touch ? 'touch-controls' : 'desktop-controls'"
    role="group"
    :aria-label="t('驾驶操控', 'Driving controls')"
  >
    <div class="control-area" aria-hidden="true"></div>
    <div class="drive-pad">
      <TouchSteering
        v-if="steering !== 'arrows'"
        :mode="steering"
        :editing="editing"
        :control-style="styles.steer"
      />
      <div
        v-for="group in groups"
        :key="group.side"
        v-show="!folded"
        :class="(touch ? 'touch-' : 'keys-') + group.side"
        @pointermove="!editing && group.side === 'left' && slideSteering($event)"
      >
        <button
          v-for="id in group.buttons"
          :key="id"
          :tabindex="editing ? 0 : -1"
          :data-control="id"
          :style="styles[id]"
          :aria-pressed="editing ? editing === id : undefined"
          :data-steer="group.side === 'left' ? id : undefined"
          :class="{
            held: !editing && held[id],
            brake: id === 'brake',
            accelerate: id === 'gas',
            nitrous: id === 'nitro',
            cue: (id === 'gas' && launch) || (id === 'nitro' && boost),
          }"
          :aria-label="inputs[id].label"
          :aria-description="description(id)"
          :aria-keyshortcuts="keyShortcut(id)"
          :title="
            touch || editing ? undefined : description(id) + ' (' + (pad ? inputs[id].pad : keyLabel(id)) + ')'
          "
          @pointerdown.prevent="game.hold($event, id)"
        >
          <DrivingIcon :name="id" />
          <span v-if="group.side === 'right'">
            {{ pedalText(id) }}
          </span>
          <kbd v-if="!touch">{{ pad ? inputs[id].pad : keyLabel(id) }}</kbd>
          <i
            v-if="id === 'nitro'"
            class="tank"
            aria-hidden="true"
            :style="{ transform: 'scaleX(' + charge / 100 + ')' }"
          ></i>
        </button>
      </div>
      <button
        v-if="!touch"
        class="fold-keys"
        :disabled="!!editing"
        :aria-expanded="!state.driveKeysHidden"
        :aria-label="foldLabel"
        :title="foldLabel"
        @click="state.driveKeysHidden = !state.driveKeysHidden"
      >
        <ChevronUp v-if="folded" />
        <ChevronDown v-else />
      </button>
    </div>
    <div :class="touch ? 'touch-extra' : 'drive-tools'">
      <button
        data-control="camera"
        :style="styles.camera"
        :aria-pressed="editing ? editing === 'camera' : undefined"
        :aria-label="t('切换镜头', 'Switch camera')"
        :title="t('切换镜头', 'Switch camera')"
        aria-keyshortcuts="C"
        @click="game.camera()"
      >
        <DrivingIcon name="camera" />
        <span>{{ t('镜头', 'View') }}</span>
        <kbd v-if="!touch">{{ pad ? 'Y' : 'C' }}</kbd>
      </button>
      <button
        data-control="rear"
        :style="styles.rear"
        :aria-pressed="editing ? editing === 'rear' : undefined"
        :class="{ held: !editing && held.rear }"
        :tabindex="editing ? 0 : -1"
        :aria-label="t('向后看', 'Look back')"
        :title="rearHint"
        :aria-description="rearHint"
        :aria-keyshortcuts="keyShortcut('rear')"
        @pointerdown.prevent="game.hold($event, 'rear')"
      >
        <DrivingIcon name="rear" />
        <span>{{ t('后视', 'Rear') }}</span>
        <kbd v-if="!touch">{{ pad ? 'RB' : keyLabel('rear') }}</kbd>
      </button>
      <button
        data-control="reset"
        :style="styles.reset"
        :aria-pressed="editing ? editing === 'reset' : undefined"
        :disabled="starting"
        :class="{ recover: wrong }"
        :aria-label="t('复位', 'Reset')"
        :title="starting ? t('发车后可复位', 'Reset available after the start') : t('复位车辆', 'Reset car')"
        aria-keyshortcuts="R"
        @click="game.resetCar($event.timeStamp)"
      >
        <DrivingIcon name="reset" />
        <span>{{ t('复位', 'Reset') }}</span>
        <kbd v-if="!touch">{{ pad ? 'View' : 'R' }}</kbd>
      </button>
      <button
        v-if="!touch && (editing || !game.race.value?.online)"
        data-control="photo"
        :style="styles.photo"
        :aria-pressed="editing ? editing === 'photo' : undefined"
        :aria-label="t('拍照模式', 'Photo Mode')"
        :title="t('拍照模式', 'Photo Mode') + ' (V)'"
        aria-keyshortcuts="V"
        @click="game.go('photo')"
      >
        <Camera />
        <span>{{ t('拍照', 'Photo') }}</span>
        <kbd v-if="!pad">V</kbd>
      </button>
    </div>
  </div>
</template>

<style>
.control-area {
  position: absolute;
  inset: max(var(--layout-top), env(safe-area-inset-top)) max(5px, env(safe-area-inset-right))
    max(5px, env(safe-area-inset-bottom)) max(5px, env(safe-area-inset-left));
  pointer-events: none;
}
.drive-controls.measuring button {
  transform: none !important;
}
.drive-controls [data-control] {
  opacity: var(--control-opacity, 1);
}
.drive-controls [data-control]:disabled {
  opacity: calc(var(--control-opacity, 1) * 0.42);
}
.drive-controls button {
  --key-color: #eff4ff;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--key-color);
  background: linear-gradient(165deg, #c5d5ff1f, transparent 72%), #080f22df;
  border: 1px solid #caddff99;
  box-shadow:
    inset 0 -3px #02071570,
    0 2px 7px #02061266;
  touch-action: none;
  transition:
    background-color 80ms,
    color 80ms,
    box-shadow 80ms;
}
.drive-controls button.held,
.drive-controls button:not(:disabled, [tabindex='-1']):active {
  color: var(--dark);
  background-color: var(--key-color);
  box-shadow: 0 0 12px color-mix(in srgb, var(--key-color) 65%, transparent);
  transition-duration: 0s;
}
.drive-controls button > * {
  pointer-events: none;
}
.drive-controls .brake {
  --key-color: #ff9699;
}
.drive-controls .accelerate {
  --key-color: var(--acid);
}
.drive-controls .nitrous {
  position: relative;
  --key-color: var(--ice);
}
.drive-controls .tank {
  position: absolute;
  bottom: 1px;
  left: 14%;
  width: 72%;
  height: 2px;
  border-radius: 2px;
  background: currentColor;
  transform-origin: left;
}
.drive-controls .recover {
  --key-color: #ff7585;
  border-color: currentColor;
}
.drive-controls .cue:not(.held) {
  outline: 2px solid var(--key-color);
  outline-offset: 2px;
}
.drive-controls .accelerate.cue {
  --key-color: #ffca32;
}
.touch-left,
.touch-right,
.touch-extra {
  position: absolute;
  display: flex;
  gap: 10px;
}
.touch-controls button {
  flex-direction: column;
  gap: 2px;
  min-width: 48px;
  min-height: 48px;
  font: 750 clamp(12px, 1.6vw, 15px) / 1.05 var(--ui);
  border-radius: 14px;
}
.touch-controls:lang(en) button span {
  font-family: var(--condensed);
  font-weight: 700;
}
.touch-controls button svg {
  width: clamp(20px, min(5.6vw, 6.1vh), 29px);
  height: clamp(20px, min(5.6vw, 6.1vh), 29px);
}
.touch-left,
.touch-right {
  bottom: max(22px, env(safe-area-inset-bottom));
  align-items: flex-end;
}
.touch-left {
  left: var(--gutter);
}
.touch-right {
  right: max(var(--gutter), env(safe-area-inset-right));
  display: grid;
  grid-template-columns: repeat(2, 1fr);
}
.touch-left button,
.touch-right button {
  width: var(--pedal-width);
  height: var(--pedal-height);
}
.touch-left button svg {
  width: 60%;
  height: 60%;
}
.touch-right button svg {
  max-height: calc(100% - 1.1em - 8px);
}
.touch-right button:nth-child(-n + 2) {
  grid-row: 2;
}
.touch-right :is(.brake, .accelerate, .nitrous) {
  border-color: var(--key-color);
}
.touch-extra {
  left: var(--gutter);
  bottom: calc(max(22px, env(safe-area-inset-bottom)) + var(--pedal-height) + 10px);
}
.touch-extra button {
  font-size: 12px;
}
.touch-extra button svg {
  width: 22px;
  height: 22px;
}

.desktop-controls .drive-pad,
.desktop-controls .drive-pad > div,
.drive-tools {
  display: flex;
  gap: var(--key-gap);
}
.desktop-controls .drive-pad {
  position: absolute;
  bottom: var(--key-baseline);
  left: 50%;
  transform: translateX(-50%);
}
.desktop-controls button {
  gap: 0.45em;
  white-space: nowrap;
  height: var(--key-size);
  padding: 0 0.76em;
  font-size: max(12px, 14 * var(--u));
  font-weight: 700;
  border-radius: 5px;
  background-color: #080f22cb;
  border-color: #afc6f256;
}
.desktop-controls kbd {
  font-size: max(11px, 12 * var(--u));
  line-height: 1.6;
  min-width: 1.85em;
  padding: 0 0.36em;
}
.desktop-controls .held kbd {
  color: inherit;
  background: #0001;
  border-color: #0004;
}
.desktop-controls :is(.keys-left, .keys-right) {
  margin-right: calc(0.6 * var(--key-gap));
}
.desktop-controls .fold-keys {
  width: var(--key-size);
  color: #ced7ea;
  padding: 0;
}
.drive-tools {
  position: absolute;
  right: var(--pad);
  top: calc(var(--edge) + var(--key-size) + var(--key-gap));
  flex-direction: column;
}
.drive-tools button {
  flex-direction: column;
  gap: 1px;
  width: var(--key-size);
  padding: 0;
}
.drive-tools span {
  display: none;
}
.desktop-controls .drive-tools kbd {
  border: 0;
  padding: 0;
  color: inherit;
  background: transparent;
  font-size: max(10px, calc(12 * var(--u)));
  line-height: 1;
}
@media (hover: hover) {
  .desktop-controls button:hover:not(:disabled, :active, .held) {
    border-color: var(--key-color);
    background-color: #1a2846;
  }
}
</style>
