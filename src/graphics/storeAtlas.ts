import { randomSource } from '../game/math'
import { vertical } from './signs'
import { canvasMap } from './textures'

// One atlas for all the blocks, generated once after the local fonts load.
// 8 back walls (512 x 128), 8 fascia signs (512 x 96), 8 offices (128 x 128).
const size = 1024
type Context = CanvasRenderingContext2D
type Random = () => number

export function shopUV(id: number, fascia = false): [number, number, number, number] {
  const x = (id % 2) * 512
  const h = fascia ? 96 : 128
  const y = Math.floor(id / 2) * h + (fascia ? 512 : 0)
  return [(x + 3) / size, 1 - (y + h - 3) / size, (x + 509) / size, 1 - (y + 3) / size]
}

function rect(c: Context, color: string, x: number, y: number, w: number, h: number) {
  c.fillStyle = color
  c.fillRect(x, y, w, h)
}

function oval(c: Context, color: string, x: number, y: number, w: number, h: number, angle = 0) {
  c.beginPath()
  c.ellipse(x, y, w, h, angle, 0, 2 * Math.PI)
  c.fillStyle = color
  c.fill()
}

function glow(c: Context, color: string, x: number, y: number, radius: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, radius)
  g.addColorStop(0, color)
  g.addColorStop(1, color + '00')
  c.fillStyle = g
  c.fillRect(x - radius, y - radius, radius * 2, radius * 2)
}

const dark = '#111425'
const white = '#fff5de'
const zh = '"Noto Sans SC","Microsoft YaHei",sans-serif'
const sans = '"Barlow Condensed","Arial Narrow",sans-serif'

function plant(c: Context, x: number, y: number, color: string) {
  for (let i = -3; i <= 3; i++) {
    const a = 0.4 * i
    const h = 14 + 2 * (i % 3)
    oval(c, color, x + h * Math.sin(a), y - 13 - h * Math.cos(a), 3, h + 2, a)
  }
  rect(c, '#252236', x - 9, y - 14, 18, 14)
  rect(c, '#393446', x - 10, y - 15, 20, 3)
}

function fascia(c: Context, id: number) {
  const [title, name, accent] = vertical[id]
  const backlit = id === 2 || id === 4 || id === 6
  const ink = backlit ? dark : accent
  rect(c, backlit ? accent : id === 3 ? '#471223' : dark, 0, 0, 512, 96)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = ink
  if (id === 3 || id === 7) {
    c.font = '900 63px ' + zh
    c.fillText(title, 177, 48, 262)
    c.font = 'bold 34px ' + sans
    c.fillStyle = white
    c.fillText(name, 398, 50, 152)
    for (const x of [20, 326, 484]) rect(c, ink, x, 28, 4, 40)
  } else if (id === 1) {
    c.font = '48px Georgia,serif'
    c.fillStyle = '#ffe6bb'
    c.fillText('F O G   P O R T', 256, 39)
    c.font = 'bold 19px ' + sans
    c.fillText('H O T E L    •    雾 港', 256, 75)
    for (const x of [20, 376]) rect(c, '#ffe6bb', x, 73, 116, 1)
  } else {
    c.font = 'italic 900 68px "Exo 2",' + sans
    c.fillText(name, 193, 46, 265)
    c.font = 'bold 27px ' + zh
    c.fillText(title, 416, 50, 125)
    c.transform(1, 0, -0.32, 1, 16, 0)
    for (let j = 0; j < 3; j++) rect(c, ink, 21 + 10 * j, 26, 6, 44)
  }
}

function lounge(c: Context, id: number, x: number, i: number, rand: Random) {
  // A line of pendant lights, a counter and a mixture of open cabinets
  // and timber slats. The frames and front doors are separate geometry.
  if (id === 1) {
    if (i === 2 || i === 3) {
      oval(c, '#593842', x + 42, 59, 15, 16)
      oval(c, '#fbd8a6', x + 42, 59, 13, 14)
      rect(c, dark, x + 41, 49, 2, 11)
      rect(c, dark, x + (i === 2 ? 41 : 34), 58, 9, 2)
    } else {
      rect(c, '#462b36', x + 11, 30, 66, 66)
      for (const dx of [14, 44]) rect(c, '#8f665e', x + dx, 33, 29, 62)
      rect(c, '#ffd687', x + 37, 22, 12, 5)
    }
  } else if (id === 7 || i % 3 === 0) {
    for (let k = 0; k < 8; k++) rect(c, '#4c3036', x + 6 + k * 10, 11, 4, 93)
  } else {
    rect(c, '#341826', x + 12, 28, 63, 53)
    for (let row = 0; row < 2; row++) {
      const y = 50 + row * 24
      for (let k = 0; k < 8; k++) {
        const h = 6 + rand() * 12
        const xx = x + 16 + k * 7
        rect(c, rand() < 0.66 ? '#bd7850' : '#cbb887', xx, y - h, 5, h)
        rect(c, '#cba373', xx + 1, y - h - 3, 3, 3)
        rect(c, '#fff1cf', xx, y - h + 3, 5, 2)
      }
      rect(c, '#fba466', x + 12, y, 63, 2)
    }
  }
  const y = 23 + (i % 2) * 9
  const shade = id === 3 ? '#ec3a28' : '#ffbd6e'
  rect(c, dark, x + 39, 0, 2, y)
  rect(c, dark, x + 34, y - 6, 12, 5)
  glow(c, shade, x + 40, y + 9, 30)
  oval(c, shade, x + 40, y + 6, 10, 11)
  glow(c, '#fff7bf', x + 40, y + 7, 10)
  rect(c, '#633541', x + 35, y + 16, 10, 3)
  if (id === 7) {
    plant(c, x + 19, 92, '#284c45')
    plant(c, x + 57, 92, '#213937')
  } else if (id === 3 && i % 2 === 0) {
    oval(c, white, x + 31, 88, 11, 6)
    rect(c, '#a92e1c', x + 20, 85, 22, 2)
  }
}

function wheelRack(c: Context, x: number) {
  for (let k = 0; k < 3; k++) {
    const y = 36 + k * 24
    for (let j = 0; j < 3; j++) {
      const x0 = x + 17 + j * 24
      oval(c, dark, x0, y, 10, 11)
      oval(c, '#aab4ca', x0, y, 7, 8)
      for (let spoke = 0; spoke < 5; spoke++) {
        const a = (spoke * Math.PI * 2) / 5
        oval(c, '#313749', x0 + 4 * Math.sin(a), y - 4 * Math.cos(a), 1.35, 2.35, a)
      }
    }
    rect(c, '#1c2640', x + 2, y + 10, 82, 4)
  }
}

function display(c: Context, id: number, x: number, i: number, tint: string, rand: Random) {
  // A bank of displays inside the electronics shop or the station.
  rect(c, dark, x + 8, 24, 66, 46)
  rect(c, tint + '4f', x + 11, 27, 60, 40)
  if (id === 0) {
    for (let j = 0; j < 13; j++) {
      const h = 6 + rand() * 27
      rect(c, j % 4 ? tint : white, x + 16 + j * 4, 46 - h / 2, 2, h)
    }
  } else {
    c.font = 'bold 12px ' + sans
    c.fillStyle = white
    c.fillText('0' + (i + 1) + '  →', x + 14, 39)
    rect(c, tint, x + 14, 42, 51, 2)
    for (let j = 0; j < 3; j++) rect(c, white, x + 14, 48 + j * 6, 18 + rand() * 31, 2)
  }
  rect(c, dark, x + 24, 75, 34, 18)
  rect(c, '#667699', x + 26, 77, 30, 13)
}

function clothing(c: Context, x: number, i: number, tint: string, rand: Random) {
  rect(c, dark, x + 6, 29, 76, 2)
  for (let k = 0; k < 4; k++) {
    const xx = x + 7 + k * 17
    const color = [tint, white, '#344367', '#cb5284'][(i + k) % 4]
    rect(c, dark, xx + 9, 29, 2, 7)
    rect(c, color, xx + 4, 36, 15, 36 + rand() * 12)
    rect(c, color, xx, 38, 23, 13)
    rect(c, '#160d374e', xx + 4, 39, 3, 33)
  }
}

function shelves(c: Context, x: number, tint: string, rand: Random) {
  // Shelves in the late-night shops.
  rect(c, '#283044', x + 7, 24, 74, 82)
  for (let row = 0; row < 4; row++) {
    const y = 42 + row * 19
    for (let k = 0; k < 8; k++) {
      const col = [white, '#eb8261', '#e8ae65', '#74cfe3', tint][Math.floor(rand() * 5)]
      const h = 8 + rand() * 8
      rect(c, col, x + 10 + k * 9, y - h, 7, h)
      rect(c, '#ffffff7f', x + 10 + k * 9, y - h + 3, 7, 2)
    }
    rect(c, '#c8ecff', x + 7, y, 74, 2)
  }
}

function fixtures(c: Context, id: number, rand: Random) {
  const [, , tint] = vertical[id]
  const warm = id === 1 || id === 3 || id === 7
  const lamp = warm ? '#ffbf7c' : '#b6eaff'
  rect(c, warm ? '#734743' : '#364071', 0, 0, 512, 128)
  for (let i = 0; i < 6; i++) {
    const x = 6 + 84 * i
    glow(c, lamp, x + 42, 16, 84)
    rect(c, warm ? '#4c2934' : '#16203a', x, 8, 3, 100)
    if (warm) lounge(c, id, x, i, rand)
    else if (id === 4) wheelRack(c, x)
    else if (id === 0 || id === 5) display(c, id, x, i, tint, rand)
    else if (id === 2) clothing(c, x, i, tint, rand)
    else shelves(c, x, tint, rand)
  }
  rect(c, dark, 0, 0, 512, 9)
  rect(c, warm ? '#442732' : dark, 0, 92, 512, 36)
  rect(c, lamp, 0, 92, 512, 3)
  for (let i = 0; i < 9; i++) {
    const x = i * 57
    if (!warm) rect(c, '#f2faff', x + 7, 9, 43, 4)
    rect(c, '#0709209f', x + 4, 97, 3, 31)
    if (id === 3 || id === 7) {
      rect(c, dark, x + 7, 105, 29, 7)
      rect(c, dark, x + 19, 110, 5, 18)
    }
  }
}

// Grayscale so the floor's lamp temperature can vary in the shader.
function office(c: Context, id: number, rand: Random) {
  rect(c, '#787878', 0, 0, 128, 128)
  glow(c, '#f7f7f7', 64, 24, 91)
  rect(c, '#696969', 0, 0, 128, 8)
  rect(c, '#ffffff', 20 + rand() * 28, 11, 65, 4)
  if (id % 3 === 0) {
    for (let j = 0; j < 8; j++) rect(c, '#00000036', j * 17, 8, 3, 120)
  } else if (id % 3 === 1) {
    rect(c, '#444444', 15, 32, 44, 37)
    rect(c, '#9f9f9f', 18, 35, 38, 31)
  } else {
    rect(c, '#737373', 78, 29, 34, 98)
    rect(c, '#a8a8a8', 83, 32, 24, 46)
  }
  const x = 6 + rand() * 61
  if (id < 3) {
    rect(c, '#303030', x, 68, 42, 26)
    rect(c, '#3a3a3a', x + 17, 92, 8, 8)
  } else if (id < 6) {
    plant(c, x + 17, 99, '#393939')
  } else {
    rect(c, '#464646', x + 7, 52, 6, 47)
    oval(c, '#474747', x + 10, 49, 24, 9)
    glow(c, '#ffffff', x + 10, 63, 35)
  }
  rect(c, '#414141', 0, 99, 128, 8)
  rect(c, '#575757', 0, 107, 128, 21)
}

export function storeAtlas() {
  return canvasMap(size, size, c => {
    const rand = randomSource(7836)
    const tile = (x: number, y: number, w: number, h: number, paint: () => void) => {
      c.save()
      c.translate(x, y)
      c.beginPath()
      c.rect(0, 0, w, h)
      c.clip()
      paint()
      c.restore()
    }
    for (let id = 0; id < vertical.length; id++) {
      const x = (id % 2) * 512
      const row = Math.floor(id / 2)
      tile(x, row * 128, 512, 128, () => fixtures(c, id, rand))
      tile(x, 512 + row * 96, 512, 96, () => fascia(c, id))
      tile(id * 128, 896, 128, 128, () => office(c, id, rand))
    }
  })
}
