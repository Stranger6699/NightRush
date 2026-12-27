<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import {
  CarFront,
  Check,
  ChevronDown,
  ChevronRight,
  Crown,
  History,
  MessageSquare,
  Signal,
  Users,
  WifiOff,
} from '@lucide/vue'
import { cars, courses, modes, trackCover } from '../game/catalog'
import { two } from '../game/math'
import { label, lapsText, t } from '../i18n'
import { describe } from '../net/client'
import { carIds, courseIds, type Member, type Room } from '../net/protocol'
import { useSession } from '../session'
import { roomPaint } from './roomCar'
import TrackMap from './TrackMap.vue'
import Flag from './Flag.vue'
import RiftIcon from './RiftIcon.vue'
import RiftPreview from './RiftPreview.vue'
import MenuScroll from './MenuScroll.vue'
import RoomVoiceStatus from './RoomVoiceStatus.vue'
import RoomVoiceMute from './RoomVoiceMute.vue'

const props = defineProps<{ room: Room; me: Member }>()
defineEmits<{ open: [panel: 'car' | 'rules' | 'last'] }>()
const game = useSession()
const net = game.online
const s = net.state
const car = computed(() => cars[carIds.indexOf(props.me.car)])
const course = computed(() => courseIds.indexOf(props.room.setup.courseId))
const rift = computed(() => props.room.setup.mode === 'rift')
const preferences = computed(() => props.room.members.filter(m => !!m.preference).length)
const inspectId = ref('')
const canInspect = (m: Member) => net.host && m.playerId !== props.me.playerId
const cover = computed(() => game.roomCarCover(props.me.car))
const paint = computed(() => roomPaint(props.me))
const action = computed(() => (net.host ? t('本场设置', 'Race settings') : t('我的预选', 'My suggestion')))
function inspect(m: Member, event: Event) {
  if (!canInspect(m)) return
  inspectId.value = inspectId.value === m.playerId ? '' : m.playerId
  const row = (event.currentTarget as HTMLElement).parentElement!
  if (inspectId.value) void nextTick(() => row.nextElementSibling?.scrollIntoView({ block: 'nearest' }))
}
</script>

<template>
  <div class="net-lobby">
    <button
      class="room-choice room-car"
      data-open="car"
      :disabled="s.pending"
      :aria-label="t('选择座驾', 'Select car')"
      :aria-description="label(car.name) + ' ' + me.car"
      :style="{ '--paint': paint.hex }"
      @click="$emit('open', 'car')"
    >
      <span class="room-choice-tag">
        <CarFront />
        {{ t('我的座驾', 'My car') }}
      </span>
      <img :src="cover" alt="" draggable="false" />
      <span class="room-title">
        {{ label(car.name) }}
        <b>{{ me.car }}</b>
      </span>
      <span class="room-description">
        <i></i>
        {{ label(paint.name) }}
        <span>· {{ label(car.style) }}</span>
      </span>
      <span class="room-go">
        {{ t('选择座驾', 'Select car') }}
        <ChevronRight />
      </span>
    </button>
    <button
      class="room-choice room-track"
      data-open="rules"
      :disabled="s.pending"
      :aria-label="action"
      :aria-description="describe(room.setup)"
      :style="{ backgroundImage: 'url(' + trackCover(course, room.setup.danger) + ')' }"
      @click="$emit('open', 'rules')"
    >
      <RiftPreview v-if="rift" />
      <span class="room-choice-tag">
        <RiftIcon v-if="rift" />
        <Flag v-else />
        {{ t('本场赛事', 'This race') }}
      </span>
      <TrackMap v-if="!rift" :index="course" />
      <span class="room-title">{{ rift ? t('随机赛道', 'Random tracks') : label(courses[course].name) }}</span>
      <span class="room-description">
        {{ label(room.setup.danger ? '危险模式' : modes.find(m => m.id === room.setup.mode)?.name) }} ·
        {{ lapsText(room.setup.laps) }}
      </span>
      <span class="room-go">
        {{ action }}
        <b v-if="net.host && preferences">
          <MessageSquare />
          {{ preferences }}
        </b>
        <Check v-else-if="me.preference" />
        <ChevronRight />
      </span>
    </button>
    <section class="net-drivers">
      <header>
        <h2>
          <Users />
          {{ t('参赛车手', 'Drivers') }}
        </h2>
        <span class="numeric">{{ room.members.length }} / 5</span>
      </header>
      <MenuScroll
        class="room-roster"
        data-scroll
        :tabindex="!net.host && room.members.length >= 3 ? 0 : undefined"
        role="region"
        :aria-label="t('参赛车手', 'Drivers')"
      >
        <template v-for="m in room.members" :key="m.playerId">
          <div
            class="room-line"
            :class="{ 'net-me': m.playerId === me.playerId, speaking: net.voice.state.speaking.has(m.playerId) }"
            :style="{ '--paint': roomPaint(m).hex }"
          >
            <component
              :is="canInspect(m) ? 'button' : 'div'"
              class="net-member"
              :aria-expanded="canInspect(m) ? inspectId === m.playerId : undefined"
              @click="inspect(m, $event)"
            >
              <strong>{{ two(m.seat) }}</strong>
              <span class="room-nick">
                <RoomVoiceStatus v-if="m.playerId === me.playerId" :member="m" compact />
                <b :title="m.name">{{ m.name }}</b>
                <small v-if="m.playerId === room.hostId" class="room-owner">
                  <Crown />
                  {{ t('房主', 'Host') }}
                </small>
                <small v-if="m.playerId === me.playerId">{{ t('你', 'You') }}</small>
              </span>
              <span class="room-spec">
                <b>{{ m.car }}</b>
                <span v-if="m.online" class="room-ping">
                  <Signal />
                  {{ m.ping }} ms
                </span>
              </span>
              <span class="room-status" :class="{ acid: m.online && m.ready, 'net-warn': !m.online }">
                <WifiOff v-if="!m.online" />
                <Check v-else-if="m.ready" />
                {{ !m.online ? t('掉线', 'Offline') : m.ready ? t('已准备', 'Ready') : t('未准备', 'Not ready') }}
                <ChevronDown v-if="canInspect(m)" />
              </span>
            </component>
            <RoomVoiceMute :player-id="m.playerId" place="roster" />
          </div>
          <p class="room-pick" v-if="canInspect(m) && inspectId === m.playerId">
            {{ m.name }} · {{ m.preference ? describe(m.preference) : t('未预选', 'No suggestion') }}
          </p>
        </template>
        <p class="room-pick" v-if="me.preference">
          {{ t('我的预选 · ', 'My suggestion · ') + describe(me.preference) }}
        </p>
      </MenuScroll>
      <div class="room-info">
        <p v-if="game.state.toast" class="room-feedback" role="status">{{ game.state.toast }}</p>
        <p v-else-if="s.hosting && !s.discoverable" class="net-warn">
          {{
            t(
              '无法自动搜索。请复制邀请，让好友选择「手动连接服务器」。',
              'Discovery unavailable. Copy the invite and ask friends to connect manually.'
            )
          }}
        </p>
        <p v-else-if="room.members.length === 1">
          {{
            s.hosting
              ? t(
                  '好友输入房间号即可加入。房主退出即关房。',
                  'Friends can enter the code on LAN. Leaving closes the room.'
                )
              : t(
                  '邀请好友连接同一台服务器，输入上方房间号。',
                  'Ask friends to use the same server and enter the room code above.'
                )
          }}
        </p>
        <p v-else-if="room.availableCars" class="net-warn">
          {{
            t('跨版本房间 · ', 'Mixed versions · ') +
            room.availableCars.length +
            t(' 款共用座驾', ' compatible cars')
          }}
        </p>
        <p v-else-if="net.host && preferences" class="room-note">
          <MessageSquare />
          {{
            t(
              '收到 ' + preferences + ' 份预选，在「本场设置」中查看。',
              preferences + (preferences === 1 ? ' suggestion' : ' suggestions') + ' in Race settings.'
            )
          }}
        </p>
        <p v-else-if="room.setup.mode === 'dream'">{{ label(courses[course].dreamHint) }}</p>
        <p v-else-if="rift">
          {{ t('全员经过同一组裂痕，每圈穿越两次。', 'Everyone crosses the same two rifts per lap.') }}
        </p>
        <p v-else-if="!net.host && !me.preference">
          {{ t('可以直接准备，也可以向房主推荐赛道。', 'Ready up or suggest a track to the host.') }}
        </p>
        <p v-else-if="net.host && !s.lastResult">
          {{ t('至少两位车手，全员准备后即可发车。', 'Start with two or more drivers when everyone is ready.') }}
        </p>
        <button v-if="s.lastResult" class="text-button" data-open="last" @click="$emit('open', 'last')">
          <History />
          {{ t('上场成绩', 'Last race') }}
          <ChevronRight />
        </button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.net-lobby {
  --choice-pad: clamp(15px, min(2.1vw, 3.5vh), 46px);
  display: grid;
  grid-template:
    'car drivers' minmax(165px, 1.05fr)
    'track drivers' minmax(165px, 1fr)
    / minmax(0, 1.23fr) minmax(0, 1fr);
  gap: var(--net-gap);
  min-height: 100%;
}
.room-choice {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  padding: var(--choice-pad);
  text-align: left;
  display: flex;
  flex-direction: column;
  align-items: start;
  justify-content: center;
  text-shadow: 0 2px 10px #070d22;
  box-shadow: inset 0 0 0 1px #c6d6fa38;
  background-position: center 57%;
  background-size: cover;
  container-type: inline-size;
}
.room-car {
  grid-area: car;
  background:
    repeating-linear-gradient(116deg, #cde2ff08 0 1px, transparent 1px 3.2%),
    radial-gradient(ellipse at 78% 44%, #5576a4 0, transparent 58%),
    linear-gradient(114deg, #121d39 23%, #193352 65%, #17213b);
}
.room-car::before {
  content: '';
  position: absolute;
  inset: auto 0 0 0;
  height: 32%;
  background: linear-gradient(#101d31aa, #080c18a8);
  z-index: -2;
  border-top: 1px solid #cde6ff26;
}
.room-track {
  grid-area: track;
}
.room-track::before {
  content: '';
  position: absolute;
  inset: 0;
  background:
    linear-gradient(98deg, #050d22f7 0%, #040a1dc4 38%, #05091b2e 84%),
    linear-gradient(0deg, #03081884, transparent 65%);
  z-index: -1;
}
.room-choice img,
.room-choice .track-map {
  position: absolute;
  right: 3%;
  top: 9%;
  width: 57%;
  height: 84%;
  object-fit: contain;
  filter: brightness(1.36) drop-shadow(0 10px 8px #010518af);
  z-index: -1;
  transition: transform 0.27s var(--ease);
}
.room-choice .track-map {
  right: 6%;
  width: 31%;
  filter: drop-shadow(0 2px 3px #03091a);
}
.room-choice-tag,
.room-go,
.room-go b,
.room-description,
.room-note {
  display: flex;
  gap: 0.5em;
  align-items: center;
}
.room-choice-tag {
  color: #d2dff6;
  font-weight: 720;
  font-size: max(14px, calc(16 * var(--u)));
  margin-bottom: auto;
}
.room-choice-tag svg {
  color: var(--acid);
}
.room-title {
  font-size: max(24px, min(8cqw, calc(46 * var(--u))));
  font-weight: 930;
  transform: skewX(-7deg);
  letter-spacing: 0.02em;
  line-height: 1.16;
}
.room-title:lang(en),
.room-title b {
  font: 900 italic max(22px, min(7.3cqw, calc(42 * var(--u)))) / 1.14 var(--display);
  transform: none;
  letter-spacing: -0.02em;
}
.room-car .room-title:lang(en) {
  font-size: max(18px, min(5.7cqw, calc(38 * var(--u))));
}
.room-title b {
  color: var(--acid);
  font-size: 1em;
}
.room-description {
  margin-block: 0.42em auto;
  color: #e5efff;
  font-size: max(14px, calc(18 * var(--u)));
  font-weight: 630;
}
.room-description i {
  width: 1.38em;
  height: 0.73em;
  background: var(--paint);
  border: 1px solid #ffffff88;
  transform: skewX(-16deg);
}
.room-go {
  color: var(--acid);
  font-weight: 790;
  font-size: max(15px, calc(18 * var(--u)));
}
.room-go svg {
  width: 1.13em;
  height: 1.13em;
}
.room-go b {
  color: var(--ice);
  font-size: 0.9em;
}
.room-choice:focus {
  box-shadow: inset 0 0 0 2px var(--acid);
}
.net-drivers {
  grid-area: drivers;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: linear-gradient(145deg, #1a2946e8, #0e192be6);
  border-top: 1px solid #859ed266;
}
.net-drivers header,
.room-info {
  padding: var(--net-pad);
}
.net-drivers header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.net-drivers header .numeric {
  font-size: max(14px, calc(16 * var(--u)));
  color: var(--soft);
}
.net-drivers :deep(.room-roster) {
  padding-inline: var(--net-gap);
}
.net-drivers :deep(.room-roster:focus-visible) {
  outline: 2px solid var(--ice);
  outline-offset: -2px;
}
.room-line {
  display: flex;
  container-type: inline-size;
  background: #1c2c4666;
  border-bottom: 1px solid var(--line);
  border-left: 3px solid var(--paint);
}
.room-line > .voice-mute {
  height: auto;
  min-height: 44px;
}
.net-member {
  min-width: 0;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 0.26em 0.85em;
  align-items: center;
  min-height: max(65px, calc(82 * var(--u)));
  width: 100%;
  font-size: max(14px, calc(17 * var(--u)));
  padding: 0.7em;
  text-align: left;
}
.room-line + .room-line {
  margin-top: 4px;
}
.net-member:focus-visible {
  outline-offset: -2px;
}
.net-me {
  background: linear-gradient(90deg, #deff4122, #d4ff2007);
  border-bottom-color: #c6fb2847;
}
.room-line.speaking .room-nick {
  color: var(--acid);
}
.net-member > strong {
  grid-row: 1/3;
  font: 900 italic 1.55em var(--display);
  color: color-mix(in srgb, var(--paint) 55%, white);
}
.room-nick,
.room-nick small,
.room-spec,
.room-spec span,
.room-status {
  display: flex;
  align-items: center;
  gap: 0.44em;
  line-height: 1.25;
}
.room-nick b {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.room-nick small {
  flex: none;
  font-size: max(12px, 0.8em);
  color: var(--acid);
}
.room-nick .room-owner {
  color: #ffda77;
  gap: 0.2em;
}
.net-member svg {
  width: 1.12em;
  height: 1.12em;
}
.room-spec {
  grid-area: 2/2;
  color: #bdcce5;
  font-size: max(12px, 0.86em);
  gap: 0.9em;
}
.room-spec b {
  font: 900 italic 1.08em var(--display);
}
.room-spec span {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.room-status {
  grid-area: 1/3/3;
  font-size: max(13px, 0.93em);
  font-weight: 690;
}
@container (max-width: 352px) {
  .room-nick {
    grid-area: 1 / 2 / 2 / 4;
  }
  .room-status {
    grid-area: 2 / 3 / 3;
    font-size: 12px;
    gap: 0.22em;
  }
  .room-spec {
    gap: 0.55em;
  }
  .room-ping svg {
    display: none;
  }
}
@container (max-width: 250px) {
  .room-spec .room-ping {
    display: none;
  }
}
[aria-expanded='true'] .room-status svg:last-child {
  transform: rotate(180deg);
}
.net-drivers .room-pick {
  background: #08112499;
  color: var(--ice);
  padding: 0.62em;
  font-size: max(13px, calc(15 * var(--u)));
}
.room-info:empty {
  display: none;
}
.room-info {
  border-top: 1px solid var(--line);
  text-wrap: pretty;
}
.room-info button,
.net-drivers .room-feedback {
  color: var(--ice);
}
@container (max-width: 570px) {
  .room-description:lang(en) span {
    display: none;
  }
}
@container (max-width: 360px) {
  .room-description span {
    display: none;
  }
}
@media (hover: hover) {
  .room-choice:hover {
    box-shadow: inset 0 0 0 2px var(--acid);
  }
  .room-choice:hover img,
  .room-choice:hover .track-map {
    transform: scale(1.045);
  }
}
@media (max-width: 920px), (max-height: 565px) {
  .net-lobby {
    --choice-pad: clamp(9px, 2.8vh, 16px);
    grid-template-columns: minmax(0, 1.17fr) minmax(0, 1fr);
    grid-template-rows: repeat(2, minmax(105px, 1fr));
  }
  .net-member {
    padding: 0.48em;
    font-size: 14px;
    min-height: 50px;
    column-gap: 0.65em;
  }
  .room-choice-tag {
    display: none;
  }
  .room-title {
    margin-top: auto;
  }
  .room-description {
    margin-top: 0.2em;
    font-size: 13px;
  }
  .room-description i {
    width: 0.82em;
  }
  .room-go {
    margin-top: 5px;
    font-size: 14px;
  }
  .net-drivers header {
    padding-block: 8px;
  }
  .net-drivers header h2 {
    font-size: 16px;
  }
  .net-drivers .room-info {
    padding: 7px 11px;
  }
  .room-info p {
    font-size: 13px;
  }
  .room-car img {
    right: 1%;
    width: 55%;
  }
}
@media (max-height: 440px) and (min-width: 561px) {
  .net-lobby {
    height: 100%;
    grid-template-rows: repeat(2, minmax(84px, 1fr));
  }
  .net-drivers :deep(.room-roster) {
    padding-inline: 4px 7px;
  }
  .room-status svg:first-child:not(:only-child) {
    display: none;
  }
  .room-info:has(button) p:not(.room-feedback) {
    display: none;
  }
  .net-drivers .room-info:has(button) {
    padding-block: 0;
  }
  .net-member > strong {
    font-size: 1.27em;
  }
  .net-member {
    padding: 6px;
    column-gap: 0.48em;
  }
  .room-title,
  .room-title:lang(en) {
    font-size: max(18px, min(6.1cqw, 6.2vh));
  }
}
@media (max-width: 690px) and (min-height: 501px), (max-width: 560px), (max-aspect-ratio: 4/5) {
  .net-lobby {
    grid-template:
      'car' minmax(96px, 0.53fr)
      'track' minmax(96px, 0.46fr)
      'drivers' minmax(154px, 1fr)
      / minmax(0, 1fr);
    height: 100%;
  }
  .room-title,
  .room-title:lang(en) {
    font-size: clamp(21px, 6.6vw, 29px);
  }
  .room-title:lang(en) {
    font-size: clamp(18px, 5.95vw, 27px);
  }
  .room-choice-tag {
    display: none;
  }
  .room-title {
    margin-top: auto;
  }
  .room-description {
    margin-top: 0.28em;
  }
  .room-choice .track-map {
    right: 4%;
  }
  .net-drivers .room-info {
    padding: 6px 10px;
  }
  .net-drivers .room-info:has(button) p:not(.net-warn, .room-feedback) {
    display: none;
  }
  .net-drivers .room-info:has(button) {
    padding-block: 0;
  }
}
@media (max-width: 355px), (max-width: 610px) and (orientation: landscape) {
  .room-car img {
    width: 50%;
  }
  .room-description {
    font-size: 12px;
  }
  .room-title,
  .room-title:lang(en) {
    font-size: 18px;
  }
}
</style>
