<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { ArrowUpRight, Check, PencilLine, Medal, X, Trophy } from '@lucide/vue'
import { useSession } from '../session'
import { label, lapsText, playerName, t } from '../i18n'
import { cars, courses, rankedModes, difficultyNames, opponents, trackCover, type Mode } from '../game/catalog'
import { intText, timeText, two } from '../game/math'
import { bestFor, level, medals, type Best } from '../game/profile'
import TopBar from './TopBar.vue'

const game = useSession()
const p = game.profile
const editing = ref(false)
const field = ref<HTMLInputElement>()
const editButton = ref<HTMLButtonElement>()
const name = ref(p.name)
const editingName = () => {
  editing.value = true
  name.value = playerName(p.name)
  void nextTick(() => field.value?.select())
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
const group = ref<'standard' | 'versus' | 'archive'>('standard')
const archived = computed(() => group.value === 'archive')
const counts = computed(() => medals(p, archived.value))
const visibleModes = computed(() => (group.value === 'versus' ? rankedModes.slice(3) : rankedModes.slice(0, 3)))
const maxMedals = computed(() => courses.length * (archived.value ? 3 : rankedModes.length))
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
  courses.map((course, i) => ({
    name: label(course.name),
    cells: visibleModes.value.map(m => {
      const best = bestFor(p, i, m.id)
      const key = best && Object.keys(p.records).find(id => p.records[id] === best)
      const [difficulty, laps, rival] = key?.split('-').slice(2).map(Number) ?? []
      const note = best
        ? m.id === 'race'
          ? label(difficultyNames[difficulty]) + ' · ' + lapsText(laps)
          : m.id === 'duel'
            ? label(opponents[rival - 1].name) + ' · ' + label(difficultyNames[difficulty]) + ' · ' + lapsText(laps)
            : m.id === 'elimination'
              ? label(difficultyNames[difficulty]) + ' · ' + intText(best.distance ?? 0) + ' m'
              : cars[best.car].make + ' ' + cars[best.car].code
        : ''
      return { mode: m.id, title: label(m.name), difficulty, laps, rival, text: display(m.id, best), best, note }
    }),
  }))
)
function challenge(course: number, mode: Mode, difficulty?: number, laps?: number, rival?: number) {
  game.mode(mode)
  p.event.course = course
  if (difficulty !== undefined) p.event.difficulty = difficulty
  if (laps !== undefined) p.event.laps = laps
  if (rival !== undefined) p.event.rival = rival
  game.go('events')
}
</script>
<template>
  <main class="page screen shade records" data-page>
    <TopBar title="车手档案" en="Driver Profile">
      <button class="text-button" @click="game.go('cup')">
        <Trophy class="acid" />
        {{ t('赛季冠军', 'Titles') }} {{ p.championships.reduce((a, b) => a + b, 0) }}
      </button>
    </TopBar>
    <div class="record-content">
      <section class="profile-stats">
        <div class="profile-id">
          <span class="portrait"></span>
          <div class="profile-info">
            <form v-if="editing" @submit.prevent="closeEdit(true)" @keydown.esc.prevent.stop="closeEdit(false)">
              <input
                v-model="name"
                ref="field"
                type="text"
                maxlength="12"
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
                :aria-label="t('取消编辑', 'Cancel edit')"
                @click="closeEdit(false)"
              >
                <X />
              </button>
            </form>
            <div v-else class="profile-name">
              <h2>{{ playerName(p.name) }}</h2>
              <button
                ref="editButton"
                class="edit-btn"
                :aria-label="t('编辑车手名', 'Edit driver name')"
                :title="t('编辑车手名', 'Edit driver name')"
                @click="editingName"
              >
                <PencilLine />
              </button>
            </div>
            <div class="xp-label">
              <b>LV. {{ two(level(p)) }}</b>
              <span>{{ p.xp % 1000 }} / 1000 XP</span>
            </div>
            <div class="level-line"><i :style="{ width: (p.xp % 1000) / 10 + '%' }"></i></div>
          </div>
        </div>
        <dl class="lifetime">
          <div v-for="[title, value, unit] in stats" :key="title">
            <dt>{{ title }}</dt>
            <dd>
              {{ value }}
              <small v-if="unit">{{ unit }}</small>
            </dd>
          </div>
        </dl>
      </section>
      <section class="pb-table" :class="{ versus: group === 'versus' }">
        <div class="trophy-case">
          <div class="segment score-tabs" role="group" :aria-label="t('赛道纪录', 'Track records')">
            <button
              :class="{ selected: group === 'standard' }"
              :aria-pressed="group === 'standard'"
              @click="group = 'standard'"
            >
              {{ t('经典赛事', 'Classic') }}
            </button>
            <button
              :class="{ selected: group === 'versus' }"
              :aria-pressed="group === 'versus'"
              @click="group = 'versus'"
            >
              {{ t('对抗赛事', 'Versus') }}
            </button>
            <button
              v-if="history.length"
              :class="{ selected: archived }"
              :aria-pressed="archived"
              @click="group = 'archive'"
            >
              {{ t('旧版纪录', 'Archive') }}
            </button>
          </div>
          <div class="collection">
            <span
              v-for="i in [3, 2, 1]"
              :key="i"
              :aria-label="['', t('铜牌', 'Bronze '), t('银牌', 'Silver '), t('金牌', 'Gold ')][i] + counts[i]"
            >
              <Medal :class="'medal-' + i" />
              {{ two(counts[i]) }}
            </span>
          </div>
        </div>
        <div v-if="archived" class="archive-table" tabindex="0" :aria-label="t('旧版纪录', 'Archive')" data-scroll>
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
        </div>
        <template v-else>
          <div class="pb-heading record-grid">
            <span>{{ t('赛道', 'Track') }}</span>
            <span v-for="mode in visibleModes" :key="mode.id">{{ label(mode.name) }}</span>
          </div>
          <div v-for="(row, i) in rows" :key="i" class="pb-track record-grid">
            <div
              class="pb-cover"
              :style="{
                backgroundImage: 'linear-gradient(90deg,#060a14cd,#0b102738),url(' + trackCover(i) + ')',
              }"
            >
              <i>{{ two(i + 1) }}</i>
              <b>{{ row.name }}</b>
            </div>
            <button
              v-for="(cell, n) in row.cells"
              :key="cell.mode"
              :data-default="!i && !n ? '' : undefined"
              :aria-label="
                row.name + ' · ' + cell.title + ' · ' + (cell.best ? cell.text : t('未参赛', 'Not raced'))
              "
              :title="
                cell.best
                  ? new Date(cell.best.date).toLocaleDateString(t('zh-CN', 'en-US')) +
                    ' · ' +
                    timeText(cell.best.time)
                  : t('前往赛事选择', 'Open Race Setup')
              "
              @click="challenge(i, cell.mode, cell.difficulty, cell.laps, cell.rival)"
              :class="{ 'has-score': !!cell.best }"
            >
              <span>
                <Medal v-if="cell.best?.medal" :class="'medal-' + cell.best.medal" />
                {{ cell.text }}
              </span>
              <small v-if="cell.note">{{ cell.note }}</small>
              <ArrowUpRight class="challenge-icon" />
            </button>
          </div>
        </template>
        <div class="pb-foot">
          <span>
            <Trophy />
            {{ t('已获奖牌', 'Medals') }}
            <b>{{ maxMedals - counts[0] }} / {{ maxMedals }}</b>
          </span>
          <span v-if="!archived">
            {{ t('选择纪录前往对应赛事', 'Select a record to race') }}
            <ArrowUpRight />
          </span>
        </div>
      </section>
    </div>
  </main>
</template>
<style>
.record-content {
  margin: auto;
  display: grid;
  grid-template-columns: 34% minmax(0, 1fr);
  gap: calc(50 * var(--u));
  width: min(100%, calc(1260 * var(--u)));
}
.profile-stats {
  display: flex;
  flex-direction: column;
  gap: calc(35 * var(--u));
  min-width: 0;
}
.profile-id {
  display: flex;
  align-items: center;
  gap: calc(23 * var(--u));
  background: linear-gradient(108deg, #1f2848d1, transparent);
  padding: calc(19 * var(--u)) 0 calc(19 * var(--u)) calc(19 * var(--u));
  border-left: 3px solid var(--acid);
}
.profile-id .portrait {
  width: calc(86 * var(--u));
  height: calc(86 * var(--u));
  flex-shrink: 0;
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
  height: max(36px, calc(42 * var(--u)));
}
.profile-name h2 {
  font-size: calc(26 * var(--u));
  font-weight: 850;
  letter-spacing: 0.04em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.edit-btn {
  display: grid;
  place-items: center;
  width: max(34px, calc(40 * var(--u)));
  height: 100%;
  color: var(--soft);
  flex-shrink: 0;
}
.edit-btn svg {
  height: 1.14em;
}
.edit-btn:hover,
.edit-btn.acid {
  color: var(--acid);
}
.profile-id input {
  flex: 1;
  width: 0;
  background: #0b101f;
  border: 1px solid var(--acid);
  outline: none;
  padding: 0.53em;
  font-size: 1.05em;
}
.xp-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  line-height: 1.6;
  margin: calc(7 * var(--u)) 0;
}
.xp-label b {
  font: 900 italic max(12px, calc(16 * var(--u))) var(--display);
  color: var(--acid);
}
.xp-label span {
  font: 500 max(10px, calc(13 * var(--u))) var(--mono);
  color: #cbd4e9;
}
.level-line {
  height: 4px;
}
.lifetime {
  display: grid;
  grid-template-columns: 1fr 1fr;
  flex: 1;
  align-content: stretch;
  column-gap: calc(20 * var(--u));
}
.lifetime > div {
  border-top: 1px solid var(--line);
  padding: calc(16 * var(--u)) 0 calc(14 * var(--u)) calc(10 * var(--u));
}
.lifetime dt {
  color: #adb9d4;
  font-size: max(12px, calc(14 * var(--u)));
}
.lifetime dd {
  font: 900 italic calc(32 * var(--u)) var(--display);
  margin-top: 3px;
}
.lifetime small {
  font: 600 max(11px, calc(14 * var(--u))) var(--ui);
  color: #c5cce0;
}
.pb-table {
  display: flex;
  flex-direction: column;
  gap: calc(8 * var(--u));
}
.trophy-case,
.collection,
.collection > span,
.pb-foot,
.pb-foot span {
  display: flex;
  align-items: center;
}
.trophy-case,
.pb-foot {
  justify-content: space-between;
}
.trophy-case {
  height: calc(66 * var(--u));
  border-bottom: 1px solid var(--line);
}
.trophy-case .eyebrow {
  font-size: calc(23 * var(--u));
  color: white;
  font-weight: 750;
}
.collection {
  gap: calc(21 * var(--u));
}
.collection > span {
  font: 900 italic calc(22 * var(--u)) var(--display);
  gap: 0.4em;
}
.collection svg {
  width: 1.08em;
  height: 1.08em;
}
.medal-3 {
  color: #ffdf58;
}
.medal-2 {
  color: #d1e9ff;
}
.medal-1 {
  color: #f49f76;
}
.record-grid {
  display: grid;
  grid-template-columns: 1.34fr 1fr 1.22fr 1fr;
  text-align: center;
  align-items: stretch;
}
.pb-table.versus .record-grid {
  grid-template-columns: 1fr 1.2fr 1.35fr;
}
.score-tabs button {
  font-size: max(11px, calc(14 * var(--u)));
  padding: 0 0.7em;
}
.archive-table {
  overflow: auto;
  flex: 1;
  min-height: 0;
  max-height: 54vh;
}
.archive-table p {
  padding: 1em;
  color: var(--soft);
  font-size: 0.86em;
}
.archive-table > div {
  display: grid;
  grid-template-columns: 1fr 1.2fr 1fr;
  align-items: center;
  padding: 0.8em;
  background: #1d253b99;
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
@media (max-width: 720px) {
  .score-tabs {
    padding: 2px;
    gap: 1px;
  }
  .score-tabs button {
    padding: 0 0.4em;
  }
  .pb-table .collection {
    gap: 6px;
  }
  .pb-table .collection > span {
    gap: 0.1em;
    font-size: 12px;
  }
  .archive-table {
    font-size: 12px;
  }
}
.pb-heading {
  font-size: max(12px, calc(14 * var(--u)));
  color: var(--soft);
  padding: 0.64em 0;
}
.pb-cover {
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding-left: calc(22 * var(--u));
  text-align: left;
  background-size: cover;
  background-position: center;
  text-shadow: 0 1px 7px #000;
}
.pb-cover i {
  font: 900 italic calc(15 * var(--u)) var(--display);
  color: var(--acid);
}
.pb-cover b {
  font-size: calc(20 * var(--u));
  font-weight: 780;
  letter-spacing: 0.06em;
}
.pb-track {
  min-height: calc(91 * var(--u));
  flex: 1;
  background: #1d253b99;
}
.pb-track button {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.36em;
  position: relative;
  color: #8693ae;
  border-left: 1px solid #909ac619;
}
.pb-track button span {
  display: flex;
  align-items: center;
  gap: 0.48em;
  font-size: max(12px, calc(16 * var(--u)));
  font-weight: 730;
}
.pb-track button:nth-child(3) span {
  font-family: var(--mono);
  font-size: max(12px, calc(15 * var(--u)));
}
.pb-track button span svg {
  width: 1.08em;
  height: 1.08em;
}
.pb-track button small {
  color: var(--soft);
  font-size: max(11px, calc(12 * var(--u)));
  letter-spacing: 0.04em;
}
.pb-track .has-score {
  color: var(--text);
}
.pb-track button:hover,
.keyboard .pb-track button:focus {
  background: #343f5d;
  color: var(--acid);
}
.challenge-icon {
  position: absolute;
  right: 5%;
  top: 8%;
  opacity: 0;
}
.pb-track button:hover .challenge-icon {
  opacity: 0.8;
}
.pb-foot {
  color: var(--soft);
  font-size: max(11px, calc(14 * var(--u)));
  padding-top: calc(17 * var(--u));
}
.pb-foot span {
  gap: 0.5em;
}
.pb-foot svg {
  height: 1.22em;
  width: 1.22em;
}
.pb-foot b {
  font-family: var(--mono);
  color: white;
}
.records:lang(en) .pb-cover b,
.records:lang(en) .pb-track button small {
  letter-spacing: 0;
}
@media (max-width: 960px), (max-height: 565px) {
  .records:lang(en) .pb-cover b,
  .records:lang(en) .lifetime dt {
    font-family: var(--condensed);
    font-weight: 700;
    font-size: clamp(12px, 3.4vw, 15px);
  }
  .records:lang(en) .record-content {
    overflow: auto;
  }
}
</style>
