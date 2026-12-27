<script setup lang="ts">
import { computed } from 'vue'
import { LoaderCircle, Mic, MicOff, WifiOff } from '@lucide/vue'
import SpeakingMic from './SpeakingMic.vue'
import { useSession } from '../session'
import type { Member } from '../net/protocol'
import { t } from '../i18n'

const props = defineProps<{ member: Member; compact?: boolean }>()
const net = useSession().online
const v = net.voice.state
const self = computed(() => props.member.playerId === net.state.playerId)
const enabled = computed(() => (self.value ? v.mic : props.member.voice))
const muted = computed(() => v.muted.has(props.member.playerId))
const speaking = computed(() => v.speaking.has(props.member.playerId))
const status = computed(() => {
  const m = props.member
  if (!m.online) return { icon: WifiOff, text: t('掉线', 'Offline') }
  if (self.value && v.pending) return { icon: LoaderCircle, text: t('申请中', 'Connecting') }
  if (muted.value) return { icon: MicOff, text: t('已静音', 'Muted') }
  if (speaking.value) return { icon: SpeakingMic, text: t('正在说话', 'Speaking') }
  if (enabled.value) return { icon: Mic, text: t('麦克风已开启', 'Mic on') }
  return { icon: MicOff, text: t('麦克风已关闭', 'Mic off') }
})
</script>

<template>
  <span
    v-if="!compact || (member.online && enabled && !muted)"
    class="voice-status"
    :class="{ muted, speaking }"
    :title="status.text"
    :role="compact ? 'img' : undefined"
    :aria-label="compact ? status.text : undefined"
  >
    <component v-if="self" :is="status.icon" aria-hidden="true" />
    <template v-if="!compact">{{ status.text }}</template>
  </span>
</template>

<style scoped>
.voice-status {
  display: inline-flex;
  align-items: center;
  gap: 0.45em;
  color: var(--soft);
  font-size: max(13px, 0.87em);
}
.voice-status svg {
  width: 1.18em;
  height: 1.18em;
}
.voice-status.speaking {
  color: var(--acid);
}
.voice-status.muted {
  color: #ffac95;
}
</style>
