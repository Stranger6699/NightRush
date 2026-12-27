<script setup lang="ts">
import { computed, ref } from 'vue'
import { Timer, Trophy, Wind, Siren, AlertTriangle, LifeBuoy, ZapOff } from '@lucide/vue'
import { useSession } from '../session'
import { isEnglish, label, playerName, t } from '../i18n'
import { clamp, intText, timeText, two } from '../game/math'
import { isHoverBike, paints, ranked } from '../game/catalog'
import { cutTimes, lastCut, type Race } from '../game/race'
import { activeLayout, controlDefault, type ControlId, type HudId, type Layout } from '../game/controlLayout'
import { useControlLayout } from './useControlLayout'
import { seatPaint } from '../game/vehicle'
import { bestFor } from '../game/profile'
import { keyLabel } from '../game/keyBindings'
import TrackMap from './TrackMap.vue'
import ElevationProfile from './ElevationProfile.vue'
import Tacho from './Tacho.vue'
import Flag from './Flag.vue'
import DriveControls from './DriveControls.vue'
import DrivingIcon from './DrivingIcon.vue'
import RaceVoice from './RaceVoice.vue'
import RoomVoiceMute from './RoomVoiceMute.vue'
import DreamCalls from './DreamCalls.vue'
import DreamSurface from './DreamSurface.vue'
import HazardCall from './HazardCall.vue'
import { dreamReadout } from './dreamHud'
import RiftIcon from './RiftIcon.vue'
import RiftCall from './RiftCall.vue'
import { riftReadout } from './riftHud'
const props = defineProps<{
  preview?: {
    race: Race
    touch: boolean
    layout: Layout
    selected: ControlId
    names: Record<ControlId, string>
  }
}>()
const game = useSession()
const { profile: p, state, pulse } = game
const race = props.preview?.race ?? game.race.value!
const root = ref<HTMLElement>()
const editing = computed(() => props.preview?.selected)
function item(id: HudId) {
  if (!props.preview) return { 'data-control': id }
  return {
    'data-control': id,
    role: 'button',
    tabindex: 0,
    'aria-label': props.preview.names[id],
    'aria-pressed': editing.value === id,
  }
}
const field = race.online || race.rivals.length > 0
const voiceRanks = computed(() => race.online && (!!props.preview || game.online.voice.state.available))
const messages = computed<typeof state.messages>(() => (props.preview ? {} : state.messages))
const arrows = [
  '',
  'M9 32V22Q9 17 13 13L24 3M13 3H24V14',
  'M7 32V18Q7 10 15 10H31M23 2L31 10L23 18',
  'M6 32V15C6 1 26 1 26 15V24M18 16L26 24L34 16',
]
const mode = race.setup.mode
const launchHints = computed(() => ({
  wait: t('黄灯时按住油门', 'Hold throttle on yellow'),
  press: t('现在踩油门！', 'Throttle now!'),
  held: t('保持油门', 'Hold throttle'),
  normal: t('正常起步', 'Normal start'),
}))
const turnGrades = computed(() =>
  isEnglish.value ? ['', 'Easy', 'Medium', 'Sharp'] : ['', '缓弯', '中弯', '急弯']
)
function turnText(left: boolean, grade: number) {
  const bend = turnGrades.value[grade]
  return isEnglish.value ? bend + (left ? ' left' : ' right') : (left ? '左' : '右') + bend
}
const best = !ranked(mode) || race.online ? undefined : bestFor(p, race.setup.course, mode)
const cockpit = computed(() => !props.preview && game.drivingCamera === 3)
const touch = computed(() => props.preview?.touch ?? state.device === 'touch')
const lessons = computed(() => {
  const boostKey = state.device === 'pad' ? 'LB' : touch.value ? t('氮气', 'Nitro') : keyLabel('nitro')
  return {
    follow: t('跟在前车正后方', 'Line up behind a car'),
    hold: t('保持车距，积蓄氮气', 'Stay close to charge'),
    pull: t('向侧面切出尾流', 'Pull out to the side'),
    boost: t('按 ' + boostKey + ' 加速超车', 'Press ' + boostKey + ' to pass'),
    pass: t('保持加速，超过前车', 'Keep boosting to pass'),
    passed: t('尾流超车完成', 'Slipstream pass!'),
  }
})
const hud = computed(() => {
  const frame = props.preview ? 0 : pulse.value
  const car = race.player
  const speed = car.kmh
  const ranks = race.order
  const index = race.online ? ranks.indexOf(car) : race.position - 1
  const offset = voiceRanks.value ? 0 : clamp(index - 1, 0, Math.max(0, ranks.length - 3))
  const danger = race.danger
  const hazard = race.hazard
  const rift = riftReadout(race)
  const travelled = race.distance()
  const practice = props.preview
    ? editing.value === 'coach'
      ? 'follow'
      : undefined
    : p.settings.coach &&
        !state.skipped &&
        !race.wrongWay &&
        !hazard &&
        !rift?.approach &&
        !(danger && danger.seconds <= 5)
      ? race.practice
      : undefined
  const gap = race.duel ? Math.round(car.s - race.rivals[0].s) : 0
  return {
    frame,
    track: race.track,
    rift,
    tags: race.online && !props.preview ? game.driverTags : [],
    metres: car.s,
    dream: dreamReadout(race, p.settings.minimalMotion),
    signal: props.preview ? ('wait' as const) : game.launchSignal,
    weak: race.onlineWeak,
    pos: race.position,
    lap: race.lap,
    speed,
    gear: car.gear,
    rpm: car.rpm,
    charge: Math.round(car.nitro),
    boost: car.powered,
    draft: race.draft > 0 && !car.powered && car.nitro < 100,
    lesson: practice && lessons.value[practice],
    practice,
    survivors: ranks.length,
    danger,
    hazard,
    gap,
    align: race.driftExit.correcting
      ? t('回正车头', 'Straighten up')
      : race.driftExit.ready
        ? t('松手刹后回正', 'Release drift, then straighten')
        : '',
    clock: timeText(race.elapsed),
    lapTime: timeText(race.timeInLap),
    bestLap: race.bestLap ? timeText(race.bestLap) : '––:––.–––',
    progress: race.elimination ? clamp(race.elapsed / lastCut) : clamp(car.s / race.length),
    distance: Math.max(0, (race.rift?.length ?? race.length) - travelled),
    score: race.score,
    chain: editing.value === 'drift' ? 1250 : Math.round(race.chain * race.combo),
    combo: race.combo.toFixed(1),
    bank: race.driftTimer / 1.35,
    ghost: race.ghostActive ? (race.ghostDelta >= 0 ? '+' : '') + race.ghostDelta.toFixed(2) + ' s' : '',
    guide: race.turn,
    wrong: race.wrongWay,
    ranks: (voiceRanks.value ? ranks : ranks.slice(offset, offset + 3)).map((v, i) => ({
      id: v.id,
      teammateId: v.id !== 0 ? v.online?.playerId : undefined,
      name: v.online ? two(v.online.seat) + ' ' + v.name : v.id === 0 ? playerName(p.name) : label(v.name),
      color: v.online ? paints[seatPaint[v.online.seat - 1]].hex : undefined,
      n: v.online?.rank ?? offset + i + 1,
      retired: v.online?.dnf,
      // Both distances must be from the same server step, even when the
      // visual poses are deliberately on different interpolation timelines.
      delta: (v.online?.distance ?? race.distance(v)) - (car.online?.distance ?? travelled),
      finished: v.finish,
      rescuing: v.id !== 0 && v.rescueRemaining,
    })),
  }
})
const count = computed(() =>
  props.preview ? (editing.value === 'ready' ? 3 : 0) : Math.min(3, Math.ceil(state.countdown))
)
const ready = computed(() => count.value > 0 || (!props.preview && state.go > 0))
const showPace = computed(() => !count.value || (!props.preview && !!state.toast))
const showFps = computed(() => p.settings.fps || editing.value === 'fps')
const showDrift = computed(() => !count.value && !hud.value.wrong && !race.dream && !race.rift)
const showCoach = computed(() => !!hud.value.lesson)
const rosterScale = controlDefault('roster', race.online).size / 100
useControlLayout(
  root,
  () => {
    const layout =
      props.preview?.layout ?? activeLayout(game.layouts, touch.value ? 'touch' : 'desktop', race.online)
    const { roster } = layout
    if (!roster || rosterScale === 1) return layout
    // The measured slot already includes the default scale. Saved percentages
    // are relative to the original list, including when it has been dragged.
    return { ...layout, roster: { ...roster, size: roster.size / rosterScale } }
  },
  () =>
    [
      touch.value,
      p.settings.touchSteering,
      state.device,
      state.driveKeysHidden,
      cockpit.value,
      game.held.rear,
      voiceRanks.value,
      ready.value,
      showPace.value,
      showFps.value,
      showDrift.value,
      showCoach.value,
    ].join('/')
)
// A second finger doesn't generate a compatibility click while a pedal is held.
// Only activate a tap if it ends on the same button. Captured pedals are holds.
function secondaryTap(e: PointerEvent) {
  if (e.pointerType !== 'touch' || e.isPrimary) return
  const button = (e.target as Element).closest('button')
  if (button && button.tabIndex >= 0 && button.contains(document.elementFromPoint(e.clientX, e.clientY))) {
    button.click()
  }
}
</script>
<template>
  <main
    ref="root"
    :data-page="preview ? undefined : true"
    class="page hud"
    @pointerup="!preview && secondaryTap($event)"
    :class="{
      touch,
      'hud-ready': count > 0,
      cockpit,
      'look-back': !preview && game.held.rear,
      knockout: race.elimination,
      dream: race.dream,
      rift: race.rift,
      storm: race.storm,
    }"
    @contextmenu.prevent
  >
    <div class="control-area" aria-hidden="true"></div>
    <div class="hud-area" aria-hidden="true"></div>
    <div v-if="race.online" class="driver-tags">
      <div
        v-for="tag in hud.tags"
        :key="tag.playerId"
        v-show="tag.opacity > 0"
        class="driver-tag"
        :data-player-id="tag.playerId"
        :style="{
          transform: 'translate(' + tag.x + 'px,' + tag.y + 'px) translate(-50%, -50%)',
          opacity: tag.opacity,
          borderColor: paints[seatPaint[tag.seat - 1]].hex,
        }"
      >
        <b>{{ two(tag.seat) }}</b>
        <bdi>{{ tag.name }}</bdi>
      </div>
    </div>
    <section class="hud-rank">
      <div v-bind="item('rank')">
        <div v-if="field" class="counters">
          <div>
            <small>{{ t('排名', 'POS') }}</small>
            <b>{{ hud.pos }}</b>
            <em>/ {{ hud.survivors }}</em>
          </div>
          <div v-if="hud.danger" class="cut-timer" :class="{ urgent: hud.danger.seconds <= 5 }">
            <small>{{ hud.danger.final ? t('最后淘汰', 'Final cut') : t('下次淘汰', 'Next cut') }}</small>
            <b>{{ two(hud.danger.seconds) }}</b>
            <em>s</em>
          </div>
          <div v-else>
            <small>{{ t('圈数', 'LAP') }}</small>
            <b>{{ hud.lap }}</b>
            <em>/ {{ race.laps }}</em>
          </div>
        </div>
        <div v-else class="solo-figure">
          <small>{{ mode === 'time' ? label('计时挑战') : label('漂移挑战') }}</small>
          <b v-if="mode === 'time'">
            {{ Math.floor(100 * hud.progress) }}
            <em>%</em>
          </b>
          <b v-else>
            {{ intText(hud.score) }}
            <em>PTS</em>
          </b>
        </div>
        <div v-if="hud.dream" class="dream-lap">
          <DreamSurface :angle="hud.dream.angle" />
          <b>{{ hud.dream.angle }}°</b>
          <strong>{{ hud.dream.stage }}</strong>
          <span>
            <LifeBuoy :aria-label="t('救援次数', 'Rescues')" />
            {{ hud.dream.rescues }}
          </span>
        </div>
        <div v-if="hud.rift" class="rift-lap">
          <RiftIcon />
          <strong>{{ label(hud.track.course.name) }}</strong>
          <b>{{ hud.rift.percent }}%</b>
        </div>
        <div v-if="!field && hud.ghost" class="time-gap" :class="{ ahead: race.ghostDelta <= 0 }">
          {{ t('幽灵车', 'Ghost') }} {{ hud.ghost }}
        </div>
        <div v-else-if="!field" class="target-goal">
          <Trophy />
          {{ t('金牌', 'Gold') }}
          {{ mode === 'time' ? timeText(hud.track.course.targets[0]) : intText(hud.track.course.scores[0]) }}
        </div>
      </div>
      <div
        v-if="field"
        class="rankings"
        v-bind="item('roster')"
        :class="{ 'voice-ranks': voiceRanks }"
        :style="rosterScale !== 1 ? { scale: rosterScale, transformOrigin: 'top left' } : undefined"
      >
        <div
          v-for="v in hud.ranks"
          :key="v.id"
          :class="{
            self: v.id === 0,
            talking: v.teammateId && game.online.voice.state.speaking.has(v.teammateId),
          }"
        >
          <i :style="v.color ? { borderLeft: '3px solid ' + v.color, paddingLeft: '4px' } : {}">
            {{ v.retired ? '––' : two(v.n) }}
          </i>
          <span>{{ v.name }}</span>
          <small v-if="v.retired">{{ t('退赛', 'DNF') }}</small>
          <small v-else-if="v.finished && (race.online || hud.dream || hud.rift)">{{ t('已冲线', 'FIN') }}</small>
          <small v-else-if="v.rescuing">{{ t('救援', 'SOS') }}</small>
          <small v-else-if="v.id !== 0">{{ v.delta > 0 ? '+' : '' }}{{ Math.round(v.delta) }} m</small>
          <span v-else class="you">{{ label('你') }}</span>
          <RoomVoiceMute v-if="v.teammateId" :player-id="v.teammateId" place="rank" :preview="!!preview" />
        </div>
      </div>
      <div v-bind="item('drift')">
        <div v-if="race.duel" class="duel-gap" :class="{ ahead: hud.pos === 1 }">
          {{ hud.gap === 0 ? t('与', 'Vs.') : hud.gap > 0 ? t('领先', 'Ahead of') : t('落后', 'Behind') }}
          {{ label(race.rivals[0].name) }}
          <b>{{ hud.gap === 0 ? t('并排', 'Even') : Math.abs(hud.gap) + ' m' }}</b>
        </div>
        <div v-if="messages.pass && !hud.wrong && !hud.dream?.rescue" class="pass-call event-call">
          {{ messages.pass.text }}
          <b>{{ messages.pass.detail }}</b>
        </div>
        <div v-if="showDrift" class="drift-area">
          <div v-if="hud.chain" class="drifting">
            <b>+{{ intText(hud.chain) }}</b>
            <em>×{{ hud.combo }}</em>
            <i :style="{ transform: 'scaleX(' + hud.bank + ')' }"></i>
          </div>
          <div v-else-if="messages.drift" class="event-call drift-call">
            {{ messages.drift.text }}
            <b>{{ messages.drift.detail }}</b>
          </div>
          <small v-if="hud.align">{{ hud.align }}</small>
        </div>
      </div>
    </section>
    <div class="hud-progress">
      <span v-if="showFps" class="fps" v-bind="item('fps')">{{ preview ? 60 : state.fps }} FPS</span>
      <div class="race-line" v-bind="item('progress')">
        <i :style="{ transform: 'scaleX(' + hud.progress + ')' }"></i>
        <span
          v-for="n in race.elimination ? cutTimes.length - 1 : race.laps - 1"
          :key="n"
          :style="{ left: (race.elimination ? cutTimes[n - 1] / lastCut : n / race.laps) * 100 + '%' }"
        ></span>
        <span
          v-for="gate in race.rift?.gates"
          :key="'rift' + gate.index"
          class="rift-marker"
          :class="{ crossed: gate.index < race.player.riftStage }"
          :style="{ left: (gate.progress / race.laps) * 100 + '%' }"
        ></span>
        <em :style="{ left: 100 * hud.progress + '%' }"></em>
        <Flag />
      </div>
      <section v-if="showPace" class="pace-stack" v-bind="item('guidance')" :class="{ 'dream-calls': hud.dream }">
        <div v-if="hud.weak" class="notice race-status" role="status">{{ t('网络不稳定', 'Weak connection') }}</div>
        <button
          v-if="hud.wrong"
          class="turn wrong"
          :aria-label="t('逆行，复位到赛道', 'Wrong way, reset to track')"
          aria-keyshortcuts="R"
          @click="game.resetCar($event.timeStamp)"
        >
          <AlertTriangle />
          {{ t('逆行', 'Wrong way') }}
          <kbd v-if="!touch">{{ state.device === 'pad' ? 'View' : 'R' }}</kbd>
          <span>
            <DrivingIcon name="reset" />
            {{ t('复位', 'Reset') }}
          </span>
        </button>
        <div v-else-if="!count && hud.guide" class="turn" :class="'bend-' + hud.guide.grade">
          <svg viewBox="0 0 36 36" aria-hidden="true" :style="{ transform: hud.guide.k < 0 ? 'scaleX(-1)' : '' }">
            <path
              :d="arrows[hud.guide.grade]"
              stroke="currentColor"
              stroke-width="4.3"
              stroke-linecap="round"
              stroke-linejoin="round"
              fill="none"
            />
          </svg>
          <span>{{ turnText(hud.guide.k < 0, hud.guide.grade) }}</span>
          <b>{{ Math.max(0, Math.round(hud.guide.distance / 5) * 5) }}</b>
          m
        </div>
        <DreamCalls v-if="hud.dream" :frame="hud.dream" />
        <RiftCall v-if="hud.rift?.approach && !count" :approach="hud.rift.approach" />
        <HazardCall v-else-if="hud.hazard && !hud.wrong && !count" :warning="hud.hazard" />
        <div
          v-else-if="race.storm && !count && !hud.wrong && !state.go && race.elapsed < 4.2"
          class="power-call event-call"
        >
          <ZapOff />
          {{ t('电网故障 · 沿琥珀灯行驶', 'Blackout · Follow the amber lights') }}
        </div>
        <div
          v-else-if="hud.danger && hud.danger.seconds <= 5"
          class="cut-warning"
          :class="{ danger: !hud.danger.driver.id }"
        >
          <Siren />
          <strong>{{ t(hud.danger.driver.name + ' 末位', 'Last · ' + label(hud.danger.driver.name)) }}</strong>
          <span>
            {{ t('距安全位 ' + Math.ceil(hud.danger.gap) + ' m', Math.ceil(hud.danger.gap) + ' m to safety') }}
          </span>
        </div>
        <template v-else-if="!hud.wrong && !hud.dream?.turn && !hud.dream?.gap && !hud.dream?.rescue">
          <div
            v-if="messages.skill && !state.go"
            class="event-call skill-call"
            :class="{ success: messages.skill.priority > 1 }"
          >
            <strong>{{ messages.skill.text }}</strong>
            {{ messages.skill.detail }}
          </div>
          <div v-else-if="messages.notice" class="notice" :key="messages.notice.until">
            <strong>{{ messages.notice.text }}</strong>
            <span>{{ messages.notice.detail }}</span>
          </div>
          <div v-else-if="!preview && state.toast" role="status" class="notice race-status">{{ state.toast }}</div>
        </template>
      </section>
    </div>
    <section class="hud-tr">
      <div class="timing" v-bind="item('timing')">
        <div class="race-clock">
          <Timer />
          {{ hud.clock }}
        </div>
        <span v-if="field && !race.elimination">
          {{ t('本圈', 'Lap') }}
          <b>{{ hud.lapTime }}</b>
        </span>
        <span v-if="field && !race.elimination && race.laps > 1">
          {{ t('最佳', 'Best') }}
          <b>{{ hud.bestLap }}</b>
        </span>
        <span v-if="!field">
          {{ t('最佳', 'Best') }}
          <b>{{ best ? (mode === 'time' ? timeText(best.time) : intText(best.value)) : '––' }}</b>
        </span>
      </div>
      <template v-if="voiceRanks">
        <RaceVoice v-bind="item('voice')" />
        <RaceVoice speaker v-bind="item('speaker')" />
      </template>
      <button
        class="icon-button"
        v-bind="item('pause')"
        :title="
          (race.online ? t('比赛菜单', 'Race menu') : t('暂停', 'Pause')) +
          (state.device === 'pad' ? ' (Menu)' : ' (Esc / P)')
        "
        :aria-label="race.online ? t('比赛菜单', 'Race menu') : t('暂停', 'Pause')"
        aria-keyshortcuts="Escape P"
        @click="game.pause()"
      >
        <DrivingIcon name="pause" />
      </button>
    </section>
    <div v-if="!cockpit" class="hud-map" v-bind="item('map')">
      <TrackMap :index="hud.track.index" :race="race" :pulse="hud.frame" />
      <ElevationProfile v-if="hud.track.course.id === 'aurora'" :track="hud.track" :distance="hud.metres" />
      <div class="road-info">
        <ZapOff v-if="race.storm" />
        <Flag v-else />
        {{ hud.rift ? t('距终点', 'To finish') : label(race.storm ? '危险模式' : hud.track.course.name) }}
        <span v-if="race.elimination">{{ t('第 ' + hud.lap + ' 圈', 'Lap ' + hud.lap) }}</span>
        <span v-else>{{ (hud.distance / 1000).toFixed(2) }} km</span>
      </div>
    </div>
    <div
      class="instrument"
      v-bind="item('instrument')"
      :class="{ 'show-nitro': messages.fuel || hud.draft || hud.boost }"
    >
      <Tacho
        :speed="hud.speed"
        :rpm="cockpit ? undefined : hud.rpm"
        :gear="hud.gear"
        :direct-drive="isHoverBike(race.player.model)"
        :charge="hud.charge"
        :boost="hud.boost"
        :draft="hud.draft"
        :fuel="messages.fuel?.detail"
      />
    </div>
    <div
      v-if="ready"
      class="ready"
      v-bind="item('ready')"
      :class="{ start: !count, window: count === 1 && (hud.signal === 'press' || hud.signal === 'held') }"
    >
      <div class="start-lights"><i v-for="n in 3" :key="n" :class="{ lit: n <= 4 - count }"></i></div>
      <b :key="count">{{ count || 'GO' }}</b>
      <div v-if="count" class="launch-hint">
        <i v-if="count === 1" :style="{ transform: 'scaleX(' + (1 - state.countdown) + ')' }"></i>
        {{ launchHints[hud.signal] }}
      </div>
      <div v-else-if="messages.skill" class="launch-hint" :class="{ perfect: messages.skill.priority > 1 }">
        {{ messages.skill.text }} · {{ messages.skill.detail }}
      </div>
    </div>
    <div v-if="showCoach" class="draft-coach" v-bind="item('coach')">
      <Wind />
      <span>{{ t('尾流练习', 'Slipstream') }}</span>
      <b>{{ hud.lesson }}</b>
      <button
        v-if="hud.practice !== 'passed'"
        :inert="!!preview"
        :aria-label="t('跳过练习', 'Skip practice')"
        :title="t('跳过练习', 'Skip practice') + (state.device === 'pad' ? ' (↑)' : ' (H)')"
        aria-keyshortcuts="H"
        @click="state.skipped = true"
      >
        <kbd v-if="!touch">{{ state.device === 'pad' ? '↑' : 'H' }}</kbd>
        <DrivingIcon v-else name="skip" />
        <span>{{ t('跳过', 'Skip') }}</span>
      </button>
    </div>
    <DriveControls
      :touch="touch"
      :online="race.online"
      :editing="editing"
      :starting="!preview && count > 0"
      :launch="count === 1 && hud.signal === 'press'"
      :boost="hud.practice === 'boost'"
      :charge="hud.charge"
      :wrong="hud.wrong"
      :reverse="hud.gear < 0"
    />
  </main>
</template>
<style>
.hud {
  --pad: max(var(--edge), 3vw, env(safe-area-inset-left), env(safe-area-inset-right));
  --key-size: max(40px, 48 * var(--u));
  --key-gap: max(6px, 8 * var(--u));
  --key-baseline: max(var(--edge), env(safe-area-inset-bottom));
  --pedal-width: clamp(54px, min(9vw, 14vh), 88px);
  --pedal-height: clamp(50px, min(9vw, 14vh), 78px);
  color: #f8faff;
  pointer-events: none;
  text-shadow: 0 2px 8px #050812c7;
  background: linear-gradient(180deg, #020512a3, transparent 23%, transparent 70%, #02051080);
  font-weight: 650;
}
.hud button {
  pointer-events: auto;
}
.control-area,
.hud-area {
  position: absolute;
  inset: max(5px, env(safe-area-inset-top)) max(5px, env(safe-area-inset-right))
    max(5px, env(safe-area-inset-bottom)) max(5px, env(safe-area-inset-left));
  pointer-events: none;
}
.control-area {
  top: var(--layout-top);
}
.hud [data-control] {
  opacity: var(--control-opacity, 1);
}
.hud button:not(:disabled):active {
  scale: 1;
}
.driver-tags {
  position: absolute;
  inset: 0;
  /* Fade the group once so overlapping tags still let the road show through. */
  opacity: 0.68;
}
.driver-tag {
  position: absolute;
  top: 0;
  left: 0;
  display: flex;
  align-items: center;
  gap: 0.42em;
  max-width: clamp(96px, 20vw, 168px);
  height: 1.65em;
  padding: 0 0.78em 0 0.45em;
  border-left: 3px solid;
  background: linear-gradient(105deg, #05091970, #101b3640);
  text-shadow: 0 1px 3px #020616;
  clip-path: polygon(0 0, 100% 0, calc(100% - 0.34em) 100%, 0 100%);
  font-size: clamp(12px, 1.9vh, 16px);
  font-weight: 740;
  white-space: nowrap;
}
.driver-tag b {
  font: 900 italic 1em var(--display);
  color: #cee0f8;
}
.driver-tag bdi {
  max-width: 6em;
  overflow: hidden;
  text-overflow: ellipsis;
}
.hud-rank,
.hud-tr,
.hud-map,
.instrument,
.draft-coach,
.ready,
.hud-progress {
  position: absolute;
}
.hud-rank {
  top: var(--edge);
  left: var(--pad);
}
.hud-rank :is([data-control='rank'], [data-control='drift']) {
  width: max-content;
}
.rift-lap {
  display: flex;
  align-items: center;
  gap: 0.4em;
  width: max-content;
  padding: 0.18em 0.92em 0.18em 0.38em;
  margin-top: 0.3em;
  font-size: max(12px, calc(15 * var(--u)));
  background: linear-gradient(110deg, #2b1b4ff2, #100e29c2);
  clip-path: var(--corners);
  white-space: nowrap;
}
.rift-lap svg {
  width: 1.25em;
  height: 1.25em;
  color: var(--rift);
}
.rift-lap b {
  min-width: 2.2em;
  font: 700 1em var(--mono);
  color: var(--rift);
  text-align: right;
}
.rift .rankings {
  margin-top: calc(8 * var(--u));
}
.race-line span.rift-marker {
  background: #261440;
  border-inline: 2px solid var(--rift);
  box-shadow: 0 0 6px #a562ffca;
  width: max(6px, calc(8 * var(--u)));
  height: max(10px, calc(13 * var(--u)));
  transform: translate(-50%, -50%) skew(-17deg);
}
.race-line span.rift-marker.crossed {
  background: var(--acid);
  border-color: #24311a;
  box-shadow: none;
}
@media (max-width: 790px), (max-height: 500px) {
  .rift-lap:lang(en) {
    font: 700 14px/1.12 var(--condensed);
  }
  .rift-lap:lang(en) b {
    font-size: 12px;
  }
}
.dream-lap,
.dream-lap span {
  display: flex;
  align-items: center;
  gap: 0.35em;
}
.dream-lap {
  width: max-content;
  font-size: max(12px, 16 * var(--u));
  margin-top: 0.33em;
  background: linear-gradient(100deg, #08112bee, #08112b8f);
  padding: 0.08em 0.87em 0.08em 0.32em;
  clip-path: var(--corners);
}
.dream-lap svg {
  height: 1.8em;
  color: #55ffdb;
}
.dream-lap b {
  font: 700 italic 1em var(--display);
  min-width: 2.4em;
}
.dream-lap strong {
  transform: skewX(-8deg);
}
.dream-lap span {
  margin-left: 0.35em;
  border-left: 1px solid var(--line);
  padding-left: 0.65em;
  font: 700 1em var(--display);
}
.dream-lap span svg {
  width: 1em;
  height: 1em;
}
.dream .rankings {
  margin-top: calc(9 * var(--u));
  /* Keep SORA and BLAZE readable beside a distance on compact gamepad layouts. */
  max-width: max(136px, 204 * var(--u));
}
@media (max-height: 520px), (max-width: 650px) {
  .dream .counters b {
    font-size: calc(44 * var(--u));
  }
  .dream-lap {
    font-size: 11px;
    margin-top: 2px;
  }
  .dream-lap:lang(en) strong {
    font-family: var(--condensed);
  }
}
.counters {
  display: flex;
  align-items: flex-start;
  gap: calc(22 * var(--u));
}
.counters > div,
.solo-figure {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: calc(6 * var(--u));
  min-width: calc(86 * var(--u));
  position: relative;
}
.counters > div {
  width: calc(86 * var(--u));
}
.counters > div + div:before {
  content: '';
  position: absolute;
  left: calc(-16 * var(--u));
  top: 16%;
  bottom: 6%;
  width: 1px;
  background: #fcffff52;
  transform: skewX(-13deg);
}
.solo-figure {
  display: block;
}
.counters small,
.solo-figure small {
  width: 100%;
  display: block;
  letter-spacing: 0.28em;
  font-size: max(12px, calc(14 * var(--u)));
  line-height: 1.2;
  padding-left: calc(7 * var(--u));
}
.counters b,
.solo-figure b {
  font: 900 italic calc(54 * var(--u)) / 0.96 var(--display);
  color: var(--acid);
}
.counters > div + div b {
  color: white;
}
.counters em,
.solo-figure em {
  color: #e0e5f3;
  font: 700 italic calc(22 * var(--u)) var(--display);
  letter-spacing: 0.01em;
}
.rankings {
  display: grid;
  gap: calc(3 * var(--u));
  margin-top: calc(21 * var(--u));
  max-width: calc(204 * var(--u));
}
.rankings > div {
  display: flex;
  height: calc(31 * var(--u));
  align-items: center;
  padding: 0 calc(14 * var(--u)) 0 calc(9 * var(--u));
  background: linear-gradient(90deg, #05091ace, #09102573);
  clip-path: polygon(0 0, 100% 0, 96% 100%, 0 100%);
  font:
    700 italic max(12px, calc(15 * var(--u))) var(--display),
    var(--ui);
  gap: 0.76em;
}
.rankings i {
  font-weight: 900;
  opacity: 0.85;
}
.rankings span {
  max-width: calc(98 * var(--u));
  text-overflow: ellipsis;
  overflow: hidden;
  white-space: nowrap;
}
.rankings small,
.rankings .you {
  flex-shrink: 0;
  margin-left: auto;
  font:
    500 max(10px, calc(11 * var(--u))) var(--mono),
    var(--ui);
}
.rankings .self {
  background: var(--acid);
  color: #090c14;
  text-shadow: none;
}
.rankings .talking:not(.self) {
  color: var(--acid);
}
/* Keep the entire team reachable, including touch layouts that normally
   hide the three-car standings. A button stays with its driver on overtakes. */
.hud .hud-rank .rankings.voice-ranks {
  --voice-row: clamp(32px, 4.6vh, 48px);
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  width: clamp(196px, 256 * var(--u), 345px);
  max-width: none;
  gap: 2px;
}
.hud.touch .hud-rank .voice-ranks {
  --voice-row: 44px;
}
.hud .rankings.voice-ranks > div {
  min-width: 0;
  height: var(--voice-row);
  padding: 0 0 0 max(5px, 8 * var(--u));
  gap: 0.5em;
  clip-path: polygon(0 0, 100% 0, calc(100% - 6px) 100%, 0 100%);
  background-color: #07101e9e;
}
.hud .rankings.voice-ranks > .self {
  background: var(--acid);
}
.hud .rankings.voice-ranks > div:not(:has(button)) {
  padding-right: 1em;
}
.rankings.voice-ranks span {
  max-width: none;
  min-width: 0;
}
@media (min-aspect-ratio: 27/25) and (max-height: 565px) {
  .hud .rankings.voice-ranks small {
    display: none;
  }
  .rankings.voice-ranks button {
    margin-left: auto;
  }
  .hud .hud-rank .rankings.voice-ranks {
    --voice-row: clamp(26px, calc(20vh - 40px - var(--rank-offset, 0px)), 40px);
    width: min(27vw, 158px);
    margin-top: 6px;
  }
  .hud.touch:is(.dream, .rift) .voice-ranks {
    --rank-offset: 4px;
  }
  .hud .hud-rank .rankings.voice-ranks:not(:has(> div:nth-child(4))) {
    --voice-row: clamp(28px, calc(33vh - 60px), 42px);
  }
}
@media (min-aspect-ratio: 27/25) and (max-height: 345px) {
  .hud .hud-rank .rankings.voice-ranks {
    --voice-row: clamp(24px, calc(20vh - 34px - var(--rank-offset, 0px)), 28px);
    max-height: max(48px, calc(100vh - 158px - 6 * var(--rank-offset, 0px)));
    overflow-y: auto;
    overflow-x: hidden;
    scrollbar-width: none;
    pointer-events: auto;
    touch-action: pan-y;
  }
  .hud .voice-ranks .rank-mute {
    touch-action: pan-y;
  }
}
@media (orientation: landscape) and (max-height: 259px) {
  .hud .hud-rank .rankings.voice-ranks {
    --voice-row: clamp(24px, calc(20vh - 23px), 28px);
    max-height: max(40px, calc(100vh - 106px - 6 * var(--rank-offset, 0px)));
  }
  .hud.touch:not(.cockpit):has(.rankings.voice-ranks) .instrument {
    left: auto;
    right: var(--tool-right);
    top: calc(21vh + 48px);
    transform-origin: top right;
  }
}
@media (orientation: landscape) and (max-height: 214px) {
  .hud.touch:not(.cockpit):has(.rankings.voice-ranks) .instrument {
    top: 94px;
    right: calc(var(--tool-right) + 48px);
  }
}
@media (orientation: landscape) and (min-width: 640px) and (max-height: 259px) {
  .hud.touch:not(.cockpit):has(.rankings.voice-ranks) .instrument {
    right: calc(var(--tool-right) + 96px);
  }
}
@media (orientation: landscape) and (max-width: 450px) and (max-height: 259px) {
  .hud.dream.touch:has(.voice-ranks) .unit {
    top: 65%;
  }
}
.time-gap,
.target-goal {
  display: flex;
  align-items: center;
  gap: 0.62em;
  background: #0a1025bf;
  margin-top: calc(14 * var(--u));
  font:
    700 max(12px, calc(15 * var(--u))) var(--mono),
    var(--ui);
  padding: 0.44em 0.71em;
  color: #ffc55e;
}
.time-gap {
  color: #ff668a;
}
.time-gap.ahead {
  color: var(--acid);
}
.target-goal svg {
  width: 1em;
  height: 1em;
}
.hud-tr {
  z-index: 2;
  right: var(--pad);
  top: var(--edge);
  display: flex;
  align-items: flex-start;
  gap: calc(20 * var(--u));
}
.timing {
  text-align: right;
  display: grid;
  gap: calc(6 * var(--u));
  font-variant-numeric: tabular-nums;
}
.race-clock {
  font: 900 italic calc(31 * var(--u)) var(--display);
  letter-spacing: 0.017em;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.34em;
}
.race-clock svg {
  width: 0.76em;
  height: 0.76em;
  color: var(--acid);
}
.timing span {
  font-size: max(12px, calc(14 * var(--u)));
  letter-spacing: 0.08em;
  color: #edf0ff;
}
.timing b {
  display: inline-block;
  margin-left: calc(6 * var(--u));
  font: 700 max(13px, calc(15 * var(--u))) var(--mono);
  letter-spacing: 0.01em;
}
.hud-map {
  /* Share the top inset with the counters and stop before the progress bar. */
  --map-left: calc(var(--pad) + max(224 * var(--u), 150px));
  --map-size: min(183 * var(--u), 34vw - var(--map-left));
  top: var(--edge);
  left: var(--map-left);
  width: max-content;
}
.hud-map .track-map {
  display: block;
  width: var(--map-size);
  height: var(--map-size);
}
.hud-map:before {
  content: '';
  position: absolute;
  inset: -30%;
  background: radial-gradient(closest-side, #02051188, transparent);
  z-index: -1;
}
.hud-map .elevation {
  width: var(--map-size);
  filter: drop-shadow(0 1px 3px #010810);
}
@media (max-height: 620px), (max-aspect-ratio: 27/25) {
  .hud:not(.touch) .hud-map .elevation,
  .hud-map .elevation .road-grade {
    display: none;
  }
}
@media (max-height: 375px) {
  .hud-map .elevation {
    display: none;
  }
}
.road-info {
  display: flex;
  align-items: center;
  gap: 0.34em;
  font-size: max(11px, calc(13 * var(--u)));
  letter-spacing: 0.04em;
  white-space: nowrap;
  justify-content: center;
  margin-top: calc(8 * var(--u));
}
.road-info svg {
  width: 1.23em;
  height: 1.23em;
  fill: var(--acid);
}
.road-info span {
  font: 700 max(11px, calc(13 * var(--u))) var(--mono);
  color: #d9e5fb;
  margin-left: calc(5 * var(--u));
}
.instrument {
  right: calc(var(--pad) - 25 * var(--u));
  bottom: calc(var(--edge) - 5 * var(--u));
}
.hud-progress {
  top: calc(var(--edge) + 12 * var(--u));
  width: min(31vw, 413 * var(--u));
  left: 50%;
  transform: translateX(-50%);
}
.race-line {
  height: calc(4 * var(--u));
  background: #d1dcfa57;
  position: relative;
  box-shadow: 0 1px 6px #0a0d1c90;
}
.fps {
  position: absolute;
  left: 50%;
  bottom: calc(100% + max(4px, 8 * var(--u)));
  transform: translateX(-50%);
  color: var(--acid);
  white-space: nowrap;
  font: 700 clamp(10px, 13 * var(--u), 15px) / 1 var(--mono);
}
.race-line i {
  display: block;
  width: 100%;
  height: 100%;
  transform-origin: left;
  background: var(--acid);
}
.race-line span,
.race-line em {
  position: absolute;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 2px;
  height: calc(12 * var(--u));
  background: #fff7;
}
.race-line em {
  width: calc(9 * var(--u));
  height: calc(9 * var(--u));
  background: var(--acid);
  box-shadow: 0 0 9px #e4ff44bd;
  transform: translate(-50%, -50%) rotate(45deg);
}
.race-line svg {
  position: absolute;
  left: calc(100% + 10 * var(--u));
  top: 50%;
  transform: translateY(-50%);
  height: calc(18 * var(--u));
  width: calc(18 * var(--u));
}
.draft-coach,
.ready {
  left: 50%;
  transform: translateX(-50%);
}

.notice,
.turn {
  display: flex;
  align-items: center;
  gap: 0.6em;
  padding: calc(7 * var(--u)) calc(21 * var(--u));
  background: #0b1024ce;
  clip-path: polygon(7% 0, 100% 0, 93% 100%, 0 100%);
  border-bottom: 2px solid var(--acid);
  font-size: max(13px, calc(17 * var(--u)));
  animation: slideup 0.2s var(--ease);
}
.notice span,
.turn b {
  font: 900 italic 1.18em var(--display);
  color: var(--acid);
}
.race-status {
  max-width: 78vw;
  white-space: normal;
  text-align: center;
}
.turn b {
  font-size: 1.52em;
  color: white;
}
.turn svg {
  width: 1.6em;
  height: 1.6em;
  stroke-width: 3;
  color: var(--acid);
}
.turn.wrong {
  border-color: #ff5371;
  background: #8e1422d4;
}
.turn.wrong svg {
  color: #fffded;
}
.turn.wrong span {
  display: flex;
  align-items: center;
  gap: 0.3em;
  padding-left: 0.6em;
  border-left: 1px solid #fff6;
}
.turn.wrong span svg {
  width: 1.2em;
  height: 1.2em;
  stroke-width: 2.4;
}
.turn.wrong:is(:hover, :focus-visible) {
  background-color: #b71632;
  border-color: white;
}
.touch .turn.wrong {
  min-height: 44px;
}
.drifting {
  display: flex;
  align-items: baseline;
  gap: 0.7em;
  font: 900 italic calc(38 * var(--u)) var(--display);
  position: relative;
}
.drifting b {
  font-weight: 900;
}
.drifting em {
  color: var(--acid);
  font-size: 0.81em;
}
.drifting i {
  background: var(--acid);
  width: 100%;
  height: 3px;
  transform-origin: left;
  position: absolute;
  bottom: -3px;
  box-shadow: 0 0 6px #000;
}
.ready {
  top: 20.5%;
  display: grid;
  justify-items: center;
  gap: calc(7 * var(--u));
  filter: drop-shadow(0 7px 19px #050717c4);
}
.ready b {
  font: 900 italic calc(119 * var(--u)) / 1 var(--display);
  animation: launch 0.8s var(--ease) both;
}
.start-lights {
  display: flex;
  gap: calc(9 * var(--u));
  transform: skewX(-15deg);
  padding: calc(6 * var(--u));
  background: #090d18cc;
}
.start-lights i {
  height: calc(10 * var(--u));
  width: calc(49 * var(--u));
  background: #e7efff2e;
}
.start-lights i.lit {
  background: #ff334f;
  box-shadow: 0 0 16px #ff3555;
}
.start .start-lights i {
  background: var(--acid);
  box-shadow: 0 0 14px #d4ff20;
}
.ready.start b {
  color: var(--acid);
}
@keyframes launch {
  from {
    transform: scale(1.38);
    opacity: 0.2;
  }
  to {
    transform: scale(1);
    opacity: 1;
  }
}
.touch .instrument {
  bottom: calc(2 * var(--pedal-height) + max(22px, env(safe-area-inset-bottom)) + 26px);
  transform-origin: bottom right;
  scale: 0.72;
}
.touch .road-info,
.touch .rankings {
  display: none;
}
.pace-stack {
  position: absolute;
  top: max(13px, calc(21 * var(--u)));
  left: 50%;
  transform: translateX(-50%);
  display: grid;
  justify-items: center;
  gap: max(5px, calc(8 * var(--u)));
  width: max-content;
  white-space: nowrap;
}
.turn {
  --signal: var(--acid);
  border-color: var(--signal);
  background: linear-gradient(105deg, #080e22f0, #0a1026d4);
  line-height: 1.25;
}
.turn.bend-2 {
  --signal: #ffc841;
}
.turn.bend-3 {
  --signal: #ff6471;
}
.turn:not(.wrong) svg {
  color: var(--signal);
}
.turn b {
  margin-right: -0.2em;
  min-width: 1.8em;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.event-call,
.cut-warning,
.duel-gap,
.draft-coach,
.launch-hint {
  background: linear-gradient(100deg, #070b1aee, #10182ad6);
  display: flex;
  width: max-content;
  align-items: center;
  gap: 0.62em;
  padding: 0.42em 0.8em;
  font-size: max(12px, calc(15 * var(--u)));
  white-space: nowrap;
  line-height: 1.25;
  font-variant-numeric: tabular-nums;
}
.event-call,
.duel-gap,
.cut-warning {
  border-left: 3px solid var(--acid);
  animation: slideup 0.16s var(--ease);
}
.skill-call:not(.success) {
  border-color: #96a7c3;
  color: #d7e0ef;
}
.event-call b,
.skill-call.success strong,
.duel-gap.ahead b {
  color: var(--acid);
}
.cut-warning {
  border-color: #ffb344;
  font-weight: 700;
}
.cut-warning svg {
  height: 1.3em;
  width: 1.3em;
  color: #ffb344;
}
.cut-warning.danger {
  border-color: #ff4460;
  background: #80172def;
}
.power-call {
  color: var(--amber);
  border-color: currentColor;
}
.power-call svg {
  height: 1.2em;
  width: 1.2em;
}
.storm .road-info svg {
  color: var(--amber);
  fill: none;
}
.duel-gap:not(.ahead) {
  border-color: #ff6471;
}
.duel-gap:not(.ahead) b {
  color: #ff8890;
}
.counters .cut-timer {
  display: grid;
  grid-template-columns: max-content max-content;
  width: auto;
  gap: calc(6 * var(--u)) 0.3em;
}
.cut-timer small {
  grid-column: span 2;
  letter-spacing: 0.1em;
  white-space: nowrap;
}
.counters .cut-timer.urgent b,
.cut-timer.urgent em {
  color: #ff7181;
}
.duel-gap,
.pass-call,
.drift-area:not(:empty) {
  margin-top: max(5px, calc(10 * var(--u)));
}
.drift-area {
  width: max-content;
}
.drifting {
  gap: 0.32em;
  text-shadow: 0 2px 5px #05091a;
}
.drift-area small {
  display: block;
  margin-top: 0.65em;
  color: #fff;
  background: #080f23db;
  font-size: max(11px, calc(14 * var(--u)));
  padding: 0.28em 0.56em;
}
.launch-hint {
  position: relative;
  padding: 0.62em 1.1em;
  letter-spacing: 0.05em;
}
.launch-hint i {
  position: absolute;
  bottom: 0;
  height: 3px;
  background: #ffbe32;
  left: 0;
  width: 100%;
  transform-origin: left;
}
.ready.window .start-lights i:last-child {
  background: #ffca32;
  box-shadow: 0 0 18px #ffca32;
}
.ready.window .launch-hint,
.launch-hint.perfect {
  background: #ffca32;
  color: #06091a;
  text-shadow: none;
}
.launch-hint.perfect {
  background: var(--acid);
}
.draft-coach {
  bottom: calc(37 * var(--u));
  border-bottom: 2px solid var(--ice);
  padding: 0.1em 0.4em 0.1em 0.9em;
  min-height: 36px;
}
.draft-coach svg {
  width: 1.4em;
  height: 1.4em;
}
.draft-coach > span,
.draft-coach svg {
  color: var(--ice);
}
.draft-coach button {
  padding: 0.45em 0.62em;
  color: #e2eaff;
  border-left: 1px solid var(--line);
  display: flex;
  align-items: center;
  gap: 0.4em;
}
.draft-coach button:hover {
  color: var(--acid);
}
.draft-coach kbd {
  font-size: 0.82em;
}
/* Keep mirrors and the dashboard map clear. Show the extra meter while
   charging or accelerating under boost, even after leaving the slipstream. */
.cockpit .instrument:not(.show-nitro),
.cockpit .timing > span {
  display: none;
}
.cockpit .tacho {
  height: calc(60 * var(--u));
}
.cockpit .tacho :is(.speed, .gear, .unit) {
  display: none;
}
.cockpit .tacho .nitro {
  background: #060a18ce;
  padding: 0.45em 0.8em;
}
.cockpit .draft-coach {
  left: auto;
  right: var(--pad);
  transform: none;
  bottom: calc(var(--edge) + 70 * var(--u));
}
.touch .draft-coach button {
  min-height: 44px;
  min-width: 44px;
}
.touch .draft-coach button svg {
  color: currentColor;
}
.hud-tr button {
  width: var(--key-size);
  height: var(--key-size);
  border-radius: 5px;
}
.touch .hud-tr button {
  min-height: 44px;
  min-width: 44px;
}
.hud:not(.touch, .cockpit) .draft-coach {
  bottom: calc(var(--key-baseline) + var(--key-size) + var(--key-gap));
}
.hud:lang(en) :is(.counters, .solo-figure) small {
  letter-spacing: 0.08em;
}
@media (max-width: 820px), (max-height: 520px) {
  .hud:lang(en) :is(.duel-gap, .event-call, .cut-warning, .launch-hint, .turn, .draft-coach, .drift-area small) {
    font-family: var(--condensed);
    font-weight: 700;
    letter-spacing: 0.02em;
  }
  .hud:lang(en) .draft-coach > span {
    display: none;
  }
  .hud:lang(en) .draft-coach b {
    max-width: 10em;
    white-space: normal;
    text-wrap: balance;
  }
}
</style>
