<script setup lang="ts">
import { useSession } from '../session'
import { cars, glows, paints } from '../game/catalog'
import { label, t } from '../i18n'

const game = useSession()
const { profile } = game
// Side profiles keep the garage paint visible at the smaller touch sizes.
const bodies = [
  'M4 43L7 24L32 22L66 6Q81 3 109 6L144 25L174 29L190 35L197 50L191 55H10Z',
  'M3 36L7 26L61 23L90 11L117 12L166 29L186 37L197 52L161 55H40L6 48Z',
  'M5 44L7 20L35 18L66 4H100L132 23L178 26L193 33L196 52L183 55H12Z',
]
const windows = [
  'M49 22L70 8L106 9L135 24ZM69 7L74 25H78L74 7Z',
  'M71 24L94 14L116 15L151 28ZM106 12L105 26H109L110 13Z',
  'M43 21L69 7H99L125 23ZM71 6L69 24H73L75 6Z',
]
</script>
<template>
  <nav class="dream-cars" :aria-label="t('选择赛车', 'Choose a car')">
    <button
      v-for="(car, i) in cars"
      :key="car.code"
      :aria-pressed="profile.car === i"
      :aria-label="label(car.name) + ' ' + car.code"
      :style="{
        '--paint': paints[profile.garage[i].paint].hex,
        '--glow': glows[profile.garage[i].glow].hex,
      }"
      @click="game.chooseCar(i)"
    >
      <svg viewBox="0 0 200 66" aria-hidden="true">
        <path d="M27 57H177" stroke="var(--glow)" stroke-width="5" />
        <path v-if="i !== 1" d="M4 12H29M21 12L25 27" stroke="#b6c5e4" stroke-width="3" />
        <path :d="bodies[i]" fill="var(--paint)" stroke="#d9e6ff" stroke-opacity=".75" />
        <path :d="windows[i]" fill="#0d1731" fill-rule="evenodd" />
        <path d="M4 40L130 32L181 35L192 49L184 55H10Z" fill="#040921" opacity=".35" />
        <path d="M59 48L140 43L136 51H60Z" fill="#0d142a" opacity=".8" />
        <path v-if="i === 1" d="M54 31L85 29L65 48Z" fill="#09112c" />
        <path d="M181 35L191 36L195 42L183 40Z" fill="#e5fdff" />
        <path d="M4 28H22L19 34H4Z" fill="#ff3f66" />
        <g v-for="x in [39, 161]" :key="x" :transform="'translate(' + x + ' 46)'">
          <circle r="17" fill="#070915" />
          <circle r="11" fill="#364058" stroke="#8a99bc" stroke-width="2" />
          <path d="M0-10V10M-9-5L9 5M9-5L-9 5" stroke="#0b1124" stroke-width="3" />
        </g>
      </svg>
      <span>
        {{ label(car.name) }}
        <b>{{ car.code }}</b>
      </span>
      <small>{{ label(car.style) }} · {{ car.drive }}</small>
    </button>
  </nav>
</template>
<style scoped>
.dream-cars {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: clamp(5px, 1vw, 14px);
}
button {
  position: relative;
  display: grid;
  grid-template-columns: 1fr 54%;
  align-content: center;
  align-items: center;
  row-gap: 0.36em;
  padding-inline: 7% 5%;
  white-space: nowrap;
  text-align: left;
  background:
    linear-gradient(110deg, #0d152af2 19%, transparent 80%),
    radial-gradient(ellipse at 73% 95%, color-mix(in srgb, var(--paint) 22%, #141d35), #0d142a);
  box-shadow: inset 0 0 0 1px var(--line);
}
button[aria-pressed='true'] {
  box-shadow: inset 0 0 0 max(2px, 3 * var(--u)) var(--acid);
}
button:hover:not([aria-pressed='true']) {
  box-shadow: inset 0 0 0 2px var(--ice);
}
svg {
  grid-area: 1 / 2 / span 2;
  width: 100%;
  height: auto;
}
span {
  font-weight: 800;
  font-size: clamp(13px, 1.42vw, 31px);
}
span:lang(en) {
  font: 900 italic clamp(11px, 1.11vw, 24px) var(--display);
}
b {
  font: 900 italic 1.1em var(--display);
}
small {
  color: #c4cde6;
  font-size: max(11px, calc(13 * var(--u)));
}
@media (max-width: 1070px), (max-height: 565px), (max-aspect-ratio: 27/25) {
  button {
    grid-template-columns: 1fr;
    justify-items: center;
    gap: 2px;
    padding: 0;
    line-height: 1;
  }
  svg {
    grid-area: auto;
    max-width: min(78%, 19vh);
    height: clamp(22px, 5vh, 46px);
  }
  small {
    display: none;
  }
  span:lang(en) {
    font: 700 clamp(12px, 2.4vw, 16px) var(--condensed);
  }
}
@media (max-aspect-ratio: 27/25) {
  .dream-cars {
    flex: none;
    height: clamp(60px, 10vh, 114px);
  }
}
</style>
