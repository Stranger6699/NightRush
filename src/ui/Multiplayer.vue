<script setup lang="ts">
import { computed, ref, watch, nextTick, onUnmounted } from 'vue'
import { Copy, Flag, Users, CarFront, LogOut, Check } from '@lucide/vue'
import { t, label } from '../i18n'
import { two, timeText } from '../game/math'
import { seatPaint } from '../game/vehicle'
import { courses, cars, paints } from '../game/catalog'
import { useSession } from '../session'
import { focusPrimary } from '../game/controls'
import { carIds, courseIds, defaultSetup, type Member, type Setup } from '../net/protocol'
import { describe } from '../net/client'
import TopBar from './TopBar.vue'
import ServerSettings from './ServerSettings.vue'
import RoomSetup from './RoomSetup.vue'

const game = useSession()
const net = game.online
const s = net.state
const room = computed(() => s.room)
const host = computed(() => net.host)
const me = computed(() => net.me)
const setup = computed(() => s.draft ?? room.value?.setup ?? defaultSetup)
const course = computed(() => courseIds.indexOf(setup.value.courseId))
const cover = computed(() =>
  setup.value.mode === 'dream'
    ? './covers/dream-' + course.value + '-0.webp'
    : './covers/track-' + course.value + '.webp'
)
const ready = computed(
  () => room.value && room.value.members.length >= 2 && room.value.members.every(m => m.ready && m.online)
)
const pick = ref<Setup>(defaultSetup)
const copied = ref('')
const inspecting = ref('')
const selected = computed(() => room.value?.members.find(m => m.playerId === inspecting.value))
const groups = computed(() => {
  const rows = new Map<string, Member[]>()
  for (const m of room.value?.members ?? []) {
    if (!m.preference) continue
    const key = describe(m.preference)
    if (!rows.has(key)) rows.set(key, [])
    rows.get(key)!.push(m)
  }
  return rows
})
const memberText = (m: Member) => two(m.seat) + ' ' + m.name
const colour = (seat: number) => paints[seatPaint[seat - 1]].hex
const seconds = ref(0)
const timer = window.setInterval(() => {
  if (room.value?.returnAt) seconds.value = Math.max(0, Math.ceil((room.value.returnAt - net.now) / 1000))
}, 250)
onUnmounted(() => clearInterval(timer))
watch(
  () => room.value?.code,
  () => {
    pick.value = me.value?.preference ?? setup.value
    copied.value = ''
    inspecting.value = ''
  },
  { immediate: true }
)
watch(
  () => [room.value?.phase, s.reconnecting],
  ([phase, reconnecting], [prev, was]) => {
    if (phase !== prev || reconnecting !== was) void nextTick(focusPrimary)
  }
)
async function copy() {
  const r = room.value!
  const lines = [s.target.url, t('房间号 ', 'Room code ') + r.code]
  if (s.target.pin) lines.push('SHA-256 ' + s.target.pin)
  const text = lines.join('\n')
  try {
    await navigator.clipboard.writeText(text)
    game.toast(t('邀请已复制', 'Invite copied'))
  } catch {
    copied.value = text
  }
}
function leave() {
  if (s.reconnecting) net.disconnect()
  else net.act({ type: 'leave' })
}
</script>

<template>
  <main class="page screen shade net" data-page>
    <TopBar title="多人联机" en="Multiplayer">
      <span class="numeric net-count" v-if="room">
        <Users />
        {{ room.members.length }} / 5
      </span>
      <span class="numeric net-count" v-else>2 – 5</span>
    </TopBar>
    <div class="net-content">
      <p class="net-warn" v-if="s.error" role="alert">{{ s.error }}</p>
      <ServerSettings v-if="!room" />
      <template v-else-if="s.reconnecting">
        <section class="net-panel">
          <h2>{{ t('连接中断，正在恢复席位…', 'Connection lost. Reconnecting…') }}</h2>
          <p>{{ t('比赛计时不会暂停。', 'The race clock keeps running.') }}</p>
          <button class="action" data-default @click="net.disconnect()">
            {{ t('取消重连', 'Cancel reconnect') }}
          </button>
        </section>
      </template>
      <template v-else-if="room.phase === 'waiting' && me">
        <section
          class="net-banner"
          :style="{
            backgroundImage: 'linear-gradient(90deg,#060916fa,#0b0c1dcc 47%,#0c0f1955),url(' + cover + ')',
          }"
        >
          <div>
            <p class="eyebrow">
              {{ t('好友房', 'Private room') }}
              <strong class="numeric">{{ room.code }}</strong>
            </p>
            <h2>{{ describe(setup) }}</h2>
            <p v-if="!host && setup.mode === 'dream'">{{ label(courses[course].dreamHint) }}</p>
          </div>
          <button class="action" @click="copy">
            <Copy />
            {{ t('复制邀请', 'Copy invite') }}
          </button>
        </section>
        <code v-if="copied" tabindex="0">{{ copied }}</code>
        <div class="net-columns">
          <section class="net-panel">
            <h2>
              <Users />
              {{ t('参赛车手', 'Drivers') }}
            </h2>
            <button
              v-for="m in room.members"
              :key="m.playerId"
              class="net-member"
              :disabled="!host || m.playerId === s.playerId"
              @click="inspecting = inspecting === m.playerId ? '' : m.playerId"
            >
              <strong :style="{ color: colour(m.seat) }">{{ two(m.seat) }}</strong>
              <span>
                {{ m.name }}
                <small v-if="m.playerId === room.hostId">{{ t('房主', 'Host') }}</small>
                <small v-if="m.playerId === s.playerId">{{ t('你', 'You') }}</small>
              </span>
              <b>{{ m.car }}</b>
              <small>{{ m.online ? m.ping + ' ms' : '—' }}</small>
              <b :class="{ acid: m.ready && m.online }">
                {{ !m.online ? t('掉线', 'Offline') : m.ready ? t('已准备', 'Ready') : t('选车中', 'Choosing') }}
              </b>
            </button>
            <p v-if="host && selected">
              {{ memberText(selected) }} ·
              {{ selected.preference ? describe(selected.preference) : t('未预选', 'No suggestion') }}
            </p>
            <p v-if="s.hosting" :class="{ 'net-warn': !s.discoverable }">
              {{
                s.discoverable
                  ? t(
                      '好友在「局域网联机」输入上方房间号即可加入。你退出后房间会关闭。',
                      'Friends can join from LAN with the code above. Leaving closes the room.'
                    )
                  : t(
                      '当前网络无法自动搜索。请复制邀请，让好友选择「手动连接服务器」。',
                      'Room discovery is unavailable. Copy the invite and ask friends to connect manually.'
                    )
              }}
            </p>
            <p v-else-if="room.members.length === 1">
              {{
                t(
                  '让好友连接同一台服务器，输入上方房间号。',
                  'Ask a friend to connect to the same server and enter the code above.'
                )
              }}
            </p>
            <h3 class="eyebrow">
              <CarFront />
              {{ t('我的座驾', 'My car') }}
            </h3>
            <div class="segment">
              <button
                v-for="(car, i) in carIds"
                :key="car"
                :disabled="s.pending"
                :aria-pressed="me.car === car"
                :class="{ selected: me.car === car }"
                @click="net.act({ type: 'selectCar', car })"
              >
                {{ label(cars[i].name) }} {{ car }}
              </button>
            </div>
          </section>
          <section v-if="host" class="net-panel">
            <h2>
              <Flag />
              {{ t('本场设置', 'Race settings') }}
            </h2>
            <RoomSetup :setup="setup" :disabled="s.pending && !s.draft" @change="net.setSetup($event)" />
            <h3 class="eyebrow">{{ t('队友预选 · 仅供参考', 'Driver suggestions · optional') }}</h3>
            <p v-if="!groups.size">{{ t('暂无预选', 'No suggestions yet') }}</p>
            <p v-for="[key, list] in groups" :key="key">
              <b>{{ key }} × {{ list.length }}</b>
              <br />
              {{ list.map(memberText).join(' · ') }}
            </p>
          </section>
          <section v-else class="net-panel">
            <h2>
              <Flag />
              {{ t('我的预选', 'My suggestion') }}
            </h2>
            <RoomSetup :setup="pick" :disabled="false" @change="pick = $event" />
            <div class="net-actions">
              <button class="action" :disabled="s.pending" @click="net.act({ type: 'setPreference', setup: pick })">
                {{ t('发给房主', 'Send to host') }}
              </button>
              <button
                class="text-button"
                :disabled="s.pending || !me.preference"
                @click="net.act({ type: 'setPreference', setup: null })"
              >
                {{ t('撤回', 'Withdraw') }}
              </button>
            </div>
            <p v-if="me.preference" class="net-ok">
              {{ t('房主可见', 'Visible to host') }} · {{ describe(me.preference) }}
            </p>
            <p v-else>{{ t('可直接准备，无需预选。', 'Suggestions are optional.') }}</p>
          </section>
        </div>
      </template>
      <section class="net-panel" v-else>
        <h2>
          {{
            room.phase === 'results'
              ? t('最终成绩', 'Final results')
              : game.onlineFinished
                ? t('实时成绩', 'Live results')
                : t('比赛仍在继续', 'Race still in progress')
          }}
        </h2>
        <p>{{ describe(room.setup) }} · {{ room.code }}</p>
        <div v-for="row in room.standings" :key="row.playerId" class="net-standing">
          <strong :style="{ color: colour(row.seat) }">{{ row.dnf ? 'DNF' : 'P' + row.rank }}</strong>
          <span>{{ two(row.seat) }} {{ row.name }} · {{ row.car }}</span>
          <b>{{ row.dnf ? t('未完赛', 'Retired') : row.total ? timeText(row.total) : t('比赛中', 'Racing') }}</b>
          <small>
            {{ row.lapTimes.map(n => timeText(n)).join(' / ') }}
            {{ setup.mode === 'dream' ? t('救援 ', 'Rescues ') + row.rescues : '' }}
          </small>
        </div>
        <p v-if="room.phase === 'results'">{{ t('自动返回房间', 'Returning to room') }} · {{ seconds || 30 }} s</p>
      </section>
    </div>
    <footer v-if="room && !s.reconnecting" class="net-actions">
      <button class="text-button net-leave" :disabled="s.pending" @click="leave">
        <LogOut />
        {{ s.hosting ? t('关闭房间', 'Close room') : t('离开房间', 'Leave room') }}
      </button>
      <template v-if="room.phase === 'waiting' && me">
        <button
          class="action"
          :class="{ primary: !me.ready }"
          :disabled="s.pending"
          data-default
          @click="net.act({ type: 'ready', setupVersion: room.setupVersion, ready: !me.ready })"
        >
          <Check />
          {{ me.ready ? t('取消准备', 'Unready') : t('准备', 'Ready') }}
        </button>
        <button
          class="action primary"
          v-if="host"
          :disabled="s.pending || !ready"
          @click="net.act({ type: 'start', setupVersion: room.setupVersion })"
        >
          {{ ready ? t('开始比赛', 'Start race') : t('等待准备', 'Waiting') }}
        </button>
      </template>
      <button
        class="action primary"
        v-else-if="room.phase === 'results' && host"
        data-default
        :disabled="s.pending"
        @click="net.act({ type: 'return', raceId: room.raceId! })"
      >
        {{ t('返回房间', 'Return to room') }}
      </button>
      <button
        class="action primary"
        v-else-if="!game.onlineFinished && room.phase !== 'results'"
        data-default
        @click="game.resume()"
      >
        {{ t('继续比赛', 'Resume') }}
      </button>
    </footer>
  </main>
</template>
<style src="./multiplayer.css"></style>
