<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { ArrowUpRight, Check, PencilLine, Medal, X, Trophy } from '@lucide/vue'
import { useSession } from '../session'
import { cars, courses, modes, difficultyNames, type Mode } from '../game/catalog'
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
  name.value = p.name
  void nextTick(() => field.value?.select())
}
function closeEdit(save: boolean) {
  if (save) {
    if (!name.value.trim()) {
      field.value?.focus()
      return
    }
    p.name = name.value.trim().slice(0, 12)
    game.sound('change')
  }
  editing.value = false
  void nextTick(() => editButton.value?.focus())
}
const counts = computed(() => medals(p))
const stats = computed(() => {
  const s = p.stats
  return [
    ['完赛场次', intText(s.starts), '场'],
    ['竞速夺冠', intText(s.wins), '次'],
    ['累计里程', (s.distance / 1000).toFixed(2), 'km'],
    ['最高时速', intText(s.topSpeed), 'km/h'],
    ['漂移距离', intText(s.drift), 'm'],
    ['最高连击', intText(s.chain), '分'],
    ['无碰撞完赛', intText(s.clean), '场'],
    ['触发加速带', intText(s.pads), '次'],
  ]
})
function display(mode: Mode, best: Best | undefined) {
  if (!best) return '—'
  if (mode === 'time') return timeText(best.value)
  if (mode === 'drift') return intText(best.value) + ' 分'
  return '第 ' + best.value + ' 名'
}
const rows = computed(() =>
  courses.map((course, i) => ({
    name: course.name,
    cells: modes.map(m => {
      const best = bestFor(p, i, m.id)
      const key = best && Object.keys(p.records).find(id => p.records[id] === best)
      const [difficulty, laps] = key?.split('-').slice(2).map(Number) ?? []
      const note = best
        ? m.id === 'race'
          ? difficultyNames[difficulty] + ' · ' + laps + ' 圈'
          : cars[best.car].make + ' ' + cars[best.car].code
        : ''
      return { mode: m.id, title: m.name, difficulty, laps, text: display(m.id, best), best, note }
    }),
  }))
)
function challenge(course: number, mode: Mode, difficulty?: number, laps?: number) {
  p.event.course = course
  p.event.mode = mode
  if (difficulty !== undefined && laps !== undefined) {
    p.event.difficulty = difficulty
    p.event.laps = laps
  }
  game.go('events')
}
</script>
<template>
  <main class="page screen shade records" data-page>
    <TopBar title="车手档案" en="Driver Profile">
      <button class="text-button" @click="game.go('cup')">
        <Trophy class="acid" />
        赛季冠军 {{ p.championships.reduce((a, b) => a + b, 0) }}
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
                aria-label="车手名"
                autocomplete="off"
                spellcheck="false"
              />
              <button type="submit" class="edit-btn acid" aria-label="保存车手名" :disabled="!name.trim()">
                <Check />
              </button>
              <button type="button" class="edit-btn" aria-label="取消编辑" @click="closeEdit(false)"><X /></button>
            </form>
            <div v-else class="profile-name">
              <h2>{{ p.name }}</h2>
              <button
                ref="editButton"
                class="edit-btn"
                aria-label="编辑车手名"
                title="编辑车手名"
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
          <div v-for="[label, value, unit] in stats" :key="label">
            <dt>{{ label }}</dt>
            <dd>
              {{ value }}
              <small>{{ unit }}</small>
            </dd>
          </div>
        </dl>
      </section>
      <section class="pb-table">
        <div class="trophy-case">
          <div class="eyebrow">赛道纪录</div>
          <div class="collection">
            <span v-for="i in [3, 2, 1]" :key="i" :aria-label="['', '铜牌', '银牌', '金牌'][i] + counts[i]">
              <Medal :class="'medal-' + i" />
              {{ two(counts[i]) }}
            </span>
          </div>
        </div>
        <div class="pb-heading record-grid">
          <span>赛道</span>
          <span v-for="mode in modes" :key="mode.id">{{ mode.name }}</span>
        </div>
        <div v-for="(row, i) in rows" :key="i" class="pb-track record-grid">
          <div
            class="pb-cover"
            :style="{
              backgroundImage: 'linear-gradient(90deg,#060a14cd,#0b102738),url(./covers/track-' + i + '.webp)',
            }"
          >
            <i>{{ two(i + 1) }}</i>
            <b>{{ row.name }}</b>
          </div>
          <button
            v-for="(cell, n) in row.cells"
            :key="cell.mode"
            :data-default="!i && !n ? '' : undefined"
            :aria-label="row.name + ' · ' + cell.title + ' · ' + (cell.best ? cell.text : '未参赛')"
            :title="
              cell.best
                ? new Date(cell.best.date).toLocaleDateString() + ' · ' + timeText(cell.best.time)
                : '前往赛事选择'
            "
            @click="challenge(i, cell.mode, cell.difficulty, cell.laps)"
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
        <div class="pb-foot">
          <span>
            <Trophy />
            已获奖牌
            <b>{{ 12 - counts[0] }} / 12</b>
          </span>
          <span>
            选择纪录前往对应赛事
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
</style>
