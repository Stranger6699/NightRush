<script setup lang="ts">
import { LifeBuoy } from '@lucide/vue'
import { t } from '../i18n'
import type { DreamReadout } from './dreamHud'
import DreamSurface from './DreamSurface.vue'

defineProps<{ frame: DreamReadout }>()
</script>
<template>
  <div v-if="frame.rescue" class="dream-rescue" role="status">
    <LifeBuoy />
    {{ t('救援中', 'Rescuing') }}
    <small>{{ t('计时继续', 'Clock running') }}</small>
  </div>
  <div v-if="frame.turn" class="dream-turn">
    <DreamSurface :angle="frame.turn.to" />
    <span>{{ frame.turn.name }}</span>
    <b v-if="frame.turn.distance">{{ frame.turn.distance }} m</b>
    <b v-else>{{ frame.turn.to }}°</b>
  </div>
  <div v-if="frame.gap" class="dream-gap" :class="{ aligned: frame.gap.side }">
    <div class="dream-lane">
      <svg v-if="frame.gap.either" viewBox="0 0 32 24" aria-hidden="true">
        <path d="M15 0L0 12L15 24V16H31V8H15Z" />
      </svg>
      <strong role="alert">
        {{ frame.gap.either ? t('走两侧', 'Use either side') : t('靠右', 'Keep right') }}
      </strong>
      <svg viewBox="0 0 32 24" aria-hidden="true">
        <path d="M17 0L32 12L17 24V16H1V8H17Z" />
      </svg>
    </div>
    <div class="dream-gap-detail">
      <span v-if="frame.gap.distance">
        <span>{{ frame.gap.either ? t('中间断路', 'Center gap') : t('左侧断路', 'Left gap') }}</span>
        <b>{{ frame.gap.distance }} m</b>
      </span>
      <span v-else>{{ t('保持车道', 'Stay in lane') }}</span>
      <div class="dream-lane-meter" aria-hidden="true">
        <i :style="{ left: frame.gap.left + '%', right: 100 - frame.gap.right + '%' }"></i>
        <em :style="{ left: frame.gap.car + '%' }"></em>
      </div>
    </div>
  </div>
</template>
<style>
.dream-calls:has(.turn):has(.dream-turn) {
  grid-template-columns: auto auto;
  justify-content: center;
}
.dream-gap {
  grid-column: 1 / -1;
}
.dream-rescue,
.dream-turn,
.dream-gap,
.dream-lane {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5em;
}
.dream-turn,
.dream-rescue {
  background: linear-gradient(110deg, #131d42f5, #151436e8);
  border-bottom: 2px solid #b2a0ff;
  clip-path: polygon(7% 0, 100% 0, 93% 100%, 0 100%);
  padding: 0.3em 1.15em;
  font-weight: 790;
  font-size: max(13px, calc(17 * var(--u)));
}
.dream-turn svg,
.dream-rescue svg {
  width: 1.85em;
  height: 1.85em;
  color: #bbabff;
}
.dream-turn b {
  color: #d5ccff;
  font: 900 italic 1.1em var(--display);
}
.dream-rescue small {
  color: #c6d5ed;
}
.dream-gap {
  --safe: #55ffdb;
  --warning: #ff487e;
  gap: 0.9em;
  color: #fff;
  font-size: max(14px, calc(19 * var(--u)));
  padding: 0.48em 1.5em;
  background: linear-gradient(107deg, transparent 4%, #65113468 4.5%, transparent 67%), #050c21f5;
  box-shadow: inset 0 -3px 0 var(--warning);
  clip-path: var(--cut);
}
.dream-gap.aligned {
  background: #061e2cf7;
  box-shadow: inset 0 -3px 0 var(--safe);
}
.dream-lane strong {
  font-size: 1.25em;
  font-weight: 900;
  line-height: 1.2;
}
.dream-lane svg {
  width: 1.45em;
  fill: var(--safe);
}
.dream-gap-detail {
  font-size: 0.84em;
  font-weight: 650;
  line-height: 1.08;
  border-left: 1px solid #d7e5ff4d;
  padding-left: 1em;
  text-align: center;
}
.dream-gap-detail b {
  font: 900 italic 1.1em var(--display);
  margin-left: 0.45em;
  min-width: 3.3em;
  display: inline-block;
  text-align: right;
}
.dream-lane-meter {
  width: 100%;
  min-width: 7.3em;
  height: max(4px, 0.37em);
  margin: 0.44em 0 0.19em;
  position: relative;
  background: var(--safe);
}
.dream-lane-meter i {
  position: absolute;
  inset-block: 0;
  background: repeating-linear-gradient(120deg, #571532 0 3px, var(--warning) 3px 6px);
}
.dream-lane-meter em {
  position: absolute;
  top: 50%;
  width: max(5px, 0.44em);
  height: max(11px, 0.95em);
  background: white;
  box-shadow: 0 0 0 1.5px #06142b;
  transform: translate(-50%, -50%);
}
@media (max-height: 565px), (max-width: 840px) {
  .dream-turn,
  .dream-rescue {
    font-size: 12px;
    padding: 0.13em 0.98em;
    gap: 0.36em;
  }
  .dream-gap {
    font-size: 13px;
    padding: 0.44em 1.05em;
  }
  .dream-calls:lang(en) :is(.dream-turn, .dream-gap, .dream-rescue) {
    font-family: var(--condensed);
  }
}
@media (max-width: 620px), (max-height: 340px) {
  .dream-calls:has(.dream-turn) .turn:not(.wrong) span {
    display: none;
  }
  .dream-turn,
  .dream-rescue {
    font-size: 11px;
  }
  .dream-gap {
    font-size: 12px;
    gap: 0.53em;
  }
  .dream-gap-detail {
    padding-left: 0.58em;
  }
}
@media (max-width: 500px) and (orientation: landscape) {
  .dream-gap-detail span span,
  .dream-calls:has(.turn) .dream-turn span {
    display: none;
  }
  .dream-lane-meter {
    min-width: 4.3em;
  }
  .dream-gap {
    padding-inline: 0.84em;
  }
  .dream-lane {
    gap: 0.24em;
  }
}
</style>
