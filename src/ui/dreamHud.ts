import type { Race } from '../game/race'
import { dreamMetres, dreamRoll, dreamSide, dreamTurn } from '../game/dream'
import { clamp } from '../game/math'
import { dreamStage, label, t } from '../i18n'

// Sample only the displayed race. Live driving and a backward seek should
// show the same lane marker and the same preview for a given pose.
export function dreamReadout(race: Race, reduced: boolean) {
  const state = race.dream
  if (!state) return
  const metres = dreamMetres(race)
  const angle = (dreamRoll(race.lap, metres, state.layout) * 180) / Math.PI
  const rescue = state.rescueRemaining > 0
  const turn = race.wrongWay || rescue ? undefined : dreamTurn(race.lap, metres, state.layout)
  const gap =
    rescue || race.lap !== 3 ? undefined : state.layout.gaps.find(g => metres >= g.warning && metres <= g.end)
  const distance = (start: number) => Math.max(0, Math.ceil((start - metres) / 5) * 5)
  const point = (offset: number) => 50 + 50 * clamp(offset / race.track.half, -1, 1)
  return {
    position: race.position,
    stage: state.awake ? label('醒来') : dreamStage(race.lap),
    angle: reduced ? Math.round(angle / 90) * 90 : Math.round(angle),
    rescues: state.rescues,
    rescue,
    turn: turn && {
      to: turn.to,
      name:
        turn.to === 0
          ? t('回正', 'Level')
          : turn.to === 180
            ? t('倒挂', 'Inverted')
            : t(turn.from === 180 ? '贴墙' : '上墙', 'Wall ride'),
      distance: distance(turn.start),
    },
    gap: gap && {
      either: gap.left !== null,
      distance: distance(gap.start),
      side: dreamSide(gap, race.player.offset),
      left: gap.left === null ? 0 : point(gap.left),
      right: point(gap.right),
      car: point(race.player.offset),
    },
  }
}
export type DreamReadout = NonNullable<ReturnType<typeof dreamReadout>>
