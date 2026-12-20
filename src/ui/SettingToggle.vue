<script setup lang="ts">
import { Check, LockKeyhole, X } from '@lucide/vue'
defineProps<{ name: string; hint?: string; checked: boolean; disabled?: boolean }>()
</script>

<template>
  <button
    class="setting-row switch-row"
    role="switch"
    :aria-label="name"
    :aria-description="hint"
    :aria-checked="checked && !disabled"
    :disabled="disabled"
  >
    <span>
      {{ name }}
      <small v-if="hint">{{ hint }}</small>
    </span>
    <span class="toggle" aria-hidden="true">
      <i>
        <LockKeyhole v-if="disabled" />
        <Check v-else-if="checked" />
        <X v-else />
      </i>
    </span>
  </button>
</template>

<style scoped>
.switch-row {
  width: 100%;
  text-align: left;
}
.switch-row:disabled {
  opacity: 1;
  color: #aebdd8;
  cursor: default;
}
.toggle {
  flex: none;
  width: max(58px, 60 * var(--u));
  height: max(30px, 32 * var(--u));
  padding: 3px;
  border: 1px solid #66748c;
  background: #303c54;
  transform: skewX(-8deg);
}
.toggle i {
  width: 46%;
  height: 100%;
  display: grid;
  place-items: center;
  background: #e2eafa;
  color: #43516d;
  transition: transform 0.15s var(--ease);
}
.toggle svg {
  height: 72%;
  width: 72%;
  stroke-width: 3;
  transform: skewX(8deg);
}
[aria-checked='true'] .toggle {
  background: var(--acid);
  border-color: var(--acid);
}
[aria-checked='true'] .toggle i {
  transform: translateX(117%);
  background: var(--dark);
  color: var(--acid);
}
.switch-row:disabled .toggle i {
  background: #8999b7;
  color: var(--dark);
}
.switch-row:active {
  background: #c8d9ff0f;
}
@media (hover: hover) {
  .switch-row:enabled:hover {
    background: #c8d9ff0f;
  }
}
</style>
