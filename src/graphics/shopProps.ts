import { randomSource, TAU } from '../game/math'

// Transparent cutouts for real display objects between the glass and
// the recessed room. The material samples them from the shop atlas.
export const storeWidth = 1024
export const storeHeight = 1280
type Context = CanvasRenderingContext2D
type Random = () => number
type UV = [number, number, number, number]
function region(x: number, y: number, w: number, h: number) {
  y += 896
  const uv: UV = [
    (x + 1.5) / storeWidth,
    1 - (y + h - 1.5) / storeHeight,
    (x + w - 1.5) / storeWidth,
    1 - (y + 1.5) / storeHeight,
  ]
  return { x, y, w, h, uv }
}

const covers = Array.from({ length: 16 }, (_, i) => region(i * 28, 0, 28, 40))
const stock = Array.from({ length: 4 }, (_, i) => region(i * 112, 40, 112, 96))
const oak = region(0, 136, 224, 88)
const hours = region(224, 136, 80, 88)
const menu = region(304, 136, 80, 88)
const notices = region(384, 136, 64, 88)
const plants = [region(448, 0, 128, 224), region(576, 0, 128, 224)]
const staff = Array.from({ length: 3 }, (_, i) => region(704 + 106 * i, 0, 106, 224))
export const shopProps = {
  covers: covers.map(p => p.uv),
  stock: stock.map(p => p.uv),
  plants: plants.map(p => p.uv),
  staff: staff.map(p => p.uv),
  oak: oak.uv,
  hours: hours.uv,
  menu: menu.uv,
  notices: notices.uv,
}
const font = '"Noto Sans SC","Microsoft YaHei",sans-serif'
const paper = ['#d5bc8d', '#ad4b30', '#394e54', '#272128', '#755c45', '#cec6ad', '#7b3431', '#355558']
function rect(c: Context, color: string, x: number, y: number, w: number, h: number) {
  c.fillStyle = color
  c.fillRect(x, y, w, h)
}
function oval(c: Context, color: string, x: number, y: number, w: number, h: number, a = 0) {
  c.fillStyle = color
  c.beginPath()
  c.ellipse(x, y, w, h, a, 0, TAU)
  c.fill()
}

function cover(c: Context, i: number, rand: Random) {
  const color = paper[i % paper.length]
  const ink = i % 8 === 0 || i % 8 === 5 ? '#302421' : '#ebd4a6'
  rect(c, color, 0, 0, 28, 40)
  rect(c, '#150c095e', 2, 0, 2, 40)
  rect(c, '#f9e8c494', 4, 0, 1, 40)
  if (i % 3 === 0) {
    oval(c, i < 8 ? '#d37b45' : '#d5bc8d', 17, 17, 6, 6)
    for (let k = 0; k < 11; k++) {
      const h = 4 + rand() * 12
      rect(c, '#18141b', 6 + k * 2, 31 - h, 2.3, h)
    }
  } else if (i % 3 === 1) {
    rect(c, '#f6d9b5', 7, 12, 17, 15)
    for (let j = 0; j < 9; j++)
      oval(
        c,
        paper[Math.floor(rand() * 8)],
        9 + 12 * rand(),
        16 + 8 * rand(),
        1 + rand() * 4,
        1 + rand() * 2,
        rand() * TAU
      )
  } else {
    c.fillStyle = ink
    c.font = 'bold 15px ' + font
    c.fillText(['行', '极', '光', '川', '月', '风', '夜', '山'][i % 8], 8, 22)
  }
  for (const y of [6, 8, 32, 35]) rect(c, ink, 7, y, 5 + rand() * 12, 1.3)
}

function counter(c: Context, i: number, rand: Random) {
  if (i === 0) {
    // Checkout terminal seen from behind, scanner, till and curled cable.
    rect(c, '#352421', 12, 82, 92, 12)
    rect(c, '#1e1715', 63, 66, 10, 17)
    rect(c, '#141317', 36, 32, 63, 41)
    rect(c, '#53413a', 37, 32, 62, 2)
    rect(c, '#302527', 48, 53, 38, 17)
    for (let j = 0; j < 6; j++) rect(c, '#705950', 52 + j * 4, 55, 2, 6)
    c.strokeStyle = '#1a1614'
    c.lineWidth = 2
    c.beginPath()
    c.moveTo(73, 65)
    c.bezierCurveTo(74, 96, 22, 88, 24, 63)
    c.stroke()
    rect(c, '#20191b', 8, 64, 24, 18)
    rect(c, '#d8b68b', 11, 56, 13, 12)
    return
  }
  if (i === 1) {
    for (const x of [4, 52]) {
      for (let y = 92; y > (x === 4 ? 53 : 26); y -= 6 + rand() * 5) {
        const left = x + rand() * 6
        const w = 37 + rand() * 8
        rect(c, paper[Math.floor(rand() * 8)], left, y - 11, w, 12)
        rect(c, rand() < 0.6 ? '#c4ac89' : '#6f5747', left + 1, y - 9, w - 3, 8)
        rect(c, '#2c131e68', left + 2, y - 5, w * 0.7, 1)
      }
    }
    return
  }
  if (i === 2) {
    for (let x = 6; x < 100; x += 7 + rand() * 7) {
      const h = 45 + rand() * 30
      const w = 6 + rand() * 6
      rect(c, paper[Math.floor(rand() * 8)], x, 92 - h, w, h)
      rect(c, '#f4e2b6', x + 1, 98 - h, w - 2, 3)
      rect(c, '#0e0c0d68', x + 1, 79, w - 2, 6)
    }
    rect(c, '#754527', 1, 66, 110, 28)
    for (const y of [66, 78, 90]) rect(c, '#271916', 2, y, 110, 2)
    rect(c, '#d59d65', 3, 67, 106, 2)
    return
  }
  // A lit reading lamp and a stoneware mug on the end of a counter.
  rect(c, '#483225', 11, 89, 41, 6)
  c.strokeStyle = '#392b24'
  c.lineWidth = 5
  c.beginPath()
  c.moveTo(28, 90)
  c.lineTo(18, 38)
  c.lineTo(56, 15)
  c.lineTo(65, 23)
  c.stroke()
  oval(c, '#6d4639', 66, 29, 21, 14, -0.25)
  oval(c, '#ffe3a1', 68, 34, 18, 6, -0.25)
  oval(c, '#ccb687', 90, 78, 9, 10)
  oval(c, '#443629', 90, 78, 6, 7)
  rect(c, '#dabd8d', 64, 64, 24, 28)
  rect(c, '#977055', 84, 65, 5, 26)
  oval(c, '#5e4234', 76, 65, 12, 2)
}

function plant(c: Context, i: number, rand: Random) {
  for (let j = 0; j < 19; j++) {
    const x = 23 + 82 * rand()
    const y = 27 + rand() * (i ? 105 : 82) + 27 * Math.abs((x - 64) / 41)
    c.strokeStyle = i ? '#27311f' : '#392418'
    c.lineWidth = 1 + rand() * 3
    c.beginPath()
    c.moveTo(62, 174)
    c.quadraticCurveTo(x, 123, x, y)
    c.stroke()
    for (let k = 0; k < 9; k++) {
      const side = k % 2 ? 1 : -1
      const length = 12 + rand() * (i ? 12 : 17)
      const spread = 3.1 + rand() * (i ? 4 : 6)
      const tip = (k / 8 - 0.73) * length + rand() * 11
      const light = rand() > 0.48 + k / 21
      c.save()
      c.translate(x + (64 - x) * k * 0.016, y + k * 4.3)
      c.scale(side, 1)
      c.beginPath()
      c.moveTo(0, 0)
      c.bezierCurveTo(4, -spread * 1.4, length - 5, tip - spread, length, tip)
      c.quadraticCurveTo(length * 0.53, tip / 2 + spread, 0, 0)
      c.fillStyle = light ? '#697432' : j % 2 ? '#1c2717' : '#34421d'
      c.fill()
      c.beginPath()
      c.moveTo(0, 0)
      c.quadraticCurveTo(length * 0.53, tip / 2 - spread * 0.77, length, tip)
      c.strokeStyle = light ? '#b99c4b' : '#556035'
      c.lineWidth = light ? 1.19 : 0.69
      c.stroke()
      c.restore()
    }
  }
  const g = c.createLinearGradient(27, 0, 100, 0)
  g.addColorStop(0, '#271d17')
  g.addColorStop(0.32, i ? '#84593d' : '#a9906d')
  g.addColorStop(0.87, '#3f281e')
  c.fillStyle = g
  c.beginPath()
  c.moveTo(29, 166)
  c.lineTo(98, 166)
  c.lineTo(89, 221)
  c.lineTo(37, 221)
  c.fill()
  c.fillRect(27, 165, 73, 9)
  rect(c, '#312216', 30, 173, 66, 3)
  rect(c, '#b68c5b', 32, 166, 33, 1)
}

export function paintPerson(c: Context, i: number, coat = ['#302529', '#362f2c', '#21212a'][i]) {
  const head = i === 2 ? 46 : 54
  const tilt = i === 1 ? 0.23 : -0.1
  c.fillStyle = '#1b191a'
  c.beginPath()
  c.moveTo(34, 110)
  c.lineTo(72, 110)
  c.lineTo(74, 214)
  c.lineTo(61, 214)
  c.lineTo(53, 138)
  c.lineTo(48, 214)
  c.lineTo(30, 214)
  c.fill()
  oval(c, '#91583b', head + 5, 25, 12, 16, tilt)
  rect(c, '#67432f', head - 9, 29, 17, 19)
  oval(c, '#1b1413', head, 20, 15, 16, tilt)
  oval(c, '#1d1815', head - 6, 28, 9, 12, tilt)
  if (i === 2) oval(c, '#1a1615', head - 9, 43, 12, 26, 0.12)
  c.fillStyle = coat
  c.beginPath()
  c.moveTo(33, 45)
  c.quadraticCurveTo(57, 31, 70, 50)
  c.lineTo(75, 128)
  c.lineTo(24, 127)
  c.closePath()
  c.fill()
  oval(c, '#b0784b', 49, 41, 11, 1.4, -0.23)
  oval(c, '#120f13', 53, 45, 13, 2.4, -0.18)
  rect(c, '#9b735440', 62, 49, 2, 72)
  c.lineCap = 'round'
  const elbow = i === 0 ? 76 : 85
  const hand = i === 0 ? 48 : i === 1 ? 71 : 103
  c.strokeStyle = '#84503a'
  c.lineWidth = 10
  c.beginPath()
  c.moveTo(53, elbow)
  c.lineTo(85, hand)
  c.stroke()
  c.strokeStyle = '#1b1819'
  c.lineWidth = 15
  c.beginPath()
  c.moveTo(43, 54)
  c.lineTo(46, elbow)
  c.lineTo(75, hand + (elbow - hand) * 0.28)
  c.stroke()
  if (i === 0) rect(c, '#1a1517', 80, 37, 5, 15)
  if (i === 1) rect(c, '#c2a282', 75, 61, 22, 12)
  oval(c, '#946444', head - 6, 8, 6, 1.5, -0.4)
}

export function paintShopProps(c: Context) {
  const rand = randomSource(3906)
  const tile = (r: ReturnType<typeof region>, draw: () => void) => {
    c.save()
    c.translate(r.x, r.y)
    c.beginPath()
    c.rect(0, 0, r.w, r.h)
    c.clip()
    draw()
    c.restore()
  }
  covers.forEach((r, i) => tile(r, () => cover(c, i, rand)))
  stock.forEach((r, i) => tile(r, () => counter(c, i, rand)))
  plants.forEach((r, i) => tile(r, () => plant(c, i, rand)))
  staff.forEach((r, i) => tile(r, () => paintPerson(c, i)))
  tile(oak, () => {
    rect(c, '#523120', 0, 0, 224, 88)
    for (let x = 0; x < 224; x++) {
      rect(c, rand() < 0.43 ? '#c38b4933' : '#110b0a38', x, 0, 1, 88 * rand())
      if (x % 21 === 0) rect(c, '#170f0b', x, 0, 2, 88)
    }
    const g = c.createLinearGradient(0, 0, 0, 88)
    g.addColorStop(0, '#0a0401cc')
    g.addColorStop(0.12, '#edb97819')
    g.addColorStop(1, '#140c08cc')
    c.fillStyle = g
    c.fillRect(0, 0, 224, 88)
  })
  for (const p of [hours, menu, notices])
    tile(p, () => {
      const dark = p === menu
      const ink = dark ? '#f8d9af' : '#402423'
      rect(c, dark ? '#573523' : '#352926', 0, 0, p.w, p.h)
      rect(c, dark ? '#252225' : '#ddd0ac', 4, 4, p.w - 8, p.h - 8)
      c.fillStyle = ink
      c.textAlign = 'center'
      c.font = 'bold 13px ' + font
      c.fillText(p === hours ? '营业时间' : dark ? '今日推荐' : '公告', p.w / 2, 23)
      rect(c, ink, 11, 27, p.w - 22, 1)
      if (p === hours) {
        c.font = '11px ' + font
        c.fillText('08:00 - 02:00', p.w / 2, 44)
        c.font = 'bold 15px ' + font
        c.fillText('营业中', p.w / 2, 70)
      } else
        for (let y = 36; y < 77; y += 8) {
          rect(c, ink, 11, y, 15 + rand() * (p.w - 53), 1.7)
          rect(c, ink, p.w - 20, y, 9, 1.7)
        }
    })
}
