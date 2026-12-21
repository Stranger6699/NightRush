<script setup lang="ts">
import { Check, TriangleAlert, LockKeyhole } from '@lucide/vue'
import { label, t } from '../i18n'

defineProps<{ active?: boolean; disabled?: boolean; unavailable?: boolean }>()
defineEmits<{ change: [enabled: boolean] }>()
</script>

<template>
  <button
    class="danger-switch"
    data-focus-row
    :disabled="disabled || unavailable"
    :aria-pressed="!!active"
    :aria-label="label('危险模式')"
    :aria-description="
      unavailable
        ? t('需要服务器和所有车手支持', 'Requires support from the server and all drivers')
        : t(
            '电力故障会引起灯光闪烁。暴风雪中当心落石、结冰路面和山顶雪崩。',
            'Power failures cause flickering lights. Watch for falling rocks, ice and summit avalanches in the blizzard.'
          )
    "
    @click="$emit('change', !active)"
  >
    <span class="switch-title">
      <LockKeyhole v-if="unavailable" />
      <TriangleAlert v-else />
      {{ label('危险模式') }}
    </span>
    <span v-if="unavailable" class="switch-info">
      {{ t('需要服务器和全员支持', 'All drivers and server must support it') }}
    </span>
    <span v-else class="switch-info">
      <span>{{ t('断电闪灯 · 暴风雪', 'Flickering lights · Blizzard') }}</span>
      <span>{{ t('落石 · 结冰 · 雪崩', 'Rockfall · Ice · Avalanche') }}</span>
    </span>
    <i aria-hidden="true">
      <b><Check v-if="active" /></b>
    </i>
  </button>
</template>

<style scoped>
.danger-switch {
  container-type: inline-size;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 0.8em;
  padding: 4px 0.85em;
  min-height: max(46px, calc(53 * var(--u)));
  color: var(--amber);
  text-align: left;
  background: linear-gradient(110deg, #282931ea, #131e30f5);
  box-shadow:
    inset 3px 0 var(--amber),
    inset 0 0 0 1px #ffbc653d;
  font-size: max(14px, 16 * var(--u));
}
.danger-switch[aria-pressed='true'] {
  background: linear-gradient(110deg, #57321bf5, #261e21f5);
  box-shadow:
    inset 3px 0 var(--amber),
    inset 0 0 0 1px #ffbc659e;
}
.danger-switch:disabled {
  color: var(--soft);
  box-shadow: inset 0 0 0 1px var(--line);
}
.switch-title {
  display: flex;
  align-items: center;
  flex: none;
  gap: 0.4em;
  font-weight: 800;
  white-space: nowrap;
}
.switch-title svg {
  width: 1.34em;
  height: 1.34em;
}
.switch-info {
  color: #dfe6f5;
  font-size: max(12px, 0.86em);
  line-height: 1.28;
  text-wrap: balance;
}
.switch-info span {
  white-space: nowrap;
  display: block;
}
.danger-switch:lang(en) {
  font: 700 max(16px, 18 * var(--u)) / 1 var(--condensed);
}
.danger-switch i {
  margin-left: auto;
  width: 40px;
  height: 22px;
  flex: none;
  background: #3b4864;
  border-radius: 11px;
  padding: 3px;
}
.danger-switch b {
  display: block;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: white;
  color: var(--amber);
  transition: transform 0.16s var(--ease);
}
.danger-switch b svg {
  width: 100%;
  height: 100%;
  stroke-width: 3.5;
}
.danger-switch[aria-pressed='true'] i {
  background: var(--amber);
}
.danger-switch[aria-pressed='true'] b {
  background: var(--dark);
  transform: translateX(18px);
}
@container (min-width: 428px) {
  .switch-info span {
    display: inline;
  }
  .switch-info span + span::before {
    content: ' · ';
  }
}
@container (max-width: 306px) {
  .switch-title > svg {
    display: none;
  }
  .switch-info:lang(en) {
    font-size: 13px;
  }
}
@container (max-width: 249px) {
  .switch-info {
    display: none;
  }
}
</style>
