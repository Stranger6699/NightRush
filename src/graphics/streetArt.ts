import { randomSource, TAU } from '../game/math'
import { paintPerson } from './shopProps'

// The top row is shared by the original tree crowns and the N07 timetable.
// Keep two texels around the imagery so its first mip can't sample a neighbour.
export const streetWidth = 1024
export const streetHeight = 512
type Context = CanvasRenderingContext2D
type UV = [number, number, number, number]

function tile(x: number, y: number, w: number, h: number): UV {
  return [
    (x + 2) / streetWidth,
    1 - (y + h - 2) / streetHeight,
    (x + w - 2) / streetWidth,
    1 - (y + 2) / streetHeight,
  ]
}

export const streetArt = {
  leaves: [0, 256, 512].map(x => tile(x, 0, 256, 256)),
  timetable: tile(768, 0, 256, 256),
  girder: tile(0, 256, 512, 256),
  carriage: [256, 384].map(y => tile(512, y, 256, 128)),
  flash: tile(768, 256, 128, 256),
  books: tile(896, 256, 128, 256),
}

// Old blue-grey paint, the drips from the catwalk and two rows of rivets.
// These are repeated on the webs only. Flanges and uprights are modelled.
function girder(c: Context, rand: () => number) {
  const base = c.createLinearGradient(0, 0, 0, 256)
  for (const [v, color] of [
    [0, '#174452'],
    [0.08, '#37626c'],
    [0.49, '#3d4f5d'],
    [0.9, '#21303a'],
    [1, '#0a131a'],
  ] as const)
    base.addColorStop(v, color)
  c.fillStyle = base
  c.fillRect(0, 0, 512, 256)
  for (let i = 0; i < 610; i++) {
    const x = rand() * 512
    const w = 1 + rand() ** 3 * 16
    c.fillStyle = rand() < 0.78 ? '#01050914' : '#bbded40c'
    c.fillRect(x, 0, w, 9 + rand() ** 2 * 243)
  }
  for (let i = 0; i < 2500; i++) {
    c.fillStyle = i % 3 ? '#080a0d38' : '#a0cde438'
    c.fillRect(rand() * 512, rand() * 256, rand() * 2.2, rand() * 2.2)
  }
  c.fillStyle = '#161e24'
  c.fillRect(0, 12, 512, 5)
  c.fillRect(0, 239, 512, 5)
  const rivet = (x: number, y: number) => {
    c.fillStyle = '#5b241785'
    c.fillRect(x - 2, y, 5, 3 + 96 * rand() ** 3)
    c.fillStyle = '#12171c'
    c.beginPath()
    c.arc(x, y, 3, 0, TAU)
    c.fill()
    c.fillStyle = '#91aab5'
    c.fillRect(x - 1.5, y - 2.4, 3, 1.5)
  }
  for (let i = 0; i < 21; i++) for (const y of [24, 231]) rivet(16 + i * 24, y)
  for (const x of [15, 497]) for (let y = 47; y < 230; y += 23) rivet(x, y)
}

// Opposite windows, hand straps, seated and standing passengers. Each bay
// can use either of two different interiors on each side of the moving car.
function carriage(c: Context, rand: () => number) {
  const ceiling = c.createLinearGradient(0, 0, 0, 128)
  ceiling.addColorStop(0, '#6a4832')
  ceiling.addColorStop(0.32, '#ffdc9b')
  ceiling.addColorStop(1, '#98614a')
  c.fillStyle = ceiling
  c.fillRect(0, 0, 256, 128)
  c.fillStyle = '#fff9dc'
  c.fillRect(0, 13, 256, 8)
  c.fillRect(0, 31, 256, 3)
  for (const x of [0, 132]) {
    c.fillStyle = '#312c2b'
    c.fillRect(x, 52, 112, 69)
    const street = c.createLinearGradient(0, 56, 0, 117)
    street.addColorStop(0, '#73615c')
    street.addColorStop(0.53, '#344051')
    street.addColorStop(1, '#63554d')
    c.fillStyle = street
    c.fillRect(x + 4, 56, 104, 61)
    c.fillStyle = x ? '#d4788e' : '#52b4ba'
    c.fillRect(x + 4, 83, 104, 1.7)
    for (let i = 0; i < 7; i++) {
      c.fillStyle = i % 3 ? '#ffdb90' : '#bfc4dc'
      c.fillRect(x + 4 + ((i * 67 + x) % 88), 71 + ((i * 41 + x) % 30), 6.2, 2.5)
    }
  }
  const coats = ['#563336', '#302b34', '#945940', '#604839', '#343d48']
  let previousStanding = false
  for (let j = 0; j < 6; j++) {
    if (j > 0 && rand() < 0.25) continue
    const standing: boolean = rand() < 0.63 && !previousStanding
    previousStanding = standing
    const size = 0.72 + rand() * 0.16
    c.save()
    c.translate(13 + j * 44 + 12 * rand(), (standing ? 34 : 69) + rand() * 14)
    c.scale(rand() < 0.54 ? -size : size, size)
    c.rotate((rand() - 0.5) * 0.33)
    c.translate(-53, 0)
    paintPerson(c, Math.floor(rand() * 3), coats[Math.floor(rand() * coats.length)])
    c.restore()
  }
  c.strokeStyle = '#493836'
  c.lineWidth = 1.8
  for (let x = 14; x < 252; x += 27) {
    c.beginPath()
    c.moveTo(x, 25)
    c.lineTo(x, 44)
    c.arc(x, 49, 5, -Math.PI / 2, 1.5 * Math.PI)
    c.stroke()
  }
  c.fillStyle = '#3e3535'
  c.fillRect(0, 23, 256, 3)
  c.fillRect(131, 0, 3, 128)
  c.fillStyle = '#fff8d2a0'
  c.fillRect(134, 0, 1.6, 128)
  const glass = c.createLinearGradient(0, 0, 256, 63)
  for (const [at, color] of [
    [0, '#13283989'],
    [0.17, '#90423412'],
    [0.58, '#ffd39539'],
    [0.76, '#86c3ff24'],
    [1, '#0e172f6b'],
  ] as const)
    glass.addColorStop(at, color)
  c.fillStyle = glass
  c.fillRect(0, 0, 256, 128)
  for (let i = 0; i < 103; i++) {
    c.fillStyle = i % 3 ? '#fffce513' : '#1612161f'
    c.fillRect(rand() * 256, rand() * 51, 1 + rand(), 3 + 101 * rand() ** 3)
  }
}

function flash(c: Context, rand: () => number) {
  const back = c.createRadialGradient(62, 120, 5, 68, 128, 140)
  back.addColorStop(0, '#007890')
  back.addColorStop(1, '#021119')
  c.fillStyle = back
  c.fillRect(0, 0, 128, 256)
  for (let i = 0; i < 880; i++) {
    const y = 256 * rand()
    const x = 41 + (i % 2 ? 1 : -1) * (42 + rand() * 29) + (256 - y) * 0.18 + 7 * Math.sin(y / 21)
    c.fillStyle = i % 3 ? '#00b4d3ae' : '#a2fbffbe'
    c.beginPath()
    c.ellipse(x, y, 0.3 + rand(), 0.5 + rand() ** 3 * 5, 0.18, 0, TAU)
    c.fill()
  }
  c.fillStyle = '#28f7ff'
  c.beginPath()
  c.moveTo(94, 15)
  c.lineTo(20, 146)
  c.lineTo(64, 127)
  c.lineTo(35, 242)
  c.lineTo(111, 89)
  c.lineTo(68, 107)
  c.closePath()
  c.shadowColor = '#19c6ff'
  c.shadowBlur = 12
  c.fill()
}

export function paintStreetArt(c: Context) {
  const rand = randomSource(923)
  const tile = (x: number, y: number, w: number, h: number, draw: typeof flash) => {
    c.save()
    c.translate(x, y)
    c.beginPath()
    c.rect(0, 0, w, h)
    c.clip()
    draw(c, rand)
    c.restore()
  }
  tile(0, 256, 512, 256, girder)
  tile(512, 256, 256, 128, carriage)
  tile(512, 384, 256, 128, carriage)
  tile(768, 256, 128, 256, flash)
  tile(896, 256, 128, 256, c => {
    c.fillStyle = '#c61763'
    c.fillRect(0, 0, 128, 256)
    c.strokeStyle = '#ff719d'
    c.lineWidth = 3
    c.strokeRect(9, 9, 110, 238)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = 'bold 84px "Noto Sans SC","Microsoft YaHei",sans-serif'
    c.fillStyle = '#fff3ed'
    c.fillText('书', 64, 77)
    c.fillText('店', 64, 180)
  })
}
