<script setup lang="ts">
import { computed } from 'vue'
import { ArrowLeft, LogOut, TriangleAlert } from '@lucide/vue'
import { t } from '../i18n'
import { useSession } from '../session'
import type { Room } from '../net/protocol'

const props = defineProps<{ room: Room }>()
defineEmits<{ stay: [] }>()
const game = useSession()
const net = game.online
const s = net.state
const racing = computed(() => props.room.phase === 'racing' && !game.onlineFinished)
const others = computed(() => props.room.members.some(m => m.online && m.playerId !== s.playerId))
const title = computed(() => (s.hosting ? t('关闭房间', 'Close room') : t('离开房间', 'Leave room')))
</script>

<template>
  <div class="page room-exit" data-page>
    <section role="alertdialog" aria-modal="true" aria-labelledby="exit-title" aria-describedby="exit-detail">
      <h2 id="exit-title">
        <TriangleAlert />
        {{ title }}
        <b class="numeric">{{ room.code }}</b>
      </h2>
      <div id="exit-detail">
        <p v-if="s.hosting">
          {{ t('关闭后，所有车手都会断开连接。', 'Closing the room disconnects all drivers.') }}
        </p>
        <template v-else>
          <p v-if="racing">
            {{
              t('此时离开将记为未完赛，无法重新参赛。', 'Leaving now counts as a DNF. You cannot rejoin this race.')
            }}
          </p>
          <p v-else-if="room.phase === 'countdown'">
            {{
              t(
                '倒计时结束前离开将取消本次发车。',
                'Leaving before the green light cancels this start for everyone.'
              )
            }}
          </p>
          <p v-else>
            {{ t('离开后将立即释放你的席位。', 'Leaving releases your seat immediately.') }}
          </p>
          <p v-if="net.host && others">
            {{ t('房主将移交给下一位在线车手。', 'The next online driver will become host.') }}
          </p>
        </template>
        <p class="net-warn" v-if="s.error" role="alert">{{ s.error }}</p>
      </div>
      <div>
        <button class="action" data-default data-cancel :disabled="s.pending" @click="$emit('stay')">
          <ArrowLeft />
          {{ t('取消', 'Cancel') }}
        </button>
        <button class="action danger" :disabled="s.pending" @click="net.act({ type: 'leave' })">
          <LogOut />
          {{ s.hosting ? t('确认关闭', 'Close room') : t('确认离开', 'Leave room') }}
        </button>
      </div>
    </section>
  </div>
</template>
<style scoped>
.room-exit {
  z-index: 12;
  padding: max(15px, env(safe-area-inset-top)) var(--gutter) max(15px, env(safe-area-inset-bottom));
  background: #030814d9;
  display: flex;
  overflow: auto;
}
.room-exit section {
  width: min(100%, max(460px, calc(520 * var(--u))));
  margin: auto;
  background: linear-gradient(135deg, #202c49, #10192d);
  padding: clamp(16px, 3.2vh, 46px);
  border-top: 3px solid var(--pink);
  box-shadow: 0 14px 100px #0008;
}
.room-exit h2,
.room-exit section > div:last-child {
  display: flex;
  align-items: center;
  gap: 0.6em;
}
.room-exit h2 {
  font-size: max(19px, calc(24 * var(--u)));
}
.room-exit h2 svg {
  color: #ff9d83;
}
.room-exit h2 b {
  margin-left: auto;
  color: var(--soft);
  font-size: 0.78em;
  letter-spacing: 0.12em;
}
#exit-detail {
  margin: clamp(14px, 3vh, 36px) 0;
  font-size: max(15px, calc(17 * var(--u)));
  line-height: 1.65;
  color: #d9e4fa;
}
.room-exit .action {
  min-height: 48px;
  padding: 0 0.56em;
  flex: 1;
  letter-spacing: 0;
}
@media (max-width: 375px) {
  .room-exit button svg {
    display: none;
  }
}
</style>
