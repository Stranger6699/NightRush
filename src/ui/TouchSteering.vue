<script setup lang="ts">
import { computed, ref, type CSSProperties } from 'vue'
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import type { ControlId } from '../game/controlLayout'
import { t } from '../i18n'
import { useSession } from '../session'

const props = defineProps<{
  mode: 'stick' | 'swipe'
  editing?: ControlId
  controlStyle?: CSSProperties
}>()
const game = useSession()
const pad = ref<HTMLButtonElement>()
const swipe = computed(() => props.mode === 'swipe')
const axis = computed(() => (props.editing ? undefined : game.state.touchAxis))
let center = 0
let travel = 1
function steer(e: PointerEvent) {
  if (props.editing || e.pointerType !== 'touch') return
  if (e.type === 'pointerdown') {
    if (axis.value !== undefined) return
    // Measure the scaled hit area once. A second finger must not move the origin.
    const { left, width } = pad.value!.getBoundingClientRect()
    center = swipe.value ? e.clientX : left + width / 2
    travel = width * 0.34
  }
  game.touchSteer(e, (e.clientX - center) / travel)
}
</script>

<template>
  <div class="touch-left" @pointerdown.prevent="steer" @pointermove="steer">
    <div v-if="swipe && !editing" class="swipe-zone" aria-hidden="true"></div>
    <button
      ref="pad"
      class="steer-pad"
      :class="{ held: axis !== undefined }"
      :style="[controlStyle, { '--axis': axis ?? 0 }]"
      data-control="steer"
      :data-mode="mode"
      :data-axis="axis ?? 0"
      :tabindex="editing ? 0 : -1"
      :aria-pressed="editing ? editing === 'steer' : undefined"
      :aria-label="swipe ? t('滑动转向', 'Swipe') : t('虚拟摇杆', 'Virtual stick')"
      :aria-description="
        swipe
          ? t('从左半屏空白处或滑动区左右拖动，松手回正', 'Drag on the left half or the swipe pad. Lift to center.')
          : t('左右拨动摇杆，松手回正', 'Move the stick left or right. Release to center.')
      "
    >
      <ChevronLeft />
      <span v-if="swipe && axis === undefined">{{ t('滑动', 'Swipe') }}</span>
      <template v-else>
        <i class="steer-track"></i>
        <i class="steer-thumb"></i>
      </template>
      <ChevronRight />
    </button>
  </div>
</template>

<style>
/* Behind all HUD buttons, including any pedals moved to the left by the driver. */
.swipe-zone {
  position: fixed;
  inset: 0 50% 0 0;
  z-index: -1;
  pointer-events: auto;
  touch-action: none;
}
.hud.touch .touch-left .steer-pad {
  position: relative;
  width: min(42vw, max(144px, 2 * var(--pedal-width) + 10px));
  border-radius: 999px;
  flex-direction: row;
  justify-content: space-between;
  padding-inline: 6px;
}
.touch-left .steer-pad svg {
  width: 16%;
  stroke-width: 3;
}
.touch-left .steer-pad.held {
  background-color: #080f22e8;
  color: var(--acid);
  border-color: currentColor;
  box-shadow: inset 0 0 12px #d4ff2024;
}
.steer-track {
  position: absolute;
  width: 50%;
  height: 3px;
  left: 25%;
  border-radius: 2px;
  background: #ccd9ff50;
}
.steer-thumb {
  position: absolute;
  left: calc(50% + 34% * var(--axis));
  transform: translateX(-50%);
  width: min(26%, 48px);
  aspect-ratio: 1;
  border-radius: 50%;
  background: currentColor;
  box-shadow:
    inset 0 -3px #02071540,
    0 2px 6px #020715a6;
}
.steer-thumb::before {
  content: '';
  position: absolute;
  left: calc(50% - 1px);
  top: 28%;
  width: 2px;
  height: 40%;
  border-radius: 1px;
  background: #273044;
  box-shadow:
    -5px 0 #273044,
    5px 0 #273044;
}
@media (orientation: landscape) and (max-width: 399px), (orientation: landscape) and (max-height: 259px) {
  .hud.touch .touch-left .steer-pad {
    width: calc(88px + var(--key-space, 4px));
  }
}
</style>
