<script setup lang="ts">
import { computed, ref, watch, nextTick } from 'vue'
import {
  Trash2,
  Plus,
  ArrowRight,
  Wifi,
  Globe,
  Network,
  Settings,
  Check,
  X,
  Server,
  ShieldCheck,
  Delete,
  CarFront,
  Flag,
  TriangleAlert,
  LoaderCircle,
  ChevronDown,
} from '@lucide/vue'
import { t, playerName, label, isEnglish } from '../i18n'
import { useSession } from '../session'
import { normalizeAddress, readInvitation, localServer, type ServerEntry } from '../net/address'
import { carIds, PROTOCOL, RULES, type CarId } from '../net/protocol'
import { focusPrimary } from '../game/controls'
import { cars, trackCover } from '../game/catalog'
import { nativeAvailable } from '../net/native'

const game = useSession()
const net = game.online
const s = net.state
const address = ref('')
const alias = ref('')
const code = ref('')
const invitationPin = ref('')
const invitedServer = ref('')
const invitedRoom = ref('')
const removing = ref('')
const showPrivacy = ref(false)
const privacyPanel = ref<HTMLElement>()
const creating = ref(false)
const touch = matchMedia('(pointer: coarse)').matches
const keypad = computed(() => touch || game.state.device !== 'keys')
const myCar = computed(() => cars[game.profile.car])
const direct = computed(() => s.page === 'lan')
const url = computed(() => normalizeAddress(address.value, location))
const current = computed(() => net.selected)
const entries = computed(() => s.entries.filter(e => s.lan === undefined || localServer(e.url) === s.lan))
const selected = (entry: ServerEntry) =>
  s.entries.find(e => localServer(e.url) === localServer(entry.url))?.url === entry.url
const busy = computed(() => s.busy || s.pending)
const validCode = computed(() => /^\d{6}$/.test(code.value))
const compatible = computed(() => url.value && (s.lan === undefined || localServer(url.value) === s.lan))
const modeName = (lan: boolean) => (lan ? t('局域网联机', 'LAN') : t('非局域网联机', 'Online'))
const choices = computed(() => [
  {
    lan: true,
    icon: Network,
    cover: trackCover(0),
    hint: nativeAvailable()
      ? t('同一网络下，凭房间号加入。', 'Join by room code on the same network.')
      : t('使用同一网络内的服务器地址。', 'Use a server on your local network.'),
  },
  {
    lan: false,
    icon: Globe,
    cover: trackCover(1),
    hint: t('异地好友连接同一台自建服务器。', 'Use the same self-hosted server from anywhere.'),
  },
])
const addressError = computed(() => {
  if (!address.value) return ''
  if (!url.value)
    return t('地址格式有误，请填写主机和端口或完整 WSS 地址。', 'Enter a host and port or full WSS address.')
  if (compatible.value) return ''
  return s.lan
    ? t('请输入局域网地址', 'Enter a local address')
    : t('请填写公网服务器地址', 'Enter an online server address')
})
const differentServer = computed(
  () =>
    invitedServer.value &&
    invitedServer.value === url.value &&
    current.value &&
    current.value.url !== url.value &&
    s.lan !== undefined
)
const pinMismatch = computed(
  () => invitationPin.value && invitedServer.value === s.target.url && invitationPin.value !== s.challenge
)
const privacy = computed(() =>
  t(
    '仅连接你信任的服务器。开服者可见 IP 和比赛数据。同房车手可见昵称、座位、车型、涂装、准备状态、延迟和成绩。预选仅你和房主可见。联机成绩不计入单机档案。',
    'Trust the server operator with your IP and race data. Drivers see your name, seat, car, livery, readiness, latency and results. Only you and the host see your suggestion. Online results stay out of your solo profile.'
  )
)
function enter(create = false, car: CarId = carIds[game.profile.car]) {
  if ((!create && !validCode.value) || busy.value) return
  creating.value = create
  const player = { name: playerName(game.profile.name), car }
  const action = create
    ? { type: 'create' as const, ...player }
    : { type: 'join' as const, code: code.value, ...player }
  if (direct.value) {
    void net.enterLan(action, invitedRoom.value === code.value ? invitationPin.value : '')
    return
  }
  if (!current.value) return
  if (s.connected && s.target.url === current.value.url) net.act(action)
  else net.connect(current.value, false, action)
}
function choose(entry: ServerEntry) {
  removing.value = ''
  net.select(entry)
  address.value = ''
  alias.value = ''
}
function revealFields(event: FocusEvent) {
  if (touch && event.target instanceof HTMLInputElement)
    (event.currentTarget as HTMLElement).scrollIntoView({ block: 'start' })
}
function save() {
  if (!compatible.value || busy.value) return
  choose({ url: url.value, alias: alias.value, pin: '' })
}
function confirmRemoval(event: Event, url = '') {
  const row = (event.currentTarget as HTMLElement).closest('.net-saved')
  removing.value = url
  void nextTick(() => row?.querySelector<HTMLButtonElement>(url ? '[data-cancel]' : '.net-delete')?.focus())
}
function forget(entry: ServerEntry) {
  net.forget(entry.url)
  removing.value = ''
  void nextTick(focusPrimary)
}
function manual() {
  s.error = ''
  if (direct.value && code.value === invitedRoom.value && invitedServer.value && localServer(invitedServer.value)) {
    address.value = invitedServer.value
  }
  s.page = 'settings'
}
function paste(event: ClipboardEvent) {
  const { address: server, room, pin } = readInvitation(event.clipboardData?.getData('text') ?? '')
  if (direct.value && room) {
    event.preventDefault()
    code.value = invitedRoom.value = room
    invitedServer.value = normalizeAddress(server, location)
    invitationPin.value = pin
    return
  }
  if (!server) {
    // A copied room number can include its label and a leading zero.
    if (room && s.page === 'join') {
      event.preventDefault()
      code.value = room
    }
    return
  }
  event.preventDefault()
  const target = normalizeAddress(server, location)
  if (s.page === 'join' && target !== current.value?.url) {
    s.page = 'settings'
  }
  if (s.page === 'settings') address.value = server
  invitedServer.value = target
  invitationPin.value = pin
  if (room && s.lan !== undefined) code.value = room
}
watch(address, () => {
  s.error = ''
})
watch(
  showPrivacy,
  open => {
    if (open) privacyPanel.value?.scrollIntoView({ block: 'nearest' })
  },
  { flush: 'post' }
)
watch(code, () => {
  if (direct.value || s.page === 'join') s.error = ''
  s.joinOption = undefined
  if (code.value !== invitedRoom.value) invitedRoom.value = ''
})
watch(
  () => s.page,
  page => {
    removing.value = ''
    showPrivacy.value = false
    if (page === 'modes') {
      address.value = alias.value = ''
      code.value = invitedRoom.value = invitedServer.value = invitationPin.value = ''
    }
  }
)
watch(
  () => [s.page, s.challenge],
  () => nextTick(focusPrimary)
)
</script>
<template>
  <section class="net-panel net-entry net-verify" v-if="s.challenge">
    <h2>
      <ShieldCheck />
      {{ t('核对服务器指纹', 'Verify fingerprint') }}
    </h2>
    <p class="numeric">{{ s.target.url }}</p>
    <p>
      {{
        t(
          '请与开服者通过可信渠道核对 SHA-256 指纹，一致才继续。',
          'Check this SHA-256 fingerprint with the host over a trusted channel. Continue only if it matches.'
        )
      }}
    </p>
    <code>{{ s.challenge }}</code>
    <p class="net-warn" role="alert" v-if="pinMismatch">
      {{
        t('与邀请中的指纹不符，请联系开服者。', 'Fingerprint differs from the invitation. Contact the operator.')
      }}
    </p>
    <div class="net-actions">
      <button class="action" data-default @click="net.disconnect()">{{ t('取消', 'Cancel') }}</button>
      <button class="action primary" :disabled="!!pinMismatch" @click="net.trust()">
        {{ t('指纹一致，继续', 'Verified, continue') }}
      </button>
    </div>
  </section>
  <section class="net-picker" v-else-if="s.page === 'modes'">
    <div class="net-picker-title">
      <h2>{{ t('与好友竞速', 'Race with friends') }}</h2>
      <span>
        <Flag />
        {{ label('街头竞速') }} · {{ label('梦境赛车') }} · {{ label('破碎空间') }}
      </span>
    </div>
    <div class="net-modes" data-stack>
      <button
        v-for="choice in choices"
        :key="String(choice.lan)"
        class="net-mode"
        :data-default="choice.lan ? true : undefined"
        :aria-label="modeName(choice.lan)"
        :aria-description="choice.hint"
        @click="net.chooseMode(choice.lan)"
      >
        <img :src="choice.cover" alt="" draggable="false" />
        <span class="net-mode-icon">
          <component :is="choice.icon" />
          <span v-if="!isEnglish">{{ choice.lan ? 'LAN' : 'ONLINE' }}</span>
        </span>
        <span class="net-mode-label">
          {{ modeName(choice.lan) }}
          <ArrowRight />
        </span>
        <span class="net-mode-hint">{{ choice.hint }}</span>
      </button>
    </div>
    <p class="net-picker-note">
      <span>
        <CarFront />
        {{ playerName(game.profile.name) }} · {{ label(myCar.name) }} {{ myCar.code }}
      </span>
      {{ t('联机成绩不计入单机档案。', 'Online results stay out of your solo profile.') }}
    </p>
  </section>
  <div v-else-if="s.page === 'settings' || (!direct && !current)" class="net-columns net-servers">
    <form class="net-panel" @submit.prevent="save" novalidate @focusin="revealFields">
      <label>
        {{ t('服务器地址', 'Server address') }}
        <input
          type="text"
          inputmode="url"
          enterkeyhint="done"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          :placeholder="s.lan ? '192.168.1.23:8787' : 'wss://race.example.org/ws'"
          v-model="address"
          :disabled="busy"
          :aria-invalid="!!addressError"
          aria-describedby="net-address-hint"
          data-default
          @paste="paste"
          @keydown.esc="game.back()"
        />
      </label>
      <p
        id="net-address-hint"
        class="net-endpoint"
        :class="{ 'net-warn': addressError || differentServer }"
        aria-live="polite"
      >
        <template v-if="addressError">{{ addressError }}</template>
        <span v-else-if="s.server && !s.busy && !s.error && s.target.url === url" class="net-ok" role="status">
          <Wifi />
          {{ s.server }} · {{ s.ping }} ms · {{ t('兼容', 'Compatible') }} v{{ PROTOCOL }} / {{ RULES }}
        </span>
        <template v-else-if="differentServer">
          {{
            t('邀请使用新地址，请核对后再切换。', 'This invite uses a different server. Check before switching.')
          }}
        </template>
        <span v-else-if="address" class="numeric">{{ url }}</span>
        <template v-else-if="s.lan">
          {{ t('输入开服窗口显示的局域网地址，或粘贴邀请。', 'Use the server’s LAN address or paste an invite.') }}
        </template>
        <template v-else>
          {{ t('输入服务器地址，或直接粘贴好友的邀请。', 'Enter the server address or paste an invite.') }}
        </template>
      </p>
      <label>
        {{ t('本机别名（可选）', 'Local alias (optional)') }}
        <input
          type="text"
          v-model="alias"
          :disabled="busy"
          spellcheck="false"
          maxlength="40"
          autocomplete="off"
          enterkeyhint="done"
          @keydown.esc="game.back()"
        />
      </label>
      <div class="net-actions">
        <button
          type="button"
          class="action"
          :disabled="busy || !compatible"
          @click="net.connect({ url, alias, pin: '' }, true)"
        >
          <LoaderCircle v-if="s.busy" class="net-busy" />
          {{ s.busy ? t('测试中…', 'Testing…') : t('测试连接', 'Test connection') }}
        </button>
        <button type="submit" class="action primary" :disabled="busy || !compatible">
          {{ t('保存并使用', 'Save & select') }}
        </button>
      </div>
    </form>
    <section class="net-panel net-library">
      <h2>
        <Server />
        {{ t('已保存的服务器', 'Saved servers') }}
      </h2>
      <p v-if="!entries.length" class="net-empty">
        {{ t('暂无地址', 'No saved addresses') }}
        <small>{{ t('保存后可在这里切换服务器。', 'Save an address to switch servers here.') }}</small>
      </p>
      <div class="net-saved" v-for="row in entries" :key="row.url">
        <template v-if="removing === row.url">
          <p class="net-warn">
            {{ t('移除此服务器？', 'Remove this server?') }}
            <small>{{ row.alias || row.url }}</small>
          </p>
          <button
            class="icon-button net-delete"
            :aria-label="t('确认删除', 'Confirm deletion')"
            :disabled="busy"
            @click="forget(row)"
          >
            <Check />
          </button>
          <button class="icon-button" data-cancel :aria-label="t('取消', 'Cancel')" @click="confirmRemoval($event)">
            <X />
          </button>
        </template>
        <template v-else>
          <button class="net-select" :disabled="busy" :aria-pressed="selected(row)" @click="choose(row)">
            <Check v-if="selected(row)" />
            {{ row.alias || row.url }}
            <small>{{ modeName(localServer(row.url)) }}{{ row.alias ? ' · ' + row.url : '' }}</small>
          </button>
          <button
            class="icon-button net-delete"
            :aria-label="t('删除', 'Delete') + ' ' + row.url"
            :disabled="busy"
            @click="confirmRemoval($event, row.url)"
          >
            <Trash2 />
          </button>
        </template>
      </div>
      <p class="net-privacy">{{ privacy }}</p>
    </section>
  </div>
  <section class="net-entry net-join" v-else>
    <form class="net-panel net-code-panel" @submit.prevent="enter()" novalidate>
      <div class="net-code-label">
        <label for="room-code">{{ t('房间号', 'Room code') }}</label>
        <small id="net-code-hint" :class="{ 'net-warn': /\D/.test(code) }">
          {{ t('输入 6 位数字或粘贴邀请', '6 digits or paste invite') }}
        </small>
      </div>
      <div class="net-code-field">
        <input
          id="room-code"
          type="text"
          class="net-code"
          :inputmode="keypad ? 'none' : 'numeric'"
          enterkeyhint="go"
          autocomplete="off"
          spellcheck="false"
          pattern="[0-9]{6}"
          maxlength="6"
          placeholder="------"
          aria-describedby="net-code-hint"
          :aria-invalid="/\D/.test(code)"
          data-default
          v-model="code"
          :disabled="busy"
          @paste="paste"
          @keydown.esc="game.back()"
        />
        <button
          v-if="keypad"
          type="button"
          class="icon-button"
          :aria-label="t('删除', 'Del')"
          :disabled="busy || !code"
          @click="code = code.slice(0, -1)"
        >
          <Delete />
        </button>
      </div>
      <div v-if="keypad" class="net-keypad">
        <button
          type="button"
          v-for="n in 10"
          :key="n"
          :disabled="busy"
          @click="code = (code + (n % 10)).slice(0, 6)"
        >
          {{ n % 10 }}
        </button>
      </div>
      <button type="submit" class="action" :class="{ primary: validCode }" :disabled="busy || !validCode">
        <LoaderCircle v-if="busy && !creating" class="net-busy" />
        {{
          s.searching
            ? t('搜索房间中…', 'Searching…')
            : busy && !creating
              ? t('正在连接…', 'Connecting…')
              : t('加入房间', 'Join room')
        }}
        <ArrowRight v-if="!busy" />
      </button>
    </form>
    <div
      class="net-panel net-host"
      :style="{ backgroundImage: 'var(--host-shade), url(' + trackCover(s.lan ? 0 : 1) + ')' }"
    >
      <div class="net-host-heading">
        <h2>
          <Network v-if="s.lan" />
          <Globe v-else />
          {{ modeName(!!s.lan) }}
        </h2>
        <button v-if="!direct" class="text-button" :disabled="busy" @click="manual">
          <Settings />
          {{ t('切换服务器', 'Change server') }}
        </button>
      </div>
      <p v-if="s.error" class="net-warn net-error" role="alert">
        <TriangleAlert />
        {{ s.error }}
      </p>
      <button
        v-if="s.joinOption?.code === code && s.error"
        class="action primary"
        :disabled="busy"
        @click="enter(false, s.joinOption.car)"
      >
        <CarFront />
        {{
          t('改用', 'Join with ') +
          label(cars[carIds.indexOf(s.joinOption.car)].name) +
          ' ' +
          s.joinOption.car +
          t(' 加入', '')
        }}
      </button>
      <p v-if="direct && !s.error">
        {{
          t(
            '与好友连接同一 Wi-Fi 或有线网络。建房后分享房间号。',
            'Use the same Wi-Fi or wired network. Create a room and share its code.'
          )
        }}
      </p>
      <div class="net-saved" v-else-if="!direct && current">
        <p>
          {{ current.alias || t('当前服务器', 'Server') }}
          <small>{{ current.url }}</small>
        </p>
      </div>
      <p v-if="s.connected" class="net-ok">
        <Wifi />
        {{ s.server }} · {{ s.ping }} ms
      </p>
      <p class="net-warn" v-if="!direct && current?.url.startsWith('ws:')">
        <TriangleAlert />
        {{ t('明文连接，仅限可信内网。', 'Unencrypted. Trusted LAN only.') }}
      </p>
      <button class="action" :class="{ primary: !code }" :disabled="busy" @click="enter(true)">
        <LoaderCircle v-if="busy && creating" class="net-busy" />
        <Plus v-else />
        {{ busy && creating ? t('正在创建…', 'Creating…') : t('创建房间', 'Create room') }}
      </button>
      <button v-if="direct" class="text-button net-manual" :disabled="busy" @click="manual">
        <Settings />
        {{ t('手动连接服务器', 'Connect manually') }}
      </button>
      <p class="net-privacy" v-if="direct">
        {{
          t('仅限可信网络。房主退出即关闭房间。', 'Use a trusted network. The room closes when the host leaves.')
        }}
      </p>
      <div v-else class="net-privacy" ref="privacyPanel">
        <button class="text-button" :aria-expanded="showPrivacy" @click="showPrivacy = !showPrivacy">
          <ShieldCheck />
          {{ t('仅连接可信服务器 · 隐私说明', 'Use trusted servers · Privacy') }}
          <ChevronDown />
        </button>
        <p v-if="showPrivacy">{{ privacy }}</p>
      </div>
    </div>
  </section>
</template>
