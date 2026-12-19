<script setup lang="ts">
import { t } from '../i18n'
import { useSession } from '../session'
import { DoorOpen } from '@lucide/vue'
const game = useSession()
const exit = game.state.screen === 'exit'
const reset = game.state.screen === 'resetCup'
</script>
<template>
  <main class="page confirm" data-page role="alertdialog" aria-labelledby="confirm-title">
    <section>
      <DoorOpen />
      <h1 id="confirm-title">
        {{
          exit
            ? t('退出游戏？', 'Quit NightRush?')
            : reset
              ? t('重置当前赛季？', 'Reset this season?')
              : t('退出本场比赛？', 'Quit this race?')
        }}
      </h1>
      <p v-if="exit">
        {{
          game.state.saving
            ? t('进度已在本机保存。', 'Your progress is saved on this device.')
            : t(
                '本机存档不可用，退出后将丢失本次进度。',
                'Storage is unavailable. Quitting will erase your progress from this session.'
              )
        }}
      </p>
      <p v-else-if="reset">
        {{
          t(
            '将清空本赛季的积分和分站进度。车手经验、历届冠军和赛道纪录都会保留。',
            'This clears the current standings and rounds. You keep your XP, past titles and track records.'
          )
        }}
      </p>
      <p v-else-if="game.inCup">
        {{
          t(
            '本场比赛尚未结束。已完成的分站积分会保留，你可以稍后再挑战本站。',
            'You keep your points from completed rounds. You can retry this round later.'
          )
        }}
      </p>
      <p v-else>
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
  place-items: center;
  background: #030613aa;
  backdrop-filter: blur(7px);
}
.confirm section {
  padding: calc(42 * var(--u));
  background: #121829;
  clip-path: var(--cut);
  min-width: min(460px, 92vw);
  max-width: 94vw;
}
.confirm section:lang(en) {
  width: min(92vw, 520px);
}
.confirm .action:lang(en) {
  padding-inline: 0.55em;
  letter-spacing: 0;
}
.confirm section > svg {
  color: var(--acid);
  width: calc(38 * var(--u));
  height: calc(38 * var(--u));
  margin-bottom: 1em;
}
.confirm h1 {
  letter-spacing: 0.03em;
  font-size: calc(29 * var(--u));
}
.confirm p {
  color: #c4cde0;
  margin: 1em 0 2em;
}
.confirm section > div {
  display: flex;
  gap: 12px;
}
.confirm .action {
  flex: 1;
  padding: 0 1.22em;
}
</style>
