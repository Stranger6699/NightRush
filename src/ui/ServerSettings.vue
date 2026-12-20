<script setup lang="ts">
import { computed, ref, watch, nextTick } from 'vue'
import { Radio, Trash2, Plus, ArrowRight, Wifi, Globe, Network, Settings, Check } from '@lucide/vue'
import { t, playerName } from '../i18n'
import { useSession } from '../session'
import { normalizeAddress, readInvitation, localServer, type ServerEntry } from '../net/address'
import { carIds, PROTOCOL, RULES } from '../net/protocol'
import { focusPrimary } from '../game/controls'

const game = useSession()
const net = game.online
const s = net.state
const address = ref('')
const alias = ref('')
const code = ref('')
const invitationPin = ref('')
const invitedServer = ref('')
const invitedRoom = ref('')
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
const privacy = computed(() =>
  t(
    '仅连接你信任的服务器。开服者可见 IP 和比赛数据。同房车手可见昵称、座位、车型、准备状态、延迟和成绩。预选仅你和房主可见。联机成绩不计入单机档案。',
    'Trust the server operator with your IP and race data. Drivers see your name, seat, car, readiness, latency and results. Only you and the host see your suggestion. Online results stay out of your solo profile.'
  )
)
function enter(create = false) {
  if ((!create && !validCode.value) || busy.value) return
  const player = { name: playerName(game.profile.name), car: carIds[game.profile.car] }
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
  net.select(entry)
  address.value = ''
  alias.value = ''
}
function save() {
  if (!compatible.value || busy.value) return
  choose({ url: url.value, alias: alias.value, pin: '' })
}
function manual() {
  s.error = ''
  s.page = 'settings'
}
function paste(event: ClipboardEvent) {
  const { address: server, room, pin } = readInvitation(event.clipboardData?.getData('text') ?? '')
  if (direct.value && room) {
    event.preventDefault()
    code.value = invitedRoom.value = room
    invitationPin.value = pin
    return
  }
  if (!server) return
  event.preventDefault()
  const target = normalizeAddress(server, location)
  if (s.page === 'join' && target !== current.value?.url) {
    s.error = t(
      '邀请来自另一台服务器，请先在设置里确认并切换。',
      'This invite uses another server. Check the address in settings first.'
    )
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
watch(code, () => {
  if (direct.value) s.error = ''
  if (code.value !== invitedRoom.value) invitedRoom.value = ''
})
watch(
  () => s.page,
  page => {
    if (page === 'modes') {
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
  <section class="net-panel net-entry" v-if="s.challenge">
    <h2>{{ t('核对服务器指纹', 'Verify fingerprint') }}</h2>
    <p>{{ s.target.url }}</p>
    <p>
      {{
        t(
          '请与开服者通过可信渠道核对 SHA-256 指纹，一致才继续。',
          'Check this SHA-256 fingerprint with the host over a trusted channel. Continue only if it matches.'
        )
      }}
    </p>
    <code>{{ s.challenge }}</code>
    <p class="net-warn" v-if="invitedServer === s.target.url && invitationPin && invitationPin !== s.challenge">
      {{
        t('与邀请中的指纹不符，请联系开服者。', 'Fingerprint differs from the invitation. Contact the operator.')
      }}
    </p>
    <div class="net-actions">
      <button class="action" data-default @click="net.disconnect()">{{ t('取消', 'Cancel') }}</button>
      <button
        class="action primary"
        :disabled="!!invitationPin && invitedServer === s.target.url && invitationPin !== s.challenge"
        @click="net.trust()"
      >
        {{ t('指纹一致，继续', 'Verified, continue') }}
      </button>
    </div>
  </section>
  <section class="net-panel net-entry" v-else-if="s.page === 'modes'">
    <h2>{{ t('与好友竞速', 'Race with friends') }}</h2>
    <button class="net-mode" data-default @click="net.chooseMode(true)">
      <Network />
      {{ modeName(true) }}
      <ArrowRight />
    </button>
    <button class="net-mode" @click="net.chooseMode(false)">
      <Globe />
      {{ modeName(false) }}
      <ArrowRight />
    </button>
    <p>
      {{
        t(
          '同一网络下选择局域网联机。异地好友请使用同一台自建服务器。',
          'Choose LAN on the same local network. For online play, use the same self-hosted server.'
        )
      }}
    </p>
  </section>
  <div v-else-if="s.page === 'settings' || (!direct && !current)" class="net-columns">
    <section class="net-panel">
      <h2>
        <Radio />
        {{ t('服务器设置', 'Server settings') }}
      </h2>
      <p v-if="s.lan !== undefined && !entries.length">
        {{
          s.lan
            ? t('请添加开服窗口显示的局域网地址。', 'Enter the LAN address from the server window.')
            : t('尚未设置非局域网服务器，请先添加地址。', 'Add an online server address to continue.')
        }}
      </p>
      <label>
        {{ t('服务器地址', 'Server address') }}
        <input
          type="text"
          inputmode="url"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          :placeholder="s.lan ? '192.168.1.23:8787' : 'wss://race.example.org/ws'"
          v-model="address"
          :disabled="busy"
          data-default
          @paste="paste"
          @keyup.enter="save"
          @keydown.esc="game.back()"
        />
      </label>
      <p class="net-endpoint numeric" v-if="address">{{ url || t('地址格式有误', 'Invalid address') }}</p>
      <p class="net-warn" v-if="url && !compatible">
        {{
          s.lan
            ? t('请输入局域网地址', 'Enter a local address')
            : t('请填写公网服务器地址', 'Enter an online server address')
        }}
      </p>
      <label>
        {{ t('本机别名（可选）', 'Local alias (optional)') }}
        <input
          type="text"
          v-model="alias"
          :disabled="busy"
          maxlength="40"
          @keyup.enter="save"
          @keydown.esc="game.back()"
        />
      </label>
      <div class="net-actions">
        <button class="action" :disabled="busy || !compatible" @click="net.connect({ url, alias, pin: '' }, true)">
          {{ s.busy ? t('测试中…', 'Testing…') : t('测试连接', 'Test connection') }}
        </button>
        <button class="action primary" :disabled="busy || !compatible" @click="save">
          {{ t('保存并使用', 'Save & select') }}
        </button>
      </div>
      <p v-if="s.server && !s.busy && !s.error && s.target.url === url" class="net-ok" role="status">
        <Wifi />
        {{ s.server }} · {{ s.ping }} ms · {{ t('兼容', 'Compatible') }} v{{ PROTOCOL }} / {{ RULES }}
      </p>
      <p class="net-privacy">{{ privacy }}</p>
    </section>
    <section class="net-panel">
      <h2>{{ t('已保存的服务器', 'Saved servers') }}</h2>
      <p v-if="!entries.length">{{ t('暂无地址', 'No saved addresses') }}</p>
      <div class="net-saved" v-for="row in entries" :key="row.url">
        <button :disabled="busy" :aria-pressed="selected(row)" @click="choose(row)">
          <Check v-if="selected(row)" />
          {{ row.alias || row.url }}
          <small>{{ modeName(localServer(row.url)) }}{{ row.alias ? ' · ' + row.url : '' }}</small>
        </button>
        <button
          class="icon-button"
          :aria-label="t('删除', 'Delete') + ' ' + row.url"
          :disabled="busy"
          @click="net.forget(row.url)"
        >
          <Trash2 />
        </button>
      </div>
    </section>
  </div>
  <section class="net-panel net-entry" v-else>
    <h2>
      <Network v-if="direct" />
      {{ modeName(!!s.lan) }}
    </h2>
    <p v-if="direct">
      {{
        t(
          '连接同一 Wi-Fi 或有线网络。一人创建房间，好友输入六位房间号即可加入。',
          'Use the same Wi-Fi or wired network. One player creates a room and friends join with its six-digit code.'
        )
      }}
    </p>
    <div class="net-saved" v-else-if="current">
      <p>{{ current.alias || t('当前服务器', 'Server') }} · {{ current.url }}</p>
      <button class="text-button" :disabled="busy" @click="s.page = 'settings'">
        <Settings />
        {{ t('切换服务器', 'Change server') }}
      </button>
    </div>
    <p v-if="s.connected" class="net-ok">
      <Wifi />
      {{ s.server }} · {{ s.ping }} ms
    </p>
    <p class="net-warn" v-if="!direct && current?.url.startsWith('ws:')">
      {{ t('明文连接，仅限可信内网。', 'Unencrypted. Trusted local networks only.') }}
    </p>
    <label>
      {{ t('房间号', 'Room code') }}
      <input
        type="text"
        class="net-code"
        inputmode="numeric"
        autocomplete="off"
        pattern="[0-9]{6}"
        maxlength="6"
        placeholder="000000"
        data-default
        v-model="code"
        :disabled="busy"
        @paste="paste"
        @keyup.enter="enter()"
        @keydown.esc="game.back()"
      />
    </label>
    <div v-if="game.state.device === 'pad'" class="net-keypad">
      <button v-for="n in 10" :key="n" :disabled="busy" @click="code = (code + (n % 10)).slice(0, 6)">
        {{ n % 10 }}
      </button>
      <button :disabled="busy" @click="code = code.slice(0, -1)">{{ t('删除', 'Del') }}</button>
    </div>
    <div class="net-actions">
      <button class="action primary" :disabled="busy || !validCode" @click="enter()">
        {{
          s.searching
            ? t('搜索房间中…', 'Searching…')
            : s.busy && direct && !s.hosting
              ? t('正在连接…', 'Connecting…')
              : t('加入房间', 'Join room')
        }}
        <ArrowRight />
      </button>
      <button class="action" :disabled="busy" @click="enter(true)">
        <Plus />
        {{ s.hosting ? t('正在创建…', 'Creating…') : t('创建房间', 'Create room') }}
      </button>
      <button v-if="direct" class="text-button net-manual" :disabled="busy" @click="manual">
        <Settings />
        {{ t('手动连接服务器', 'Connect manually') }}
      </button>
      <span v-else-if="s.busy" role="status">{{ t('正在连接…', 'Connecting…') }}</span>
    </div>
    <p v-if="direct" class="net-privacy">
      {{
        t(
          '仅在可信局域网内使用。房主退出时，房间会关闭。',
          'Use a trusted local network. The room closes when its host leaves.'
        )
      }}
    </p>
    <p class="net-privacy" v-else>{{ privacy }}</p>
  </section>
</template>
