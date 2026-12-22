<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import {
  ArrowUpRight,
  Check,
  ChevronsUp,
  Flag,
  Flame,
  Gauge,
  Medal,
  PencilLine,
  Route,
  ShieldCheck,
  Spline,
  Trophy,
  X,
} from '@lucide/vue'
import { type RecordTab, useSession } from '../session'
import { label, lapsText, playerName, t } from '../i18n'
import {
  cars,
  courses,
  rankedModes,
  difficultyNames,
  opponents,
  supportsMode,
  trackCover,
  type Mode,
} from '../game/catalog'
import { intText, timeText, two } from '../game/math'
import { bestEntry, level, medals, type Best } from '../game/profile'
import TopBar from './TopBar.vue'
import MenuScroll from './MenuScroll.vue'
import { useCompactMenu } from './useCompactMenu'

const game = useSession()
const p = game.profile
const editing = ref(false)
const field = ref<HTMLInputElement>()
const editButton = ref<HTMLButtonElement>()
const name = ref(p.name)
const editingName = () => {
  editing.value = true
  name.value = playerName(p.name)
  void nextTick(() => {
    field.value?.focus()
    field.value?.select()
  })
}
function closeEdit(save: boolean) {
  if (save) {
    if (!name.value.trim()) {
      field.value?.focus()
      return
    }
    if (name.value.trim() !== playerName(p.name)) p.name = name.value.trim().slice(0, 12)
    game.sound('change')
  }
  editing.value = false
  void nextTick(() => editButton.value?.focus())
}
const compact = useCompactMenu()
const origin = game.recordOrigin
const selected = ref<RecordTab>(origin?.tab ?? 'stats')
const page = ref<HTMLElement>()
function selectTab(id: typeof selected.value) {
  if (compact.value && id !== 'stats') editing.value = false
  selected.value = id
  game.sound('change')
}
const group = computed(() => {
  if (compact.value && editing.value) return 'stats'
  return !compact.value && selected.value === 'stats' ? 'standard' : selected.value
})
const overview = computed(() => group.value === 'stats')
const fromTitles = computed(() => origin?.tab === group.value && !origin.event)
function defaultCell(course: number, mode: Mode, column: number, danger: boolean) {
  if (origin?.tab === group.value)
    return origin.event?.course === course && origin.event.mode === mode && !!origin.event.danger === danger
  return !course && !column
}
onMounted(() => {
  if (origin?.event) page.value?.querySelector('[data-default]')?.scrollIntoView({ block: 'center' })
})
const archived = computed(() => group.value === 'archive')
const counts = computed(() => medals(p, archived.value))
const visibleModes = computed(() => (group.value === 'versus' ? rankedModes.slice(3) : rankedModes.slice(0, 3)))
const maxMedals = computed(() => counts.value.reduce((a, b) => a + b, 0))
const totalMedals = computed(() => maxMedals.value - counts.value[0])
const history = computed(() =>
  Object.entries(p.archive)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, best]) => {
      const [track, id, level, laps] = key.split('-')
      const mode = rankedModes.find(m => m.id === id)!
      const detail =
        id === 'race'
          ? label(difficultyNames[+level]) + ' · ' + lapsText(+laps)
          : cars[best.car].make + ' ' + cars[best.car].code
      return {
        key,
        best,
        course: label(courses[+track].name),
        title: label(mode.name),
        detail,
        result: display(mode.id, best),
      }
    })
)
const statIcons = [Flag, Trophy, Route, Gauge, Spline, Flame, ShieldCheck, ChevronsUp]
const tabs = computed(
  () =>
    [
      { id: 'stats', text: t('车手数据', 'Stats'), visible: compact.value },
      { id: 'standard', text: t('经典赛事', 'Classic'), visible: true },
      { id: 'versus', text: t('对抗赛事', 'Versus'), visible: true },
      { id: 'archive', text: t('旧版纪录', 'Archive'), visible: history.value.length > 0 },
    ] as const
)

const stats = computed(() => {
  const s = p.stats
  return [
    [t('完赛场次', 'Finishes'), intText(s.starts), t('场', '')],
    [t('竞速夺冠', 'Wins'), intText(s.wins), t('次', '')],
    [t('累计里程', 'Distance'), (s.distance / 1000).toFixed(2), 'km'],
    [t('最高时速', 'Top Speed'), intText(s.topSpeed), 'km/h'],
    [t('漂移距离', 'Drift Distance'), intText(s.drift), 'm'],
    [t('最高连击', 'Best Combo'), intText(s.chain), t('分', 'pts')],
    [t('无碰撞完赛', 'Clean Races'), intText(s.clean), t('场', '')],
    [t('触发加速带', 'Boost Pads'), intText(s.pads), t('次', '')],
  ]
})
function display(mode: Mode, best: Best | undefined) {
  if (!best) return '—'
  if (mode === 'time') return timeText(best.value)
  if (mode === 'drift') return intText(best.value) + t(' 分', ' pts')
  if (mode === 'duel') return best.value === 1 ? t('胜利', 'Win') : t('惜败', 'Loss')
  return t(`第 ${best.value} 名`, `P${best.value}`)
}
const rows = computed(() =>
  courses
    .map((course, i) => ({
      index: i,
      name: label(course.name),
      cells: visibleModes.value
        .filter(m => supportsMode(i, m.id))
        .flatMap(m =>
          course.id === 'aurora'
            ? [
                { m, danger: false },
                { m, danger: true },
              ]
            : [{ m, danger: false }]
        )
        .map(({ m, danger }) => {
          const [key, best] = bestEntry(p, i, m.id, { danger }) ?? []
          const [difficulty, laps, rival] =
            key
              ?.split('-')
              .slice(2, m.id === 'duel' ? 5 : 4)
              .map(Number) ?? []
          const note = best
            ? m.id === 'race'
              ? label(difficultyNames[difficulty]) + ' · ' + lapsText(laps)
              : m.id === 'duel'
                ? label(opponents[rival - 1].name) +
                  ' · ' +
                  label(difficultyNames[difficulty]) +
                  ' · ' +
                  lapsText(laps)
                : m.id === 'elimination'
                  ? label(difficultyNames[difficulty]) + ' · ' + intText(best.distance ?? 0) + ' m'
                  : cars[best.car].make + ' ' + cars[best.car].code
            : ''
          return {
            mode: m.id,
            danger,
            title: label(danger ? '危险模式' : m.name),
            difficulty,
            laps,
            rival,
            text: display(m.id, best),
            best,
            note,
          }
        })
        .filter(cell => !cell.danger || cell.best),
    }))
    .filter(row => row.cells.length)
)
function challenge(
  course: number,
  mode: Mode,
  danger: boolean,
  difficulty?: number,
  laps?: number,
  rival?: number
) {
  game.selectEvent(mode, course)
  if (danger) p.event.danger = true
  else delete p.event.danger
  if (difficulty !== undefined) p.event.difficulty = difficulty
  if (laps !== undefined) p.event.laps = laps
  if (rival !== undefined) p.event.rival = rival
  game.recordOrigin = { tab: group.value, event: { course, mode, danger } }
  game.go('events')
}
function titles() {
  game.recordOrigin = { tab: group.value }
  game.go('cup')
}
</script>
<template>
  <main ref="page" class="page screen shade records" :class="{ 'compact-records': compact }" data-page>
    <TopBar title="车手档案" en="Driver Profile">
      <div class="segment score-tabs" role="group" :aria-label="t('赛道纪录', 'Track records')">
        <button
          v-for="tab in tabs.filter(item => item.visible)"
          :key="tab.id"
          :class="{ selected: group === tab.id }"
          :aria-pressed="group === tab.id"
          :data-default="overview && !fromTitles && tab.id === 'stats' ? true : undefined"
          @click="selectTab(tab.id)"
        >
          {{ tab.text }}
        </button>
      </div>
    </TopBar>
    <div class="record-content" :class="{ 'is-editing': editing }">
      <section
        v-if="!compact || overview"
        class="profile-stats"
        :data-scroll="overview && !editing ? 'page' : undefined"
      >
        <div class="profile-id" :class="{ editing }">
          <span class="portrait" aria-hidden="true"></span>
          <div class="profile-info">
            <form
              v-if="editing"
              @submit.prevent="closeEdit(true)"
              @keydown.esc.prevent.stop="!$event.isComposing && closeEdit(false)"
            >
              <input
                v-model="name"
                ref="field"
                type="text"
                required
                enterkeyhint="done"
                maxlength="12"
                aria-describedby="driver-name-hint"
                :aria-invalid="!name.trim()"
                :aria-label="t('车手名', 'Driver name')"
                autocomplete="off"
                spellcheck="false"
              />
              <button
                type="submit"
                class="edit-btn acid"
                :aria-label="t('保存车手名', 'Save driver name')"
                :disabled="!name.trim()"
              >
                <Check />
              </button>
              <button
                type="button"
                class="edit-btn"
                data-cancel
                :aria-label="t('取消编辑', 'Cancel edit')"
                @click="closeEdit(false)"
              >
                <X />
              </button>
            </form>
            <button
              v-else
              ref="editButton"
              class="profile-name"
              :aria-label="t('编辑车手名', 'Edit driver name')"
              :aria-description="playerName(p.name)"
              :title="t('编辑车手名', 'Edit driver name')"
              @click="editingName"
            >
              <span class="driver-name">{{ playerName(p.name) }}</span>
              <span class="edit-btn"><PencilLine /></span>
            </button>
            <div v-if="editing" class="name-hint" id="driver-name-hint">
              <span role="status" :class="{ invalid: !name.trim() }">
                {{ name.trim() ? t('车手名', 'Driver name') : t('请输入车手名', 'Enter a name') }}
              </span>
              <span class="numeric">{{ name.length }} / 12</span>
            </div>
            <div v-else class="xp-label">
              <b>LV. {{ two(level(p)) }}</b>
              <span>{{ p.xp % 1000 }} / 1000 XP</span>
            </div>
            <div class="level-line" aria-hidden="true"><i :style="{ width: (p.xp % 1000) / 10 + '%' }"></i></div>
          </div>
        </div>
        <dl class="lifetime">
          <div v-for="([title, value, unit], i) in stats" :key="title">
            <dt>
              <component :is="statIcons[i]" aria-hidden="true" />
              {{ title }}
            </dt>
            <dd :class="{ long: String(value).length > 5 }">
              {{ value }}
              <small v-if="unit">{{ unit }}</small>
            </dd>
          </div>
        </dl>
      </section>
      <MenuScroll
        v-if="archived"
        class="archive-table"
        role="region"
        :data-default="fromTitles ? undefined : true"
        tabindex="0"
        :aria-label="t('旧版纪录', 'Archive')"
        data-scroll
      >
        <p>
          {{
            t(
              'V1.1 及更早版本 · 旧规则成绩与幽灵车单独保留，不参与本版排名。',
              'V1.1 and earlier · Results and ghosts from earlier rules are kept separately and excluded from current rankings.'
            )
          }}
        </p>
        <div v-for="row in history" :key="row.key">
          <b>{{ row.course }}</b>
          <span>
            {{ row.title }}
            <small>{{ row.detail }}</small>
          </span>
          <span :class="'medal-' + row.best.medal">
            {{ row.result }}
            <small v-if="row.best.time !== row.best.value">{{ timeText(row.best.time) }}</small>
          </span>
        </div>
      </MenuScroll>
      <MenuScroll v-else-if="!overview" class="pb-table" :key="group" :class="{ versus: group === 'versus' }">
        <div class="pb-heading record-grid">
          <span>{{ t('赛道', 'Track') }}</span>
          <span v-for="mode in visibleModes" :key="mode.id">{{ label(mode.name) }}</span>
        </div>
        <div v-for="row in rows" :key="row.index" class="pb-track record-grid">
          <div
            class="pb-cover"
            :style="{
              backgroundImage: 'linear-gradient(90deg,#060a14cd,#0b102738),url(' + trackCover(row.index) + ')',
            }"
          >
            <i>{{ two(row.index + 1) }}</i>
            <b>{{ row.name }}</b>
          </div>
          <button
            v-for="(cell, n) in row.cells"
            :key="cell.danger ? 'danger' : cell.mode"
            :data-default="defaultCell(row.index, cell.mode, n, cell.danger) ? true : undefined"
            :aria-label="row.name + ' · ' + cell.title + ' · ' + (cell.best ? cell.text : t('未参赛', 'Not raced'))"
            :aria-description="cell.best ? cell.note : t('前往赛事选择', 'Open Race Setup')"
            :title="
              cell.best
                ? new Date(cell.best.date).toLocaleDateString(t('zh-CN', 'en-US')) +
                  ' · ' +
                  timeText(cell.best.time)
                : t('前往赛事选择', 'Open Race Setup')
            "
            @click="challenge(row.index, cell.mode, cell.danger, cell.difficulty, cell.laps, cell.rival)"
            :class="{ 'has-score': !!cell.best, 'pb-danger': cell.danger }"
            :style="
              cell.danger
                ? {
                    backgroundImage:
                      'linear-gradient(90deg,#271d16ef,#101729b0),url(' + trackCover(row.index, true) + ')',
                  }
                : undefined
            "
          >
            <small class="cell-mode">{{ cell.title }}</small>
            <template v-if="cell.best">
              <span>
                <Medal v-if="cell.best.medal" :class="'medal-' + cell.best.medal" />
                {{ cell.text }}
                <template v-if="cell.danger">· {{ timeText(cell.best.time) }}</template>
              </span>
              <small>{{ cell.note }}</small>
            </template>
            <span v-else class="empty-record">
              <span>{{ t('挑战', 'Race') }}</span>
              <ArrowUpRight />
            </span>
          </button>
          <span v-if="row.cells.length === 1" class="exclusive-event">
            {{ t('仅记录街头竞速', 'Circuit records only') }}
          </span>
        </div>
      </MenuScroll>
      <div class="pb-foot">
        <button class="text-button show-titles" :data-default="fromTitles || undefined" @click="titles">
          <Trophy class="acid" />
          {{ t('赛季冠军', 'Titles') }} {{ p.championships.reduce((a, b) => a + b, 0) }}
          <ArrowUpRight />
        </button>
        <span class="medal-total">
          {{ t('已获奖牌', 'Medals') }}
          <b>{{ totalMedals }} / {{ maxMedals }}</b>
        </span>
        <span class="medal-progress" :style="{ '--slots': maxMedals }" aria-hidden="true">
          <i :style="{ transform: 'scaleX(' + totalMedals / maxMedals + ')' }"></i>
        </span>
        <div class="collection" role="group" :aria-label="t('奖牌统计', 'Medal count')">
          <span
            v-for="i in [3, 2, 1]"
            :key="i"
            role="img"
            :aria-label="['', t('铜牌', 'Bronze '), t('银牌', 'Silver '), t('金牌', 'Gold ')][i] + counts[i]"
          >
            <Medal :class="'medal-' + i" />
            {{ two(counts[i]) }}
          </span>
        </div>
      </div>
    </div>
  </main>
</template>
<style>
.show-titles {
  min-height: 46px;
  gap: 0.5em;
  padding: 0.5em 0.8em;
  background: #1d2d47ae;
  border: 1px solid var(--line);
  font-size: max(14px, 15 * var(--u));
}
.show-titles svg:last-child {
  width: 1em;
  color: var(--soft);
}
.record-content {
  margin: auto;
  width: min(100%, 1280 * var(--u));
  min-height: 0;
  display: grid;
  grid-template-columns: 33% minmax(0, 1fr);
  grid-template-rows: auto auto;
  row-gap: calc(8 * var(--u));
  column-gap: min(3vw, 48 * var(--u));
  overflow-y: auto;
  overscroll-behavior: contain;
}
.profile-stats {
  display: flex;
  flex-direction: column;
  gap: min(2.8vh, 2vw);
  grid-column: 1;
  grid-row: 1;
  container: stats / inline-size;
}
.profile-id {
  display: flex;
  align-items: center;
  gap: 4cqi;
  background:
    linear-gradient(105deg, #24314ed6, #151f36a8 69%, transparent),
    repeating-linear-gradient(110deg, #adbfeb0c 0 1px, transparent 1px 5px);
  padding: 4cqi;
  border-left: 3px solid var(--acid);
  clip-path: var(--corners);
}
.profile-id .portrait {
  height: auto;
  width: 22%;
  aspect-ratio: 1;
}
.profile-info {
  flex: 1;
  min-width: 0;
}
.profile-name,
.profile-id form {
  display: flex;
  align-items: center;
  gap: 6px;
}
.profile-name {
  width: 100%;
  text-align: left;
}
.driver-name {
  font-size: clamp(17px, 6.2cqi, 40px);
  font-weight: 850;
  letter-spacing: 0.025em;
  line-height: 1.17;
  overflow-wrap: anywhere;
  text-wrap: balance;
}
.edit-btn {
  flex: none;
  display: grid;
  place-items: center;
  width: max(44px, 40 * var(--u));
  height: max(44px, 40 * var(--u));
  color: #c8d5ec;
  border: 1px solid var(--line);
  background: #27334e9c;
  margin-left: auto;
}
.edit-btn.acid {
  background: var(--acid);
  color: var(--dark);
}
.profile-name:hover .edit-btn,
.edit-btn:hover:not(.acid) {
  color: var(--acid);
  border-color: currentColor;
}
.profile-id input {
  flex: 1;
  width: 0;
  height: max(44px, 40 * var(--u));
  background: #0b101f;
  border: 1px solid var(--acid);
  padding: 0.4em;
  font-size: max(16px, 17 * var(--u));
}
.profile-id input[aria-invalid='true'] {
  border-color: #ff929e;
}
.name-hint,
.xp-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 1.7cqi 0;
  color: #d0daef;
  font-size: max(12px, 14 * var(--u));
}
.name-hint .invalid {
  color: #ffadb2;
}
.xp-label b {
  font: 900 italic max(13px, 16 * var(--u)) var(--display);
  color: var(--acid);
}
.xp-label span {
  font: 500 max(12px, 13 * var(--u)) var(--mono);
}
.lifetime {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  flex: 1;
  column-gap: 5cqi;
}
.lifetime > div {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 0.3em;
  border-top: 1px solid var(--line);
  padding: 2.8cqi 1cqi;
}
.lifetime dt {
  display: flex;
  align-items: center;
  gap: 0.52em;
  color: #bac9e1;
  font-size: max(14px, 15 * var(--u));
}
.lifetime dt svg {
  width: 1.13em;
  height: 1.13em;
  color: #8ea6cf;
}
.lifetime dd {
  font: 900 italic clamp(17px, 7.1cqi, 52px) / 1.16 var(--display);
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.lifetime small {
  font: 600 max(11px, 14 * var(--u)) var(--ui);
  color: #bac9e1;
}
.pb-table {
  display: flex;
  flex-direction: column;
  gap: max(4px, 8 * var(--u));
  position: relative;
}
.collection,
.collection > span,
.pb-foot,
.pb-foot > span {
  display: flex;
  align-items: center;
}

.collection {
  gap: max(12px, 20 * var(--u));
}
.collection > span {
  font: 900 italic max(17px, 23 * var(--u)) var(--display);
  gap: 0.32em;
}
.collection svg {
  width: 1.08em;
  height: 1.08em;
}
.record-grid {
  display: grid;
  grid-template-columns: 28% 22% 27% 23%;
  text-align: center;
}
.pb-table.versus .record-grid {
  grid-template-columns: 28% 34% 38%;
}
.score-tabs button {
  min-height: max(44px, 42 * var(--u));
  font-size: max(14px, 15 * var(--u));
}
.records:not(.compact-records) .record-content > .menu-scroll > div {
  position: absolute;
  inset: 0;
}
.archive-table {
  font-size: max(14px, 15 * var(--u));
}
.archive-table p {
  padding: 0.7em;
  color: var(--soft);
  font-size: 0.94em;
  line-height: 1.5;
}
.archive-table > div {
  display: grid;
  grid-template-columns: 1fr 1.2fr 1fr;
  align-items: center;
  gap: 0.5em;
  padding: 0.7em;
  background: #1d294299;
  border-bottom: 1px solid var(--line);
}
.archive-table small {
  display: block;
  color: var(--soft);
}
.archive-table span:last-child {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.pb-heading {
  font-size: max(14px, 15 * var(--u));
  color: #c6d2eb;
  padding: 0.45em 0;
}
.pb-cover {
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding-inline: 8%;
  text-align: left;
  background-size: cover;
  background-position: center;
  text-shadow: 0 1px 7px #000;
}
.pb-cover i {
  font: 900 italic max(12px, 15 * var(--u)) var(--display);
  color: var(--acid);
}
.pb-cover b {
  font-size: max(13px, 20 * var(--u));
  font-weight: 780;
  letter-spacing: 0.05em;
}
.pb-track .cell-mode {
  display: none;
}
.pb-track {
  min-height: max(44px, 92 * var(--u));
  flex: 1 0 auto;
}
.exclusive-event {
  display: grid;
  place-items: center;
  grid-column: span 2;
  font-size: max(13px, 15 * var(--u));
  background: #111d3266;
  color: #aab8d3;
}
.pb-track button {
  min-width: 0;
  min-height: 44px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.32em;
  overflow-wrap: anywhere;
  border-left: 2px solid #0e1627;
  background: #1c2941ab;
  box-shadow: inset 0 1px #b7d2ff0c;
}
.pb-track button.has-score {
  background: linear-gradient(#233452bd, #1b2945b0);
}
.pb-track button.pb-danger {
  grid-column: span 2;
  background-size: cover;
  background-position: center;
}
.records .pb-track button.pb-danger .cell-mode {
  display: block;
  color: var(--amber);
  font-weight: 800;
}
.pb-track button > span {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.35em;
  font-size: max(14px, 17 * var(--u));
  font-weight: 730;
  max-width: 100%;
}
.pb-track button:nth-child(3).has-score span {
  font-family: var(--mono);
  font-size: max(12px, 16 * var(--u));
}
.pb-track button svg {
  width: 1.15em;
  height: 1.15em;
}
.pb-track button small {
  color: #b7c5e0;
  font-size: max(13px, 13 * var(--u));
  line-height: 1.25;
}
.pb-track button .empty-record {
  color: #b0c3df;
  font-size: max(13px, 15 * var(--u));
  font-weight: 560;
}
.pb-track button .empty-record svg {
  color: #a1b5d6;
  transition: transform 0.18s var(--ease);
}
.pb-track button:active,
.keyboard .pb-track button:focus {
  background: #303e58;
  box-shadow: inset 0 -2px var(--acid);
}
.pb-track .empty-record span {
  display: none;
}
.pb-track button:focus .empty-record span {
  display: inline;
}
.pb-track button:focus .empty-record,
.pb-track button:focus .empty-record svg {
  color: var(--acid);
}
@media (hover: hover) {
  .pb-track button:hover {
    background: #303e58;
    box-shadow: inset 0 -2px var(--acid);
  }
  .pb-track button:hover .empty-record span {
    display: inline;
  }
  .pb-track button:hover .empty-record,
  .pb-track button:hover .empty-record svg {
    color: var(--acid);
  }
  .pb-track button:hover .empty-record svg {
    transform: translate(2px, -2px);
  }
}
.pb-foot {
  color: #b7c5df;
  font-size: max(12px, 14 * var(--u));
  padding-top: calc(10 * var(--u));
  gap: 1.1em;
  grid-column: 1/-1;
  border-top: 1px solid var(--line);
}
.pb-foot > span {
  gap: 0.5em;
}
.pb-foot svg {
  width: 1.2em;
  height: 1.2em;
}
.pb-foot b {
  font-family: var(--mono);
  color: white;
}
.medal-progress {
  height: 4px;
  flex: 1;
  background: #b4c7ed31;
  mask-image: repeating-linear-gradient(
    90deg,
    black 0 calc(100% / var(--slots) - 2px),
    transparent calc(100% / var(--slots) - 2px) calc(100% / var(--slots))
  );
  transform: skewX(-15deg);
}
.medal-progress i {
  height: 100%;
  width: 100%;
  background: var(--acid);
  transform-origin: left;
  transition: transform 0.2s var(--ease);
}
.records:lang(en) .pb-cover b {
  letter-spacing: 0;
}

@media (max-width: 1100px), (max-height: 730px) {
  .record-content {
    width: 100%;
    column-gap: 2.3vw;
  }
  .profile-id.editing .portrait {
    display: none;
  }
  .score-tabs button {
    padding-inline: 0.65em;
  }
  .pb-cover b:lang(en) {
    font: 700 18px var(--condensed);
  }
  .lifetime dd.long {
    font: 700 clamp(19px, 6.6cqi, 28px) / 1.2 var(--condensed);
  }
}
.compact-records .record-content {
  display: flex;
  flex-direction: column;
  gap: clamp(6px, 1.8vh, 14px);
  width: min(100%, 940px);
  max-height: 100%;
  flex: 1;
}
.compact-records .topbar > b {
  display: none;
}
.compact-records .topbar {
  gap: clamp(6px, 1.3vw, 12px);
}
.compact-records .top-line {
  margin: 0;
}
.compact-records .score-tabs {
  padding: 0;
  border: 0;
  gap: 6px;
}
.compact-records .score-tabs button {
  min-height: 48px;
  padding-inline: clamp(8px, 1.5vw, 20px);
  font-size: clamp(14px, 1.9vw, 17px);
  font-weight: 700;
  background-color: #1b2b44bd;
}
.compact-records .score-tabs button.selected {
  background: var(--acid);
}
.compact-records .profile-stats,
.compact-records .pb-table {
  justify-content: safe center;
  animation: appear 0.17s var(--ease);
}
.compact-records .profile-stats {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  gap: clamp(8px, 2.7vh, 24px);
}
.compact-records .profile-id {
  flex: none;
  padding: 5px 14px;
  gap: 16px;
}
.compact-records .profile-id .portrait {
  width: clamp(60px, 16vh, 82px);
}
.compact-records .driver-name {
  font-size: clamp(20px, 3vw, 26px);
}
.compact-records .edit-btn {
  width: 48px;
  height: 48px;
}
.compact-records .xp-label,
.compact-records .name-hint {
  margin: 0 0 4px;
  font-size: 14px;
}
.compact-records .xp-label b {
  font-size: 15px;
}
.compact-records .xp-label span {
  font-size: 13px;
}
.compact-records .lifetime {
  flex: 0 1 auto;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  column-gap: clamp(10px, 2vw, 24px);
}
.compact-records .lifetime > div {
  gap: 4px;
  padding: clamp(6px, 1.8vh, 18px) 0;
}
.compact-records .lifetime dt {
  font-size: clamp(14px, min(1.85vw, 4vh), 17px);
}
.compact-records .lifetime dd {
  font-size: clamp(21px, min(3vw, 6.5vh), 29px);
}
.compact-records .lifetime dd.long {
  font: 700 clamp(19px, min(2.9vw, 6.1vh), 26px) / 1.22 var(--condensed);
}
.compact-records .lifetime small {
  font-size: 13px;
}
.compact-records .pb-table {
  gap: clamp(3px, 10vh - 32px, 4px);
  scroll-padding-top: 28px;
}
.compact-records .pb-heading {
  position: sticky;
  top: 0;
  z-index: 1;
  background: #101a2d;
  color: #d5e0f6;
  font-size: 14px;
  line-height: 1.2;
  padding: 0.07em 0;
}
.compact-records .pb-track {
  min-height: max(46px, 10vh);
  max-height: 110px;
}
.compact-records .pb-track button {
  min-height: max(46px, 10vh);
  gap: 2px;
}
.compact-records .pb-track button > span {
  font-size: clamp(14px, 1.8vw, 17px);
}
.compact-records .pb-track button small {
  font-size: clamp(13px, 1.55vw, 14px);
}
.compact-records .pb-track .empty-record span {
  display: inline;
}
@media (pointer: coarse) {
  .pb-track .empty-record span {
    display: inline;
  }
}
.compact-records .pb-cover b {
  font-size: clamp(15px, 2vw, 19px);
}
.compact-records .pb-cover i {
  font-size: 13px;
}
.compact-records .archive-table {
  font-size: 14px;
}
.compact-records .pb-foot {
  padding-top: 0;
  font-size: 14px;
  border: none;
}
@media (max-width: 740px) {
  .compact-records .collection {
    gap: 8px;
  }
  .compact-records .collection > span {
    gap: 0.2em;
    font-size: 16px;
  }
  .compact-records .lifetime dt:lang(en) {
    font: 700 16px var(--condensed);
  }
  .compact-records .pb-track button small:lang(en) {
    font: 700 14px var(--condensed);
  }
}
@media (max-width: 630px) {
  .compact-records .score-tabs button {
    padding-inline: 0.56em;
  }
  .records .topbar h1:lang(en) {
    font-size: 17px;
  }
  .compact-records .pb-foot {
    gap: 0.65em;
  }
  .compact-records .show-titles {
    padding-inline: 0.5em;
  }
}
@media (max-width: 519px) {
  .compact-records .topbar {
    flex-wrap: wrap;
    row-gap: 10px;
  }
  .compact-records .lifetime {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: 1.2em;
  }
  .compact-records .collection {
    margin-left: auto;
  }
  .compact-records .score-tabs {
    flex-basis: 100%;
    gap: 4px;
  }
  .compact-records .score-tabs button {
    padding-inline: 0.2em;
    font-size: 14px;
  }
  .compact-records .profile-id {
    gap: 10px;
    padding: 8px 10px;
  }
  .compact-records .profile-id.editing .portrait {
    display: none;
  }
  .compact-records .driver-name {
    font-size: 18px;
  }
  .compact-records .pb-foot {
    font-size: 13px;
    gap: 0.5em;
    flex-wrap: wrap;
  }
  .compact-records .medal-total {
    order: 1;
  }
  .compact-records .medal-progress {
    order: 2;
    flex-basis: 46%;
  }
  .compact-records .pb-foot > span {
    gap: 0.3em;
  }
  .compact-records .pb-table {
    scroll-padding-top: 0;
    gap: 10px;
  }
  .compact-records .pb-heading {
    display: none;
  }
  .compact-records .pb-track.record-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    grid-template-rows: auto 1fr;
    max-height: 155px;
  }
  .compact-records .pb-table.versus .pb-track {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .compact-records .pb-cover {
    grid-column: 1/-1;
    flex-direction: row;
    align-items: center;
    justify-content: flex-start;
    padding: 0.45em 0.8em;
    gap: 0.7em;
  }
  .compact-records .pb-cover b {
    font-size: 15px;
  }
  .compact-records .pb-cover b:lang(en) {
    font-size: 18px;
  }
  .compact-records .pb-track button {
    padding: 7px 3px;
    gap: 5px;
    min-height: 74px;
  }
  .compact-records .pb-track button .cell-mode {
    display: block;
    color: #cbd7ef;
    font-size: 13px;
  }
  .compact-records .pb-track button.has-score > span {
    font-size: 14px;
    flex-wrap: wrap;
    gap: 3px;
  }
  .compact-records .pb-track button.has-score small {
    font-size: 13px;
  }
  .compact-records .archive-table {
    font-size: 13px;
  }
  .compact-records .archive-table > div {
    padding-inline: 4px;
  }
}
@media (max-width: 380px) {
  .show-titles svg {
    display: none;
  }
  .records .topbar {
    gap: 6px;
  }

  .compact-records .score-tabs button {
    font-size: 13px;
    white-space: normal;
  }
  .compact-records .pb-track button:nth-child(3).has-score > span {
    font: 700 16px var(--condensed);
  }
}
@media (max-height: 356px), (max-width: 519px) and (max-height: 630px) {
  .compact-records .profile-id {
    padding-block: 3px;
  }
  .compact-records .profile-id .portrait {
    width: 58px;
  }
  .compact-records .profile-stats {
    gap: 8px;
  }
  .compact-records .lifetime > div {
    padding: 3px 0;
    gap: 2px;
  }
}
@media (min-width: 520px) and (max-height: 340px) {
  .compact-records .profile-id {
    position: relative;
  }
  .compact-records .profile-info {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .compact-records .profile-name,
  .compact-records .profile-id form {
    flex: 1;
    min-width: 0;
  }
  .compact-records .xp-label,
  .compact-records .name-hint {
    flex-direction: column;
    gap: 2px;
    margin: 0;
  }
  .compact-records .level-line {
    position: absolute;
    inset: auto 0 0;
  }
}
@media (max-height: 260px) {
  .record-content.is-editing .pb-foot {
    display: none;
  }
  .compact-records .is-editing .lifetime {
    display: none;
  }
}
</style>
