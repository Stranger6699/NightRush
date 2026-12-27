<script setup lang="ts">
import { computed } from 'vue'
import { MicOff, SlidersHorizontal, TriangleAlert } from '@lucide/vue'
import RaceVoice from './RaceVoice.vue'
import { useSession } from '../session'
import { t } from '../i18n'

const emit = defineEmits<{ open: [] }>()
const v = useSession().online.voice.state
const settings = computed(() =>
  v.available ? t('语音设置', 'Voice settings') : t('此房间不支持语音', 'Voice chat unavailable')
)
</script>

<template>
  <div class="voice-entry">
    <template v-if="v.available">
      <RaceVoice surface="room" @open="emit('open')" />
      <RaceVoice surface="room" speaker />
    </template>
    <button
      class="icon-button voice-settings"
      data-voice="open"
      aria-haspopup="dialog"
      :aria-label="settings"
      :aria-description="v.error || undefined"
      :title="v.error || settings"
      @click="emit('open')"
    >
      <TriangleAlert v-if="v.error" class="net-warn" />
      <SlidersHorizontal v-else-if="v.available" />
      <MicOff v-else />
    </button>
  </div>
</template>

<style scoped>
.voice-entry {
  display: inline-flex;
  flex: none;
  gap: 2px;
}
.voice-entry button {
  width: max(var(--net-target), 56 * var(--u));
  height: max(var(--net-target), 56 * var(--u));
  border-radius: 0;
  backdrop-filter: none;
  background: #1c2941eb;
  border: 1px solid #a4bfd557;
  transition-property: scale, opacity, border-color;
}
@media (hover: hover) {
  .voice-entry button:hover {
    border-color: currentColor;
  }
}
</style>
