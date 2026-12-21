<script setup lang="ts">
import { computed, nextTick, watch } from 'vue'
import {
  Check,
  CloudRain,
  Factory,
  LockKeyhole,
  MountainSnow,
  Orbit,
  Route,
  Sunrise,
  Sunset,
  Undo2,
  Zap,
} from '@lucide/vue'
import { label, lapsText, t } from '../i18n'
import { describe, sameSetup } from '../net/client'
import { courseIds, defaultSetup, type Setup } from '../net/protocol'
import { courses, coursesFor, dreamLaps, standardCourses, trackCover } from '../game/catalog'
import { focusPrimary } from '../game/controls'
import { trackFor } from '../game/track'
import { two } from '../game/math'
import TrackMap from './TrackMap.vue'
import ElevationProfile from './ElevationProfile.vue'
import Flag from './Flag.vue'
import DreamSurface from './DreamSurface.vue'
import DangerSwitch from './DangerSwitch.vue'

const props = defineProps<{
  setup: Setup
  disabled: boolean
  aurora?: boolean
  danger?: boolean
  official?: Setup
  circuitLaps?: Setup['laps']
  suggestions?: { setup: Setup; names: string[] }[]
}>()
const emit = defineEmits<{ change: [setup: Setup] }>()
const modes = ['race', 'dream'] as const
const laps = [1, 2, 3] as const
const weather = [CloudRain, Sunset, Factory, Sunrise, MountainSnow]
const tracks = computed(() => (props.aurora ? coursesFor(props.setup.mode) : standardCourses))
const index = computed(() => courseIds.indexOf(props.setup.courseId))
const course = computed(() => courses[index.value])
const track = computed(() => trackFor(index.value, props.setup.mode === 'dream'))
const level = computed(
  () =>
    [t('入门', 'Rookie'), t('进阶', 'Advanced'), t('挑战', 'Hard'), t('极限', 'Extreme')][course.value.level - 1]
)
const changed = computed(() => props.official && !sameSetup(props.setup, props.official))

// Visiting Dream and switching straight back preserves a circuit-only pick.
// A deliberate change to a different shared track supersedes that pick.
let lastShared =
  props.official && props.official.courseId !== 'aurora' ? props.official.courseId : defaultSetup.courseId
let returnToAurora = false
let returnToDanger = false
let lastLaps = props.circuitLaps ?? (props.official?.mode === 'race' ? props.official.laps : defaultSetup.laps)
watch(
  () => props.setup,
  setup => {
    if (setup.mode === 'race') lastLaps = setup.laps
    if (setup.courseId !== 'aurora') lastShared = setup.courseId
  },
  { immediate: true }
)
function choose(pick: Setup) {
  if (props.disabled || sameSetup(pick, props.setup)) return
  returnToAurora = pick.mode === 'dream' && pick.courseId === lastShared && props.setup.courseId === 'aurora'
  returnToDanger = returnToAurora && !!props.setup.danger
  const next = { ...pick }
  if (next.courseId !== 'aurora' || !props.danger) delete next.danger
  emit('change', next)
}
function switchMode(mode: Setup['mode']) {
  if (mode === props.setup.mode) return
  if (mode === 'dream') choose({ mode, courseId: lastShared, laps: dreamLaps })
  else
    choose({
      mode,
      courseId: props.aurora && returnToAurora ? 'aurora' : props.setup.courseId,
      laps: lastLaps,
      danger: returnToDanger || undefined,
    })
}
function restore() {
  if (!props.official) return
  choose(props.official)
  // The restore button becomes disabled once its choice is applied.
  void nextTick(focusPrimary)
}
</script>

<template>
  <div class="net-settings">
    <div class="setup-board">
      <section class="setup-preview" :class="{ storm: setup.danger }" aria-live="polite">
        <img :src="trackCover(index, setup.danger)" alt="" draggable="false" />
        <div class="setup-index" aria-hidden="true">
          <b>{{ two(index + 1) }}</b>
          / {{ two(tracks.length) }}
          <i></i>
          {{ t(course.en, 'TRACK') }}
        </div>
        <TrackMap :index="index" />
        <ElevationProfile v-if="course.id === 'aurora'" :track="track" />
        <h2>{{ label(course.name) }}</h2>
        <div class="setup-stats">
          <span>
            <component :is="weather[index]" aria-hidden="true" />
            {{ setup.danger ? t('断电 · 暴雪', 'Blackout · Blizzard') : label(course.label) }}
          </span>
          <span>
            <Route aria-hidden="true" />
            {{ (track.length / 1000).toFixed(2) }} {{ t('km / 圈', 'km / lap') }}
          </span>
          <span class="setup-level">
            <i v-for="n in 4" :key="n" :class="{ lit: n <= course.level }"></i>
            {{ level }}
          </span>
          <span v-if="course.id === 'aurora'" class="setup-exclusive">{{ t('仅街头竞速', 'Circuit only') }}</span>
        </div>
      </section>

      <div class="net-tracks" role="group" :aria-label="t('地图', 'Track')">
        <button
          v-for="({ id, name }, i) in tracks"
          :key="id"
          :disabled="disabled"
          :aria-label="label(name)"
          :aria-pressed="setup.courseId === id"
          :data-default="setup.courseId === id || undefined"
          @click="choose({ ...setup, courseId: id })"
        >
          <img :src="trackCover(i, setup.danger)" alt="" draggable="false" />
          <i>
            <Check v-if="setup.courseId === id" />
            {{ two(i + 1) }}
          </i>
          <span>{{ label(name) }}</span>
        </button>
      </div>

      <section class="setup-rules">
        <button
          v-if="official"
          class="setup-official"
          :class="{ changed }"
          :disabled="disabled || !changed"
          :title="changed ? t('恢复本场设置', 'Restore room settings') : undefined"
          @click="restore"
        >
          <span>{{ t('本场', 'Room') }}</span>
          <b>{{ describe(official) }}</b>
          <Undo2 v-if="changed" />
          <Check v-else />
        </button>
        <div class="setup-choices">
          <div class="setup-group">
            <h3>{{ t('比赛模式', 'Race mode') }}</h3>
            <div class="setup-options" role="group" :aria-label="t('模式', 'Mode')">
              <button
                v-for="mode in modes"
                :key="mode"
                :disabled="disabled"
                :aria-pressed="setup.mode === mode"
                @click="switchMode(mode)"
              >
                <component :is="mode === 'race' ? Flag : Orbit" aria-hidden="true" />
                {{ label(mode === 'race' ? '街头竞速' : '梦境赛车') }}
              </button>
            </div>
          </div>
          <div class="setup-group">
            <h3>
              {{ t('比赛圈数', 'Laps') }}
              <span>{{ t('全程', 'Total') }} {{ ((track.length * setup.laps) / 1000).toFixed(2) }} km</span>
            </h3>
            <div v-if="setup.mode === 'race'" class="setup-options" role="group" :aria-label="t('圈数', 'Laps')">
              <button
                v-for="n in laps"
                :key="n"
                :disabled="disabled"
                :aria-pressed="setup.laps === n"
                @click="choose({ ...setup, laps: n })"
              >
                {{ lapsText(n) }}
              </button>
            </div>
            <div v-else class="net-lock">
              <LockKeyhole />
              {{ t('固定 3 圈', '3 laps locked') }}
              <DreamSurface v-for="angle in [0, 90, 180]" :key="angle" :angle="angle" />
            </div>
          </div>
          <p v-if="setup.mode === 'dream'" class="net-dream-hint">{{ label(course.dreamHint) }}</p>
          <DangerSwitch
            v-else-if="course.id === 'aurora'"
            :active="setup.danger"
            :disabled="disabled"
            :unavailable="!danger"
            @change="choose({ ...setup, danger: $event || undefined })"
          />
          <p v-else-if="!aurora" class="setup-hint">
            <LockKeyhole />
            {{
              t(
                '极光山口需要服务器和所有车手支持。',
                'Aurora Pass requires support from the server and all drivers.'
              )
            }}
          </p>
          <p v-else class="setup-hint">
            <Zap />
            {{ t('加速带', 'Boost pads') }} × {{ track.pads.length }} ·
            {{ t('车辆互不碰撞，无尾流', 'No contact or drafting') }}
          </p>
        </div>
      </section>

      <section v-if="suggestions?.length" class="net-suggestions">
        <h3>
          {{ t('队友预选', 'Team picks') }}
          <small>{{ t('选择后预览', 'Pick to preview') }}</small>
        </h3>
        <div>
          <button
            v-for="pick in suggestions"
            :key="describe(pick.setup)"
            :disabled="disabled"
            :aria-pressed="sameSetup(setup, pick.setup)"
            :title="pick.names.join(' · ')"
            @click="choose(pick.setup)"
          >
            <b>{{ describe(pick.setup) }}</b>
            <small>
              <span>× {{ pick.names.length }}</span>
              {{ pick.names.join(' · ') }}
            </small>
          </button>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.net-settings {
  flex: 1 1 0;
  min-height: 0;
  min-width: 0;
  overflow: auto;
  overscroll-behavior: contain;
  container: room-setup / size;
}
.net-settings .setup-board button:focus {
  outline-offset: 1px;
}
.setup-preview.storm .setup-stats span:first-child {
  color: var(--amber);
}
.setup-board {
  --space: clamp(8px, 2.1cqh, 24px);
  --pad: clamp(14px, 2.1cqw, 44px);
  --target: max(48px, calc(54 * var(--u)));
  min-height: 100%;
  display: grid;
  grid-template:
    'preview rules' minmax(190px, 1fr)
    'tracks tracks' clamp(72px, 20cqh, 14cqw)
    / minmax(0, 1.45fr) minmax(326px, 1fr);
  gap: var(--space);
  padding: 5px;
}
.setup-preview,
.net-tracks button {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  background: #101b32;
  text-shadow: 0 2px 10px #040818;
}
.setup-preview img,
.net-tracks img,
.setup-preview::after,
.net-tracks button::after {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: -2;
  object-fit: cover;
}
.setup-preview::after,
.net-tracks button::after {
  content: '';
  z-index: -1;
  box-shadow: inset 0 0 0 1px #e0edff36;
  background:
    linear-gradient(0deg, #060b1bfa, #060b1ba8 25%, transparent 66%),
    linear-gradient(180deg, #070d20ba, transparent 44%);
}
.setup-preview {
  grid-area: preview;
  padding: var(--pad);
  display: flex;
  flex-direction: column;
  justify-content: end;
  gap: clamp(6px, 1.5cqh, 18px);
}
.setup-index,
.setup-stats,
.setup-stats span,
.setup-options button,
.net-lock,
.setup-hint,
.setup-official,
.net-tracks i,
.net-suggestions {
  display: flex;
  align-items: center;
  gap: 0.55em;
}
.setup-index {
  margin-bottom: auto;
  font: 900 italic max(13px, calc(16 * var(--u))) var(--display);
  color: var(--acid);
  letter-spacing: 0.07em;
}
.setup-index b {
  font-size: 1.34em;
}
.setup-index i {
  width: 2.2em;
  height: 1px;
  background: currentColor;
}
.setup-preview .track-map {
  position: absolute;
  top: var(--space);
  right: var(--space);
  width: min(33%, 34cqh);
  height: 65%;
  filter: drop-shadow(0 3px 9px #060914c2);
}
.setup-preview .elevation {
  display: none;
}
@container room-setup (min-width: 860px) and (min-height: 435px) {
  .setup-preview:has(.elevation) .track-map {
    height: 56%;
  }
  .setup-preview .elevation {
    display: block;
    position: absolute;
    right: var(--space);
    bottom: max(54px, 18%);
    width: min(33%, 34cqh);
    filter: drop-shadow(0 1px 3px #030818);
  }
}
.setup-board .setup-preview h2 {
  font-size: clamp(28px, 4.4cqw, 86px);
  line-height: 1.13;
  font-weight: 900;
  transform: skewX(-7deg);
  letter-spacing: 0.04em;
}
.setup-board .setup-preview h2:lang(en) {
  font: 900 italic clamp(28px, 4.4cqw, 86px) / 1.13 var(--display);
  transform: none;
  letter-spacing: 0;
}
.setup-stats {
  gap: 1.3em;
  font-size: max(14px, calc(17 * var(--u)));
  font-weight: 650;
  flex-wrap: wrap;
  row-gap: 0.27em;
}
.setup-stats svg,
.net-lock svg {
  width: 1.2em;
  height: 1.2em;
}
.setup-stats .setup-level {
  gap: 3px;
}
.setup-exclusive {
  color: var(--ice);
}
.setup-level i {
  height: 1em;
  width: 0.28em;
  transform: skewX(-16deg);
  background: #9aacca87;
}
.setup-level i.lit {
  background: var(--acid);
}
.setup-level i:last-child {
  margin-right: 0.4em;
}
.net-tracks {
  grid-area: tracks;
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: var(--space);
}
.net-tracks button {
  display: flex;
  align-items: end;
  padding: 0.62em 0.78em;
  text-align: left;
  font-size: max(16px, calc(21 * var(--u)));
  font-weight: 860;
}
.net-tracks i {
  position: absolute;
  top: 0;
  left: 0;
  padding: 0.24em 1em 0.24em 0.65em;
  background: #070d21d6;
  clip-path: polygon(0 0, 100% 0, calc(100% - 0.55em) 100%, 0 100%);
  font: 900 italic max(13px, calc(16 * var(--u))) var(--display);
}
.net-tracks i svg {
  height: 1em;
  width: 1em;
  stroke-width: 4;
}
.net-tracks img {
  transition:
    transform 0.29s var(--ease),
    opacity 0.18s;
  opacity: 0.7;
}
.net-tracks button[aria-pressed='true']::after {
  box-shadow: inset 0 0 0 3px var(--acid);
}
.net-tracks button[aria-pressed='true'] img {
  opacity: 1;
}
.net-tracks button[aria-pressed='true'] i {
  background: var(--acid);
  color: var(--dark);
  text-shadow: none;
}
.setup-rules {
  grid-area: rules;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: var(--pad);
  gap: var(--space);
  background: linear-gradient(124deg, #192843f5, #101b34de);
  border-top: 1px solid #9cb5e254;
}
.setup-choices {
  display: contents;
}
.setup-official {
  text-align: left;
  text-wrap: balance;
  color: var(--text);
  font-size: max(14px, calc(16 * var(--u)));
  min-height: var(--target);
  padding: 0.55em 0.75em;
  border-left: 3px solid var(--acid);
  background: #060c1e9e;
}
.setup-official:disabled {
  opacity: 1;
}
.setup-official span {
  color: var(--soft);
  white-space: nowrap;
}
.setup-official svg {
  margin-left: auto;
  color: var(--acid);
}
.setup-official.changed {
  border-color: var(--ice);
}
.setup-official.changed svg {
  color: var(--ice);
}
.setup-group h3,
.net-suggestions h3 {
  font-size: max(14px, calc(17 * var(--u)));
  white-space: nowrap;
}
.setup-group h3 {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 0.48em;
}
.setup-group h3 span,
.net-suggestions small {
  font-size: max(13px, calc(14 * var(--u)));
  color: var(--soft);
  font-weight: 540;
}
.setup-options {
  display: flex;
  gap: 6px;
}
.setup-options button,
.net-lock {
  flex: 1;
  min-height: var(--target);
  justify-content: center;
  background: #263752;
  font-size: max(15px, calc(18 * var(--u)));
  font-weight: 760;
  line-height: 1.25;
}
.setup-options button[aria-pressed='true'] {
  background: var(--acid);
  color: var(--dark);
}
.net-lock {
  color: var(--ice);
  background: #42edff12;
}
.net-lock .dream-surface {
  width: 1.8em;
  height: 1.8em;
}
.setup-hint svg {
  color: var(--acid);
}
.net-suggestions {
  grid-column: 1/-1;
  gap: var(--space);
}
.net-suggestions > div {
  display: flex;
  gap: max(6px, calc(8 * var(--u)));
  min-width: 0;
  overflow-x: auto;
  padding: 3px;
  margin: -3px;
}
.net-suggestions button {
  flex: 0 0 auto;
  min-height: var(--target);
  padding: 0.32em 0.6em;
  line-height: 1.32;
  text-align: left;
  background: #192843e6;
  border-left: 3px solid #526488;
  font-size: max(13px, calc(15 * var(--u)));
}
.net-suggestions button:lang(en) b {
  font: 700 max(15px, calc(17 * var(--u))) / 1.15 var(--condensed);
}
.net-suggestions button small {
  width: 0;
  min-width: 100%;
}
.net-suggestions button small span {
  color: var(--ice);
  border-right: 1px solid var(--line);
  padding-right: 0.5em;
  margin-right: 0.5em;
}
.net-suggestions button[aria-pressed='true'] {
  border-color: var(--acid);
}
.net-suggestions small {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  margin-top: 2px;
}
@media (hover: hover) {
  .net-tracks button:enabled:hover img {
    transform: scale(1.055);
    opacity: 1;
  }
  .setup-official:enabled:hover,
  .setup-options button:enabled:not([aria-pressed='true']):hover,
  .net-suggestions button:enabled:hover {
    background: #34496a;
  }
}
@container room-setup (max-width: 875px) or (max-height: 510px) {
  .setup-board {
    --target: 46px;
    --pad: 12px;
  }
  .setup-rules {
    gap: 8px;
  }
  .setup-group h3 {
    margin-bottom: 5px;
  }
  .setup-board .setup-rules p {
    font-size: 13px;
    line-height: 1.35;
  }
  .setup-stats {
    gap: 0.5em 1em;
  }
  .setup-official:lang(en) b {
    font: 700 16px/1.15 var(--condensed);
  }
}
/* Keep all tracks in two rows below the preview on portrait screens. */
@container room-setup ((max-width: 695px) and (min-height: 415px)) or (max-width: 435px) {
  .setup-board {
    --space: clamp(6px, 1.5cqh, 16px);
    grid-template:
      'preview' minmax(102px, 1fr)
      'tracks' clamp(100px, 23cqh, 216px)
      'rules' auto
      / minmax(0, 1fr);
    padding: 4px;
  }
  .net-tracks {
    grid-auto-flow: row;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 7px;
  }
  .net-tracks:has(> :nth-child(5)) {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }
  .net-tracks:has(> :nth-child(5)) button {
    grid-column: span 2;
  }
  .net-tracks:has(> :nth-child(5)) button:nth-child(n + 4) {
    grid-column: span 3;
  }
}
@container room-setup (max-width: 490px) or (max-height: 414px) {
  .setup-board {
    --target: 44px;
    --pad: 9px;
  }
  .setup-stats {
    font-size: 13px;
  }
  .setup-stats > span:first-child,
  .setup-stats:has(.setup-exclusive) .setup-level,
  .setup-group h3 {
    display: none;
  }
  .setup-official {
    font-size: 13px;
    padding: 4px 8px;
  }
  .setup-options button,
  .net-lock {
    font-size: 14px;
    gap: 0.3em;
  }
  .net-lock .dream-surface {
    width: 1.55em;
  }
  .net-suggestions h3:lang(en) {
    font: 700 15px var(--condensed);
  }
  .net-suggestions h3 small {
    display: none;
  }
}
@container room-setup (max-width: 360px) or (max-height: 358px) {
  .net-suggestions h3 {
    width: 2.35em;
    white-space: normal;
    flex: none;
    text-align: center;
    line-height: 1.14;
  }
}
@container room-setup (max-height: 414px) and (min-width: 436px) {
  .setup-board {
    --space: 6px;
    grid-template:
      'preview rules' minmax(102px, 1fr)
      'tracks tracks' clamp(48px, 22cqh, 95px)
      / minmax(0, 1fr) max(196px, 44%);
    padding: 4px;
  }
  .setup-rules {
    background: transparent;
    border: 0;
    padding: 0;
    gap: 6px;
  }
}
@container room-setup (max-width: 695px) or (max-height: 358px) {
  .net-tracks button {
    padding: 5px 6px;
    font-size: 15px;
  }
  .net-tracks button:lang(en) {
    font: 700 16px/1 var(--condensed);
  }
  .net-tracks i {
    font-size: 12px;
  }
  .net-suggestions button {
    padding: 0.24em 0.6em;
    font-size: 13px;
  }
}
@container room-setup (max-height: 440px) {
  .setup-hint {
    display: none;
  }
}
/* Keep Restore above the grid on phones. Between two aligned pairs of
   buttons a full-width target can otherwise be skipped by D-pad navigation. */
@container room-setup (max-height: 300px) or ((max-width: 695px) and (min-height: 415px)) or (max-width: 435px) {
  .setup-rules {
    display: contents;
  }
  .setup-choices {
    grid-area: rules;
    display: flex;
    flex-direction: column;
    gap: var(--space);
    justify-content: space-evenly;
  }
  .setup-official {
    grid-area: preview;
    align-self: start;
    z-index: 1;
    background: #060e21de;
  }
  .setup-preview .track-map {
    top: var(--target);
    height: calc(100% - var(--target));
  }
  .setup-index {
    display: none;
  }
}
@container room-setup (max-height: 300px) or ((max-height: 445px) and (max-width: 490px)) {
  .setup-choices {
    gap: 4px;
  }
  .net-lock {
    min-height: 24px;
  }
  .setup-board .setup-preview h2 {
    font-size: 23px;
  }
  .setup-board .setup-preview h2:lang(en) {
    font-size: 24px;
  }
  .setup-board .setup-rules p {
    line-height: 1.2;
  }
}
@container room-setup (max-height: 400px) and (max-width: 435px) {
  .setup-board {
    --space: 5px;
    padding: 3px;
    grid-template-rows: minmax(100px, 1fr) 98px auto;
  }
}
/* A short landscape phone can fit the picks below the title within the
   preview, keeping the track buttons accessible without scrolling down. */
@container room-setup (max-height: 239px) and (min-width: 436px) {
  .net-tracks button {
    padding: 3px 5px;
  }
  .net-tracks i {
    line-height: 1.1;
    padding-block: 2px;
  }
  .setup-board:has(.net-suggestions) {
    grid-template-rows: minmax(132px, 1fr) 46px;
  }
  .setup-board:has(.net-suggestions) .setup-preview {
    padding-bottom: 46px;
    gap: 2px;
  }
  .setup-board:has(.net-suggestions) h2:lang(en),
  .setup-board:has(.net-suggestions) h2 {
    font-size: 18px;
  }
  .setup-board:has(.net-suggestions) .track-map {
    height: calc(100% - 88px);
  }
  .net-suggestions {
    grid-area: preview;
    z-index: 1;
    align-self: end;
    background: #0b1425;
  }
}
@container room-setup (min-width: 436px) and (max-width: 530px) and (max-height: 414px) {
  .setup-official {
    gap: 0.35em;
    padding-inline: 5px;
  }
  .net-suggestions button:lang(en) b {
    font-size: 14px;
  }
  .setup-options button svg {
    display: none;
  }
  .net-tracks button:lang(en) {
    font-size: 15px;
    padding-inline: 4px;
  }
  .setup-options button:lang(en) {
    font: 700 16px/1 var(--condensed);
  }
  .setup-board .net-dream-hint:lang(en) {
    font: 700 14px/1.05 var(--condensed);
  }
  .setup-stats {
    font-size: 12px;
    gap: 0.5em;
  }
}
@container room-setup (min-width: 436px) and (max-height: 191px) {
  .setup-board,
  .setup-board:has(.net-suggestions) {
    --space: 4px;
    padding: 2px;
    grid-template-rows: minmax(118px, 1fr) 44px;
  }
  .setup-choices {
    gap: 2px;
  }
  .net-lock {
    min-height: 20px;
  }
  .setup-board:has(.net-suggestions) .setup-preview {
    flex-direction: row;
    align-items: center;
    justify-content: start;
    gap: 5px;
    padding: 44px 16% 44px 5px;
  }
  .setup-board:has(.net-suggestions) h2:lang(en),
  .setup-board:has(.net-suggestions) h2 {
    font-size: 16px;
    flex-shrink: 0;
  }
  .setup-board:has(.net-suggestions) .setup-stats {
    font-size: 12px;
    line-height: 1.15;
    flex-direction: column;
    align-items: start;
    gap: 0;
  }
  .setup-board:has(.net-suggestions) .setup-stats svg,
  .setup-board:has(.net-suggestions) .setup-level {
    display: none;
  }
  .setup-board:has(.net-suggestions) .track-map {
    width: 14%;
  }
}
</style>
