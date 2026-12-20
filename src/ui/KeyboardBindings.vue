<script setup lang="ts">
import { computed, ref } from 'vue'
import { RotateCcw } from '@lucide/vue'
import type { Button } from '../game/controls'
import { bindKey, keyLabel, resetKeys } from '../game/keyBindings'
import { t } from '../i18n'
import { useSession } from '../session'
import DrivingIcon from './DrivingIcon.vue'

const game = useSession()
const touch = game.state.device === 'touch'
const listening = ref<Button>()
const names = computed<Record<Button, string>>(() => ({
  gas: t('油门', 'Throttle'),
  brake: t('刹车', 'Brake'),
  left: t('左转', 'Steer left'),
  right: t('右转', 'Steer right'),
  handbrake: t('漂移', 'Drift'),
  nitro: t('氮气', 'Nitro'),
  rear: t('后视', 'Look back'),
}))
function rows() {
  return (Object.keys(names.value) as Button[]).map(id => ({ id, key: keyLabel(id) }))
}
const bindings = ref(rows())

function listen(id: Button, event: MouseEvent) {
  const target = event.currentTarget as HTMLButtonElement
  target.focus({ preventScroll: true })
  listening.value = listening.value === id ? undefined : id
  game.sound('select')
}

function refresh(saved: boolean, swapped?: Button) {
  listening.value = undefined
  bindings.value = rows()
  game.sound('change')
  if (!saved) game.toast(t('无法保存键位，本次游戏内有效', 'Keys changed for this session only.'))
  else if (swapped)
    game.toast(t('已与「' + names.value[swapped] + '」互换按键', 'Swapped keys with ' + names.value[swapped]))
}

function capture(e: KeyboardEvent) {
  const id = listening.value
  if (!id || e.code === 'Tab') return
  e.stopPropagation()
  e.preventDefault()
  if (e.repeat || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return
  if (e.code === 'Escape') {
    listening.value = undefined
    return
  }
  const result = bindKey(id, e.code)
  if (!result) {
    game.toast(t('此键不可用，请换用字母、数字、空格或 Shift', 'Try another letter, number, Space or Shift.'))
    return
  }
  refresh(result.saved, result.swapped)
}
</script>

<template>
  <section class="keyboard-bindings">
    <header>
      <h3 class="eyebrow">{{ t('键盘驾驶', 'Keyboard controls') }}</h3>
      <button class="text-button" @click="refresh(resetKeys())">
        <RotateCcw />
        {{ t('恢复键盘默认', 'Reset keys') }}
      </button>
    </header>
    <p class="pref-text" role="status">
      {{
        listening
          ? t('按下新键，再次点选或按 Esc 取消。', 'Press a key. Tap again or press Esc to cancel.')
          : touch
            ? t(
                '选中动作后，按下外接键盘的新键。重复按键会互换，方向键仍可驾驶。',
                'Select an action and press a key on a connected keyboard. Reusing a key swaps actions. Arrow keys still work.'
              )
            : t(
                '选中动作后按新键。重复按键会互换，方向键仍可驾驶。',
                'Select an action and press a key. Reusing a key swaps actions. Arrow keys still work.'
              )
      }}
    </p>
    <div class="binding-grid">
      <button
        v-for="{ id, key } in bindings"
        :key="id"
        :data-binding="id"
        :aria-pressed="id === listening"
        :data-cancel="id === listening ? true : undefined"
        @click="listen(id, $event)"
        @blur="listening = undefined"
        @keydown="capture"
      >
        <DrivingIcon :name="id" />
        {{ names[id] }}
        <kbd>{{ listening === id ? '…' : key }}</kbd>
      </button>
    </div>
  </section>
</template>

<style scoped>
.keyboard-bindings {
  margin-top: 1.2em;
  border-top: 1px solid var(--line);
}
.keyboard-bindings header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 0.65em 0 0.25em;
}
.keyboard-bindings h3 {
  margin: 0;
}
.binding-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px;
}
.binding-grid button {
  display: flex;
  align-items: center;
  gap: 0.6em;
  background: #202942a3;
  border: 1px solid var(--line);
  padding: 0.6em 0.85em;
  min-height: 52px;
  font-size: var(--pref-size);
  font-weight: 620;
}
.binding-grid button[aria-pressed='true'] {
  border-color: var(--acid);
  background: #d9ff2312;
}
.binding-grid kbd {
  margin-left: auto;
  font-size: max(13px, 14 * var(--u));
  min-width: 4.1em;
  color: inherit;
}
.binding-grid button[aria-pressed='true'] kbd {
  color: var(--dark);
  background: var(--acid);
}
@media (hover: hover) {
  .binding-grid button:hover {
    color: var(--acid);
  }
}
@container preferences (max-width: 442px) {
  .binding-grid button {
    padding-inline: 0.5em;
    font-size: 14px;
  }
  .binding-grid button svg {
    display: none;
  }
}
@container preferences (max-width: 346px) {
  .binding-grid {
    grid-template-columns: 1fr;
  }
  .binding-grid button svg {
    display: block;
  }
  .keyboard-bindings header {
    flex-wrap: wrap;
  }
}
</style>
