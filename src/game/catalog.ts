import { aurora } from './aurora'

// Append only. Saves use the array index, online races use the stable code.
// halfLength is the collision envelope in metres, excluding aero overhangs.
export const cars = [
  {
    name: '苍隼',
    make: 'HAYATE',
    code: 'R7',
    number: '07',
    class: 'STREET',
    style: '均衡型',
    drive: 'AWD',
    top: 298,
    thrust: 12.0,
    grip: 1.04,
    slide: 1,
    mass: 1320,
    halfLength: 2.34,
    paint: 0,
    glow: 1,
    wheels: 0,
  },
  {
    name: '赤刃',
    make: 'VELORA',
    code: 'VX',
    number: '23',
    class: 'HYPER',
    style: '极速型',
    drive: 'RWD',
    top: 324,
    thrust: 10.4,
    grip: 0.97,
    slide: 0.85,
    mass: 1450,
    halfLength: 2.39,
    paint: 2,
    glow: 3,
    wheels: 0,
  },
  {
    name: '雷鸣',
    make: 'RAIDEN',
    code: 'GT',
    number: '86',
    class: 'DRIFT',
    style: '漂移型',
    drive: 'RWD',
    top: 282,
    thrust: 13.7,
    grip: 1.09,
    slide: 1.23,
    mass: 1195,
    halfLength: 2.31,
    paint: 4,
    glow: 2,
    wheels: 0,
  },
  {
    name: '逐影',
    make: 'KAZE',
    code: 'RS',
    number: '31',
    class: 'RALLY',
    style: '抓地型',
    drive: 'AWD',
    top: 290,
    thrust: 13.2,
    grip: 1.12,
    slide: 0.82,
    mass: 1230,
    halfLength: 2.2,
    paint: 6,
    glow: 4,
    wheels: 1,
  },
  {
    name: '焰星',
    make: 'ASTRA',
    code: 'S9',
    number: '59',
    class: 'MUSCLE',
    style: '爆发型',
    drive: 'RWD',
    top: 291,
    thrust: 14.3,
    grip: 0.94,
    slide: 1.02,
    mass: 1560,
    halfLength: 2.49,
    paint: 5,
    glow: 3,
    wheels: 3,
  },
  {
    name: '极光',
    make: 'LUMEN',
    code: 'LM',
    number: '98',
    class: 'PROTOTYPE',
    style: '下压力型',
    drive: 'RWD',
    top: 311,
    thrust: 11.1,
    grip: 1.075,
    aeroGrip: 0.105,
    slide: 0.92,
    mass: 1140,
    halfLength: 2.46,
    paint: 8,
    glow: 5,
    wheels: 2,
  },
  {
    name: '晴岚',
    make: 'MIRA',
    code: 'SP',
    number: '16',
    class: 'ROADSTER',
    style: '轻巧敞篷',
    drive: 'RWD',
    top: 286,
    thrust: 13.35,
    grip: 1.095,
    slide: 1.14,
    mass: 1085,
    halfLength: 2.125,
    halfWidth: 0.94,
    paint: 7,
    glow: 1,
    wheels: 1,
  },
  {
    name: '流火',
    make: 'CINDER',
    code: 'XR',
    number: '72',
    class: 'SPYDER',
    style: '竞速敞篷',
    drive: 'RWD',
    top: 316,
    thrust: 11.55,
    grip: 1.015,
    aeroGrip: 0.052,
    slide: 0.96,
    mass: 1385,
    halfLength: 2.38,
    halfWidth: 1.055,
    paint: 1,
    glow: 3,
    wheels: 2,
  },
  {
    name: '脉冲',
    make: 'PULSE',
    code: 'H1',
    number: '01',
    class: 'HOVERBIKE',
    style: '悬浮摩托',
    drive: 'MAG',
    top: 303,
    thrust: 12.65,
    grip: 1.052,
    slide: 0.925,
    mass: 540,
    halfLength: 1.6,
    halfWidth: 0.65,
    paint: 4,
    glow: 5,
    wheels: 2,
  },
] as const

export const isHoverBike = (model: number) => cars[model].class === 'HOVERBIKE'
export const isRoadster = (model: number) => {
  const body = cars[model].class
  return body === 'ROADSTER' || body === 'SPYDER'
}

export const opponents = [
  { name: 'KIRA', model: 0, habit: '连续弯走线稳定。提前回正，出弯加速超过她。' },
  {
    name: '零介',
    model: 2,
    habit: '入弯会往内线切。松油门让他先转，再加速出弯。',
    specialty: { track: 'underground', hint: '擅长隧道连续变向。提前减速，抢下一弯内侧。' },
  },
  {
    name: 'SORA',
    model: 1,
    habit: '偏爱在直道喷射。跟车蓄能，等他收油再超车。',
    specialty: { track: 'sunset', hint: '会留氮气冲刺末段桥面。先跟车，再借桥上加速带反超。' },
  },
  { name: '阿焰', model: 0, habit: '喜欢抢内线，出弯容易走宽。入弯让出内侧，交叉反超。' },
  { name: 'VEX', model: 1, habit: '紧跟前车蓄能，擅长末段反击。留一次氮气防守。' },
] as const

// The IDs also identify championship drivers. Grid position is independent
// of personality, pace, cosmetics and stored season standings.
export const grids = [
  [1, 2, 3, 4, 5],
  [3, 5, 1, 2, 4],
  [2, 4, 5, 1, 3],
  [5, 1, 4, 3, 2],
  [1, 3, 2, 5, 4],
] as const

export const paints = [
  { name: '月岩白', hex: '#dee6ed' },
  { name: '电光黄', hex: '#e0ff08' },
  { name: '绯红', hex: '#ff2338' },
  { name: '深空黑', hex: '#282c39' },
  { name: '等离子蓝', hex: '#1880fa' },
  { name: '热浪橙', hex: '#ff750d' },
  { name: '薄荷绿', hex: '#19edbd' },
  { name: '樱粉', hex: '#ff65aa' },
  { name: '幻夜紫', hex: '#9956ff' },
  { name: '钛金灰', hex: '#818390' },
]

export const glows = [
  { name: '关闭', hex: '#000000' },
  { name: '冰川青', hex: '#10efff' },
  { name: '电离紫', hex: '#9856ff' },
  { name: '激光红', hex: '#ff173c' },
  { name: '青柠黄', hex: '#daff14' },
  { name: '极光粉', hex: '#ff38bc' },
]

export const modes = [
  { id: 'race', name: '街头竞速', title: 'CIRCUIT', desc: '与五名车手同场竞速，争夺第一。' },
  { id: 'time', name: '计时挑战', title: 'TIME ATTACK', desc: '单圈冲刺，挑战自己的最快幽灵车。' },
  { id: 'drift', name: '漂移挑战', title: 'DRIFT', desc: '连续甩尾获得高分，碰撞会打断连击。' },
  {
    id: 'elimination',
    name: '末位淘汰赛',
    title: 'KNOCKOUT',
    desc: '30 秒后淘汰末位，此后每 20 秒淘汰一辆，存活到最后。',
  },
  { id: 'duel', name: '宿敌对决', title: 'DUEL', desc: '与一名宿敌并排发车，先冲线者胜。' },
  {
    id: 'dream',
    name: '梦境赛车',
    title: 'DREAM RACE',
    desc: '与五名车手争夺第一。第二圈上墙，末圈倒挂，沿实线避开断口。',
  },
  {
    id: 'rift',
    name: '破碎空间',
    title: 'SHATTERED SPACE',
    desc: '每道裂痕随机通往其他四条赛道之一，保留车速和本圈进度。',
  },
] as const
export type Mode = (typeof modes)[number]['id']
export const modeCategory = (mode: Mode) =>
  mode === 'race' || mode === 'dream' || mode === 'rift' ? 'arcade' : 'training'
export type ModeCategory = ReturnType<typeof modeCategory>
export const ranked = (mode: Mode) => mode !== 'dream' && mode !== 'rift'
export const rankedModes = modes.filter(m => ranked(m.id))
export type Theme = 'night' | 'sunset' | 'underground' | 'sky' | 'aurora'
export type PaintJob = { paint: number; glow: number; decals: number; wheels: number }
export function stockPaint({ paint, glow, wheels }: (typeof cars)[number]): PaintJob {
  return { paint, glow, wheels, decals: 1 }
}

export type Course = {
  id: Theme
  name: string
  en: string
  label: string
  dreamHint: string
  level: number
  width: number
  accent: string
  secondary: string
  sky: string
  horizon: string
  fog: string
  scale: number
  points: [number, number, number?][]
  tunnels: [number, number][]
  pads: [number, number][]
  targets: number[]
  scores: number[]
}

export const trackCover = (index: number, danger = false) =>
  `./covers/track-${index}${danger && courses[index]?.id === 'aurora' ? '-danger' : ''}.webp`

// Map coordinates in metres. A positive offset is always to the driver's right.
// The last control point connects back to the first, even on elevated sections.
export const standardCourses: Course[] = [
  {
    id: 'night',
    name: '霓虹中环',
    en: 'NEON CENTRAL',
    label: '雨夜 · 都市',
    dreamHint: '第二圈贴墙穿过雨幕，末圈倒挂入隧道。沿实线避开断口。',
    level: 1,
    width: 23,
    accent: '#27f5ff',
    secondary: '#ff2996',
    sky: '#090e34',
    horizon: '#634480',
    fog: '#413565',
    scale: 1,
    points: [
      [0, 0],
      [0, -145],
      [18, -267],
      [112, -359],
      [298, -372],
      [415, -335],
      [460, -233],
      [439, -134],
      [338, -25],
      [326, 80],
      [416, 184],
      [557, 220],
      [635, 318],
      [623, 450],
      [495, 525],
      [266, 516],
      [166, 459],
      [121, 351],
      [34, 278],
      [0, 185],
    ],
    tunnels: [[0.626, 0.704]],
    pads: [
      [0.064, 0],
      [0.253, -0.43],
      [0.47, 0.42],
      [0.649, 0],
      [0.855, -0.28],
    ],
    targets: [40, 45, 54],
    scores: [23000, 12000, 5000],
  },
  {
    id: 'sunset',
    name: '赤霞湾',
    en: 'EMBER BAY',
    label: '落日 · 跨海',
    dreamHint: '在港区上墙，沿灯拱倒挂过海。回程过 S 弯前看好实线。',
    level: 2,
    width: 22,
    accent: '#ffad48',
    secondary: '#3adfff',
    sky: '#322964',
    horizon: '#ff9170',
    fog: '#c57987',
    scale: 1.03,
    points: [
      [0, 0],
      [0, -270, 9],
      [35, -480, 15],
      [190, -610, 14],
      [415, -620, 7],
      [525, -555, 2],
      [555, -440],
      [464, -335],
      [430, -240],
      [486, -155, 1],
      [674, -89, 7],
      [845, -96, 15],
      [944, -22, 16],
      [950, 129, 11],
      [785, 255, 6],
      [594, 248, 5],
      [425, 240, 7],
      [319, 360, 11],
      [201, 448, 12],
      [72, 426, 8],
      [0, 288, 3],
      [0, 127],
    ],
    tunnels: [],
    pads: [
      [0.048, -0.37],
      [0.21, 0],
      [0.435, 0.37],
      [0.595, -0.47],
      [0.725, 0.3],
      [0.94, 0],
    ],
    targets: [53, 60, 74],
    scores: [23000, 15000, 6500],
  },
  {
    id: 'underground',
    name: '零号禁区',
    en: 'SECTOR ZERO',
    label: '午夜 · 隧道',
    dreamHint: '在管架间上墙，倒挂穿过第三条隧道。出隧道前留意实线。',
    level: 3,
    width: 20,
    accent: '#ff463f',
    secondary: '#41ffc9',
    sky: '#07192b',
    horizon: '#156381',
    fog: '#244662',
    scale: 1,
    points: [
      [0, 0],
      [0, -112],
      [-52, -200],
      [-189, -257],
      [-224, -343],
      [-174, -430],
      [-14, -447],
      [139, -392],
      [262, -385],
      [349, -478],
      [455, -531],
      [581, -497],
      [649, -371],
      [594, -235],
      [470, -186],
      [238, -164],
      [168, -75],
      [203, 11],
      [376, 84],
      [402, 195],
      [320, 245],
      [184, 198],
      [57, 210],
      [0, 146],
    ],
    tunnels: [
      [0.016, 0.178],
      [0.278, 0.392],
      [0.498, 0.645],
      [0.757, 0.858],
    ],
    pads: [
      [0.115, -0.2],
      [0.287, 0.45],
      [0.49, 0],
      [0.611, 0.2],
      [0.752, -0.4],
      [0.965, 0],
    ],
    targets: [50, 57, 72],
    scores: [34000, 18000, 9000],
  },
  {
    id: 'sky',
    name: '天穹之巅',
    en: 'SKYLINE',
    label: '黎明 · 高架',
    dreamHint: '贴墙穿过云端光环，末圈倒挂过隧道。下坡前沿实线选路。',
    level: 4,
    width: 19,
    accent: '#ce88ff',
    secondary: '#8dfff2',
    sky: '#1f225b',
    horizon: '#f988c5',
    fog: '#735fa4',
    scale: 1.02,
    points: [
      [0, 0],
      [0, -183, 13],
      [-97, -274, 21],
      [-215, -310, 24],
      [-293, -435, 30],
      [-225, -549, 28],
      [-52, -537, 24],
      [45, -432, 16],
      [136, -435, 11],
      [246, -609, 4],
      [390, -628],
      [518, -503, -4],
      [709, -503, -9],
      [769, -392, -11],
      [690, -288, -8],
      [442, -284, 1],
      [389, -188, 4],
      [476, -77, 9],
      [701, 30, 18],
      [739, 172, 24],
      [614, 286, 30],
      [519, 465, 32],
      [404, 487, 30],
      [322, 394, 21],
      [384, 230, 12],
      [305, 136, 6],
      [191, 210, 1],
      [43, 255, -4],
      [0, 156, -4],
    ],
    tunnels: [[0.352, 0.42]],
    pads: [
      [0.02, 0],
      [0.155, -0.4],
      [0.302, 0.3],
      [0.43, 0],
      [0.576, -0.3],
      [0.72, -0.2],
      [0.902, 0],
    ],
    targets: [74, 85, 101],
    scores: [40000, 23000, 11000],
  },
]
// Shared tracks keep their save indices, championship order and archive slots.
// Extra tracks follow them so picker indices always match trackFor().
export const courses = [...standardCourses, aurora]
export const coursesFor = (mode: Mode) => (mode === 'race' || mode === 'rift' ? courses : standardCourses)
export const supportsMode = (course: number, mode: Mode) => Number.isInteger(course) && !!coursesFor(mode)[course]

export const difficultyNames = ['轻松', '标准', '专家']
export type EventSetup = {
  course: number
  mode: Mode
  laps: number
  difficulty: number
  rival?: number
  danger?: boolean
}
export const isDanger = (setup: Pick<EventSetup, 'course' | 'mode' | 'danger'>) =>
  setup.danger === true && setup.mode === 'race' && courses[setup.course]?.id === 'aurora'
export const competitive = (mode: Mode) =>
  mode === 'race' || mode === 'elimination' || mode === 'duel' || mode === 'dream' || mode === 'rift'
// Reality, the wall ride and the broken road are a single three-lap event.
export const dreamLaps = 3
export const dreamSetup = (difficulty = 1, course = 0): EventSetup => ({
  mode: 'dream',
  course: supportsMode(course, 'dream') ? course : 0,
  laps: dreamLaps,
  difficulty: Number.isInteger(difficulty) && difficultyNames[difficulty] ? difficulty : 1,
})

export const riftSetup = (difficulty = 1, course = 0, laps = 2): EventSetup => ({
  mode: 'rift',
  course: supportsMode(course, 'rift') ? course : 0,
  laps: Number.isInteger(laps) ? Math.min(3, Math.max(1, laps)) : 2,
  difficulty: Number.isInteger(difficulty) && difficultyNames[difficulty] ? difficulty : 1,
})

export function medalFor(setup: EventSetup, value: number) {
  if (!ranked(setup.mode) || !supportsMode(setup.course, setup.mode)) return 0
  const c = courses[setup.course]
  if (setup.mode === 'duel') return value === 1 ? 3 : 0
  const limits = competitive(setup.mode) ? [1, 2, 3] : setup.mode === 'time' ? c.targets : c.scores
  const i = limits.findIndex(target => (setup.mode === 'drift' ? value >= target : value <= target))
  return i < 0 ? 0 : 3 - i
}
