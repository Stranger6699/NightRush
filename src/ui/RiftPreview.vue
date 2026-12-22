<script setup lang="ts">
import { useId } from 'vue'
import { trackCover } from '../game/catalog'

const id = useId()
// A contrasting slice of another cover for the menu. Only starting the race
// rolls the route, so the preview doesn't promise a particular destination.
</script>

<template>
  <svg class="rift-preview" viewBox="0 0 1000 560" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient :id="id + '-edge'" x1="0" y1="1" x2="0.72" y2="0">
        <stop stop-color="#67faff" />
        <stop offset=".45" stop-color="#fcf3ff" />
        <stop offset="1" stop-color="#c07eff" />
      </linearGradient>
      <path
        :id="id + '-tear'"
        d="M456 584 526 414 508 424 541 306 486 332 555 232 542 210 628 107 682 -31
          735 -25 690 87 756 59 724 159 810 141 717 251 737 261 647 332 630 412
          602 394 512 487Z M516 296 480 317 528 242Z M692 311 783 236 758 279Z M617 422 555 468 602 409Z"
      />
      <clipPath :id="id + '-clip'"><use :href="'#' + id + '-tear'" /></clipPath>
    </defs>
    <image
      :href="trackCover(1)"
      x="145"
      y="-8"
      width="943"
      height="580"
      preserveAspectRatio="xMidYMid slice"
      :clip-path="'url(#' + id + '-clip)'"
    />
    <g fill="none" :stroke="'url(#' + id + '-edge)'" stroke-linejoin="bevel">
      <use :href="'#' + id + '-tear'" stroke-width="9" opacity=".23" />
      <use :href="'#' + id + '-tear'" stroke-width="1.8" class="rim" />
      <path
        d="m542 210-10-63 26-32-4-43 19-36m-41 111-38-32-48-2m291 148 52-15 42-50 52-9 30-33m-283 258 34 37-6 31 39 53"
        opacity=".76"
      />
    </g>
    <path
      d="m488 364 21-13-13 30zm32-179-24-27 8 32zm270-93 50-9-62 50zm-55 249 11-33 29-13zm-176 143 17-18-10 32z"
      :fill="'url(#' + id + '-edge)'"
      opacity=".75"
    />
  </svg>
</template>

<style scoped>
.rift-preview {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: -2;
}
.rim {
  filter: drop-shadow(0 0 5px #be66ff) drop-shadow(0 0 2px #9c5fff);
}
</style>
