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
        <span>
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
        {{ t('保存照片', 'Save Photo') }}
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
</style>
