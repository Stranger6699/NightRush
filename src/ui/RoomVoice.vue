<script setup lang="ts">
import { computed, watch } from 'vue'
import { Headphones, Volume2, X } from '@lucide/vue'
import { focusPrimary } from '../game/controls'
import { two } from '../game/math'
import { t } from '../i18n'
import type { Room } from '../net/protocol'
import { useSession } from '../session'
import RaceVoice from './RaceVoice.vue'
import RoomVoiceStatus from './RoomVoiceStatus.vue'
import RoomVoiceMute from './RoomVoiceMute.vue'
import { vTouchRange } from './touchRange'

const props = defineProps<{ room: Room }>()
defineEmits<{ close: [] }>()
const game = useSession()
const net = game.online
const voice = net.voice
const v = voice.state
const audio = game.profile.settings
const count = computed(
  () => props.room.members.filter(m => m.online && (m.playerId === net.state.playerId ? v.mic : m.voice)).length
)
const micBlocked = computed(() => !v.mic && !v.pending && !!voice.micIssue)
const message = computed(() => {
  if (v.error) return v.error
  if (v.paused && !v.pending) return t('语音已暂停', 'Voice paused')
  if (audio.muted) return ''
  if (voice.micIssue) return voice.micIssue
  if (!audio.volume) return t('主音量为零', 'Master volume is zero')
  return ''
})

watch(
  [micBlocked, () => audio.muted],
  () => {
    if (document.activeElement === document.body) focusPrimary()
  },
  { flush: 'post' }
)
</script>

<template>
  <div class="page voice-overlay" data-page @click.self="$emit('close')">
    <section
      class="voice-panel"
      :class="{ available: v.available }"
      role="dialog"
      aria-modal="true"
      aria-labelledby="room-voice-title"
      data-stack
    >
      <header>
        <h2 id="room-voice-title">
          <Headphones />
          {{ t('房间语音', 'Voice chat') }}
          <span v-if="v.available" class="numeric" :title="t('已开启麦克风的车手', 'Drivers with open mics')">
            {{ count }} / {{ room.members.length }}
          </span>
        </h2>
        <button
          class="icon-button"
          data-voice="close"
          data-cancel
          :data-default="!v.available || undefined"
          aria-keyshortcuts="Escape"
          :aria-label="t('关闭语音面板', 'Close voice panel')"
          :title="t('关闭面板 (Esc)', 'Close panel (Esc)')"
          @click="$emit('close')"
        >
          <X />
        </button>
      </header>
      <div class="voice-body">
        <p v-if="!v.available" class="warning" role="status">
          {{ t('当前房间不支持语音', 'Voice chat unavailable in this room') }}
        </p>
        <template v-else>
          <div class="controls">
            <RaceVoice surface="panel" :disabled="micBlocked" />
            <RaceVoice surface="panel" speaker />
            <label class="volume">
              {{ t('队友音量', 'Voice volume') }}
              <!-- Confirm on a range falls back to the default control. Never open the mic implicitly. -->
              <input
                type="range"
                data-voice="volume"
                data-focus-row
                data-default
                v-touch-range
                min="0"
                max="100"
                step="5"
                :value="v.volume"
                :aria-label="t('队友音量', 'Voice volume')"
                :aria-valuetext="v.volume + '%'"
                :style="{ '--level': v.volume + '%' }"
                @input="voice.setVolume(($event.target as HTMLInputElement).valueAsNumber)"
              />
              <b class="numeric">{{ v.volume }}%</b>
            </label>
          </div>
          <p v-if="message" class="warning" role="status">{{ message }}</p>
          <button v-if="audio.muted" class="text-button" data-voice="unmute" @click="game.mute()">
            <Volume2 />
            {{ t('取消游戏静音', 'Unmute game') }}
          </button>
          <div class="members">
            <div
              class="driver"
              v-for="m in room.members"
              :key="m.playerId"
              :class="{ speaking: v.speaking.has(m.playerId) }"
            >
              <strong class="numeric">{{ two(m.seat) }}</strong>
              <b :title="m.name">{{ m.name }}</b>
              <RoomVoiceStatus :member="m" />
              <small v-if="m.playerId === net.state.playerId">{{ t('你', 'You') }}</small>
              <RoomVoiceMute v-else :player-id="m.playerId" />
            </div>
          </div>
        </template>
      </div>
    </section>
  </div>
</template>

<style scoped>
.voice-overlay {
  z-index: 12;
  background: #040919d9;
  display: flex;
  padding: max(12px, env(safe-area-inset-top)) max(var(--gutter), env(safe-area-inset-right))
    max(12px, env(safe-area-inset-bottom)) var(--gutter);
}
.voice-panel {
  --pad: clamp(14px, min(2.3vw, 3vh), 38px);
  --gap: clamp(8px, 1.55vh, 21px);
  display: flex;
  flex-direction: column;
  margin: auto;
  max-height: 100%;
  width: min(100%, max(480px, 530 * var(--u)));
  font-size: max(15px, calc(17 * var(--u)));
  background: linear-gradient(130deg, #1b2d4a, #0e172a 78%);
  border-top: 3px solid var(--ice);
  box-shadow: 0 12px 80px #0009;
}
.voice-panel.available {
  width: min(100%, max(660px, 760 * var(--u)));
}
header,
h2,
.driver,
.volume {
  display: flex;
  align-items: center;
  gap: 0.65em;
}
header {
  padding: calc(var(--pad) / 2) var(--pad);
  border-bottom: 1px solid var(--line);
}
h2 {
  margin-right: auto;
  font-size: max(19px, calc(25 * var(--u)));
  line-height: 1.2;
}
h2 svg,
.voice-body .text-button {
  color: var(--ice);
}
.voice-panel :is(.icon-button, .text-button) {
  min-width: 44px;
  min-height: 44px;
}
.voice-panel :is(button, input) {
  scroll-margin: 6px;
}
.voice-body {
  display: flex;
  flex-direction: column;
  gap: var(--gap);
  padding: var(--pad);
  overflow: auto;
  overscroll-behavior: contain;
}
.voice-body p {
  line-height: 1.55;
  text-wrap: pretty;
}
.voice-body .warning {
  color: #ffbb99;
}
.controls {
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr);
  gap: var(--gap);
  align-items: center;
}
.controls .voice-toggle {
  position: relative;
  width: max(46px, 55 * var(--u));
  height: max(46px, 55 * var(--u));
}
.volume {
  margin-left: var(--gap);
  font-weight: 700;
  white-space: nowrap;
}
.volume b {
  text-align: right;
  width: 4ch;
}
.volume:focus-within b {
  color: var(--acid);
}
.volume input {
  flex: 1;
  min-width: 0;
  height: 46px;
  margin: 0;
  cursor: pointer;
  appearance: none;
  touch-action: pan-y;
  background: linear-gradient(to right, var(--acid) 0 var(--level), #465675 var(--level) 100%) center/100% 6px
    no-repeat;
}
.volume input::-webkit-slider-thumb {
  appearance: none;
  width: 19px;
  height: 27px;
  background: white;
  transform: skewX(-9deg);
}
h2 span {
  font-size: 0.78em;
}
h2 span,
.driver small {
  color: var(--ice);
}
.driver {
  min-height: 56px;
  padding: 0.38em 0.45em;
  border-top: 1px solid var(--line);
}
.driver.speaking {
  color: var(--acid);
}
.driver b {
  min-width: 0;
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.driver small {
  min-width: 44px;
  text-align: center;
  font-weight: 700;
}
@media (max-width: 405px) {
  .controls {
    grid-template-columns: auto auto 1fr;
  }
  .volume {
    grid-column: 1 / -1;
    margin-left: 0;
  }
}
@media (max-width: 605px) {
  .driver {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    row-gap: 0;
  }
  .driver > strong {
    grid-row: 1 / 3;
  }
  .driver > :last-child {
    grid-area: 1 / 3 / 3;
  }
  .driver > :nth-child(3) {
    grid-area: 2 / 2;
  }
}
@media (max-height: 440px) {
  .voice-panel {
    --gap: 6px;
    --pad: 10px;
  }
  header {
    padding-block: 4px;
  }
  .driver {
    min-height: 48px;
    padding-block: 2px;
  }
}
@media (max-height: 380px) {
  .voice-overlay {
    padding-block: max(4px, env(safe-area-inset-top)) max(4px, env(safe-area-inset-bottom));
  }
  .voice-panel {
    --pad: 8px;
  }
  header {
    padding-block: 2px;
  }
  .driver {
    min-height: 45px;
    padding-block: 0;
  }
}
</style>
