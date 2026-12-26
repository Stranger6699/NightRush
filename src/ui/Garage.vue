<script setup lang="ts">
import { computed, nextTick, ref, watch, watchPostEffect } from 'vue'
import { Check, ChevronLeft, ChevronRight, Rotate3d, RotateCcw, Ban, SteeringWheel, Undo2 } from '@lucide/vue'
import { useSession } from '../session'
import { isEnglish, label, t } from '../i18n'
import { cars, paints, glows, isHoverBike, stockPaint, type PaintJob } from '../game/catalog'
import { two } from '../game/math'
import { wheelColors } from '../graphics/world'
import { carMetrics } from './carMetrics'
import TopBar from './TopBar.vue'
import OrbitSurface from './OrbitSurface.vue'
import CabinViewer from './CabinViewer.vue'
const game = useSession()
const { profile: p } = game
const car = computed(() => cars[p.car])
const job = computed(() => p.garage[p.car])
const hardware = computed(() => (isHoverBike(p.car) ? t('推进器', 'Thrusters') : t('轮圈', 'Rims')))
const wheelNames = computed(() => [
  t('石墨', 'Graphite'),
  t('银白', 'Silver'),
  t('古铜', 'Bronze'),
  t('曜黑', 'Black'),
])
const metrics = computed(() => carMetrics(car.value))
const groups = computed(
  () =>
    [
      {
        key: 'paint',
        title: t('车身涂装', 'Paint'),
        colors: paints.map(c => ({ hex: c.hex, name: label(c.name) })),
      },
      {
        key: 'glow',
        title: t('底盘灯', 'Underglow'),
        colors: glows.map(c => ({ hex: c.hex, name: label(c.name) })),
      },
      {
        key: 'wheels',
        title: hardware.value,
        colors: wheelColors.map((hex, i) => ({ hex, name: wheelNames.value[i] })),
      },
    ] as const
)
const decals = computed(() => [t('纯色', 'Solid'), t('竞速编号', 'Number'), t('双条纹', 'Stripes')])
// The saved garage is always the visible one. Undo only lives for this visit,
// independently for each car, so switching tabs can't restore another paint job.
const previous = ref<Partial<Record<number, PaintJob>>>({})
function change(type: keyof PaintJob, val: number) {
  if (job.value[type] === val) return
  delete previous.value[p.car]
  job.value[type] = val
  game.sound('change')
}
function factory() {
  const undo = previous.value[p.car]
  if (undo) {
    p.garage[p.car] = undo
    delete previous.value[p.car]
  } else {
    previous.value[p.car] = { ...job.value }
    p.garage[p.car] = stockPaint(car.value)
  }
  game.sound(undo ? 'change' : 'back')
}
const viewport = ref<HTMLElement>()
const controls = ref<HTMLElement>()
const interiorButton = ref<HTMLButtonElement>()
const inspecting = computed(() => !!game.cabinView.value)
function frameCar() {
  if (inspecting.value || !viewport.value || !controls.value) return
  const { left, top, width, bottom } = viewport.value.getBoundingClientRect()
  const height = Math.min(bottom, controls.value.getBoundingClientRect().top) - top
  if (width > 0 && height > 0) game.frameGarage({ left, top, width, height })
}
// Keep the paint controls and their scroll position, but only frame a visible showroom.
watchPostEffect(cleanup => {
  if (inspecting.value) return
  const layout = new ResizeObserver(frameCar)
  layout.observe(viewport.value!)
  layout.observe(controls.value!)
  cleanup(() => layout.disconnect())
})
watch(() => p.car, frameCar, { flush: 'post' })
watch(inspecting, inside => {
  // Wait for v-show to restore the button before handing back keyboard / pad focus.
  if (!inside) void nextTick(() => interiorButton.value?.focus({ preventScroll: true }))
})

const views = ['front', 'side', 'rear'] as const
let angle = 0
function rotate() {
  game.resetOrbit(views[angle])
  angle = (angle + 1) % views.length
}
function resetView() {
  angle = 0
  game.resetOrbit()
}
</script>
<template>
  <CabinViewer v-if="inspecting" />
  <main v-show="!inspecting" class="page screen garage" :data-page="!inspecting || undefined" :inert="inspecting">
    <TopBar title="我的车库" en="Garage">
      <button
        ref="interiorButton"
        class="text-button garage-interior"
        data-cabin-open
        @click="game.inspectCabin('driver')"
      >
        <SteeringWheel />
        {{ t('查看内饰', 'Interior') }}
      </button>
      <button class="text-button garage-restore" :class="{ acid: previous[p.car] }" @click="factory">
        <Undo2 v-if="previous[p.car]" />
        <RotateCcw v-else />
        {{ previous[p.car] ? t('撤销恢复', 'Undo reset') : t('恢复原厂', 'Restore Stock') }}
      </button>
    </TopBar>
    <section class="garage-panel">
      <header class="garage-model">
        <div class="garage-meta">
          <span v-if="!isEnglish">{{ car.name }}</span>
          <b>{{ label(car.style) }}</b>
          <b>{{ car.drive }}</b>
          <b>{{ car.mass }} kg</b>
        </div>
        <h2>
          {{ car.make }}
          <b>{{ car.code }}</b>
        </h2>
      </header>
      <div class="metrics garage-metrics">
        <div v-for="m in metrics" :key="m.name">
          <span>{{ m.name }}</span>
          <div><i :style="{ transform: 'scaleX(' + m.score + ')' }"></i></div>
          <b>{{ m.value }}{{ m.unit }}</b>
        </div>
      </div>
      <div class="styles-box">
        <section v-for="group in groups" :key="group.key" :class="'swatches-' + group.key">
          <div class="swatch-label">
            <h3>{{ group.title }}</h3>
            <b>{{ group.colors[job[group.key]].name }}</b>
          </div>
          <div class="paint-grid" role="group" :aria-label="group.title">
            <button
              v-for="(color, i) in group.colors"
              :key="color.hex"
              :style="{ '--paint': color.hex }"
              :aria-pressed="i === job[group.key]"
              :aria-label="(group.key === 'paint' ? '' : group.title + ' ') + color.name"
              :title="color.name"
              @click="change(group.key, i)"
            >
              <Ban v-if="group.key === 'glow' && i === 0" />
              <Check v-else-if="job[group.key] === i" />
            </button>
          </div>
        </section>
      </div>
      <div class="garage-decals">
        <h3>{{ t('赛车贴花', 'Decals') }}</h3>
        <div class="segment" role="group" :aria-label="t('赛车贴花', 'Decals')">
          <button
            v-for="(v, i) in decals"
            :key="i"
            :class="{ selected: job.decals === i }"
            :aria-pressed="job.decals === i"
            @click="change('decals', i)"
          >
            {{ v }}
          </button>
        </div>
      </div>
    </section>
    <div class="garage-camera">
      <div ref="viewport" class="garage-viewport"><OrbitSurface /></div>
      <div ref="controls" class="viewer-controls">
        <span class="viewer-hint">{{ t('拖动旋转', 'Drag to rotate') }}</span>
        <span class="viewer-hint zoom-pointer">{{ t('滚轮缩放', 'Scroll to zoom') }}</span>
        <span class="viewer-hint zoom-touch">{{ t('双指缩放', 'Pinch to zoom') }}</span>
        <button
          class="icon-button"
          :aria-label="t('切换视角', 'Cycle view')"
          :title="t('切换视角', 'Cycle view')"
          @click="rotate"
        >
          <Rotate3d />
        </button>
        <button
          class="icon-button"
          :title="t('重置视角', 'Reset view')"
          :aria-label="t('重置视角', 'Reset view')"
          @click="resetView"
        >
          <RotateCcw />
        </button>
      </div>
    </div>
    <footer class="garage-bottom">
      <div class="car-tabs">
        <button class="icon-button" :aria-label="t('上一辆', 'Previous car')" @click="game.cycleCar(-1)">
          <ChevronLeft />
        </button>
        <button
          v-for="(v, i) in cars"
          :key="v.code"
          :class="{ selected: p.car === i }"
          class="car-tab"
          :style="{ '--paint': paints[p.garage[i].paint].hex }"
          :title="v.make + ' ' + v.code"
          :aria-label="v.make + ' ' + v.code"
          :aria-pressed="p.car === i"
          @click="game.chooseCar(i)"
        >
          <small>{{ two(i + 1) }}</small>
          <span>
            <span class="car-make">{{ v.make }}</span>
            <b>{{ v.code }}</b>
          </span>
        </button>
        <button class="icon-button" :aria-label="t('下一辆', 'Next car')" @click="game.cycleCar(1)">
          <ChevronRight />
        </button>
      </div>
      <button class="action primary" data-default :aria-label="t('完成改装', 'Done')" @click="game.back()">
        <Check />
        <span>
          {{ t('完成', 'Done') }}
          <span v-if="!isEnglish" class="done-long">改装</span>
        </span>
      </button>
    </footer>
  </main>
</template>
<style>
.garage.screen {
  --tap: clamp(44px, 6.4vh, 68px);
  --strip: clamp(46px, 7.2vh, 78px);
  --panel-space: clamp(8px, 1.5vh, 20px);
  display: grid;
  grid-template-columns: clamp(336px, 30vw, 660px) minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr) var(--strip);
  grid-template-areas: 'bar bar' 'panel camera' 'tabs tabs';
  gap: var(--panel-space);
  background:
    linear-gradient(90deg, #050913fa, #060b17ed 24%, #090d1994 37%, transparent 58%),
    linear-gradient(0deg, #030916ed, transparent 28%, transparent 80%, #030716bb);
}
.garage .topbar {
  grid-area: bar;
}
.garage .garage-restore,
.garage .garage-interior {
  min-height: var(--tap);
  padding-inline: 0.65em;
  background: #0b1328cb;
  border: 1px solid var(--line);
  font-size: max(14px, calc(15 * var(--u)));
  white-space: nowrap;
}
.garage .garage-interior {
  color: var(--acid);
  border-color: #d4ff207a;
  background: linear-gradient(120deg, #d4ff2014, transparent), #0b1328eb;
}
.garage-restore svg,
.garage-interior svg {
  width: 1.2em;
  height: 1.2em;
}
.garage-restore.acid {
  color: var(--acid);
  border-color: #d4ff2066;
}
.garage-panel {
  grid-area: panel;
  display: flex;
  flex-direction: column;
  justify-content: safe center;
  gap: var(--panel-space);
  min-height: 0;
  overflow: auto;
  padding: 3px 7px 3px 3px;
}
.garage-meta {
  display: flex;
  align-items: center;
  gap: max(6px, calc(10 * var(--u)));
  white-space: nowrap;
  margin-bottom: 0.28em;
}
.garage-meta span {
  font-size: max(16px, calc(19 * var(--u)));
  letter-spacing: 0.15em;
  font-weight: 800;
  color: var(--acid);
}
.garage-meta b {
  font:
    600 max(12px, calc(13 * var(--u))) / 1.3 var(--mono),
    var(--ui);
  border: 1px solid #b4bede4d;
  background: #0a1226a3;
  color: #dce5ff;
  padding: 0.17em 0.54em;
}
.garage-panel h2 {
  font: 900 italic clamp(32px, 3.3vw, 82px) / 1.08 var(--display);
  white-space: nowrap;
  letter-spacing: -0.03em;
}
.garage-panel h2 b,
.car-tab.selected b {
  color: var(--acid);
}
.metrics {
  padding-bottom: var(--panel-space);
  border-bottom: 1px solid var(--line);
  display: grid;
  gap: clamp(4px, 0.8vh, 11px);
}
.metrics > div {
  display: grid;
  grid-template-columns: 3.35em 1fr 5.4em;
  align-items: center;
  gap: 8px;
  color: #d3dded;
  font-size: max(13px, calc(14 * var(--u)));
}
.metrics:lang(en) > div {
  grid-template-columns: 5em 1fr 5.4em;
}
.metrics > div > div {
  height: max(5px, calc(7 * var(--u)));
  background: #9caacf40;
  transform: skewX(-18deg);
  mask-image: repeating-linear-gradient(90deg, black 0 calc(10% - 2px), transparent calc(10% - 2px) 10%);
}
.metrics i {
  display: block;
  width: 100%;
  height: 100%;
  background: linear-gradient(90deg, #71b8da, #c8f4ff);
  transform-origin: left;
  transition: transform 0.42s var(--ease);
}
.metrics b {
  font: 700 italic max(13px, calc(15 * var(--u))) var(--display);
  text-align: right;
  white-space: nowrap;
  color: white;
}
.styles-box {
  display: grid;
  gap: var(--panel-space);
  grid-auto-rows: auto;
}
.styles-box > section {
  display: grid;
  grid-template-rows: auto 1fr;
  gap: clamp(2px, 0.55vh, 8px);
  min-width: 0;
}
.swatch-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4em;
  padding-inline: 3px;
  white-space: nowrap;
}
.swatch-label h3,
.garage-decals h3 {
  font-weight: 720;
  font-size: max(14px, calc(16 * var(--u)));
  letter-spacing: 0.03em;
}
.swatch-label b {
  font-size: max(13px, calc(14 * var(--u)));
  color: #c4d1e7;
  font-weight: 520;
}
.paint-grid {
  display: grid;
  grid-template-columns: repeat(10, minmax(0, 1fr));
  grid-auto-rows: minmax(clamp(34px, 5.4vh, 62px), 1fr);
}
.swatches-glow .paint-grid {
  grid-template-columns: repeat(6, 1fr);
}
.swatches-wheels .paint-grid {
  grid-template-columns: repeat(4, 1fr);
}
.paint-grid button {
  display: grid;
  place-items: center;
  position: relative;
  touch-action: manipulation;
}
.paint-grid button::before {
  content: '';
  position: absolute;
  inset: 3px;
  background: linear-gradient(155deg, #ffffff48, transparent 42%, #10111a47), var(--paint);
  border: 1px solid #ffffff24;
  border-radius: 3px;
}
.swatches-glow button::before {
  background: linear-gradient(to bottom, #070d1bda, #070d1b0a), var(--paint);
  border-bottom: 3px solid var(--paint);
}
.swatches-wheels button::before {
  background: linear-gradient(132deg, #fff0, #fff6 45%, transparent 50%, #0004), var(--paint);
}
.paint-grid button[aria-pressed='true']::before {
  box-shadow:
    0 0 0 1px #030812,
    0 0 0 3px var(--acid);
}
.paint-grid svg {
  position: relative;
  color: white;
  width: clamp(20px, 2.6vh, 32px);
  height: clamp(20px, 2.6vh, 32px);
  stroke-width: 3;
  background: #020713c7;
  padding: 3px;
  border-radius: 50%;
}
.garage-decals h3 {
  margin: 0 0 var(--panel-space) 3px;
}
.garage-decals .segment {
  padding: 0;
  border: 0;
  gap: 4px;
  background: none;
}
.garage-decals .segment button {
  min-height: var(--tap);
  padding-inline: 0.2em;
  font-size: max(14px, calc(15 * var(--u)));
}
.garage-decals .segment button:not(.selected) {
  background: #152038eb;
  box-shadow: inset 0 0 0 1px var(--line);
}
.garage-camera {
  grid-area: camera;
  position: relative;
}
.garage-viewport {
  position: absolute;
  inset: 0;
}
.viewer-controls {
  position: absolute;
  right: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: max(13px, calc(14 * var(--u)));
  color: #e0e5f5;
  background: #080b15ad;
  padding-left: 1.1em;
}
.viewer-hint {
  margin-right: 0.8em;
}
.viewer-controls .icon-button {
  width: var(--tap);
  height: var(--tap);
  background-color: #101c33;
  backdrop-filter: none;
}
.zoom-touch {
  display: none;
}
.garage-bottom,
.car-tabs,
.car-tab {
  display: flex;
  align-items: center;
  gap: clamp(5px, 0.7vw, 16px);
}
.garage-bottom {
  grid-area: tabs;
}
.car-tabs,
.car-tab {
  flex: 1;
  min-width: 0;
}
.garage-bottom :is(.icon-button, .action),
.car-tab {
  height: var(--strip);
}
.car-tab {
  container: car-tab / inline-size;
  position: relative;
  justify-content: center;
  gap: 0.5em;
  white-space: nowrap;
  background: #111a2aef;
  border: 1px solid var(--line);
  color: #cad5e6;
  font: 900 italic max(15px, calc(17 * var(--u))) var(--display);
}
.car-tab small {
  font: 500 0.74em var(--mono);
  color: #a7b6cd;
}
.car-tab::before {
  position: absolute;
  content: '';
  bottom: 2px;
  width: 36%;
  height: max(2px, calc(3 * var(--u)));
  transform: skewX(-20deg);
  background: var(--paint);
}
.car-make {
  margin-right: 0.23em;
}
.car-tab.selected {
  border-color: var(--acid);
  color: white;
  background: #263143;
}
.car-tab.selected::before {
  width: 60%;
  background: var(--acid);
}
@container car-tab (max-width: 7.4em) {
  .car-tab small {
    display: none;
  }
}
@container car-tab (max-width: 6em) {
  .car-make {
    display: none;
  }
  .car-tab b {
    font-size: 1.13em;
  }
}
@media (hover: hover) {
  .garage .garage-interior:hover {
    color: var(--dark);
    background: var(--acid);
  }
  .paint-grid button[aria-pressed='false']:hover::before {
    outline: 2px solid white;
  }
  .garage-decals .segment button:not(.selected):hover,
  .car-tab:hover,
  .viewer-controls .icon-button:hover {
    background: #263453;
  }
}
@media (pointer: coarse) {
  .zoom-touch {
    display: inline;
  }
  .zoom-pointer {
    display: none;
  }
  .paint-grid {
    grid-auto-rows: minmax(44px, 1fr);
  }
}
@media (pointer: coarse) and (max-width: 1500px) {
  .swatches-paint .paint-grid {
    grid-template-columns: repeat(5, 1fr);
  }
}
@media (max-height: 635px), (max-width: 980px), (max-aspect-ratio: 27/25) {
  .garage.screen {
    --pad: clamp(4px, calc(6vh - 15px), 18px);
    --tap: clamp(44px, 13.25vh, 52px);
    --strip: var(--tap);
    --panel-space: clamp(3px, calc(4vh - 10px), 12px);
    --garage-inset: clamp(10px, 2.1vw, 32px);
    grid-template-columns: clamp(228px, 35vw, 414px) minmax(0, 1fr);
    grid-template-rows: var(--tap) auto minmax(0, 1fr) auto var(--strip);
    grid-template-areas:
      'bar bar'
      'styles metrics'
      'styles camera'
      'styles decals'
      'tabs tabs';
    column-gap: clamp(8px, 1.7vw, 28px);
    padding: max(env(safe-area-inset-top), var(--pad)) max(env(safe-area-inset-right), var(--garage-inset))
      max(env(safe-area-inset-bottom), var(--pad)) max(env(safe-area-inset-left), var(--garage-inset));
  }
  .garage .topbar {
    gap: 10px;
  }
  .garage .topbar h1 {
    font-size: clamp(18px, 4.3vh, 26px);
  }
  .garage .topbar .back-button {
    width: var(--tap);
    height: var(--tap);
    margin: 0;
  }
  .garage .topbar > b {
    display: none;
  }
  .garage .top-line {
    visibility: hidden;
  }
  .garage-panel,
  .garage-camera {
    display: contents;
  }
  .garage-model {
    grid-area: bar;
    z-index: 1;
    pointer-events: none;
    display: flex;
    flex-direction: row-reverse;
    align-items: center;
    justify-self: center;
    gap: 1em;
  }
  .garage-meta {
    margin: 0;
  }
  .garage-meta span {
    display: none;
  }
  .garage-model h2 {
    font-size: clamp(19px, 2.9vw, 31px);
    text-shadow: 0 2px 5px #020612;
  }
  .styles-box {
    grid-area: styles;
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
    grid-template-rows: repeat(2, minmax(min-content, 1fr));
    gap: var(--panel-space) 4px;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    align-self: center;
    height: 100%;
    max-height: 380px;
    align-content: safe center;
  }
  .styles-box > section {
    gap: 2px;
    grid-template-rows: auto minmax(min-content, 1fr);
  }
  .swatch-label {
    line-height: 1.23;
    min-height: 18px;
  }
  .swatch-label h3 {
    font-size: clamp(14px, 3vh, 17px);
  }
  .swatch-label b {
    font-size: clamp(12px, 2.8vh, 15px);
  }
  .swatches-paint {
    grid-column: 1/-1;
  }
  .paint-grid {
    grid-auto-rows: minmax(44px, 1fr);
  }
  .swatches-paint .paint-grid {
    grid-template-columns: repeat(5, 1fr);
  }
  .swatches-glow .paint-grid {
    grid-template-columns: repeat(3, 1fr);
  }
  .swatches-wheels .paint-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .swatches-wheels,
  .swatches-glow {
    container: swatches / inline-size;
  }
  .swatches-wheels .swatch-label {
    padding-left: 6px;
  }
  .metrics {
    grid-area: metrics;
    grid-template-columns: 1.15fr 1fr 1fr 1fr;
    background: linear-gradient(100deg, #091026eb, #121b30bf);
    gap: clamp(9px, 1.8vw, 26px);
    border: 1px solid var(--line);
    padding: max(4px, 1.5vh) clamp(7px, 1.5vw, 20px);
  }
  .garage .metrics > div {
    grid-template-columns: auto auto;
    justify-content: space-between;
    gap: 4px 2px;
    line-height: 1.15;
    font-size: clamp(13px, 1.75vw, 16px);
  }
  .metrics > div > div {
    grid-column: 1/-1;
    grid-row: 2;
    height: 4px;
  }
  .metrics b {
    font-size: clamp(13px, 1.75vw, 16px);
  }
  .garage-camera .garage-viewport {
    grid-area: camera;
    position: relative;
  }
  .garage-decals {
    grid-area: decals;
    display: flex;
    gap: 12px;
    align-items: center;
    margin-right: calc(2 * var(--tap) + 14px);
    min-width: 0;
  }
  .garage-decals h3 {
    margin: 0;
    white-space: nowrap;
  }
  .garage-decals .segment {
    flex: 1;
  }
  .garage-decals .segment button {
    font-size: clamp(14px, 1.88vw, 18px);
  }
  .viewer-controls {
    grid-area: decals;
    justify-self: end;
    position: static;
    gap: 4px;
    padding: 0;
    background: none;
  }
  .viewer-hint {
    display: none;
  }
  .garage-bottom .action {
    padding-inline: 1.1em;
    gap: 0.48em;
  }
  .garage-bottom,
  .car-tabs {
    gap: clamp(4px, 0.6vw, 8px);
  }
  .garage-bottom .icon-button {
    display: none;
  }
}
@media (min-aspect-ratio: 27/25) and (max-height: 352px) {
  .garage.screen {
    --pad: 2px;
    --panel-space: 2px;
  }
  .styles-box {
    margin-block: -1px;
    height: calc(100% + 2px);
  }
  .styles-box > section {
    gap: 0;
  }
  .swatch-label {
    min-height: 15px;
    line-height: 15px;
  }
  .swatch-label h3 {
    font-size: 13px;
  }
  .paint-grid button::before {
    inset-block: 4px;
  }
}
@media (min-aspect-ratio: 27/25) and (min-width: 981px) and (min-height: 636px) and (max-height: 770px) {
  .garage.screen {
    --panel-space: 6px;
    padding-block: max(14px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-bottom));
  }
}
@container swatches (max-width:105px) {
  .swatch-label b {
    display: none;
  }
}
@container swatches (max-width: 195px) {
  .swatch-label:lang(en) b {
    font-family: var(--condensed);
  }
}
@container swatches (max-width:164px) {
  .swatch-label:lang(en) b {
    display: none;
  }
}
@media (min-width: 735px) and (max-width: 980px) {
  .garage-metrics:lang(en) {
    grid-template-columns: 1.4fr 1fr 1.12fr 1fr;
  }
  .garage .metrics:lang(en) > div {
    font-family: var(--condensed);
    font-size: 16px;
  }
}
@media (max-width: 845px) {
  .garage-decals h3,
  .garage-meta b:last-child {
    display: none;
  }
  .garage-restore,
  .garage-bottom .action {
    letter-spacing: 0;
  }
  .garage-bottom .done-long {
    display: none;
  }
}
@media (max-width: 734px) {
  .garage .metrics > div {
    grid-template-columns: 1fr;
    justify-items: center;
    gap: 2px;
  }
  .metrics > div > div {
    width: 100%;
    grid-row: 3;
    height: 3px;
    margin-top: 1px;
  }
  .metrics {
    grid-template-columns: 1.25fr 1fr 1.1fr 1fr;
    gap: 6px;
    padding: 4px 6px;
  }
  .metrics:lang(en) span {
    font-family: var(--condensed);
    font-size: 14px;
  }
  .garage-meta {
    display: none;
  }
  .garage-decals .segment {
    gap: 2px;
  }
  .garage-decals .segment button {
    padding-inline: 0.15em;
    font-size: 13px;
  }
  .garage-decals .segment button:lang(en) {
    font: 700 15px var(--condensed);
  }
  .garage-bottom .action {
    padding-inline: 0.72em;
  }
}
@media (min-width: 621px) and (max-width: 980px) and (min-aspect-ratio: 27/25) {
  .garage-model {
    margin-right: 12vw;
  }
}
@media (max-width: 620px) {
  .garage .garage-restore,
  .garage .garage-interior {
    gap: 4px;
    padding-inline: 0.44em;
  }
  .garage .garage-restore svg,
  .garage .garage-interior svg,
  .garage-bottom .action svg {
    display: none;
  }
  .garage .garage-restore:lang(en),
  .garage .garage-interior:lang(en) {
    font: 700 16px var(--condensed);
  }
  .garage-bottom .action {
    padding-inline: 10px;
  }
  .garage .metrics > div {
    font-size: 12px;
  }
  .garage-decals {
    margin-right: calc(2 * var(--tap) + 8px);
  }
  .viewer-controls {
    gap: 3px;
  }
}
@media (max-aspect-ratio: 27/25) {
  .garage.screen {
    --tap: clamp(44px, 5.9vh, 62px);
    --panel-space: clamp(4px, 1.25vh, 14px);
    --garage-inset: clamp(12px, 4vw, 42px);
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: var(--tap) minmax(92px, 1fr) auto minmax(0, min(34vh, 390px)) auto auto;
    grid-template-areas: 'bar' 'camera' 'metrics' 'styles' 'decals' 'tabs';
    background: linear-gradient(#040815bc, transparent 17%, transparent 29%, #060c19aa 40%, #070d1afc 56%);
  }
  .garage-model,
  .viewer-controls {
    grid-area: camera;
    align-self: end;
    position: relative;
  }
  .garage-model {
    justify-self: start;
  }
  .garage-model h2 {
    font-size: clamp(23px, 5vw, 36px);
  }
  .garage-decals {
    margin-right: 0;
  }
  .garage-bottom {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 5px;
  }
  .car-tabs {
    display: contents;
  }
  .garage-bottom .action {
    padding-inline: 0;
    font-size: 15px;
  }
  .garage-bottom .action svg,
  .garage-bottom .done-long {
    display: none;
  }
  .garage .top-line {
    visibility: visible;
  }
  .garage .styles-box {
    max-height: none;
  }
}
@media (max-aspect-ratio: 27/25) and (max-height: 785px) {
  .garage.screen {
    --pad: clamp(5px, 1.3vh, 12px);
    --panel-space: clamp(4px, 0.88vh, 8px);
    grid-template-rows: var(--tap) minmax(100px, 1fr) auto minmax(0, 224px) auto auto;
  }
}
@media (max-aspect-ratio: 27/25) and (min-width: 580px) {
  .garage-bottom {
    grid-template-columns: repeat(9, minmax(0, 1fr)) 1.6fr;
  }
}
@media (max-aspect-ratio: 27/25) and (max-height: 695px) {
  .garage.screen {
    --pad: 4px;
    --panel-space: 4px;
    grid-template-rows: var(--tap) minmax(80px, 1fr) auto minmax(0, 220px) auto auto;
  }
  .garage .swatch-label {
    min-height: 16px;
    line-height: 16px;
  }
  .garage .styles-box > section {
    gap: 1px;
  }
  .garage .topbar h1,
  .garage .top-line:before {
    display: none;
  }
  .garage .top-line {
    visibility: hidden;
  }
  .garage-model {
    grid-area: bar;
    align-self: center;
    margin-left: clamp(49px, 15.3vw, 54px);
  }
  .garage-model h2 {
    font-size: min(5vw, 19px);
  }
  .viewer-controls {
    grid-area: decals;
  }
  .garage-decals {
    margin-right: calc(2 * var(--tap) + 8px);
  }
}
@media (max-width: 380px) {
  .garage .topbar {
    gap: 5px;
  }
  .garage .topbar h1 {
    font-size: 5.6vw;
  }
  .garage .garage-interior,
  .garage .garage-restore {
    padding-inline: 0.35em;
  }
}
</style>
