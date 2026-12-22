import { computed, ref } from 'vue'
import { cars, courses } from './game/catalog'
import type { DreamRoute } from './game/dream'

export type Language = 'zh' | 'en'
const languageKey = 'nightrush.language'

export function resolveLanguage(saved: string | null, system: string): Language {
  if (saved === 'zh' || saved === 'en') return saved
  return /^zh(?:-|$)/i.test(system) ? 'zh' : 'en'
}

function initialLanguage() {
  let saved = null
  try {
    saved = localStorage.getItem(languageKey)
  } catch {
    // Storage can be disabled in a private or embedded browser.
  }
  return resolveLanguage(saved, navigator.language)
}

const language = ref<Language>(initialLanguage())
export const isEnglish = computed(() => language.value === 'en')

export function setLanguage(next: Language) {
  language.value = next
  try {
    localStorage.setItem(languageKey, next)
    return true
  } catch {
    return false
  }
}

export function t(zh: string, en: string) {
  return isEnglish.value ? en : zh
}

export function lapsText(laps: number) {
  return t(laps + ' 圈', laps + (laps === 1 ? ' lap' : ' laps'))
}

// A custom name should survive even if it matches a rival or a paint.
export function playerName(name: string) {
  return name === '夜行者' ? t(name, 'Night Rider') : name
}

// AI and saves depend on the original names. Translate only at display time.
const english = new Map<string, string>([
  ...cars.map(car => [car.name, car.make] as const),
  ...courses.map(course => [course.name, course.en.toLowerCase().replace(/\b\w/g, c => c.toUpperCase())] as const),
  ['均衡型', 'Balanced'],
  ['极速型', 'Speed'],
  ['漂移型', 'Drift'],
  ['抓地型', 'Grip'],
  ['爆发型', 'Launch'],
  ['下压力型', 'Downforce'],
  ['轻巧敞篷', 'Roadster'],
  ['竞速敞篷', 'Spyder'],
  ['悬浮摩托', 'Hoverbike'],
  ['雨夜 · 都市', 'Rain · City'],
  ['落日 · 跨海', 'Sunset · Bridge'],
  ['午夜 · 隧道', 'Midnight · Tunnel'],
  ['黎明 · 高架', 'Dawn · Overpass'],
  ['危险模式', 'Danger Mode'],
  ['极光 · 雪山', 'Aurora · Peaks'],
  [
    '第二圈贴墙穿过雨幕，末圈倒挂入隧道。沿实线避开断口。',
    'Ride the wall in the rain, then take the tunnel upside down. Follow the solid lines.',
  ],
  [
    '在港区上墙，沿灯拱倒挂过海。回程过 S 弯前看好实线。',
    'Ride the harbor wall and cross the bay upside down. Watch the lines before the S-bend.',
  ],
  [
    '在管架间上墙，倒挂穿过第三条隧道。出隧道前留意实线。',
    'Ride the wall past the pipes. Take tunnel three upside down and watch the lines near the exit.',
  ],
  [
    '贴墙穿过云端光环，末圈倒挂过隧道。下坡前沿实线选路。',
    'Ride the wall through the rings, then invert in the tunnel. Pick a lane before the descent.',
  ],
  ['你', 'You'],
  ['个人最佳', 'Personal Best'],
  ['零介', 'REI'],
  ['阿焰', 'BLAZE'],
  [
    '连续弯走线稳定。提前回正，出弯加速超过她。',
    'KIRA holds a steady line through linked turns. Straighten up early and pass on exit.',
  ],
  ['入弯会往内线切。松油门让他先转，再加速出弯。', 'REI cuts inside. Lift off, let him turn in, then power out.'],
  [
    '擅长隧道连续变向。提前减速，抢下一弯内侧。',
    'REI is quick through the tunnel bends. Brake early and take the inside at the next turn.',
  ],
  [
    '偏爱在直道喷射。跟车蓄能，等他收油再超车。',
    'SORA boosts on straights. Draft to recharge and pass when he lifts.',
  ],
  [
    '会留氮气冲刺末段桥面。先跟车，再借桥上加速带反超。',
    'SORA saves nitro for the last bridge. Draft, then use the boost pad to pass.',
  ],
  [
    '喜欢抢内线，出弯容易走宽。入弯让出内侧，交叉反超。',
    'BLAZE dives inside and runs wide. Let him in, then cut back to pass.',
  ],
  ['紧跟前车蓄能，擅长末段反击。留一次氮气防守。', 'VEX drafts for a late attack. Save one boost to defend.'],
  ['月岩白', 'Lunar White'],
  ['电光黄', 'Electric Yellow'],
  ['绯红', 'Crimson'],
  ['深空黑', 'Space Black'],
  ['等离子蓝', 'Plasma Blue'],
  ['热浪橙', 'Heatwave Orange'],
  ['薄荷绿', 'Mint Green'],
  ['樱粉', 'Cherry Pink'],
  ['幻夜紫', 'Midnight Violet'],
  ['钛金灰', 'Titanium Grey'],
  ['关闭', 'Off'],
  ['冰川青', 'Glacial Cyan'],
  ['电离紫', 'Ion Violet'],
  ['激光红', 'Laser Red'],
  ['青柠黄', 'Lime'],
  ['极光粉', 'Aurora Pink'],
  ['街头竞速', 'Circuit'],
  ['计时挑战', 'Time Attack'],
  ['漂移挑战', 'Drift'],
  ['末位淘汰赛', 'Knockout'],
  ['宿敌对决', 'Duel'],
  ['梦境赛车', 'Dream Race'],
  ['破碎空间', 'Shattered Space'],
  ['醒来之前', 'Before You Wake'],
  ['现实', 'Reality'],
  ['失重', 'Weightless'],
  ['崩坏', 'Collapse'],
  ['第一次上墙', 'First wall ride'],
  ['断口选线', 'Choosing a line'],
  ['醒来', 'Wake up'],
  ['与五名车手同场竞速，争夺第一。', 'Beat five rivals to the finish.'],
  ['单圈冲刺，挑战自己的最快幽灵车。', 'Race your best ghost over one lap.'],
  ['连续甩尾获得高分，碰撞会打断连击。', 'Chain drifts to score. Crashes break your combo.'],
  [
    '30 秒后淘汰末位，此后每 20 秒淘汰一辆，存活到最后。',
    'Last place is out at 30s, then every 20s. Be the last car left.',
  ],
  ['与一名宿敌并排发车，先冲线者胜。', 'Start side by side. First across the line wins.'],
  [
    '与五名车手争夺第一。第二圈上墙，末圈倒挂，沿实线避开断口。',
    'Race five rivals for first place. Ride the wall on lap two, then go upside down. Follow the solid lines to avoid gaps.',
  ],
  [
    '每道裂痕随机通往其他四条赛道之一，保留车速和本圈进度。',
    'Each rift picks one of four other tracks. Keep your speed and lap progress.',
  ],
  ['轻松', 'Easy'],
  ['标准', 'Normal'],
  ['专家', 'Expert'],
  ['自动运镜', 'Auto'],
  ['跟车', 'Chase'],
  ['前方跟拍', 'Front'],
  ['高位俯拍', 'Overhead'],
  ['自由环绕', 'Orbit'],
])

export function label(text: string | undefined) {
  if (!text) return ''
  return isEnglish.value ? (english.get(text) ?? text) : text
}

const stages = ['现实', '失重', '崩坏']
export function dreamStage(lap: number) {
  return label(stages[lap - 1])
}

export function dreamRoute(side: DreamRoute | null) {
  return side === 'left' ? t('左侧', 'Left') : side === 'right' ? t('右侧', 'Right') : '—'
}
