<script setup lang="ts">
import { computed } from 'vue'
import { Check, ChevronLeft, ChevronRight, Eye, LockKeyhole } from '@lucide/vue'
import { cars, paints } from '../game/catalog'
import { mod, two } from '../game/math'
import { seatPaint } from '../game/vehicle'
import { label, t } from '../i18n'
import { carIds, type CarId } from '../net/protocol'
import { carMetrics } from './carMetrics'
import { roomCarCover } from './roomCar'

const props = defineProps<{
  car: CarId
  equipped: CarId
  seat: number
  disabled: boolean
  availableCars?: readonly CarId[]
}>()
const emit = defineEmits<{ change: [car: CarId] }>()
const choices = computed(() => carIds.filter(id => !props.availableCars || props.availableCars.includes(id)))
const index = computed(() => choices.value.indexOf(props.car))
const model = computed(() => cars[carIds.indexOf(props.car)])
const paint = computed(() => paints[seatPaint[props.seat - 1]])
const current = computed(() => props.car === props.equipped)
const metrics = computed(() => {
  const base = carMetrics(cars[carIds.indexOf(props.equipped)])
  return carMetrics(model.value).map((metric, i) => ({ ...metric, delta: metric.value - base[i].value }))
})
const locked = computed(() => props.disabled || choices.value.length < 2)
function step(direction: number) {
  if (locked.value) return
  emit('change', choices.value[mod(index.value + direction, choices.value.length)])
}
</script>

<template>
  <div class="room-car-picker">
    <div class="car-gallery">
      <div class="car-preview">
        <slot name="preview" :step="step" :locked="locked">
          <img :src="roomCarCover(car, seat)" :alt="label(model.name) + ' ' + car" draggable="false" />
        </slot>
      </div>
      <div class="car-paging" role="group" :aria-label="t('切换座驾', 'Switch car')">
        <button
          data-car-step="-1"
          :disabled="locked"
          :aria-label="t('上一辆', 'Previous car')"
          aria-keyshortcuts="ArrowLeft"
          @click="step(-1)"
        >
          <ChevronLeft />
          <span>{{ t('上一辆', 'Previous') }}</span>
        </button>
        <div class="car-count numeric">
          <b>{{ two(index + 1) }}</b>
          <span>/ {{ two(choices.length) }}</span>
          <div aria-hidden="true">
            <i v-for="id in choices" :key="id" :class="{ shown: car === id, equipped: equipped === id }"></i>
          </div>
        </div>
        <button
          data-car-step="1"
          :disabled="locked"
          :aria-label="t('下一辆', 'Next car')"
          aria-keyshortcuts="ArrowRight"
          @click="step(1)"
        >
          <span>{{ t('下一辆', 'Next') }}</span>
          <ChevronRight />
        </button>
      </div>
    </div>
    <section class="car-profile">
      <header aria-live="polite" aria-atomic="true">
        <div class="car-status">
          <span v-if="current" class="acid">
            <Check />
            {{ t('已选用', 'Equipped') }}
          </span>
          <template v-else>
            <span>
              <Eye />
              {{ t('预览中', 'Preview') }}
            </span>
            <small>{{ t('对比 ', 'vs. ') + equipped }}</small>
          </template>
        </div>
        <h2>
          {{ label(model.name) }}
          <b>{{ car }}</b>
        </h2>
        <div class="car-specs">
          <strong>{{ label(model.style) }}</strong>
          <span>{{ model.drive }}</span>
          <span>{{ model.mass }} kg</span>
        </div>
      </header>
      <dl class="car-stats">
        <div v-for="metric in metrics" :key="metric.name">
          <dt>{{ metric.name }}</dt>
          <dd class="numeric">
            {{ metric.value }}
            <span v-if="metric.unit">{{ metric.unit }}</span>
            <small v-if="!current" :class="{ loss: metric.delta < 0 }">
              {{ metric.delta > 0 ? '+' + metric.delta : metric.delta || '–' }}
            </small>
          </dd>
          <div aria-hidden="true"><i :style="{ transform: 'scaleX(' + metric.score + ')' }"></i></div>
        </div>
      </dl>
      <div class="car-livery">
        <span>{{ t('座位 ', 'Seat ') + two(seat) }}</span>
        <strong>
          <i :style="{ background: paint.hex }"></i>
          {{ label(paint.name) }}
        </strong>
      </div>
      <p v-if="choices.length < cars.length" class="car-limits">
        <LockKeyhole />
        {{ t('仅显示跨版本兼容车型', 'Cross-version models only') }}
      </p>
    </section>
  </div>
</template>

<style scoped>
.room-car-picker {
  flex: 1 0 auto;
  display: grid;
  grid-template-columns: minmax(0, 1fr) max(250px, 33%);
  gap: var(--net-gap);
}
.car-gallery {
  container: gallery / inline-size;
  display: grid;
  grid-template-rows: minmax(112px, 1fr) auto;
  gap: var(--net-gap);
}
.car-preview {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  background: radial-gradient(ellipse at 48% 40%, #32466a, #11192e 80%);
}
.car-preview > img {
  position: absolute;
  inset: 5%;
  width: 90%;
  height: 90%;
  object-fit: contain;
  filter: drop-shadow(0 18px 12px #0009);
}
.car-paging {
  display: grid;
  grid-template-columns: 1fr 1.6fr 1fr;
  gap: 8px;
}
.car-paging button,
.car-count,
.car-status span,
.car-livery strong,
.car-limits {
  display: flex;
  align-items: center;
  gap: 0.5em;
}
.car-paging button {
  min-height: max(var(--net-target), calc(58 * var(--u)));
  justify-content: center;
  background: #23334f;
  border: 1px solid var(--line);
  font-size: max(15px, calc(17 * var(--u)));
  font-weight: 720;
}
.car-paging button svg {
  width: 1.5em;
  height: 1.5em;
  stroke-width: 2.6;
}
.car-paging button:enabled:active {
  color: var(--dark);
  background: var(--acid);
}
@media (hover: hover) {
  .car-paging button:enabled:hover {
    border-color: var(--acid);
    color: var(--acid);
    background: #2a4366;
  }
}
.car-count {
  justify-content: center;
  color: var(--soft);
  font-size: max(14px, calc(16 * var(--u)));
}
.car-count b {
  color: var(--text);
  font: 900 italic 1.7em var(--display);
}
.car-count > div {
  display: flex;
  width: 46%;
  gap: 4px;
  margin-left: 0.28em;
  transform: skewX(-18deg);
}
.car-count i {
  background: #63779b;
  height: 0.58em;
  flex: 1;
}
.car-count .equipped {
  background: var(--ice);
}
.car-count .shown {
  background: var(--acid);
}
@container gallery (max-width: 446px) {
  .car-paging {
    grid-template-columns: 1fr 1.15fr 1fr;
  }
  .car-count > div {
    display: none;
  }
}
@container gallery (max-width: 345px) {
  .car-paging {
    grid-template-columns: minmax(48px, 1fr) 2fr minmax(48px, 1fr);
  }
  .car-paging button span {
    display: none;
  }
}
.car-profile {
  container: car-profile / inline-size;
  --name-size: min(15cqw, max(30px, calc(43 * var(--u))));
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: clamp(14px, 2vw, 48px);
  gap: clamp(18px, 3.5vh, 58px);
  background: linear-gradient(125deg, #192944, #10192e);
  border-top: 1px solid #839fd159;
  font-size: max(14px, calc(16 * var(--u)));
}
.car-status,
.car-specs,
.car-livery,
.car-stats dd {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.car-status {
  color: var(--ice);
  font-weight: 750;
}
.car-status small {
  color: #d0dcf4;
  font-size: 0.95em;
}
.car-status svg,
.car-limits svg {
  width: 1.25em;
  height: 1.25em;
}
.car-profile h2 {
  font-size: var(--name-size);
  font-weight: 900;
  line-height: 1.16;
  gap: 0.24em;
  margin: 0.25em 0;
}
.car-profile h2:lang(en),
.car-profile h2 b {
  font: 900 italic var(--name-size) / 1.16 var(--display);
}
.car-profile h2 b {
  color: var(--acid);
}
.car-specs {
  color: #d0dcf4;
  justify-content: start;
  gap: 0.76em;
}
.car-specs span {
  border-left: 1px solid #98b3df61;
  line-height: 1.18;
  padding-left: 0.76em;
}
.car-stats {
  display: grid;
  gap: clamp(11px, 2.15vh, 30px);
}
.car-stats > div {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: baseline;
  row-gap: 0.48em;
}
.car-stats dt,
.car-livery span {
  color: #bdcde7;
  font-weight: 620;
}
.car-stats dd {
  font-weight: 700;
  font-size: 1.12em;
  align-items: baseline;
}
.car-stats dd span {
  font-size: 0.84em;
  margin-left: 0.24em;
}
.car-stats dd small {
  font-size: 0.9em;
  color: var(--ice);
  text-align: right;
  min-width: 4ch;
}
.car-stats dd small.loss {
  color: #ff9f91;
}
.car-stats > div > div {
  grid-column: 1/-1;
  background: #495973;
  height: max(5px, calc(6 * var(--u)));
  transform: skewX(-16deg);
}
.car-stats i {
  display: block;
  height: 100%;
  background: var(--acid);
  transform-origin: left;
  transition: transform 0.2s var(--ease);
}
.car-livery {
  padding-top: 1em;
  border-top: 1px solid var(--line);
}
.car-livery i {
  width: 1.65em;
  height: 0.85em;
  transform: skewX(-16deg);
  border: 1px solid #fff6;
}
.car-profile .car-limits {
  color: #ffcf98;
  font-size: max(13px, 0.9em);
}
@media (max-width: 690px) and (orientation: portrait), (max-aspect-ratio: 4/5) {
  .room-car-picker {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(178px, 1fr) auto;
  }
}
@media (max-height: 615px), (max-width: 690px), (max-aspect-ratio: 4/5) {
  .car-profile {
    --name-size: clamp(21px, min(3.8vh, 6.45vw), 34px);
    padding: clamp(8px, 1.8vh, 18px) clamp(12px, 1.65vw, 22px);
    gap: clamp(8px, 2.2vh, 20px);
  }
  .car-stats {
    gap: 9px;
  }
  .car-livery {
    padding-top: 0.48em;
  }
}
@media (max-width: 690px) and (orientation: portrait), (max-aspect-ratio: 4/5), (max-height: 530px) {
  .car-profile header {
    display: grid;
    grid-template-columns: 1fr auto;
    row-gap: 0.3em;
  }
  .car-profile h2 {
    grid-area: 1/1;
    margin: 0;
  }
  .car-status {
    grid-area: 1/2;
    gap: 0.65em;
    justify-content: end;
  }
  .car-specs {
    grid-column: 1/-1;
  }
  .car-stats {
    grid-template-columns: 1fr 1fr;
    column-gap: 1.25em;
  }
  .car-stats > div {
    row-gap: 0.2em;
  }
  .car-stats dd {
    font-size: 1em;
  }
  .car-stats > div > div {
    height: 4px;
  }
}
@media (max-height: 530px) and (min-aspect-ratio: 4/5) {
  .car-profile {
    font-size: 13px;
    gap: clamp(5px, 1.45vh, 9px);
    padding: 7px 10px;
  }
  .car-status span {
    gap: 0.3em;
  }
  .car-status svg {
    display: none;
  }
  .car-stats {
    grid-template-columns: 1fr;
    gap: 0.31em;
  }
  .car-stats > div {
    grid-template-columns: 2.75em 1fr 7.7em;
    align-items: center;
    gap: 0.4em;
  }
  .car-stats > div:lang(en) {
    grid-template-columns: 4.85em 1fr 7.7em;
  }
  .car-stats > div > div {
    grid-area: 1/2;
  }
  .car-stats dd {
    justify-content: end;
  }
  .car-livery {
    padding-top: 0.25em;
  }
}
@media (max-height: 350px) {
  .car-profile {
    gap: 4px;
    line-height: 1.18;
    padding-block: 5px;
  }
  .car-profile .car-limits {
    line-height: 1.2;
  }
  .car-stats {
    gap: 2px;
  }
}
@media (max-width: 490px) and (max-height: 635px) and (orientation: portrait) {
  .room-car-picker {
    grid-template-rows: minmax(164px, 1fr) auto;
  }
  .car-gallery {
    grid-template-rows: minmax(104px, 1fr) auto;
  }
  .car-profile {
    padding-block: 6px;
    gap: 5px;
  }
  .car-stats {
    row-gap: 6px;
  }
}
@media (max-width: 360px) {
  .car-status svg {
    display: none;
  }
  .car-stats dt:lang(en) {
    font: 700 15px/1 var(--condensed);
  }
  .car-stats dd {
    font-size: 13px;
  }
}
</style>
