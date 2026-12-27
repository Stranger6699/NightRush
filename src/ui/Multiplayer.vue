<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { LoaderCircle, Signal, TriangleAlert, Users, WifiOff } from '@lucide/vue'
import { t } from '../i18n'
import { useSession } from '../session'
import { focusPrimary } from '../game/controls'
import TopBar from './TopBar.vue'
import ServerSettings from './ServerSettings.vue'
import RoomLobby from './RoomLobby.vue'
import OnlineRaceMenu from './OnlineRaceMenu.vue'
import RoomExit from './RoomExit.vue'
import RoomVoice from './RoomVoice.vue'

const game = useSession()
const net = game.online
const s = net.state
const room = computed(() => s.room)
const me = computed(() => net.me)
const configuring = computed(
  () => !room.value && !s.challenge && (s.page === 'settings' || (s.page === 'join' && !net.selected))
)
const finished = computed(() => game.state.screen === 'onlineFinish')
const content = ref<HTMLElement>()
type Dialog = 'leave' | 'voice'
const dialog = ref<Dialog>()
const expanded = ref(false)
const modal = computed(() => !!dialog.value || expanded.value)
const view = computed(() =>
  s.reconnecting ? 'lost' : room.value?.phase === 'waiting' ? 'room' : room.value ? game.state.screen : 'entry'
)
let previous: HTMLElement | null = null
function showDialog(name: Dialog) {
  if (modal.value || (name === 'leave' && s.pending)) return
  previous = document.activeElement as HTMLElement | null
  dialog.value = name
  void nextTick(focusPrimary)
}
function closeDialog() {
  dialog.value = undefined
  void nextTick(() => {
    if (previous?.isConnected && previous.matches('button:enabled')) previous.focus({ preventScroll: true })
    else focusPrimary()
  })
}
watch(view, () => {
  dialog.value = undefined
  expanded.value = false
  void nextTick(focusPrimary)
})
// Browsers drop keyboard focus while a network request disables its button.
let pendingButton: HTMLButtonElement | undefined
watch(
  () => s.busy || s.pending,
  busy => {
    if (busy) {
      const active = document.activeElement
      pendingButton = game.state.keyboard && active instanceof HTMLButtonElement ? active : undefined
    } else {
      const button = pendingButton
      pendingButton = undefined
      if (button)
        void nextTick(() => {
          if (document.activeElement !== document.body) return
          if (button.matches('[data-ready]:not([data-default])')) focusPrimary()
          else if (button.isConnected && !button.disabled) button.focus({ preventScroll: true })
          else focusPrimary()
        })
    }
  }
)
watch([() => s.page, () => s.challenge, view], () => content.value?.scrollTo(0, 0), { flush: 'post' })
watch(
  () => s.error,
  message => {
    if (message) content.value?.querySelector('.net-error')?.scrollIntoView({ block: 'nearest' })
  },
  { flush: 'post' }
)
</script>

<template>
  <main
    class="page screen net"
    :class="{ shade: !finished, 'net-finish': finished }"
    :data-page="!modal || undefined"
    :data-stack="!!game.previewTarget.value || undefined"
    :inert="modal"
  >
    <template v-if="!room || s.reconnecting">
      <TopBar
        :title="configuring ? '服务器设置' : '多人联机'"
        :en="configuring ? 'Server settings' : 'Multiplayer'"
      >
        <span class="net-count">
          <Users />
          <span v-if="room" class="numeric">{{ room.members.length }} / 5</span>
          <span v-else>{{ t('2 – 5 位车手', '2 – 5 drivers') }}</span>
        </span>
      </TopBar>
      <div class="net-content" ref="content">
        <p
          v-if="s.error && (s.challenge || configuring || s.page === 'modes')"
          class="net-warn net-error"
          role="alert"
        >
          <TriangleAlert />
          {{ s.error }}
        </p>
        <ServerSettings v-if="!room" />
        <section v-else class="net-panel net-entry">
          <h2 role="status">
            <WifiOff />
            {{ t('连接中断，正在恢复席位…', 'Connection lost. Reconnecting…') }}
          </h2>
          <p>
            <Signal />
            {{ t('房间号 ', 'Room code ') + room.code }}
            <span v-if="room.phase === 'racing'">
              · {{ t('比赛计时不会暂停。', 'The race clock keeps running.') }}
            </span>
          </p>
          <button class="action" data-default @click="net.disconnect()">
            <LoaderCircle class="net-busy" />
            {{ t('取消重连', 'Cancel reconnect') }}
          </button>
        </section>
      </div>
    </template>
    <RoomLobby
      v-else-if="room.phase === 'waiting' && me"
      v-model:expanded="expanded"
      :room="room"
      :me="me"
      @leave="showDialog('leave')"
      @voice="showDialog('voice')"
    />
    <OnlineRaceMenu
      v-else
      :key="game.state.screen"
      :room="room"
      :finished="finished"
      @leave="showDialog('leave')"
      @voice="showDialog('voice')"
    />
  </main>
  <RoomExit v-if="room && dialog === 'leave'" :room="room" @stay="closeDialog" />
  <RoomVoice v-if="room && dialog === 'voice'" :room="room" @close="closeDialog" />
</template>
<style src="./multiplayer.css"></style>
