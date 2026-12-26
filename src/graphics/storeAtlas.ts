import { randomSource } from '../game/math'
import { paintShopProps, storeHeight as height, storeWidth as width } from './shopProps'
import { vertical } from './signs'
import { canvasMap } from './textures'

// One atlas for all the blocks, generated once after the local fonts load.
// 8 back walls (512 x 128), 8 fascia signs (512 x 96), a cutout strip
// (1024 x 224) and 8 offices occupying the bottom eighth of the texture.
type Context = CanvasRenderingContext2D
type Random = () => number
type UV = [number, number, number, number]

export function shopUV(id: number, fascia = false): UV {
  const x = (id % 2) * 512
  const h = fascia ? 96 : 128
  const y = Math.floor(id / 2) * h + (fascia ? 512 : 0)
  return [(x + 3) / width, 1 - (y + h - 3) / height, (x + 509) / width, 1 - (y + 3) / height]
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
  const backlit = id === 4
  const ink = backlit ? dark : accent
  rect(c, backlit ? accent : id === 3 ? '#471223' : dark, 0, 0, 512, 96)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = ink
  if (id === 6 || id === 2) {
    const tone = id === 6 ? '#f7cb96' : '#ff87bc'
    c.fillStyle = tone
    c.font = 'bold 56px ' + zh
    for (let j = 0; j < 4; j++) c.fillText(title[j], 49 + j * 68, 49)
    c.font = 'bold 36px ' + sans
    c.fillText(name.split('').join(' '), 397, 49, 174)
    for (const y of [16, 78]) rect(c, tone, 311, y, 174, 1)
    rect(c, tone, 291, 17, 2, 62)
  } else if (id === 3 || id === 7) {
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
    if (i === 2) {
      oval(c, '#593842', x + 42, 59, 11, 12)
      oval(c, '#fbd8a6', x + 42, 59, 9, 10)
      rect(c, dark, x + 41, 49, 2, 11)
      rect(c, dark, x + 41, 58, 7, 2)
    } else if (i === 3) {
      rect(c, dark, x + 13, 44, 55, 34)
      rect(c, '#7a5744', x + 15, 46, 51, 30)
      c.fillStyle = '#f6ca96'
      c.font = 'bold 12px ' + sans
      c.fillText('FOG PORT', x + 20, 65, 42)
      plant(c, x + 63, 92, '#283628')
    } else {
      rect(c, '#462b36', x + 11, 30, 66, 66)
      for (const dx of [14, 44]) rect(c, '#8f665e', x + dx, 33, 29, 62)
      rect(c, '#ffd687', x + 37, 22, 12, 5)
      for (const dx of [35, 52]) rect(c, '#c7a88a', x + dx, 48, 2, 44)
      if (i % 2 === 0) plant(c, x + 14, 96, '#2e4529')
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
    const color = [tint, white, '#344367', '#8a4b59'][(i + k) % 4]
    rect(c, dark, xx + 9, 29, 2, 7)
    const h = 59 + 20 * rand()
    c.fillStyle = color
    c.beginPath()
    c.moveTo(xx + 9, 34)
    c.lineTo(xx + 19, 38)
    c.lineTo(xx + 23, h - 9)
    c.lineTo(xx + 19, h - 7)
    c.lineTo(xx + 16, 46)
    c.lineTo(xx + 18, h)
    c.lineTo(xx + 2, h)
    c.lineTo(xx + 5, 45)
    c.lineTo(xx, h - 9)
    c.lineTo(xx - 3, h - 11)
    c.lineTo(xx, 38)
    c.closePath()
    c.fill()
    rect(c, '#160d374e', xx + 4, 39, 3, 33)
    rect(c, '#ffffff63', xx + 10, 38, 1, h - 41)
  }
}

function bookshop(c: Context, rand: Random) {
  const jackets = ['#e9c28e', '#b73725', '#aed4ce', '#865145', '#f1d8b5', white, '#ec9663', '#d7733c', '#554a46']
  rect(c, '#462b20', 0, 0, 512, 128)
  for (let bookcase = 0; bookcase < 10; bookcase++) {
    const x = 6 + bookcase * 50
    rect(c, '#8a573b', x, 14, 50, 114)
    rect(c, '#3c1d14', x + 3, 19, 45, 97)
    for (let row = 0; row < 7; row++) {
      const y = 32 + row * 14
      for (let spine = x + 4; spine < x + 44; ) {
        const width = 1 + rand() ** 2 * 3
        const h = 6 + rand() * 6
        rect(c, jackets[Math.floor(rand() * jackets.length)], spine, y - h, width, h)
        rect(c, '#f8ebc4a8', spine, y - h + 2, width, 1)
        if (width > 2) rect(c, '#43212c94', spine, y - 4, width, 1)
        spine += width + 0.4
      }
      rect(c, '#ecb77e', x + 1, y, 47, 1.6)
      rect(c, '#391709c5', x + 2, y + 1.6, 46, 2.1)
    }
    glow(c, '#ffd183', x + 25, 17, 38)
    rect(c, '#fff2c4', x + 10, 16, 30, 1.7)
    rect(c, '#180a0a4f', x + 1, 17, 1.6, 109)
    if (bookcase === 3 || bookcase === 8) {
      for (let j = 0; j < 3; j++) plant(c, x + 13 + j * 12, 119 + j * 4, j % 2 ? '#526133' : '#243620')
    }
  }
  const shade = c.createLinearGradient(0, 0, 0, 128)
  shade.addColorStop(0, '#3b2113')
  shade.addColorStop(0.24, '#fbb46917')
  shade.addColorStop(0.68, '#fc9a5a1a')
  shade.addColorStop(1, '#36170eb9')
  c.fillStyle = shade
  c.fillRect(0, 0, 512, 128)
}

function fixtures(c: Context, id: number, rand: Random) {
  if (id === 6) return bookshop(c, rand)
  const [, , tint] = vertical[id]
  const warm = id === 1 || id === 2 || id === 3 || id === 7
  const lamp = warm ? '#ffbf7c' : '#b6eaff'
  rect(c, warm ? '#734743' : '#364071', 0, 0, 512, 128)
  for (let i = 0; i < 6; i++) {
    const x = 6 + 84 * i
    glow(c, lamp, x + 42, 16, 84)
    rect(c, warm ? '#4c2934' : '#16203a', x, 8, 3, 100)
    if (id === 2) clothing(c, x, i, '#db926e', rand)
    else if (warm) lounge(c, id, x, i, rand)
    else if (id === 4) wheelRack(c, x)
    else display(c, id, x, i, tint, rand)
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
  rect(c, '#626262', 0, 0, 128, 128)
  glow(c, '#ffffff', 25 + rand() * 77, 21, 113)
  rect(c, '#3a3a3a', 0, 0, 128, 7)
  for (const x of [7, 74]) {
    rect(c, '#616161', x, 11, 47, 9)
    rect(c, '#ffffff', x + 1, 12, 45, 6)
    rect(c, '#e4e4e4', x + 5, 22, 37, 2)
  }
  rect(c, '#656565', 0, 26, 128, 2)
  if (id % 3 === 0) {
    for (let j = 0; j < 8; j++) rect(c, '#00000036', j * 17, 28, 3, 100)
  } else if (id % 3 === 1) {
    rect(c, '#444444', 15, 32, 44, 37)
    rect(c, '#9f9f9f', 18, 35, 38, 31)
  } else {
    rect(c, '#737373', 78, 29, 34, 98)
    rect(c, '#a8a8a8', 83, 32, 24, 46)
  }
  const x = 6 + rand() * 61
  if (id < 3) {
    rect(c, '#1c1c1c', x, 68, 42, 26)
    rect(c, '#3a3a3a', x + 17, 92, 8, 8)
    rect(c, '#575757', x + 2, 69, 38, 1)
    if (id !== 1) {
      const person = x < 43 ? x + 47 : x - 12
      oval(c, '#353535', person, 65, 7, 9)
      oval(c, '#272727', person, 91, 14, 19)
      rect(c, '#282828', person - 9, 95, 34, 4)
    }
  } else if (id < 6) {
    plant(c, x + 17, 99, '#393939')
  } else {
    rect(c, '#464646', x + 7, 52, 6, 47)
    oval(c, '#474747', x + 10, 49, 24, 9)
    glow(c, '#ffffff', x + 10, 63, 35)
  }
  if (id === 3 || id === 6) {
    rect(c, '#8a8a8a', 96, 66, 24, 30)
    for (let i = 0; i < 6; i++) rect(c, '#424242', 98 + i * 4, 68, 2, 26)
  }
  rect(c, '#272727', 0, 99, 128, 6)
  rect(c, '#393939', 0, 105, 128, 23)
  for (const x of [14, 95]) rect(c, '#151515', x, 104, 4, 24)
}

export function storeAtlas(rooms?: CanvasImageSource, shops?: CanvasImageSource) {
  return canvasMap(width, height, c => {
    const rand = randomSource(7836)
    const officeRand = randomSource(5986)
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
      tile(x, row * 128, 512, 128, () => {
        if (!shops) return fixtures(c, id, rand)
        // The 2:1 source sheet has a fractional row height. Skip three
        // source texels at the four edges to exclude adjacent interiors.
        const column = 1774 / 2
        const band = 887 / 4
        c.imageSmoothingQuality = 'high'
        c.drawImage(shops, (id % 2) * column + 3, row * band + 3, column - 6, band - 6, 0, 0, 512, 128)
      })
      tile(x, 512 + row * 96, 512, 96, () => fascia(c, id))
      tile(id * 128, 1120, 128, 160, () => {
        c.scale(1, 1.25)
        if (rooms) c.drawImage(rooms, id * 128, 0, 128, 128, 0, 0, 128, 128)
        else office(c, id, officeRand)
      })
    }
    paintShopProps(c)
  })
}
