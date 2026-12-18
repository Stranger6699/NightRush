<script setup lang="ts">
import { Camera, EyeOff, Minus, Plus, RotateCcw, Eye } from '@lucide/vue'
import TopBar from './TopBar.vue'
import OrbitSurface from './OrbitSurface.vue'
import { useSession } from '../session'
const g = useSession()
</script>
<template>
  <main data-page class="page screen photo-screen" :class="{ clean: !g.state.photoUi }">
    <OrbitSurface @tap="g.state.photoUi = true" />
    <TopBar v-if="g.state.photoUi" title="拍照模式" en="Photo Mode">
      <button class="icon-button" aria-label="隐藏界面" title="隐藏界面 (U)" @click="g.state.photoUi = false">
        <EyeOff />
      </button>
    </TopBar>
    <button v-else class="photo-reveal icon-button" aria-label="显示界面" @click="g.state.photoUi = true">
      <Eye />
    </button>
    <div v-if="g.state.photoUi" class="photo-actions">
      <div class="hints">
        <span>拖动旋转</span>
        <span>{{ g.state.device === 'touch' ? '双指缩放' : '滚轮缩放' }}</span>
        <span>
          <kbd>U</kbd>
          隐藏界面
        </span>
      </div>
      <button class="icon-button" aria-label="缩小" @click="g.orbit(0, 0, 0.09)"><Minus /></button>
      <button class="icon-button" aria-label="放大" @click="g.orbit(0, 0, -0.09)"><Plus /></button>
      <button class="icon-button" aria-label="重置视角" title="重置视角 (R)" @click="g.resetOrbit()">
        <RotateCcw />
      </button>
      <button class="action primary" data-default :disabled="g.state.photoPending" @click="g.snapshot()">
        <Camera />
        保存照片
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
