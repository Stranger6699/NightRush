<script setup lang="ts">
import { computed } from 'vue'
import { Check, ChevronLeft, ChevronRight, Rotate3d, RotateCcw, Ban, Scan, Undo2 } from '@lucide/vue'
import { useSession } from '../session'
import { cars, paints, glows } from '../game/catalog'
import { two } from '../game/math'
import { wheelColors } from '../graphics/world'
import TopBar from './TopBar.vue'
import OrbitSurface from './OrbitSurface.vue'
const game = useSession()
const { profile: p } = game
const car = computed(() => cars[p.car])
const job = computed(() => p.garage[p.car])
const wheelNames = ['石墨', '银白', '古铜', '曜黑']
const metrics = computed(() => [
  { name: '极速', score: car.value.top / 335, value: car.value.top + ' km/h' },
  { name: '加速', score: car.value.thrust / 14.5, value: Math.round((car.value.thrust / 14.5) * 100) },
  { name: '操控', score: (car.value.grip - 0.66) * 2.17, value: Math.round((car.value.grip - 0.66) * 217) },
  { name: '漂移', score: car.value.slide * 0.79, value: Math.round(car.value.slide * 79) },
])
function change(type: 'paint' | 'glow' | 'wheels' | 'decals', val: number) {
  job.value[type] = val
  game.sound('change')
}
function factory() {
  p.garage[p.car] = { paint: car.value.paint, glow: car.value.glow, wheels: 0, decals: 1 }
  game.sound('back')
  game.toast('已恢复当前车辆的原厂外观')
}
</script>
<template>
  <main class="page screen garage" data-page>
    <TopBar title="我的车库" en="Garage">
      <button class="text-button" @click="factory">
        <Undo2 />
        恢复原厂
      </button>
    </TopBar>
    <div class="garage-main">
      <section class="garage-panel">
        <div class="garage-meta">
          <span>{{ car.name }}</span>
          <b>{{ car.style }}</b>
          <b>{{ car.drive }}</b>
          <b>{{ car.mass }} kg</b>
        </div>
        <h2>
          {{ car.make }}
          <b>{{ car.code }}</b>
        </h2>
        <div class="metrics">
          <div v-for="m in metrics" :key="m.name">
            <span>{{ m.name }}</span>
            <div><i :style="{ transform: 'scaleX(' + m.score + ')' }"></i></div>
            <b>{{ m.value }}</b>
          </div>
        </div>
        <div class="styles-box">
          <div class="swatch-label">
            <h3>车身涂装</h3>
            <b>{{ paints[job.paint].name }}</b>
          </div>
          <div class="paint-grid">
            <button
              v-for="(color, i) in paints"
              :key="color.hex"
              :class="{ chosen: i === job.paint }"
              :style="{ '--paint': color.hex }"
              :aria-pressed="i === job.paint"
              :aria-label="color.name"
              :title="color.name"
              @click="change('paint', i)"
            >
              <Check v-if="job.paint === i" />
            </button>
          </div>
          <div class="swatch-label">
            <h3>底盘灯</h3>
            <b>{{ glows[job.glow].name }}</b>
          </div>
          <div class="paint-grid underlights">
            <button
              v-for="(light, i) in glows"
              :key="light.hex"
              :class="{ chosen: job.glow === i }"
              :style="{ '--paint': light.hex }"
              :aria-pressed="job.glow === i"
              :aria-label="'底盘灯 ' + light.name"
              :title="light.name"
              @click="change('glow', i)"
            >
              <Ban v-if="i === 0" />
              <Check v-else-if="job.glow === i" />
            </button>
          </div>
          <div class="swatch-label">
            <h3>轮圈</h3>
            <b>{{ wheelNames[job.wheels] }}</b>
          </div>
          <div class="paint-grid wheel-grid">
            <button
              v-for="(color, i) in wheelColors"
              :key="color"
              :class="{ chosen: job.wheels === i }"
              :style="{ '--paint': color }"
              :aria-pressed="job.wheels === i"
              :aria-label="'轮圈 ' + wheelNames[i]"
              :title="wheelNames[i]"
              @click="change('wheels', i)"
            >
              <Check v-if="job.wheels === i" />
            </button>
          </div>
          <div class="swatch-label"><h3>赛车贴花</h3></div>
          <div class="segment">
            <button
              v-for="(v, i) in ['纯色', '竞速编号', '双条纹']"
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
        <OrbitSurface />
        <div class="viewer-controls">
          <span>
            <Rotate3d />
            拖动旋转
          </span>
          <span>
            <Scan />
            滚轮缩放
          </span>
          <button class="icon-button" title="重置视角" aria-label="重置视角" @click="game.resetOrbit()">
            <RotateCcw />
          </button>
        </div>
      </div>
    </div>
    <footer class="garage-bottom">
      <div class="car-tabs">
        <button class="icon-button" aria-label="上一辆" @click="game.cycleCar(-1)"><ChevronLeft /></button>
        <button
          v-for="(v, i) in cars"
          :key="v.code"
          :class="{ selected: p.car === i }"
          class="car-tab"
          :aria-pressed="p.car === i"
          @click="game.chooseCar(i)"
        >
          <small>{{ two(i + 1) }}</small>
          <span>
            {{ v.make }}
            <b>{{ v.code }}</b>
          </span>
        </button>
        <button class="icon-button" aria-label="下一辆" @click="game.cycleCar(1)"><ChevronRight /></button>
      </div>
      <button class="action primary" data-default @click="game.back()">
        <Check />
        完成改装
      </button>
    </footer>
  </main>
</template>
<style>
.garage {
  background:
    linear-gradient(90deg, #050913f5, #060b17e6 24%, #090d1961 37%, transparent 58%),
    linear-gradient(0deg, #030916e0, transparent 27%, transparent 80%, #03071699);
}
.garage-main {
  flex: 1;
  min-height: 0;
  display: flex;
  isolation: isolate;
}
.garage-panel {
  width: calc(407 * var(--u));
  position: relative;
  z-index: 1;
  overflow: auto;
  padding: calc(7 * var(--u)) calc(15 * var(--u)) calc(8 * var(--u)) calc(6 * var(--u));
  align-self: center;
  max-height: 100%;
}
.garage-meta {
  display: flex;
  align-items: center;
  gap: calc(11 * var(--u));
  margin-bottom: calc(5 * var(--u));
}
.garage-meta span {
  font-size: calc(19 * var(--u));
  letter-spacing: 0.15em;
  font-weight: 800;
  color: var(--acid);
}
.garage-meta b {
  font:
    600 max(11px, calc(12 * var(--u))) / 1.3 var(--mono),
    var(--ui);
  border: 1px solid #b4bede4d;
  color: #dce5ff;
  padding: 0.17em 0.54em;
}
.garage-panel h2 {
  font: 900 italic calc(47 * var(--u)) / 1.2 var(--display);
  white-space: nowrap;
  letter-spacing: -0.03em;
}
.garage-panel h2 b,
.car-tab b {
  font-weight: 900;
  color: var(--acid);
}
.metrics {
  margin: calc(24 * var(--u)) 0 0;
  padding-bottom: calc(23 * var(--u));
  border-bottom: 1px solid var(--line);
  display: grid;
  gap: calc(10 * var(--u));
}
.metrics > div {
  display: grid;
  grid-template-columns: 3.35em 1fr 5.27em;
  align-items: center;
  gap: 8px;
  color: #d3dded;
  font-size: max(12px, calc(14 * var(--u)));
}
.metrics > div > div {
  height: calc(8 * var(--u));
  background: #5e67885e;
  transform: skewX(-18deg);
  mask-image: repeating-linear-gradient(90deg, black 0 calc(10% - 2px), transparent calc(10% - 2px) 10%);
}
.metrics i {
  display: block;
  width: 100%;
  height: 100%;
  background: linear-gradient(90deg, #6f8797, #d9f1ff);
  transform-origin: left;
  transition: transform 0.42s var(--ease);
}
.metrics b {
  font: 700 italic max(12px, calc(15 * var(--u))) var(--display);
  text-align: right;
  color: white;
}
.swatch-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: calc(18 * var(--u)) 0 calc(8 * var(--u));
}
.swatch-label h3 {
  font-weight: 680;
  font-size: max(13px, calc(15 * var(--u)));
  letter-spacing: 0.08em;
}
.swatch-label b {
  font-size: max(11px, calc(13 * var(--u)));
  color: #bfc9df;
  font-weight: 520;
}
.paint-grid {
  display: grid;
  grid-template-columns: repeat(10, 1fr);
  gap: calc(4 * var(--u));
}
.paint-grid button {
  display: grid;
  place-items: center;
  height: calc(36 * var(--u));
  position: relative;
  border: 2px solid transparent;
}
.paint-grid button:before {
  content: '';
  position: absolute;
  inset: 2px;
  background: linear-gradient(155deg, #ffffff30, transparent 45%, #10111a2b), var(--paint);
}
.paint-grid button:hover {
  border-color: #fff7;
}
.paint-grid button.chosen {
  border-color: var(--acid);
}
.paint-grid svg {
  position: relative;
  color: white;
  filter: drop-shadow(0 1px 2px #020713);
  width: calc(18 * var(--u));
  height: calc(18 * var(--u));
  stroke-width: 2.8;
}
.underlights {
  grid-template-columns: repeat(6, 1fr);
}
.underlights button:before {
  background: linear-gradient(to bottom, #070d1bd4, #070d1b12), var(--paint);
  border-bottom: 3px solid var(--paint);
}
.wheel-grid {
  grid-template-columns: repeat(4, 1fr);
}
.wheel-grid button:before {
  background: linear-gradient(132deg, #fff0, #fff6 45%, transparent 50%, #0004), var(--paint);
}
.garage-camera {
  flex: 1;
  position: relative;
}
.viewer-controls {
  position: absolute;
  right: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  gap: calc(20 * var(--u));
  font-size: max(12px, calc(14 * var(--u)));
  color: #e0e5f5;
  background: #080b15ad;
  backdrop-filter: blur(4px);
  padding-left: calc(20 * var(--u));
}
.viewer-controls span {
  display: flex;
  align-items: center;
  gap: 0.49em;
}
.viewer-controls span svg {
  height: 1.3em;
  width: 1.3em;
}
.garage-bottom,
.car-tabs,
.car-tab {
  display: flex;
  align-items: center;
  gap: calc(10 * var(--u));
}
.garage-bottom {
  justify-content: space-between;
}
.car-tabs .icon-button {
  height: calc(56 * var(--u));
}
.car-tab {
  position: relative;
  height: calc(56 * var(--u));
  padding: 0 calc(24 * var(--u));
  gap: calc(14 * var(--u));
  white-space: nowrap;
  background: #111a2adb;
  border: 1px solid var(--line);
  color: #b9c6d9;
  font: 900 italic calc(17 * var(--u)) var(--display);
}
.car-tab small {
  font: 500 0.74em var(--mono);
  color: #919aae;
}
.car-tab b {
  color: inherit;
}
.car-tab:hover {
  background: #263453;
}
.car-tab.selected {
  border-color: var(--acid);
  color: white;
}
.car-tab.selected:before {
  position: absolute;
  content: '';
  bottom: 0;
  left: 25%;
  width: 50%;
  height: 3px;
  background: var(--acid);
}
.car-tab.selected b {
  color: var(--acid);
}
</style>
