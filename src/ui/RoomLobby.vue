<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import {
  ArrowLeft,
  Check,
  Copy,
  Flag,
  LoaderCircle,
  LogOut,
  Send,
  Signal,
  TriangleAlert,
  Undo2,
  X,
} from '@lucide/vue'
import { label, t } from '../i18n'
import { cars } from '../game/catalog'
import { focusPrimary } from '../game/controls'
import { two } from '../game/math'
import { describe, sameSetup } from '../net/client'
import { carIds, type CarId, type Member, type Room, type Setup } from '../net/protocol'
import { useSession } from '../session'
import TopBar from './TopBar.vue'
import RoomCarPicker from './RoomCarPicker.vue'
import RoomSetup from './RoomSetup.vue'
import RoomOverview from './RoomOverview.vue'
import RoomVoiceButton from './RoomVoiceButton.vue'
import OnlineStandings from './OnlineStandings.vue'
import MenuScroll from './MenuScroll.vue'

const props = defineProps<{ room: Room; me: Member }>()
defineEmits<{ leave: []; voice: [] }>()
const expanded = defineModel<boolean>('expanded', { required: true })
const game = useSession()
const net = game.online
const s = net.state
const host = computed(() => net.host)
const readyCount = computed(() => props.room.members.filter(m => m.online && m.ready).length)
const ready = computed(() => readyCount.value >= 2 && readyCount.value === props.room.members.length)
const readyText = computed(() => {
  const members = props.room.members
  if (members.length === 1) return t('等待好友加入', 'Waiting for drivers')
  if (members.some(m => !m.online)) return t('等待车手重连', 'Waiting for reconnection')
  if (ready.value) return host.value ? t('全员已准备', 'Everyone is ready') : t('等待房主发车', 'Waiting for host')
  return t('已准备 ', 'Ready ') + readyCount.value + ' / ' + members.length
})
const suggestions = computed(() => {
  const rows: { setup: Setup; names: string[] }[] = []
  for (const m of props.room.members) {
    const pick = m.preference
    if (!pick) continue
    let row = rows.find(r => sameSetup(r.setup, pick))
    if (!row) rows.push((row = { setup: pick, names: [] }))
    row.names.push(two(m.seat) + ' ' + m.name)
  }
  return rows.sort((a, b) => b.names.length - a.names.length)
})

type Panel = 'car' | 'rules' | 'last'
const panel = ref<Panel>()
const car = ref<CarId>(props.me.car)
const draft = ref<Setup>(props.room.setup)
const copied = ref('')
const invite = ref<HTMLButtonElement>()
const content = ref<HTMLElement>()
const committing = ref<'car' | 'rules' | 'send' | 'withdraw'>()
const header = computed(() => {
  if (panel.value === 'car') return ['选择座驾', 'Select car']
  if (panel.value === 'rules') return host.value ? ['本场设置', 'Race settings'] : ['我的预选', 'My suggestion']
  if (panel.value === 'last') return ['上场成绩', 'Last race']
  return ['好友房', 'Private room']
})
const changed = computed(() => {
  if (panel.value === 'car') return car.value !== props.me.car
  const current = host.value ? props.room.setup : props.me.preference
  return !current || !sameSetup(current, draft.value)
})
const confirmText = computed(() => {
  if (committing.value) return t('正在同步…', 'Syncing…')
  if (!changed.value) return t('返回房间', 'Back to room')
  if (panel.value === 'car') return t('使用此车', 'Use car')
  return host.value ? t('应用设置', 'Apply settings') : t('发给房主', 'Send to host')
})
const hint = computed(() => {
  if (panel.value === 'car')
    return props.me.ready && changed.value
      ? t('换车后，只有你需要重新准备。', 'Switching resets only your ready status.')
      : t('联机沿用车库改装，可与好友同色。', 'Your garage setup carries over. Colors can match.')
  if (host.value)
    return changed.value
      ? t('应用后全员需要重新准备。', 'Everyone must ready up after changes.')
      : draft.value.mode === 'rift'
        ? t('开赛时自动抽取起点和穿越路线。', 'The starting track and route are drawn at race start.')
        : t('选择赛道、模式和圈数后应用。', 'Choose the track, mode and laps, then apply.')
  if (props.me.preference) return t('已发送 · ', 'Sent · ') + describe(props.me.preference)
  return t('仅房主可见，不影响准备。', 'Only the host sees this. Ready status stays unchanged.')
})
function open(panelName: Panel) {
  if (s.pending) return
  game.state.toast = ''
  copied.value = ''
  car.value = props.me.car
  draft.value = props.me.preference ?? props.room.setup
  panel.value = panelName
  game.sound('select')
  void nextTick(focusPrimary)
}
function back() {
  const last = panel.value
  panel.value = undefined
  void nextTick(() => {
    const button = content.value?.querySelector<HTMLButtonElement>('[data-open="' + last + '"]')
    if (button) button.focus()
    else focusPrimary()
  })
}
function chooseCar(value: CarId) {
  game.state.toast = ''
  car.value = value
  game.sound('change')
}
function chooseSetup(value: Setup) {
  draft.value = value
  game.sound('change')
}
function apply(withdraw = false) {
  if (s.pending || !s.connected || committing.value) return
  if (!withdraw && !changed.value) return back()
  if (panel.value === 'car') {
    committing.value = 'car'
    net.act({ type: 'selectCar', car: car.value })
  } else if (host.value) {
    committing.value = 'rules'
    net.setSetup(draft.value)
  } else {
    committing.value = withdraw ? 'withdraw' : 'send'
    net.act({ type: 'setPreference', setup: withdraw ? null : draft.value })
  }
}
// Keep a failed draft open. A click or an optimistic preview is not a
// server acknowledgement, and must never change the official room banner.
watch([() => s.pending, committing], ([pending, action]) => {
  if (pending || !action) return
  committing.value = undefined
  if (s.error || !s.connected || s.reconnecting || !net.me) return
  if (action === 'car')
    game.toast(t('已选用 ', 'Equipped ') + label(cars[carIds.indexOf(net.me.car)].name) + ' ' + net.me.car)
  if (action === 'send') game.toast(t('预选已发送给房主', 'Suggestion sent to host'))
  if (action === 'withdraw') game.toast(t('已撤回预选', 'Suggestion withdrawn'))
  game.sound('select')
  back()
})
watch(host, () => {
  // A promoted guest must not accidentally publish their old suggestion.
  if (panel.value === 'rules') back()
})
watch(
  () => props.room.availableCars,
  allowed => {
    if (panel.value !== 'car' || !allowed || allowed.includes(car.value)) return
    car.value = props.me.car
    game.toast(t('有旧版车手加入，已恢复当前座驾。', 'An older version joined. Showing your equipped car.'))
  }
)
watch([() => props.room.aurora, () => props.room.danger, () => props.room.rift], ([pass, danger, rift]) => {
  if (panel.value !== 'rules') return
  const lostRift = draft.value.mode === 'rift' && !rift
  if (!lostRift && (draft.value.courseId !== 'aurora' || (pass && (!draft.value.danger || danger)))) return
  draft.value = props.room.setup
  game.toast(
    lostRift
      ? t('有车手不支持破碎空间，已恢复本场设置。', 'A driver lacks Shattered Space. Room settings restored.')
      : t('有旧版车手加入，已恢复本场赛道。', 'An older version joined. Showing the current track.')
  )
  void nextTick(focusPrimary)
})
watch([panel, copied], () => content.value?.scrollTo(0, 0), { flush: 'post' })
watch(ready, canStart => {
  if (!host.value || panel.value || !game.state.keyboard) return
  const focus = document.activeElement
  if (focus?.matches(canStart ? '[data-ready]' : '[data-start]')) void nextTick(focusPrimary)
})
async function copy() {
  const r = props.room
  const lines = ['NightRush · ' + describe(r.setup), s.target.url, t('房间号 ', 'Room code ') + r.code]
  if (s.target.pin) lines.push('SHA-256 ' + s.target.pin)
  const text = lines.join('\n')
  try {
    await navigator.clipboard.writeText(text)
    copied.value = ''
    game.toast(t('邀请已复制', 'Invite copied'))
  } catch {
    if (r.code === s.room?.code && !panel.value) {
      copied.value = text
      void nextTick(() => content.value?.querySelector<HTMLElement>('code')?.focus())
    }
  }
}
function closeInvite() {
  copied.value = ''
  invite.value?.focus()
}
</script>

<template>
  <TopBar :title="header[0]" :en="header[1]" class="net-roomhead" :class="{ 'net-overview': !panel }">
    <span v-if="!panel" class="net-latency numeric">
      <Signal />
      {{ s.ping }} ms
    </span>
    <span class="net-code-tag">
      {{ t('房间号', 'Room code') }}
      <strong class="numeric">{{ room.code }}</strong>
    </span>
    <RoomVoiceButton @open="$emit('voice')" />
    <button
      ref="invite"
      v-if="!panel"
      class="action net-invite"
      :aria-label="t('复制邀请', 'Copy invite')"
      @click="copy"
    >
      <Copy />
      <span>{{ t('复制邀请', 'Copy invite') }}</span>
    </button>
  </TopBar>
  <p v-if="s.error" class="net-warn net-error room-error" role="alert">
    <TriangleAlert />
    {{ s.error }}
    <button class="icon-button" :aria-label="t('关闭提示', 'Dismiss')" @click="s.error = ''"><X /></button>
  </p>
  <MenuScroll v-if="panel === 'last' && s.lastResult" class="net-content" data-scroll="page">
    <OnlineStandings :room="s.lastResult" />
  </MenuScroll>
  <div v-else class="net-content" ref="content" :class="{ 'net-editor': panel }">
    <template v-if="!panel">
      <div class="net-share" v-if="copied">
        <p role="status">
          {{ t('无法自动复制，请选中下方邀请并复制。', 'Select the invitation below to copy it manually.') }}
        </p>
        <button class="icon-button" data-cancel :aria-label="t('关闭邀请', 'Close invite')" @click="closeInvite">
          <X />
        </button>
        <code tabindex="0">{{ copied }}</code>
      </div>
      <RoomOverview :room="room" :me="me" @open="open" />
    </template>
    <RoomCarPicker
      v-else-if="panel === 'car'"
      v-model:expanded="expanded"
      :car="car"
      :equipped="me.car"
      :available-cars="room.availableCars"
      :disabled="s.pending"
      @change="chooseCar"
    />
    <RoomSetup
      v-else-if="panel === 'rules'"
      :setup="draft"
      :aurora="room.aurora"
      :danger="room.danger"
      :rift="room.rift"
      :official="room.setup"
      :circuit-laps="s.circuitLaps"
      :disabled="s.pending"
      :suggestions="host ? suggestions : undefined"
      @change="chooseSetup"
    />
  </div>

  <footer v-if="!panel" class="net-actions room-actions">
    <button class="text-button net-leave" :disabled="s.pending" data-cancel @click="$emit('leave')">
      <LogOut />
      {{ s.hosting ? t('关闭房间', 'Close room') : t('离开房间', 'Leave room') }}
    </button>
    <span class="net-ready" role="status">{{ readyText }}</span>
    <button
      class="action"
      :class="{ primary: !me.ready }"
      :disabled="s.pending"
      :data-default="!host || !ready || undefined"
      data-ready
      @click="net.act({ type: 'ready', setupVersion: room.setupVersion, ready: !me.ready })"
    >
      <Check />
      {{ me.ready ? t('取消准备', 'Unready') : t('准备', 'Ready') }}
    </button>
    <button
      class="action"
      v-if="host"
      :class="{ primary: ready }"
      :disabled="s.pending || !ready"
      :data-default="ready || undefined"
      data-start
      @click="net.act({ type: 'start', setupVersion: room.setupVersion })"
    >
      <Flag v-if="ready" />
      {{ ready ? t('开始比赛', 'Start race') : t('等待准备', 'Waiting') }}
    </button>
  </footer>
  <footer v-else-if="panel === 'last'" class="net-actions room-actions">
    <button class="action primary" data-cancel data-default @click="back">
      <ArrowLeft />
      {{ t('返回房间', 'Back to room') }}
    </button>
  </footer>
  <footer v-else class="net-actions room-actions room-edit-actions">
    <button class="text-button net-leave" data-cancel :disabled="s.pending" @click="back">
      <ArrowLeft />
      {{ t('取消', 'Cancel') }}
    </button>
    <p role="status" :class="{ 'net-warn': changed && (panel === 'car' ? me.ready : host) }">
      {{ game.state.toast || hint }}
    </p>
    <button
      v-if="panel === 'rules' && !host && me.preference"
      class="action"
      :disabled="s.pending"
      @click="apply(true)"
    >
      <Undo2 />
      {{ t('撤回', 'Withdraw') }}
    </button>
    <button
      class="action primary"
      :disabled="s.pending"
      :data-default="panel === 'car' || undefined"
      @click="apply()"
    >
      <LoaderCircle v-if="committing" class="net-busy" />
      <Send v-else-if="panel === 'rules' && !host && changed" />
      <Check v-else />
      {{ confirmText }}
    </button>
  </footer>
</template>
