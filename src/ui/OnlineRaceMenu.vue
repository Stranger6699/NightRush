<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { ArrowLeft, Clock, ListOrdered, LogOut, Play, RotateCcw, Signal, TriangleAlert, Trophy } from '@lucide/vue'
import { cars } from '../game/catalog'
import { focusPrimary } from '../game/controls'
import { timeText, two } from '../game/math'
import { label, t } from '../i18n'
import { describe } from '../net/client'
import { carIds, type Room } from '../net/protocol'
import { useSession } from '../session'
import OnlineStandings from './OnlineStandings.vue'
import RoomVoiceButton from './RoomVoiceButton.vue'
import MenuScroll from './MenuScroll.vue'
import TopBar from './TopBar.vue'
import Flag from './Flag.vue'

const props = defineProps<{ room: Room; finished: boolean }>()
defineEmits<{ leave: []; voice: [] }>()
const game = useSession()
const net = game.online
const s = net.state
const details = ref(false)
const me = computed(() => props.room.standings?.find(row => row.playerId === s.playerId))
const final = computed(() => props.room.phase === 'results')
const hero = computed(() => props.finished && !!me.value && !details.value)
const racing = computed(() => props.room.standings?.filter(row => !row.total && !row.dnf).length ?? 0)
const tie = computed(() =>
  props.room.standings?.some(
    row => !row.dnf && row.total > 0 && row.rank === me.value?.rank && row.playerId !== s.playerId
  )
)
const outcome = computed(() => {
  const driver = me.value
  if (!driver || driver.dnf) return t('未完赛', 'Did not finish')
  if (tie.value) return t('并列第 ' + driver.rank + ' 名', 'Tied P' + driver.rank)
  if (driver.rank === 1) return t('率先冲线', 'Race winner')
  return t('第 ' + driver.rank + ' 名', 'Position ' + driver.rank)
})
const seconds = ref(0)
watch(
  () => props.room.returnAt,
  (at, _, onCleanup) => {
    if (at === undefined) return
    const update = () => {
      seconds.value = Math.max(0, Math.ceil((at - net.now) / 1000))
    }
    update()
    const timer = window.setInterval(update, 250)
    onCleanup(() => clearInterval(timer))
  },
  { immediate: true }
)
function toggle() {
  details.value = !details.value
  game.sound(details.value ? 'select' : 'back')
  void nextTick(focusPrimary)
}
function returnToRoom() {
  const id = props.room.raceId
  if (id && final.value && net.host) net.act({ type: 'return', raceId: id })
}
</script>

<template>
  <TopBar
    v-if="!hero"
    class="net-roomhead"
    :title="finished ? '本场成绩' : '比赛菜单'"
    :en="finished ? 'Standings' : 'Race menu'"
  >
    <span class="net-latency numeric">
      <Signal />
      {{ s.ping }} ms
    </span>
    <span class="net-code-tag">
      {{ t('房间号', 'Room code') }}
      <strong class="numeric">{{ room.code }}</strong>
    </span>
    <RoomVoiceButton @open="$emit('voice')" />
  </TopBar>
  <div v-if="s.error" class="net-warn net-error room-error" role="alert">
    <TriangleAlert />
    {{ s.error }}
  </div>
  <div v-if="hero && me" class="online-finish" :class="{ dnf: me.dnf }">
    <section class="finish-card">
      <div class="finish-flag">
        <Flag />
        {{ me.dnf ? t('比赛结束', 'Race over') : t('冲线', 'Finish') }}
        <i></i>
        <span>{{ room.code }}</span>
        <RoomVoiceButton @open="$emit('voice')" />
      </div>
      <h1 role="status">
        <strong>{{ me.dnf ? 'DNF' : 'P' + me.rank }}</strong>
        <span>
          <Trophy v-if="me.rank === 1 && !me.dnf" />
          {{ outcome }}
        </span>
      </h1>
      <p class="finish-course">{{ describe(room.setup) }}</p>
      <p class="finish-seat">
        <b class="numeric">{{ two(me.seat) }}</b>
        <span>{{ me.name }}</span>
        <em>{{ label(cars[carIds.indexOf(me.car)].name) }} {{ me.car }}</em>
      </p>
      <dl>
        <div>
          <dt>{{ t('完赛用时', 'Total time') }}</dt>
          <dd class="numeric">{{ me.total && !me.dnf ? timeText(me.total) : '—' }}</dd>
        </div>
        <div>
          <dt>{{ t('最快单圈', 'Best lap') }}</dt>
          <dd class="numeric">{{ me.lapTimes.length ? timeText(Math.min(...me.lapTimes)) : '—' }}</dd>
        </div>
        <div v-if="room.setup.mode === 'dream'">
          <dt>{{ t('救援', 'Rescues') }}</dt>
          <dd class="numeric">{{ me.rescues }}</dd>
        </div>
        <div v-if="game.race.value?.rift && !me.dnf">
          <dt>{{ t('实际赛程', 'Route length') }}</dt>
          <dd class="numeric">{{ (game.race.value.rift.length / 1000).toFixed(2) }} km</dd>
        </div>
      </dl>
    </section>
  </div>
  <MenuScroll v-else class="net-content online-board" data-scroll="page">
    <p v-if="!finished" class="net-warn race-continues">
      <Clock />
      <strong>{{ t('比赛仍在继续', 'Race still in progress') }}</strong>
      <span>{{ t('比赛计时不会暂停。', 'The race clock keeps running.') }}</span>
    </p>
    <OnlineStandings :room="room" />
  </MenuScroll>
  <footer class="net-actions room-actions race-actions">
    <button class="text-button net-leave" :disabled="s.pending" @click="$emit('leave')">
      <LogOut />
      {{ s.hosting ? t('关闭房间', 'Close room') : t('离开房间', 'Leave room') }}
    </button>
    <template v-if="finished">
      <p class="net-return" v-if="final">
        <Clock />
        {{ t('自动返回房间', 'Returning to room') }} ·
        <b class="numeric">{{ seconds }} s</b>
      </p>
      <p v-else class="net-return" role="status">
        <Clock />
        {{
          t(
            '等待 ' + racing + ' 位车手完赛',
            racing + (racing === 1 ? ' driver still racing' : ' drivers still racing')
          )
        }}
      </p>
      <button
        class="action"
        :class="{ primary: hero || !final || !net.host }"
        :data-default="hero || !final || !net.host || undefined"
        data-cancel
        @click="toggle"
      >
        <template v-if="hero">
          <ListOrdered />
          {{ t('查看成绩', 'View standings') }}
        </template>
        <template v-else>
          <ArrowLeft />
          {{ t('个人成绩', 'My finish') }}
        </template>
      </button>
      <button
        v-if="net.host && final"
        class="action"
        :class="{ primary: !hero }"
        :data-default="!hero || undefined"
        :disabled="s.pending"
        @click="returnToRoom"
      >
        <RotateCcw />
        {{ t('返回房间', 'Return to room') }}
      </button>
    </template>
    <template v-else>
      <button class="action" @click="game.editLayout(game.state.device === 'touch' ? 'touch' : 'desktop', true)">
        {{ t('调整布局', 'Edit layout') }}
      </button>
      <button class="action primary" data-default data-cancel @click="game.resume()">
        <Play />
        {{ t('继续比赛', 'Resume') }}
      </button>
    </template>
  </footer>
</template>

<style scoped>
:global(.net-finish) {
  background:
    linear-gradient(90deg, #050b18ee 0%, #071024aa 28%, transparent 63%),
    linear-gradient(0deg, #040a19ec, #070f2210 29%);
}
:global(.net-finish:has(.online-board)) {
  background: #070b1bcb;
}
.net .online-finish {
  min-height: 0;
  flex: 1;
  display: flex;
  align-items: safe center;
  overflow-y: auto;
  padding: 4px;
}
.finish-card {
  width: min(46%, max(360px, calc(570 * var(--u))));
  margin-left: max(0px, calc((100vw - 1880px) / 2));
  color: var(--text);
  text-shadow: 0 3px 14px #000b;
  --flair: var(--acid);
  animation: slideup 0.35s var(--ease);
}
.dnf .finish-card {
  --flair: #ff9878;
}
.finish-flag,
.finish-card h1,
.finish-card h1 span,
.net .finish-seat,
.race-continues {
  display: flex;
  align-items: center;
  gap: 0.65em;
}
.finish-flag {
  container: room-head / inline-size;
  font-weight: 850;
  font-size: max(15px, calc(20 * var(--u)));
  color: var(--flair);
  letter-spacing: 0.1em;
  text-transform: uppercase;
}
.finish-flag i {
  flex: 1;
  height: 0.79em;
  background: repeating-linear-gradient(115deg, var(--flair) 0 5px, transparent 5px 10px);
  mask-image: linear-gradient(90deg, black, transparent);
}
.finish-flag span {
  font: 700 0.86em var(--mono);
  color: #dbe5fd;
}
@container room-head (max-width: 26em) {
  .finish-flag > span {
    display: none;
  }
}
@container room-head (max-width: 19em) {
  .finish-flag > svg,
  .finish-flag > i {
    display: none;
  }
  .finish-flag > .voice-entry {
    margin-left: auto;
  }
}
.finish-card h1 {
  align-items: baseline;
  gap: 0.42em;
  font-size: min(3.4vw, 6vh, 72px);
  font-weight: 930;
  padding: 0.18em 0 0.36em;
  line-height: 1.1;
}
.finish-card h1 strong {
  font: 900 italic 2.85em/1 var(--display);
  letter-spacing: -0.045em;
  color: var(--flair);
}
.finish-card h1 span {
  gap: 0.25em;
}
.finish-card h1 svg {
  width: 0.92em;
  height: 0.92em;
  color: #ffdf84;
}
.finish-card h1:lang(en) span {
  font: 900 italic 0.95em/1.12 var(--display);
}
.net .finish-course {
  font-size: max(15px, calc(21 * var(--u)));
  color: white;
  font-weight: 760;
}
.net .finish-seat {
  color: #c4d4f0;
  margin-top: 0.45em;
}
.finish-seat b {
  color: var(--flair);
}
.finish-seat span {
  text-overflow: ellipsis;
  white-space: nowrap;
  overflow: hidden;
}
.finish-seat em {
  color: white;
  font-style: normal;
  font-weight: 760;
  margin-left: auto;
  flex: none;
}
.finish-card dl {
  margin-top: clamp(12px, 3vh, 40px);
  padding: clamp(12px, 2.2vh, 33px) 0;
  border-top: 1px solid #c6dbff66;
  display: flex;
  gap: 1em;
  justify-content: space-between;
  background: linear-gradient(90deg, #0710278a, transparent);
}
.finish-card dt {
  font-size: max(13px, calc(15 * var(--u)));
  color: #d5e1f5;
}
.finish-card dd {
  color: var(--flair);
  font-size: min(2.2vw, 4vh, 46px);
  font-weight: 700;
  letter-spacing: -0.045em;
}
.finish-card dl:has(> :nth-child(3)) dd {
  font-size: min(2vw, 3.7vh, 42px);
}
.race-continues {
  width: 100%;
  padding: 0.65em 1em;
  background: #391d29d6;
}
.net .race-actions {
  width: 100%;
}
.net .race-actions .net-return {
  display: flex;
  align-items: center;
  gap: 0.4em;
  color: #eef4ff;
  text-shadow: 0 2px 5px #040717;
}
.net-return b {
  color: var(--acid);
}
@media (max-aspect-ratio: 11/10) {
  :global(.net-finish) {
    background: linear-gradient(0deg, #03071afc 24%, #050f23c4 51%, transparent 78%);
  }
  .net .online-finish {
    align-items: safe end;
  }
  .finish-card {
    width: 100%;
  }
  .finish-card h1 {
    font-size: clamp(25px, min(7.5vw, 5vh), 54px);
  }
  .finish-card dd,
  .finish-card dl:has(> :nth-child(3)) dd {
    font-size: min(5vw, 3.2vh);
  }
  .finish-card dl {
    margin-top: 1.8vh;
    padding: 1.35vh 0;
    gap: 0.4em;
  }
}
@media (max-height: 480px) and (min-aspect-ratio: 11/10) {
  .finish-card {
    width: max(48%, min(252px, 100%));
  }
  .finish-card dl {
    margin-top: 9px;
    padding: 6px 0;
    gap: 0.5em;
  }
  .finish-card h1 {
    font-size: min(4vw, 6.7vh);
  }
  .net .finish-seat,
  .net .finish-course {
    font-size: 13px;
  }
  .finish-card dd,
  .finish-card dl:has(> :nth-child(3)) dd {
    font-size: min(2.35vw, 4.5vh);
  }
}
@media (max-width: 740px) and (orientation: landscape) {
  .net .race-actions button {
    min-width: 0;
    padding-inline: 0.65em;
    font-size: 14px;
  }
  .net .race-actions button svg,
  .net .race-actions p svg {
    display: none;
  }
  .race-actions .net-return {
    white-space: nowrap;
  }
}
@media (max-width: 540px) {
  .race-continues {
    flex-wrap: wrap;
    gap: 0.28em 0.55em;
  }
  .race-continues span {
    width: 100%;
  }
  .net .race-actions:lang(en) button {
    font: 700 16px / 1.05 var(--condensed);
  }
}
</style>
