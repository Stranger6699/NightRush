<script setup lang="ts">
import { Camera, EyeOff, Minus, Plus, RotateCcw, Eye } from '@lucide/vue'
import TopBar from './TopBar.vue'
import OrbitSurface from './OrbitSurface.vue'
import { useSession } from '../session'
import { t } from '../i18n'
const g = useSession()
</script>
<template>
  <main data-page class="page screen photo-screen" :class="{ clean: !g.state.photoUi }">
    <OrbitSurface @tap="g.state.photoUi = true" />
    <TopBar v-if="g.state.photoUi" title="拍照模式" en="Photo Mode">
      <button
        class="icon-button"
        :aria-label="t('隐藏界面', 'Hide UI')"
        :title="t('隐藏界面', 'Hide UI') + ' (U)'"
        @click="g.state.photoUi = false"
      >
        <EyeOff />
      </button>
    </TopBar>
    <button
      v-else
      class="photo-reveal icon-button"
      :aria-label="t('显示界面', 'Show UI')"
      @click="g.state.photoUi = true"
    >
      <Eye />
    </button>
    <div v-if="g.state.photoUi" class="photo-actions">
      <div class="hints">
        <span>{{ t('拖动旋转', 'Drag to rotate') }}</span>
        <span>
          {{ g.state.device === 'touch' ? t('双指缩放', 'Pinch to zoom') : t('滚轮缩放', 'Scroll to zoom') }}
        </span>
        <span v-if="g.state.device === 'keys'">
          <kbd>U</kbd>
          {{ t('隐藏界面', 'Hide UI') }}
        </span>
      </div>
      <button class="icon-button" :aria-label="t('缩小', 'Zoom out')" @click="g.orbit(0, 0, 0.09)">
        <Minus />
      </button>
      <button class="icon-button" :aria-label="t('放大', 'Zoom in')" @click="g.orbit(0, 0, -0.09)"><Plus /></button>
      <button
        class="icon-button"
        :aria-label="t('重置视角', 'Reset view')"
        :title="t('重置视角', 'Reset view') + ' (R)'"
        @click="g.resetOrbit()"
      >
        <RotateCcw />
      </button>
      <button class="action primary" data-default :disabled="g.state.photoPending" @click="g.snapshot()">
        <Camera />
        {{ g.state.photoPending ? t('正在保存', 'Saving…') : t('保存照片', 'Save Photo') }}
      </button>
    </div>
  </main>
</template>
<style>
.photo-screen {
  justify-content: space-between;
}
.photo-screen:not(.clean) {
  background: linear-gradient(180deg, #0709189e, transparent 23%, transparent 72%, #060b17a6);
}
.photo-actions {
  isolation: isolate;
  display: flex;
  align-items: center;
  gap: calc(11 * var(--u));
}
.photo-actions .hints {
  margin-right: auto;
}
.photo-actions .action {
  margin-left: calc(21 * var(--u));
}
.photo-reveal {
  align-self: flex-end;
  isolation: isolate;
  opacity: 0.27;
}
@media (hover: hover) {
  .photo-reveal {
    opacity: 0;
  }
}
.photo-reveal:is(:hover, :focus-visible) {
  opacity: 1;
}
@media (max-width: 980px) {
  .photo-actions .hints {
    gap: 1em;
    font-size: 13px;
  }
}
@media (pointer: coarse), (max-height: 565px) {
  .photo-screen {
    --photo-size: clamp(46px, 13.5vh, 58px);
  }
  .photo-screen .icon-button {
    width: var(--photo-size);
    height: var(--photo-size);
  }
  .photo-actions {
    gap: clamp(6px, 1.25vw, 12px);
  }
  .photo-actions .action {
    height: var(--photo-size);
    min-width: clamp(132px, 17vw, 178px);
    margin-left: 0.5em;
    padding: 0 1em;
  }
  .photo-actions .hints {
    padding: 0.7em 0.95em;
    background: #07102299;
    color: #f3f7ff;
    border-radius: 3px;
  }
}
@media (max-width: 770px) {
  .photo-actions .hints span:has(kbd) {
    display: none;
  }
}
@media (max-width: 625px) {
  .photo-actions .hints {
    display: none;
  }
  .photo-actions {
    justify-content: flex-end;
  }
}
@media (max-aspect-ratio: 27/25) {
  .photo-actions {
    display: grid;
    grid-template-columns: repeat(3, auto) minmax(0, 1fr);
  }
  .photo-actions .hints {
    display: none;
  }
  .photo-actions .action {
    min-width: 0;
    margin: 0;
    padding: 0;
    gap: 0.4em;
  }
}
@media (max-aspect-ratio: 27/25) and (max-width: 365px) {
  .photo-actions .action svg {
    display: none;
  }
  .photo-screen {
    --photo-size: 46px;
  }
}
</style>
