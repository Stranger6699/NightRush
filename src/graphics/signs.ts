import { canvasMap } from './textures'

// A single atlas supplies the in-world light boxes. The type is rasterised
// once after local fonts are ready so distance filtering works on thin strokes.
export const vertical = [
  ['极夜电装', 'NIGHT TECH', '#2cfcff'],
  ['雾港大楼', 'FOG PORT', '#ff276c'],
  ['霓虹中环', 'CENTRAL', '#ff429a'],
  ['拉面食堂', 'RAMEN', '#ff7332'],
  ['中环车坊', 'GARAGE', '#5ebcff'],
  ['夜行专线', 'EXPRESS', '#ff429e'],
  ['中环书店', 'BOOKS', '#28ebef'],
  ['空中庭园', 'SKY GARDEN', '#ffcd57'],
] as const
const wide = [
  ['KAIRO', '海路物流', '#12e3ff'],
  ['// APEX', '极 限 动 力', '#a459ff'],
  ['MIRAI', '未 来 産 業', '#fa2467'],
  ['R-07', 'HAYATE', '#d5ff24'],
  ['NIGHTRUSH', 'STREET SERIES', '#dcff0b'],
  ['LUCID', '都市放送', '#0ce6cd'],
  ['ZERO', 'SECTOR 00', '#ff4139'],
  ['ECHO', '99.6 FM', '#ec2fa3'],
  ['BAYLINE', '赤 霞 湾', '#ffab44'],
  ['VOLT', 'ENERGY', '#08f5ff'],
  ['SKYWAY', '空港快速', '#b999ff'],
  ['NEON', 'C E N T R A L', '#ff287e'],
  ['PIT  07', '車 庫 入 口', '#99e5ff'],
  ['出口  ↑', 'EXIT  /  02', '#10dfae'],
  ['雾港环线', 'CENTRAL LOOP', '#6888ff'],
  ['NOVA', 'ELECTRIC', '#ff702b'],
]

export function signMap() {
  return canvasMap(2048, 2048, c => {
    c.fillStyle = '#090c18'
    c.fillRect(0, 0, 2048, 2048)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    vertical.forEach(([text, en, color], i) => {
      c.save()
      c.translate(i * 256, 0)
      c.fillStyle = color + '35'
      c.fillRect(8, 8, 240, 1008)
      c.beginPath()
      c.strokeStyle = color
      c.lineWidth = 6
      c.shadowBlur = 15
      c.shadowColor = color
      c.strokeRect(10, 10, 236, 1004)
      if (i === 2) {
        c.shadowBlur = 34
        c.strokeStyle = '#ffb2d8'
        c.lineWidth = 3.5
        c.strokeRect(17, 17, 222, 990)
      }
      c.font = '900 162px "Noto Sans SC","Microsoft YaHei",sans-serif'
      c.fillStyle = i === 2 ? '#ff8ac2' : color
      for (let j = 0; j < 4; j++) {
        const y = i === 2 ? 174 + 224 * j : 160 + 208 * j
        c.fillText(text[j], 128, y)
        c.strokeStyle = '#ffffff8f'
        c.lineWidth = 1.7
        c.strokeText(text[j], 128, y)
      }
      if (i !== 2) {
        c.fillStyle = '#fff'
        c.font = '900 39px "Barlow Condensed",Impact'
        c.fillText(en, 128, 943, 210)
        c.fillStyle = color
        c.fillRect(36, 49, 186, 9)
        c.fillRect(36, 878, 186, 5)
      }
      c.restore()
    })
    wide.forEach(([text, subtitle, col], i) => {
      c.save()
      c.translate((i % 4) * 512, 1024 + Math.floor(i / 4) * 256)
      const reverse = [0, 3, 6, 9, 11, 13].includes(i)
      const bg = reverse ? col : '#080b18',
        ink = reverse ? '#0b0d1a' : col
      c.fillStyle = bg
      c.fillRect(2, 2, 508, 252)
      c.fillStyle = ink
      c.fillRect(22, 22, 468, 6)
      c.shadowColor = col
      c.shadowBlur = reverse ? 0 : 20
      c.font = 'italic 900 138px "Exo 2", "Noto Sans SC", "Microsoft YaHei",sans-serif'
      c.fillText(text, 248, 106, 460)
      c.font = '900 40px "Barlow Condensed", "Noto Sans SC", "Microsoft YaHei",sans-serif'
      if (!reverse) c.fillStyle = '#f6f5fa'
      c.fillText(subtitle, 252, 204, 324)
      c.fillStyle = ink
      for (let j = 0; j < 4; j++) {
        c.fillRect(20 + j * 10, 183, 6, 37)
        c.fillRect(486 - j * 10, 183, 6, 37)
      }
      c.restore()
    })
  })
}
export function signalUV(index: number): [number, number, number, number] {
  const u = index < 8 ? index / 8 : ((index - 8) % 4) / 4,
    v = index < 8 ? 0.5 : 0.375 - Math.floor((index - 8) / 4) * 0.125
  return [u + 0.0018, v + 0.0018, u + (index < 8 ? 0.125 : 0.25) - 0.0018, v + (index < 8 ? 0.5 : 0.125) - 0.0018]
}

// The pass signs occupy the bottom quarter of the 1024 x 2048 atlas,
// below the spruce silhouettes and the snow's baked contact lighting.
export function passUV(
  sign: number | 'start' | 'ridge' | 'valley' | 'climb' | 'descent'
): [number, number, number, number] {
  const i = typeof sign === 'number' ? sign - 1 : { start: 11, ridge: 12, valley: 13, climb: 14, descent: 15 }[sign]
  const u = (i % 4) / 4
  const v = (3 - Math.floor(i / 4)) / 16
  return [u + 0.003, v + 0.0015, u + 0.247, v + 0.061]
}
