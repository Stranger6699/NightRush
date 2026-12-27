<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { LoaderCircle, Mic, MicOff, Volume2, VolumeX } from '@lucide/vue'
import SpeakingMic from './SpeakingMic.vue'
import { t } from '../i18n'
import { useSession } from '../session'

const props = defineProps<{ speaker?: boolean; surface?: 'room' | 'panel' }>()
const emit = defineEmits<{ open: [] }>()
const button = ref<HTMLButtonElement>()
const game = useSession()
const net = game.online
const voice = net.voice
const v = voice.state
const id = computed(() => {
  if (props.surface === 'room') return props.speaker ? 'speaker' : 'quick'
  if (props.surface === 'panel') return props.speaker ? 'panel-speaker' : 'mic'
  return props.speaker ? 'race-speaker' : 'race'
})
const speaking = computed(() => !props.speaker && v.mic && v.speaking.has(net.state.playerId))
const action = computed(() => {
  if (props.speaker)
    return v.speaker
      ? t('关闭扬声器（队友语音）', 'Mute team audio')
      : t('开启扬声器（队友语音）', 'Unmute team audio')
  if (v.pending) return t('取消麦克风申请', 'Cancel microphone request')
  return v.mic ? t('关闭麦克风', 'Turn off microphone') : t('开启麦克风', 'Turn on microphone')
})

// Closing the panel must not cancel a request started on the room header.
let requestedHere = false
async function toggle() {
  if (props.speaker) return voice.toggleSpeaker()
  if (props.surface === 'room' && !v.pending && !v.mic && voice.micIssue) return emit('open')
  requestedHere = !v.mic && !v.pending
  await voice.toggleMic()
  if (!v.error || !button.value?.isConnected) return
  if (props.surface === 'room') emit('open')
  else if (!props.surface) game.toast(v.error, 4200)
}
onBeforeUnmount(() => {
  if (props.surface === 'panel' && requestedHere && v.pending) void voice.toggleMic()
})
</script>

<template>
  <button
    ref="button"
    class="icon-button voice-toggle"
    :data-voice="id"
    :class="{
      'race-voice': id === 'race',
      'race-speaker': id === 'race-speaker',
      enabled: !speaker && v.mic,
      muted: speaker && !v.speaker,
      speaking,
    }"
    :aria-label="action"
    :aria-pressed="speaker ? v.speaker : v.mic"
    :title="action"
    @click="toggle"
  >
    <template v-if="speaker">
      <Volume2 v-if="v.speaker" />
      <VolumeX v-else />
    </template>
    <LoaderCircle v-else-if="v.pending" class="net-busy" />
    <SpeakingMic v-else-if="speaking" />
    <Mic v-else-if="v.mic" />
    <MicOff v-else />
    <span
      v-if="surface === 'panel' && !speaker && v.mic && !game.profile.settings.minimalMotion"
      class="mic-level"
      aria-hidden="true"
      :style="{ transform: 'scaleX(' + v.level + ')' }"
    ></span>
  </button>
</template>

<style scoped>
.voice-toggle {
  color: #c8d7f0;
  transition-property: scale, opacity, border-color;
}
.race-voice,
.race-speaker {
  margin-right: calc(var(--key-gap) - 20 * var(--u));
}
.voice-toggle.enabled {
  color: var(--acid);
  background: #1e2c20ee;
  border-color: var(--acid);
}
.voice-toggle.speaking {
  background: var(--acid);
  color: var(--dark);
}
.voice-toggle.muted {
  color: #ff988c;
  border-color: #ff988caa;
}
.mic-level {
  position: absolute;
  inset: auto 4px 3px;
  height: 3px;
  background: currentColor;
  transform-origin: left;
}
@media (max-width: 760px), (max-height: 380px) and (max-width: 880px) {
  :global(.hud .hud-tr:has(.race-voice) .timing > span) {
    display: none;
  }
}
@media (min-aspect-ratio: 27/25) and (min-width: 881px) and (max-width: 1140px) {
  :global(.hud:not(.cockpit):has(.race-voice) .race-line) {
    margin-inline: max(13%, calc(510px - 50vw));
  }
}
@media (min-aspect-ratio: 27/25) and (max-width: 880px) {
  :global(.hud:not(.cockpit) .hud-tr:has(.race-voice) .timing) {
    position: absolute;
    top: calc(100% + 3px);
    right: 0;
  }
}
@media (orientation: landscape) and (max-width: 470px) {
  :global(.hud:has(.race-voice) .race-line) {
    width: clamp(30%, calc(50vw - 128px), 60%);
  }
}
@media (orientation: landscape) and (min-height: 260px) and (max-height: 315px) {
  :global(.hud.touch.cockpit .hud-tr:has(.race-voice) .timing) {
    top: max(3px, env(safe-area-inset-top));
    left: min(50%, calc(100vw - var(--pad) - 188px));
    right: auto;
    transform: translateX(-50%);
  }
}
@media (orientation: landscape) and (min-height: 260px) and (max-height: 300px) {
  :global(.hud.touch:not(.cockpit):has(.race-voice) .instrument) {
    scale: 0.6;
  }
}
@media (orientation: landscape) and (max-height: 259px) {
  :global(.hud.touch .hud-tr:has(.race-voice) .timing[data-control]) {
    position: fixed;
    top: calc(21vh + 12px);
    right: calc(var(--tool-right) + 98px);
    left: auto;
    transform: none;
  }
  .race-speaker,
  .race-voice {
    margin-right: 0;
  }
  :global(.hud.touch .hud-tr button.race-voice) {
    top: 2px;
    right: calc(var(--tool-right) + 48px);
  }
  :global(.hud.touch .hud-tr button.race-speaker) {
    top: 2px;
    right: var(--tool-right);
  }
}
@media (orientation: landscape) and (max-height: 214px) {
  :global(.hud .hud-tr:has(.race-voice) .timing) {
    display: none;
  }
  /* Keep both voice controls above reset and pause in a split window. */
  :global(.hud.touch:has(.race-voice) .touch-extra button:last-child),
  :global(.hud.touch .hud-tr:has(.race-voice) [data-control='pause']) {
    top: 48px;
  }
}
@media (orientation: landscape) and (max-height: 188px) {
  :global(.hud.touch:has(.race-voice) .touch-extra button:last-child) {
    right: calc(var(--tool-right) + 96px);
  }
  :global(.hud.touch .hud-tr:has(.race-voice) [data-control='pause']) {
    right: calc(var(--tool-right) + 48px);
  }
}
</style>
