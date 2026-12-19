<script setup lang="ts">
import {
  ArrowBigLeft,
  ArrowBigRight,
  MoveHorizontal,
  Pause,
  RotateCcw,
  SkipForward,
  SwitchCamera,
} from '@lucide/vue'
import type { Button } from '../game/controls'
defineProps<{ name: Button | 'steer' | 'camera' | 'reset' | 'pause' | 'skip' }>()
</script>
<template>
  <ArrowBigLeft v-if="name === 'left'" fill="currentColor" />
  <ArrowBigRight v-else-if="name === 'right'" fill="currentColor" />
  <MoveHorizontal v-else-if="name === 'steer'" />
  <SwitchCamera v-else-if="name === 'camera'" />
  <RotateCcw v-else-if="name === 'reset'" />
  <SkipForward v-else-if="name === 'skip'" />
  <Pause v-else-if="name === 'pause'" fill="currentColor" />
  <svg
    v-else
    viewBox="0 0 24 24"
    width="24"
    height="24"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    fill="none"
    aria-hidden="true"
  >
    <g v-if="name === 'gas'" transform="rotate(16 12 12)">
      <path d="M8 4a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2l1 16a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2Z" />
      <path d="M11 6h3m-3 4h3m-3.5 4h4m-4.5 4h5" />
      <path d="M4 6v6M1 7v2" stroke-width="1.6" />
    </g>
    <g v-else-if="name === 'brake'">
      <path d="M20.7 13.6a9.4 9.4 0 1 1-10.4-10" />
      <circle cx="11.5" cy="12.8" r="3.6" />
      <path d="M14 2a11 11 0 0 1 8 8l-4.1 1A7 7 0 0 0 13 6Z" fill="currentColor" />
      <path d="M5.4 12.8h.01M11.5 19h.01M7.2 8.5h.01m0 8.6h.01m8.6 0h.01" stroke-width="1.6" />
    </g>
    <g v-else-if="name === 'nitro'" transform="rotate(23 12 12)">
      <path d="M9.5 2h5M12 2v2" stroke-width="2.4" />
      <path
        d="M10 5h4l.6 1A5 5 0 0 1 18 10.7V20a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 6 20v-9.3A5 5 0 0 1 9.4 6ZM13 8 8 15h3.3l-.7 5.6 5.4-8h-3.6Z"
        fill="currentColor"
        fill-rule="evenodd"
        stroke="none"
      />
    </g>
    <g v-else-if="name === 'handbrake'">
      <g transform="rotate(10 13 8)">
        <path d="m6 7 1.7-3.3A1.5 1.5 0 0 1 9 3h8a1.5 1.5 0 0 1 1.3.7L20 7" />
        <rect x="4.5" y="7" width="17" height="6" rx="2" />
        <path d="M7.5 10h1M17.5 10h1" />
      </g>
      <path d="M6 12c-6 4 6 5-2 9M17 14c-6 3 6 4-2 8" />
    </g>
    <path
      v-else
      d="M9 3h6M12 3v4M4 7h16a2 2 0 0 1 2 2.2l-.7 6a2 2 0 0 1-2 1.8H4.7a2 2 0 0 1-2-1.8l-.7-6A2 2 0 0 1 4 7ZM6.5 14l4-4m1 4 2-2M11 20h2"
    />
  </svg>
</template>
