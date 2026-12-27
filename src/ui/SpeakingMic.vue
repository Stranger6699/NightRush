<script setup lang="ts">
import { Mic } from '@lucide/vue'
</script>

<template>
  <Mic class="speaking-mic" aria-hidden="true">
    <path d="M5.5 4q-1.5 1.6 0 3.2m13-3.2q1.5 1.6 0 3.2M2.6 2q-3 3.6 0 7.2M21.4 2q3 3.6 0 7.2" stroke-width="1.8" />
  </Mic>
</template>

<style scoped>
.speaking-mic :deep(rect) {
  fill: currentColor;
}
</style>
