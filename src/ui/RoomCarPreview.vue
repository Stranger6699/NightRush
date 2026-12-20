<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, Rotate3d, RotateCcw } from '@lucide/vue'
import { cars } from '../game/catalog'
import { focusPrimary } from '../game/controls'
import { label, t } from '../i18n'
import { carIds, type CarId } from '../net/protocol'
import { useSession } from '../session'
import OrbitSurface from './OrbitSurface.vue'

const props = defineProps<{ car: CarId; seat: number; locked: boolean }>()
const emit = defineEmits<{ step: [direction: number] }>()
const expanded = defineModel<boolean>('expanded', { required: true })
const game = useSession()
const stage = ref<HTMLElement>()
const model = computed(() => cars[carIds.indexOf(props.car)])
const title = computed(() => label(model.value.name) + ' ' + props.car)
const toggle = computed(() => (expanded.value ? t('收起预览', 'Close preview') : t('放大预览', 'Expand preview')))
let entering = true
function frame() {
  if (!stage.value?.clientWidth || !stage.value.clientHeight) return
  game.previewRoomCar(props.car, props.seat, entering)
  entering = false
}
const observer = new ResizeObserver(frame)
onMounted(() => {
  game.previewTarget.value = stage.value!
  void nextTick(frame)
  observer.observe(stage.value!)
})
onBeforeUnmount(() => {
  observer.disconnect()
  game.endRoomPreview()
})
watch([() => props.car, () => props.seat], frame, { flush: 'post' })
function enlarge() {
  expanded.value = !expanded.value
  void nextTick(focusPrimary)
}
</script>

<template>
  <Teleport to=".game-shell" :disabled="!expanded">
    <section
      class="net-model"
      :class="{ 'model-full': expanded }"
      :data-page="expanded || undefined"
      :data-stack="expanded || undefined"
      :role="expanded ? 'dialog' : 'region'"
      :aria-modal="expanded || undefined"
      :aria-label="title"
    >
      <div class="model-stage" ref="stage"></div>
      <OrbitSurface />
      <strong v-if="expanded" aria-live="polite">{{ title }}</strong>
      <button
        class="icon-button model-expand"
        :title="toggle"
        :aria-label="toggle"
        :data-cancel="expanded || undefined"
        :data-default="expanded || undefined"
        @click="enlarge"
      >
        <Minimize2 v-if="expanded" />
        <Maximize2 v-else />
      </button>
      <div class="model-tools">
        <span>{{ t('拖动旋转', 'Drag to rotate') }}</span>
        <button
          class="icon-button"
          :aria-label="t('旋转车辆', 'Rotate car')"
          :title="t('旋转车辆 (C)', 'Rotate car (C)')"
          aria-keyshortcuts="C"
          @click="game.orbit(-Math.PI / 2, 0)"
        >
          <Rotate3d />
        </button>
        <button
          class="icon-button"
          :aria-label="t('重置视角', 'Reset view')"
          :title="t('重置视角 (R)', 'Reset view (R)')"
          aria-keyshortcuts="R"
          @click="game.resetOrbit('front')"
        >
          <RotateCcw />
        </button>
      </div>
      <template v-if="expanded">
        <button
          v-for="n in [-1, 1]"
          :key="n"
          class="model-step icon-button"
          :disabled="locked"
          :data-car-step="n"
          :aria-label="n === 1 ? t('下一辆', 'Next car') : t('上一辆', 'Previous car')"
          @click="emit('step', n)"
        >
          <ChevronLeft v-if="n < 0" />
          <ChevronRight v-else />
        </button>
      </template>
    </section>
  </Teleport>
</template>

<style scoped>
.net-model,
.model-stage {
  position: absolute;
  inset: 0;
  isolation: isolate;
}
.net-model {
  --inset: clamp(7px, 1vw, 22px);
  background: #080f20;
  container: model / size;
}
.net-model.model-full {
  --inset: max(16px, var(--edge));
  z-index: 10;
}
.model-stage {
  z-index: -1;
}
.net-model .icon-button {
  min-width: 44px;
  min-height: 44px;
  background: #091227c9;
  border-color: #caddff62;
}
.net-model .icon-button:hover {
  color: var(--acid);
  border-color: currentColor;
}
.model-expand {
  position: absolute;
  top: var(--inset);
  right: max(var(--inset), env(safe-area-inset-right));
}
.model-tools {
  position: absolute;
  bottom: max(var(--inset), env(safe-area-inset-bottom));
  right: max(var(--inset), env(safe-area-inset-right));
  display: flex;
  align-items: center;
  gap: 8px;
}
.model-tools span {
  padding: 0.44em 0.82em;
  background: #060d1cd9;
  font-size: max(13px, calc(15 * var(--u)));
  pointer-events: none;
}
.model-step {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
}
.model-step[data-car-step='-1'] {
  left: max(var(--inset), env(safe-area-inset-left));
}
.model-step[data-car-step='1'] {
  right: max(var(--inset), env(safe-area-inset-right));
}
.net-model strong {
  position: absolute;
  top: var(--inset);
  left: max(var(--inset), env(safe-area-inset-left));
  padding: 0.24em 0.65em;
  font-size: max(22px, calc(32 * var(--u)));
  font-weight: 900;
  background: #080f20dd;
  border-left: 4px solid var(--acid);
  transform: skewX(-7deg);
  pointer-events: none;
}
/* Allow the entire model to be seen at phone sizes. All tools remain
   available in the expanded view, including a non-gesture rotation. */
@container model (max-height: 255px) {
  .model-tools {
    left: var(--inset);
    right: auto;
    pointer-events: none;
  }
  .model-tools button {
    display: none;
  }
}
@container model (max-height: 166px) {
  .model-tools {
    display: none;
  }
}
@media (max-aspect-ratio: 1/1) {
  .model-full .model-step {
    top: 74%;
  }
}
</style>
