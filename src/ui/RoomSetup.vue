<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { label, lapsText, t } from '../i18n'
import { courseIds, type Setup } from '../net/protocol'
import { courses } from '../game/catalog'
const props = defineProps<{ setup: Setup; disabled: boolean }>()
const emit = defineEmits<{ change: [setup: Setup] }>()
const lastLaps = ref<Setup['laps']>(2)
const modes = ['race', 'dream'] as const
const laps = [1, 2, 3] as const
const course = computed(() => courses[courseIds.indexOf(props.setup.courseId)])
watch(
  () => props.setup,
  s => {
    if (s.mode === 'race') lastLaps.value = s.laps
  },
  { immediate: true }
)
</script>
<template>
  <div class="net-settings">
    <div class="segment" role="group" :aria-label="t('地图', 'Track')">
      <button
        v-for="(id, i) in courseIds"
        :key="id"
        :disabled="disabled"
        :aria-pressed="setup.courseId === id"
        :class="{ selected: setup.courseId === id }"
        @click="emit('change', { ...setup, courseId: id })"
      >
        {{ label(courses[i].name) }}
      </button>
    </div>
    <div class="segment" role="group" :aria-label="t('模式', 'Mode')">
      <button
        v-for="mode in modes"
        :key="mode"
        :disabled="disabled"
        :aria-pressed="setup.mode === mode"
        :class="{ selected: setup.mode === mode }"
        @click="emit('change', { ...setup, mode, laps: mode === 'dream' ? 3 : lastLaps })"
      >
        {{ label(mode === 'race' ? '街头竞速' : '梦境赛车') }}
      </button>
    </div>
    <div class="segment" role="group" :aria-label="t('圈数', 'Laps')" v-if="setup.mode === 'race'">
      <button
        v-for="n in laps"
        :key="n"
        :disabled="disabled"
        :aria-pressed="setup.laps === n"
        :class="{ selected: setup.laps === n }"
        @click="emit('change', { ...setup, laps: n })"
      >
        {{ lapsText(n) }}
      </button>
    </div>
    <p v-else>{{ t('固定 3 圈', '3 laps locked') }} · {{ label(course.dreamHint) }}</p>
  </div>
</template>
