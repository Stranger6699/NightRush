<script setup lang="ts">
defineProps<{ angle: number }>()
</script>
<template>
  <svg class="dream-surface" viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <path d="M2 24H46" stroke="currentColor" stroke-opacity=".44" stroke-width="1.8" stroke-dasharray="4 3" />
    <g :transform="'rotate(' + -angle + ' 24 24)'">
      <path d="M4 35H44" stroke="currentColor" stroke-width="3.5" />
      <path d="M6 39H42" stroke="currentColor" stroke-width="1.5" stroke-opacity=".55" />
      <path fill="#dfe7ff" d="M9 29V22L13 20L17 14H31L35 20L39 22V29L36 32H31V30H17V32H12Z" />
      <path fill="#092044" d="M16 20L19 16H29L32 20ZM11 23H37V27H11Z" />
      <path fill="#ff487e" d="M12 24H20V26H12ZM28 24H36V26H28Z" />
      <path d="M21 28H27" stroke="#092044" stroke-width="1.6" />
    </g>
  </svg>
</template>
