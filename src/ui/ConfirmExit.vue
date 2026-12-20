<script setup lang="ts">
import { computed } from 'vue'
import { t } from '../i18n'
import { useSession } from '../session'
import { DoorOpen, AlertTriangle } from '@lucide/vue'
const game = useSession()
const exit = computed(() => game.state.screen === 'exit')
const reset = computed(() => game.state.screen === 'resetCup')
</script>
<template>
  <main
    class="page confirm"
    data-page
    role="alertdialog"
    aria-modal="true"
    aria-labelledby="confirm-title"
    aria-describedby="confirm-description"
  >
    <section :class="{ warning: reset || (exit && !game.state.saving) }">
      <AlertTriangle v-if="reset || (exit && !game.state.saving)" aria-hidden="true" />
      <DoorOpen v-else aria-hidden="true" />
      <h1 id="confirm-title">
        {{
          exit
            ? t('退出游戏？', 'Quit NightRush?')
            : reset
              ? t('重置当前赛季？', 'Reset this season?')
              : t('退出本场比赛？', 'Quit this race?')
        }}
      </h1>
      <p id="confirm-description" v-if="exit">
        {{
          game.state.saving
            ? t('进度已在本机保存。', 'Your progress is saved on this device.')
            : t(
                '本机存档不可用，退出后将丢失本次进度。',
                'Storage is unavailable. Quitting will erase your progress from this session.'
              )
        }}
      </p>
      <p id="confirm-description" v-else-if="reset">
        {{
          t(
            '将清空本赛季的积分和分站进度。车手经验、历届冠军和赛道纪录都会保留。',
            'This clears the current standings and rounds. You keep your XP, past titles and track records.'
          )
        }}
      </p>
      <p id="confirm-description" v-else-if="game.inCup">
        {{
          t(
            '本场比赛尚未结束。已完成的分站积分会保留，你可以稍后再挑战本站。',
            'You keep your points from completed rounds. You can retry this round later.'
          )
        }}
      </p>
      <p id="confirm-description" v-else>
        {{
          t(
            '本场比赛尚未结束，成绩不会计入车手档案。',
            'This unfinished race will not count toward your driver stats.'
          )
        }}
      </p>
      <div>
        <button class="action primary" data-default @click="game.back()">{{ t('取消', 'Cancel') }}</button>
        <button v-if="exit" class="action" @click="game.quit()">{{ t('退出游戏', 'Quit') }}</button>
        <button v-else-if="reset" class="action danger" @click="game.resetCup()">
          {{ t('确认重置', 'Reset Season') }}
        </button>
        <button v-else-if="game.inCup" class="action" @click="game.leave('cup')">
          {{ t('返回锦标赛', 'Grand Prix') }}
        </button>
        <button v-else class="action" @click="game.leave('events')">{{ t('返回赛事选择', 'Race Setup') }}</button>
      </div>
    </section>
  </main>
</template>
<style>
.confirm {
  display: grid;
  place-items: safe center;
  padding: max(10px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right))
    max(10px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
  background: #030613b5;
  backdrop-filter: blur(7px);
  overflow: auto;
}
.confirm section {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  column-gap: 0.85em;
  align-items: center;
  padding: clamp(20px, 4.2vh, 54px);
  width: min(100%, max(480px, calc(530 * var(--u))));
  background: linear-gradient(120deg, #1b2943, #101829 75%);
  border-top: 3px solid var(--acid);
  clip-path: var(--cut);
}
.confirm section.warning {
  border-color: var(--pink);
}
.confirm section > svg {
  color: var(--acid);
  width: clamp(24px, 4.4vh, 50px);
  height: auto;
}
.confirm section.warning > svg {
  color: #ff779f;
}
.confirm h1 {
  letter-spacing: 0.03em;
  line-height: 1.3;
  font-size: clamp(21px, 3.54vh, 44px);
}
.confirm h1:lang(en) {
  font: 900 italic clamp(22px, 3.7vh, 46px) / 1.2 var(--display);
  letter-spacing: 0;
}
.confirm p,
.confirm section > div {
  grid-column: 1/-1;
}
.confirm p {
  color: #d3dded;
  line-height: 1.65;
  font-size: max(15px, calc(16 * var(--u)));
  margin: 1em 0 1.6em;
}
.confirm section > div {
  display: flex;
  gap: clamp(8px, 1.2vw, 16px);
}
.confirm .action {
  flex: 1 1 0;
  padding-inline: 0.35em;
  min-height: 48px;
  letter-spacing: 0.025em;
}
.confirm .action:lang(en) {
  letter-spacing: 0;
}
@media (max-width: 365px) {
  .confirm section {
    padding: 16px;
    column-gap: 9px;
  }
  .confirm .action {
    font-size: 14px;
  }
}
</style>
