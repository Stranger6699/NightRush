<script setup lang="ts">
import { ArrowUpRight, Check, Clapperboard, House, Play, RotateCcw } from '@lucide/vue'
import { useSession } from '../session'
import { cars, difficultyNames } from '../game/catalog'
import { intText, timeText, two } from '../game/math'
import { dreamRoute, dreamStage, label, playerName, t } from '../i18n'
import sign from '../graphics/dreamSign.svg'
import DreamSurface from './DreamSurface.vue'
import Flag from './Flag.vue'

const game = useSession()
const race = game.race.value!
const result = race.result!
const dream = result.dream!
const car = cars[result.model]
// Standings freeze at the player's finish. Show the remaining distance
// for each rival still on track at that instant.
const order = race.order.map(v => ({
  id: v.id,
  name: v.name,
  time: v.finish ? timeText(v.finish) : '',
  left: intText(Math.ceil(Math.max(0, race.length - v.s))),
}))
const highlights = [
  { name: '第一次上墙', time: race.events.find(e => e.type === 'dreamWall')?.time },
  { name: '断口选线', time: race.events.find(e => e.type === 'dreamGap')?.time },
  { name: '醒来', time: result.total },
]
</script>
<template>
  <main class="page results dream-results" data-page>
    <section class="dream-print">
      <header class="dream-poster" :class="{ upright: !dream.resets }">
        <div class="dream-finish">
          <Flag />
          {{ label('梦境赛车') }} · {{ label('醒来之前') }}
          <i></i>
          <b>{{ label(difficultyNames[result.setup.difficulty]) }}</b>
        </div>
        <div class="dream-score">
          <div>
            <small>{{ t('排名', 'Position') }}</small>
            <h1 class="dream-position">
              {{ result.position }}
              <em>/ {{ order.length }}</em>
            </h1>
          </div>
          <div>
            <small>{{ t('总用时', 'Total time') }}</small>
            <b>{{ timeText(result.total) }}</b>
          </div>
          <img
            :src="sign"
            :alt="
              dream.resets ? t('倒置的蓝色灯牌', 'Inverted blue sign') : t('翻正的蓝色灯牌', 'Upright blue sign')
            "
          />
        </div>
        <div class="dream-note">
          <span>{{ label(race.track.course.name) }} · {{ car.make }} {{ car.code }}</span>
          <strong v-if="!dream.resets">
            <Check />
            {{ t('全程无复位', 'No resets') }}
          </strong>
          <strong v-else>{{ t('复位 ' + dream.resets + ' 次', 'Resets · ' + dream.resets) }}</strong>
        </div>
      </header>
      <section class="dream-order">
        <header>
          <h2>{{ t('冲线时排名', 'Standings at the line') }}</h2>
          <span>{{ t('超车 ' + result.overtakes + ' 次', 'Overtakes · ' + result.overtakes) }}</span>
        </header>
        <ol class="dream-standings" :aria-label="t('冲线时排名', 'Standings at the line')">
          <li v-for="(driver, index) in order" :key="driver.id" :class="{ self: driver.id === 0 }">
            <b>{{ two(index + 1) }}</b>
            <span>{{ driver.id ? label(driver.name) : playerName(game.profile.name) }}</span>
            <small>{{ driver.time || t('剩 ' + driver.left + ' m', driver.left + ' m left') }}</small>
          </li>
        </ol>
      </section>
      <dl class="dream-splits">
        <div v-for="(time, i) in result.lapTimes" :key="i">
          <dt>
            <DreamSurface :angle="i * 90" />
            <b>{{ two(i + 1) }}</b>
            {{ dreamStage(i + 1) }}
          </dt>
          <dd>{{ timeText(time) }}</dd>
        </div>
      </dl>
      <dl class="dream-routes">
        <div v-for="(side, i) in dream.routes" :key="i">
          <dt>{{ t('断口', 'Gap') }} {{ two(i + 1) }}</dt>
          <dd>{{ dreamRoute(side) }}</dd>
        </div>
        <div>
          <dt>{{ t('救援次数', 'Rescues') }}</dt>
          <dd>{{ dream.rescues }}</dd>
        </div>
      </dl>
      <div class="dream-review">
        <h2>{{ t('关键时刻', 'Highlights') }}</h2>
        <button class="text-button" @click="game.openReplay()">
          <Clapperboard />
          {{ t('赛事回放', 'Replay') }}
        </button>
      </div>
      <nav class="dream-highlights" :aria-label="t('关键时刻', 'Highlights')">
        <button
          v-for="h in highlights"
          :key="h.name"
          :aria-label="label(h.name)"
          :disabled="h.time === undefined || h.time < game.tape!.start"
          @click="game.openReplay(h.time)"
        >
          <span>
            <Play fill="currentColor" />
            {{ label(h.name) }}
          </span>
          <small>
            {{
              h.time === undefined || h.time < game.tape!.start
                ? t('已超出回放范围', 'Not recorded')
                : timeText(h.time)
            }}
          </small>
        </button>
      </nav>
      <nav class="dream-actions">
        <button class="action primary" data-default @click="game.start()">
          <RotateCcw />
          {{ t('再跑一次', 'Retry') }}
        </button>
        <button class="action" @click="game.leave('events')">
          <ArrowUpRight />
          {{ t('选择赛事', 'Race Setup') }}
        </button>
        <button class="action" @click="game.leave()">
          <House />
          {{ t('主菜单', 'Main Menu') }}
        </button>
      </nav>
    </section>
    <aside
      class="dream-mirror"
      role="img"
      :aria-label="t('后视镜里的蓝色灯牌仍然倒着', 'The blue sign is still upside down in the mirror')"
    >
      <img class="dream-reflection" :src="'./covers/track-' + race.track.index + '.webp'" alt="" />
      <img class="dream-echo" :src="sign" alt="" />
    </aside>
  </main>
</template>
<style scoped>
.dream-results {
  --mint: #55ffdb;
  --space: clamp(7px, 1.75vh, 24px);
  padding: var(--edge) max(5vw, var(--gutter));
  display: flex;
  align-items: center;
  background:
    linear-gradient(90deg, #060a18f7 5%, #080e21e9 26%, #04091cb3 42%, transparent 65%),
    linear-gradient(0deg, #030821a1, transparent 26%);
}
.dream-print {
  width: min(45vw, calc(590 * var(--u)));
  font-size: max(13px, calc(16 * var(--u)));
  animation: slideup 0.36s var(--ease);
}
.dream-poster {
  position: relative;
  padding: 1em 1.38em;
  border-left: 3px solid var(--mint);
  clip-path: polygon(0 0, 100% 0, 100% calc(100% - 24px), calc(100% - 24px) 100%, 0 100%);
  background:
    linear-gradient(117deg, #071532ee 27%, #101a3c8c 68%, #1444a275),
    repeating-linear-gradient(120deg, #587dff44 0 2px, transparent 2px 6px), #0b193dea;
}
.dream-finish,
.dream-note,
.dream-score,
.dream-order header,
.dream-review,
.dream-splits dt,
.dream-routes > div,
.dream-note strong,
.dream-highlights span {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.dream-finish {
  gap: 0.75em;
  color: var(--mint);
  font-weight: 840;
  letter-spacing: 0.06em;
}
.dream-finish svg,
.dream-note svg {
  width: 1.1em;
  height: 1.1em;
}
.dream-finish i {
  flex: 1;
  height: 1px;
  background: #75ffe255;
}
.dream-finish b {
  font-weight: 800;
}
.dream-score {
  margin: 0.85em 0 0.65em;
  container-type: inline-size;
  white-space: nowrap;
}
.dream-score small {
  color: #b2c4ea;
  letter-spacing: 0.13em;
  font-weight: 690;
}
.dream-position,
.dream-score b {
  display: block;
  font: 900 italic min(10cqi, 7.8vh) / 1.12 var(--display);
  letter-spacing: -0.028em;
  text-shadow: 0 4px 22px #6377e875;
}
.dream-position {
  color: var(--acid);
}
.dream-position em {
  color: #d3dff7;
  font-size: 0.48em;
}
.dream-score img {
  width: 26%;
  transform: rotate(180deg);
  filter: drop-shadow(0 0 11px #2576ffbb);
}
.upright .dream-score img {
  transform: none;
  filter: drop-shadow(0 0 12px #00d0ff8c);
}
.dream-note {
  color: #c4cfeb;
  font-size: 0.92em;
}
.dream-note strong {
  gap: 0.3em;
  color: white;
}
.upright .dream-note strong {
  color: var(--mint);
}
.dream-order {
  margin-top: var(--space);
}
.dream-order header {
  margin-bottom: 0.5em;
}
.dream-order h2 {
  font-size: 1em;
}
.dream-order header span {
  color: var(--mint);
  font-size: 0.92em;
}
.dream-standings {
  display: grid;
  grid-template: repeat(3, auto) / repeat(2, minmax(0, 1fr));
  grid-auto-flow: column;
  gap: 0.18em 0.75em;
  margin: 0;
  padding: 0;
}
.dream-standings li {
  display: flex;
  align-items: center;
  gap: 0.6em;
  padding: 0.25em 0.7em;
  background: linear-gradient(100deg, #1a2744eb, #0a1125a1);
  font-size: 0.92em;
  white-space: nowrap;
}
.dream-standings b {
  color: #abbee0;
  font: 900 italic 1.05em var(--display);
}
.dream-standings span {
  text-overflow: ellipsis;
  overflow: hidden;
  font-weight: 700;
}
.dream-standings small {
  margin-left: auto;
  font:
    500 0.9em var(--mono),
    var(--ui);
}
.dream-standings .self {
  color: #090c14;
  background: var(--acid);
  clip-path: var(--corners);
}
.dream-standings .self b {
  color: inherit;
}
.dream-splits,
.dream-routes,
.dream-actions,
.dream-highlights {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.68em;
}
.dream-splits {
  margin-top: var(--space);
  text-align: center;
  padding-bottom: var(--space);
}
.dream-splits dt {
  justify-content: center;
  gap: 0.35em;
  color: #e4eaff;
}
.dream-splits dt b {
  font: 900 italic 1.1em var(--display);
}
.dream-splits dt svg {
  width: 2.14em;
  height: 2.14em;
  color: #a591ff;
}
.dream-splits dd {
  margin-top: 0.22em;
  font: 700 1.22em var(--mono);
}
.dream-routes {
  padding-block: 0.83em;
  color: #c9d7ef;
  border-block: 1px solid var(--line);
}
.dream-routes > div {
  justify-content: center;
  gap: 0.55em;
}
.dream-routes dd {
  font-weight: 810;
  color: var(--mint);
}
.dream-review {
  margin-top: var(--space);
}
.dream-review h2 {
  font-size: 1em;
  letter-spacing: 0.05em;
}
.dream-review button {
  font-size: 0.95em;
  color: var(--ice);
  min-height: 2.72em;
}
.dream-review button:hover {
  color: white;
}
.dream-highlights button {
  background: linear-gradient(125deg, #202c53ed, #151e36d9);
  border-bottom: 2px solid #7690dd78;
  padding: 0.63em 0.14em;
  font-weight: 720;
  display: grid;
  justify-content: center;
  gap: 0.23em;
}
.dream-highlights button:is(:hover, :focus-visible):enabled {
  background: #2d426b;
  border-color: var(--ice);
}
.dream-highlights span {
  gap: 0.42em;
  justify-content: center;
}
.dream-highlights svg {
  width: 0.85em;
  height: 0.85em;
  color: var(--ice);
}
.dream-highlights small {
  font:
    500 0.83em var(--mono),
    var(--ui);
  color: #bed1ec;
}
.dream-actions {
  margin-top: calc(1.7 * var(--space));
}
.dream-actions .action {
  gap: 0.43em;
  padding: 0;
  font-size: 1.03em;
}
.dream-mirror {
  position: absolute;
  display: grid;
  place-items: center;
  width: min(26vw, 44vh, 580px);
  aspect-ratio: 4.2;
  top: var(--edge);
  right: max(5vw, var(--gutter));
  overflow: hidden;
  border: clamp(3px, 0.48vw, 8px) solid #111627;
  border-radius: 9% 9% 15% 15% / 24% 24% 42% 46%;
  box-shadow:
    0 -1px 0 #b1bee480,
    0 3px 0 #050715,
    0 8px 24px #0009;
  background: #070e2b;
  transform: rotate(-2deg);
}
.dream-mirror:after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background:
    linear-gradient(123deg, transparent 17%, #b6edff25 17%, transparent 37%, #dbd8ff1f 39%, transparent 56%),
    linear-gradient(#23428b55, transparent 60%, #10163299);
  box-shadow: inset 0 0 8px #010619;
}
.dream-reflection {
  position: absolute;
  width: 100%;
  top: -17%;
  transform: scaleX(-1);
  opacity: 0.72;
}
.dream-echo {
  width: 46%;
  transform: perspective(240px) rotateY(11deg) rotate(178deg);
  filter: drop-shadow(0 0 7px #47beffcb);
}
@media (max-width: 1040px), (max-height: 565px) {
  .dream-print {
    width: min(50vw, 455px);
    font-size: clamp(11px, 1.55vw, 13px);
  }
  .dream-finish:lang(en),
  .dream-actions:lang(en) .action {
    letter-spacing: 0;
  }
}
@media (max-height: 540px) {
  .dream-poster {
    padding: 0.56em 0.9em;
    clip-path: var(--corners);
  }
  .dream-score {
    margin: 0.36em 0;
  }
  .dream-splits dd {
    font-size: 1em;
  }
  .dream-routes {
    padding-block: 0.47em;
  }
  .dream-review {
    margin-top: 0.1em;
  }
  .dream-highlights button {
    padding: 0.37em 0;
  }
  .dream-actions .action {
    height: 37px;
  }
}
@media (max-height: 460px) {
  .dream-results {
    --space: 4px;
    padding-block: max(4px, env(safe-area-inset-top)) max(4px, env(safe-area-inset-bottom));
  }
  .dream-print {
    font-size: clamp(11px, 2.88vh, 13px);
  }
  .dream-order header {
    margin-bottom: 0.25em;
  }
  .dream-standings li {
    padding-block: 0.1em;
    line-height: 1.2;
  }
  .dream-splits dt svg {
    height: 1.7em;
    width: 1.7em;
  }
  .dream-review button {
    min-height: 2.45em;
  }
  .dream-actions {
    margin-top: 0.6em;
  }
}
@media (max-width: 765px), (max-height: 380px) {
  .dream-highlights:lang(en) span,
  .dream-splits:lang(en) dt {
    font: 700 1.12em var(--condensed);
  }
  .dream-actions .action svg {
    display: none;
  }
  .dream-finish,
  .dream-note,
  .dream-highlights,
  .dream-actions,
  .dream-splits {
    gap: 0.35em;
  }
}
@media (max-aspect-ratio: 27/25) {
  .dream-results {
    padding: var(--edge) var(--gutter) max(var(--edge), env(safe-area-inset-bottom));
    justify-content: center;
    align-items: flex-end;
    background: linear-gradient(0deg, #05091b 7%, #060c21e8 46%, #070c218a 61%, transparent 75%);
  }
  .dream-print {
    width: min(100%, 538px);
    font-size: clamp(11px, min(3.24vw, 1.72vh), 16px);
  }
  .dream-mirror {
    width: min(46vw, 29vh);
    right: var(--gutter);
  }
}
@media (max-width: 640px) and (min-aspect-ratio: 27/25) {
  .dream-print {
    width: min(86%, 321px);
  }
}
@media (max-height: 370px) {
  .dream-print {
    font-size: 11px;
  }
  .dream-finish,
  .dream-note {
    line-height: 1.2;
  }
  .dream-score small {
    display: none;
  }
  .dream-highlights small {
    display: none;
  }
  .dream-highlights button {
    min-height: 30px;
  }
  .dream-actions {
    margin-top: 0.64em;
  }
}
@media (max-width: 500px) and (min-aspect-ratio: 27/25) and (max-height: 405px) {
  .dream-results {
    background: #060a18b8;
  }
  .dream-mirror {
    display: none;
  }
}
@media (max-height: 335px) {
  .dream-order header,
  .dream-standings small {
    display: none;
  }
  .dream-standings {
    grid-template: repeat(2, auto) / repeat(3, minmax(0, 1fr));
    grid-auto-flow: row;
    column-gap: 0.32em;
  }
  .dream-standings li {
    padding-inline: 0.5em;
  }
}
@media (max-height: 310px), (max-aspect-ratio: 27/25) and (max-height: 520px) {
  .dream-results {
    overflow: auto;
    align-items: safe center;
    background: #090e21c9;
  }
  .dream-print {
    width: min(100%, 440px);
  }
  .dream-mirror {
    display: none;
  }
}
@media (max-height: 310px) {
  .dream-results {
    --space: 3px;
    padding-block: 2px;
  }
  .dream-splits dt svg {
    display: none;
  }
  .dream-poster {
    padding-block: 3px;
  }
  .dream-review button {
    min-height: 24px;
  }
  .dream-actions .action {
    height: 33px;
  }
}
@media (max-height: 265px) {
  .dream-finish {
    display: none;
  }
  .dream-highlights button {
    min-height: 25px;
  }
  .dream-routes {
    padding-block: 3px;
  }
}
</style>
