<script setup lang="ts">
import { Shuffle } from '@lucide/vue'
import { courses, trackCover } from '../game/catalog'
import { label, t } from '../i18n'
</script>

<template>
  <div
    class="rift-pool"
    role="img"
    :aria-label="t('随机赛道', 'Random tracks') + ' · ' + courses.map(c => label(c.name)).join(' · ')"
  >
    <div class="panorama" aria-hidden="true">
      <img v-for="(c, index) in courses" :key="c.id" :src="trackCover(index)" alt="" draggable="false" />
    </div>
    <span>
      <Shuffle />
      {{ t('五条赛道随机抽取', 'Random draw from five tracks') }}
    </span>
  </div>
</template>

<style scoped>
.rift-pool {
  display: flex;
  position: relative;
  isolation: isolate;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: #150f26;
}
.panorama {
  position: absolute;
  inset: 0 -5%;
  z-index: -1;
  display: flex;
  background: var(--rift);
  gap: 2px;
  transform: skew(-16deg);
}
.panorama img {
  flex: 1;
  width: 0;
  object-fit: cover;
}
.rift-pool span {
  display: inline-flex;
  align-items: center;
  gap: 0.53em;
  padding: 0.48em 1.55em;
  background: #0b091eed;
  clip-path: polygon(0.72em 0, 100% 0, calc(100% - 0.72em) 100%, 0 100%);
  font-size: clamp(13px, 2vh, 22px);
  font-weight: 750;
  letter-spacing: 0.04em;
}
.rift-pool svg {
  width: 1.2em;
  height: 1.2em;
  color: var(--rift);
}
</style>
