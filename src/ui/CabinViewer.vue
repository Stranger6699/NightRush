<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { ArrowLeft, ChevronLeft, ChevronRight, RotateCcw } from '@lucide/vue'
import { cars, isHoverBike } from '../game/catalog'
import { focusPrimary } from '../game/controls'
import { cabinViews } from '../graphics/cabinViewer'
import { t } from '../i18n'
import { useSession } from '../session'
import OrbitSurface from './OrbitSurface.vue'

const game = useSession()
const { cabinView, profile, state } = game
const car = computed(() => cars[profile.car])
const viewNames = computed(() => {
  const bike = isHoverBike(profile.car)
  return {
    overview: t('全景', bike ? 'Overview' : 'Cabin'),
    driver: t('驾驶位', 'Driver'),
    console: bike ? t('仪表', 'Gauges') : t('中控', 'Console'),
    door: bike ? t('手套', 'Gloves') : t('车门', 'Door'),
    seats: bike ? t('鞍座', 'Saddle') : t('座椅', 'Seats'),
  }
})

// The camera shortcut can change views without clicking a tab.
onMounted(focusPrimary)
watch(cabinView, focusPrimary, { flush: 'post' })
</script>

<template>
  <main class="page cabin-viewer" data-page data-cabin-viewer :aria-label="t('查看内饰', 'Interior')">
    <OrbitSurface />
    <header class="cabin-tools" data-stack="horizontal">
      <button
        class="icon-button"
        :aria-label="t('返回', 'Back')"
        :title="t('返回车库 (Esc)', 'Back to Garage (Esc)')"
        aria-keyshortcuts="Escape"
        @click="game.back()"
      >
        <ArrowLeft />
      </button>
      <div class="cabin-car">
        <button class="icon-button" :aria-label="t('上一辆', 'Previous car')" @click="game.cycleCar(-1)">
          <ChevronLeft />
        </button>
        <h1 aria-live="polite" aria-atomic="true">
          {{ car.make }}
          <b>{{ car.code }}</b>
        </h1>
        <button class="icon-button" :aria-label="t('下一辆', 'Next car')" @click="game.cycleCar(1)">
          <ChevronRight />
        </button>
      </div>
      <div class="hints">
        <template v-if="state.device === 'pad'">
          <span>{{ t('右摇杆环顾', 'Right stick to look') }}</span>
          <span>{{ t('LT / RT 缩放', 'LT / RT zoom') }}</span>
        </template>
        <template v-else>
          <span>{{ t('拖动环顾', 'Drag to look around') }}</span>
          <span>
            {{ state.device === 'touch' ? t('双指缩放', 'Pinch to zoom') : t('滚轮缩放', 'Scroll to zoom') }}
          </span>
        </template>
        <span v-if="state.device !== 'touch'">
          <kbd>{{ state.device === 'pad' ? 'Y' : 'C' }}</kbd>
          {{ t('切换视角', 'Cycle view') }}
        </span>
      </div>
      <div class="segment cabin-views" role="group" :aria-label="t('内饰视角', 'Interior views')">
        <button
          v-for="id in cabinViews"
          :key="id"
          :data-cabin-view="id"
          :data-default="id === cabinView || undefined"
          :aria-pressed="id === cabinView"
          :class="{ selected: id === cabinView }"
          @click="game.inspectCabin(id)"
        >
          {{ viewNames[id] }}
        </button>
      </div>
      <button
        class="icon-button"
        :aria-label="t('重置视角', 'Reset view')"
        :title="t('重置视角 (R)', 'Reset view (R)')"
        aria-keyshortcuts="R"
        @click="game.resetOrbit()"
      >
        <RotateCcw />
      </button>
    </header>
  </main>
</template>

<style scoped>
.cabin-viewer {
  --tap: clamp(44px, min(5.6vh, 12vw), 68px);
  --inset: clamp(6px, min(1.9vh, 3vw), 30px);
  container: cabin / inline-size;
  padding: max(env(safe-area-inset-top), var(--inset)) max(env(safe-area-inset-right), var(--inset)) 0
    max(env(safe-area-inset-left), var(--inset));
  background: linear-gradient(#030813cc, transparent calc(var(--inset) + var(--tap) + 4vh));
}
.cabin-tools {
  position: relative;
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr) minmax(0, 29em) auto;
  align-items: center;
  gap: clamp(6px, 0.85vw, 20px);
  pointer-events: none;
}
.cabin-tools button {
  pointer-events: auto;
}
.cabin-tools .icon-button {
  width: var(--tap);
  height: var(--tap);
  background-color: #0c1528e6;
  backdrop-filter: none;
}
.cabin-car {
  display: flex;
  align-items: center;
  background: #091226c9;
}
.cabin-car h1 {
  min-width: 6.4em;
  font: 900 italic clamp(16px, 1.7vw, 36px) / 1 var(--display);
  white-space: nowrap;
  text-align: center;
  letter-spacing: -0.025em;
}
.cabin-car b {
  color: var(--acid);
}
.cabin-tools .hints {
  justify-content: center;
  color: var(--text);
  text-shadow: 0 2px 4px #020616;
}
.cabin-views {
  background: #091124e6;
  padding: 0;
  gap: 2px;
  border: 0;
}
.cabin-views button {
  min-height: var(--tap);
  padding-inline: 0.3em;
}
.cabin-views button:not(.selected) {
  color: #ecf2ff;
}
@container cabin (max-width: 80em) {
  .cabin-tools {
    grid-template-columns: auto auto minmax(0, 1fr) auto;
  }
  .cabin-tools .hints {
    display: none;
  }
  .cabin-views {
    width: min(29em, 100%);
    justify-self: end;
  }
}
@container cabin (max-width: 695px) {
  .cabin-car h1 {
    min-width: 5.9em;
    font-size: 15px;
  }
  .cabin-views button {
    min-width: 44px;
    padding-inline: 1px;
  }
  .cabin-views button:lang(en) {
    font: 700 15px var(--condensed);
  }
}
@container cabin (max-width: 38em) {
  .cabin-tools {
    grid-template-columns: auto 1fr auto;
  }
  .cabin-car {
    justify-self: center;
  }
  .cabin-car h1 {
    min-width: 6em;
  }
  .cabin-views {
    grid-area: 2 / 1 / auto / -1;
    width: 100%;
  }
}
</style>
