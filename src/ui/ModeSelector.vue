<script setup lang="ts">
import { computed } from 'vue'
import { Crosshair, Gamepad2, Orbit, Swords, Timer, TimerOff } from '@lucide/vue'
import { modeCategory, modes } from '../game/catalog'
import { label, t } from '../i18n'
import { useSession } from '../session'
import DrivingIcon from './DrivingIcon.vue'
import Flag from './Flag.vue'
import RiftIcon from './RiftIcon.vue'

const game = useSession()
const current = computed(() => game.profile.event.mode)
const category = computed(() => modeCategory(current.value))
const groups = [
  { id: 'arcade', icon: Gamepad2, name: () => t('娱乐模式', 'Arcade') },
  { id: 'training', icon: Crosshair, name: () => t('训练模式', 'Training') },
] as const
const visible = computed(() => modes.filter(m => modeCategory(m.id) === category.value))
const icons = { race: Flag, time: Timer, elimination: TimerOff, duel: Swords, dream: Orbit, rift: RiftIcon }
</script>

<template>
  <div class="mode-categories" role="group" data-stack="horizontal" :aria-label="t('模式分类', 'Mode category')">
    <button
      v-for="group in groups"
      :key="group.id"
      :aria-pressed="category === group.id"
      aria-controls="race-modes"
      @click="game.selectCategory(group.id)"
    >
      <component :is="group.icon" aria-hidden="true" />
      {{ group.name() }}
    </button>
  </div>
  <div
    id="race-modes"
    class="segment race-modes"
    :class="category"
    role="group"
    :aria-label="t('比赛模式', 'Race mode')"
  >
    <button
      v-for="m in visible"
      :key="m.id"
      :class="[{ selected: current === m.id }, m.id + '-mode']"
      :aria-pressed="current === m.id"
      :aria-description="label(m.desc)"
      @click="game.selectEvent(m.id)"
    >
      <DrivingIcon v-if="m.id === 'drift'" name="handbrake" />
      <component v-else :is="icons[m.id]" aria-hidden="true" />
      <span>{{ label(m.name) }}</span>
    </button>
  </div>
</template>

<style scoped>
.mode-categories,
.race-modes {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: var(--gap);
  border: 0;
  padding: 0;
  background: none;
}
.mode-categories {
  margin-bottom: calc(1.4 * var(--gap));
}
.mode-categories button,
.race-modes button {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  gap: 0.55em;
  min-height: var(--tap);
  font-size: inherit;
  white-space: nowrap;
}
.mode-categories button {
  color: #bbc9e5;
  font-weight: 700;
  letter-spacing: 0.06em;
  background: linear-gradient(0deg, #25395666, #060e1c46);
  box-shadow: inset 0 -2px #95adc559;
}
.mode-categories button[aria-pressed='true'] {
  background: linear-gradient(0deg, #d4ff201c, transparent 94%);
  box-shadow: inset 0 -3px var(--acid);
  color: var(--acid);
}
.mode-categories svg {
  width: 1.32em;
  height: 1.32em;
}
.race-modes button {
  --tone: var(--acid);
  min-height: max(54px, calc(64 * var(--u)));
  font-size: 1.04em;
  font-weight: 700;
  line-height: 1.18;
  background: #16213aee;
  box-shadow: inset 0 0 0 1px #bacdf532;
  color: #e5edff;
}
.race-modes button:lang(en) {
  font: 700 1.18em / 1.04 var(--condensed);
  white-space: normal;
  text-wrap: balance;
}
.race-modes svg {
  width: 1.46em;
  height: 1.46em;
  flex: none;
}
.race-modes .dream-mode {
  --tone: #72ffe4;
  color: var(--tone);
  background: linear-gradient(113deg, #0d3141, #103f4eeb);
}
.race-modes .rift-mode {
  --tone: var(--rift);
  color: var(--tone);
  background: linear-gradient(113deg, #28204c, #482363eb);
}
.race-modes button.selected {
  color: var(--dark);
  background: var(--tone);
  font-weight: 800;
}
.race-modes button.selected::after {
  content: '';
  position: absolute;
  right: 0;
  bottom: 0;
  width: 1.4em;
  height: 0.48em;
  background: repeating-linear-gradient(-55deg, transparent 0 3px, #10152766 3px 6px);
}
@media (hover: hover) {
  .mode-categories button:hover {
    background-color: #273a50a6;
  }
  .race-modes button:enabled:not(.selected):hover {
    box-shadow: inset 0 0 0 1px var(--tone);
    color: #fff;
  }
}
@container setup-options (max-width: 505px) {
  .race-modes button {
    flex-direction: column;
    gap: 0.27em;
    font-size: clamp(12px, 3.8cqw, 16px);
    min-height: max(57px, var(--tap));
  }
  .race-modes button:lang(en) {
    font-size: clamp(14px, 4.4cqw, 17px);
  }
  .race-modes svg {
    width: 1.28em;
    height: 1.28em;
  }
}
/* The two left-hand rows stay within thumb reach in landscape. */
@media (min-aspect-ratio: 27/25) and (max-height: 620px), (min-width: 510px) and (max-height: 559px) {
  .mode-categories {
    grid-area: 2 / 1;
    align-self: center;
    margin: 0;
  }
  .mode-categories button {
    gap: 0.38em;
    letter-spacing: 0;
  }
  .race-modes {
    grid-area: 3 / 1 / 5;
    align-self: center;
    height: calc(2 * var(--tap) + var(--gap));
  }
  .race-modes.training {
    grid-auto-flow: row;
    grid-template-columns: 1fr 1fr;
    grid-template-rows: 1fr 1fr;
  }
  .race-modes button {
    min-height: 0;
    font-size: inherit;
    gap: 0.35em;
  }
  .race-modes button:lang(en) {
    font-size: 1.12em;
  }
  .arcade button {
    flex-direction: column;
    font-size: clamp(13px, 1.96cqw, 17px);
  }
  .training svg {
    width: 1.22em;
    height: 1.22em;
  }
  @container setup-space (max-width: 595px) {
    .mode-categories button,
    .training button {
      font-size: 13px;
    }
    .training button:lang(en) {
      font-size: 15px;
    }
    .training svg {
      display: none;
    }
  }
  @container setup-space (max-width: 485px) {
    .mode-categories svg {
      display: none;
    }
    .arcade button {
      font-size: 12px;
    }
    .arcade button:lang(en) {
      font-size: 14px;
    }
  }
}
</style>
