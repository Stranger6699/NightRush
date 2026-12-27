<script setup lang="ts">
import { computed } from 'vue'
import { t } from '../i18n'
import DrivingIcon from './DrivingIcon.vue'
const props = defineProps<{
  speed: number
  gear: number
  directDrive?: boolean
  rpm?: number
  charge: number
  boost: boolean
  draft: boolean
  fuel?: string
}>()
const ticks = Array.from({ length: 55 }, (_, i) => ({ angle: -118 + i * 4.45, long: i % 6 === 0, red: i > 45 }))
// The needle moves continuously. The scale only changes at a tick boundary or when boost toggles.
const lastLit = computed(() => Math.floor((props.rpm ?? 0) * ticks.length))
</script>
<template>
  <div
    class="tacho"
    :class="{ boost, charging: draft }"
    :aria-label="
      t('车速 ' + speed + ' 公里每小时，氮气 ' + charge + '%', 'Speed ' + speed + ' km/h, nitro ' + charge + '%')
    "
  >
    <svg v-if="rpm !== undefined" viewBox="0 0 280 250" class="dial">
      <defs>
        <radialGradient id="dial-halo">
          <stop offset="0" stop-color="#040714" stop-opacity=".72" />
          <stop offset=".76" stop-color="#050915" stop-opacity=".62" />
          <stop offset="1" stop-color="#020816" stop-opacity="0" />
        </radialGradient>
      </defs>
      <circle cx="140" cy="136" r="135" fill="url(#dial-halo)" />
      <g transform="translate(140,136)">
        <path d="M-96.7 51.4 A109.5 109.5 0 1 1 92.2 59" stroke="#d4d9fb55" stroke-width="1" fill="none" />
        <g v-memo="[lastLit, boost]">
          <g v-for="(t, i) in ticks" :key="i" :transform="'rotate(' + t.angle + ')'">
            <path
              :d="'M0 -122 V' + (t.long ? -102 : -108)"
              :stroke="t.red ? '#ff4861' : boost ? '#57efff' : '#d5ff22'"
              :opacity="lastLit >= i ? 1 : t.red ? 0.52 : 0.18"
              :stroke-width="t.long ? 6.5 : 4.9"
            />
            <path v-if="t.long" d="M0 -98V-91" stroke="#dbe8ffbc" stroke-width="2" />
          </g>
        </g>
        <g :transform="'rotate(' + (-118 + rpm * 240) + ')'"><path d="M-5 -133H5L0 -124Z" fill="#fff" /></g>
      </g>
    </svg>
    <div class="gear">
      <i>{{ gear < 0 ? 'R' : directDrive ? 'D' : gear }}</i>
    </div>
    <span class="speed">
      <b v-if="speed < 100">{{ speed < 10 ? '00' : '0' }}</b>
      <span>{{ speed }}</span>
    </span>
    <span class="unit">KM/H</span>
    <div class="nitro">
      <div class="nitro-label">
        <DrivingIcon name="nitro" :class="{ empty: !charge }" />
        <span>{{ fuel || (draft ? t('尾流充能', 'Charging') : boost ? t('加速中', 'Boost') : 'NITRO') }}</span>
        <b>{{ charge }}%</b>
      </div>
      <div class="nitro-meter" v-memo="[charge]">
        <i v-for="n in 12" :key="n">
          <em :style="{ transform: 'scaleX(' + Math.max(0, Math.min(1, charge * 0.12 - (n - 1))) + ')' }"></em>
        </i>
      </div>
    </div>
  </div>
</template>
<style>
.tacho {
  width: calc(280 * var(--u));
  height: calc(263 * var(--u));
  position: relative;
  color: #f6f9ff;
  filter: drop-shadow(0 3px 9px #0007);
}
.dial {
  width: 100%;
  height: 95%;
  overflow: visible;
}
.gear,
.speed,
.unit,
.nitro {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
}
.gear {
  top: 15%;
  font: 900 italic calc(22 * var(--u)) / 1.3 var(--display);
  color: #111925;
  display: grid;
  place-items: center;
  background: var(--acid);
  min-width: 13.2%;
  clip-path: polygon(12% 0, 100% 0, 88% 100%, 0 100%);
}
.speed {
  display: flex;
  white-space: nowrap;
  font: 900 calc(95 * var(--u)) / 0.95 var(--condensed);
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.012em;
  top: 27%;
  transform: translateX(-52%) skewX(-10deg);
  text-shadow: 0 3px 12px #0b112a66;
}
.speed b {
  color: #cddbf24f;
  font-weight: inherit;
}
.unit {
  font: 900 italic max(10px, calc(15 * var(--u))) var(--display);
  top: 62.2%;
  letter-spacing: 0.17em;
  color: #e6ebfd;
}
.nitro {
  bottom: 3.4%;
  width: 73%;
  color: #4bedff;
}
.nitro-label {
  display: flex;
  white-space: nowrap;
  align-items: center;
  gap: calc(6 * var(--u));
  font: 900 italic max(10px, calc(14 * var(--u))) / 1.1 var(--display);
  letter-spacing: 0.053em;
}
.nitro-label svg {
  width: 1.2em;
  height: 1.2em;
}
.nitro-label .empty {
  opacity: 0.55;
}
.nitro-label:lang(en) span {
  font-family: var(--condensed);
  font-style: normal;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}
.nitro-label b {
  margin-left: auto;
  font-weight: 900;
}
.nitro-meter {
  display: flex;
  gap: calc(3 * var(--u));
  height: calc(12 * var(--u));
  transform: skewX(-22deg);
  margin-top: calc(5 * var(--u));
}
.nitro-meter i {
  flex: 1;
  background: #8fdbea4f;
  position: relative;
}
.nitro-meter em {
  position: absolute;
  inset: 0;
  transform-origin: left;
  background: currentColor;
  box-shadow: 0 0 10px #30d6ff54;
}
.boost .gear {
  background: var(--ice);
}
.charging .nitro {
  color: var(--acid);
  text-shadow: 0 0 12px #b6ff3b88;
}
.charging .nitro-meter {
  box-shadow: 0 0 14px #cfff2b85;
}
.charging .nitro-label svg {
  transform: scale(1.24);
}
.boost .nitro-meter em {
  box-shadow: 0 0 19px #00eefe;
}
.boost .speed {
  color: #ceffff;
  text-shadow: 0 0 29px #10e6ffb5;
}
</style>
