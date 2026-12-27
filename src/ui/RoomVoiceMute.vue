<script setup lang="ts">
import { computed } from 'vue'
import { Mic, MicOff } from '@lucide/vue'
import SpeakingMic from './SpeakingMic.vue'
import { useSession } from '../session'
import { two } from '../game/math'
import { t } from '../i18n'

const props = defineProps<{ playerId: string; place?: 'roster' | 'rank' | 'standing'; preview?: boolean }>()
const net = useSession().online
const voice = net.voice
const member = computed(() => net.state.room?.members.find(m => m.playerId === props.playerId))
const muted = computed(() => voice.state.muted.has(props.playerId))
const speaking = computed(() => !muted.value && voice.state.speaking.has(props.playerId))
const label = computed(() => {
  if (!member.value) return ''
  const action = muted.value ? t('取消静音 ', 'Unmute ') : t('静音 ', 'Mute ')
  return action + two(member.value.seat) + ' ' + member.value.name
})
</script>

<template>
  <button v-if="preview" class="voice-mute rank-mute connected" inert aria-hidden="true">
    <Mic />
  </button>
  <button
    v-else-if="voice.state.available && member && playerId !== net.state.playerId"
    class="voice-mute"
    :data-voice="place ? place + '-mute' : 'mute'"
    :class="{ 'rank-mute': place === 'rank', connected: member.voice, speaking }"
    :data-player-id="playerId"
    :aria-label="label"
    :aria-description="speaking ? t('正在说话', 'Speaking') : undefined"
    :title="label"
    :aria-pressed="muted"
    @click="voice.toggleMute(playerId)"
  >
    <MicOff v-if="muted" aria-hidden="true" />
    <SpeakingMic v-else-if="speaking" />
    <Mic v-else aria-hidden="true" />
  </button>
</template>

<style scoped>
.voice-mute {
  flex: none;
  display: grid;
  place-items: center;
  width: max(44px, var(--net-target, 0px), 46 * var(--u));
  height: max(44px, var(--net-target, 0px), 46 * var(--u));
  background: none;
  color: #a1afc8;
  transition-property: scale, opacity;
}
.voice-mute.connected {
  color: white;
}
.voice-mute.speaking {
  color: var(--acid);
}
.voice-mute[aria-pressed='true'] {
  color: #ff988c;
}
.rank-mute {
  height: 100%;
  width: max(38px, var(--voice-row));
  padding: 0 4px 0 0;
}
.voice-mute svg {
  width: max(20px, 22 * var(--u));
  height: auto;
  stroke-width: 2.3;
  pointer-events: none;
}
.rank-mute svg {
  width: clamp(17px, calc(var(--voice-row) * 0.54), 24px);
}
@media (hover: hover) {
  .voice-mute:hover svg {
    stroke-width: 2.8;
  }
}
.rank-mute:focus-visible {
  outline-offset: -3px;
}
</style>
