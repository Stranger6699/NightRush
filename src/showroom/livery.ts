import type { Texture } from 'three'
import { cars } from '../game/catalog'
import { canvasMap } from '../graphics/textures'

export const wheelColors = ['#56576b', '#c9d1db', '#bd8853', '#272737']

// Keep each graphic legible down to the size of a door in the chase camera.
// The SP carries an enamel oval with pinstripes running into a winged badge.
function roadsterPanel(c: CanvasRenderingContext2D, number: string) {
  const paper = '#fff0cf',
    wine = '#47162a'
  for (const [radius, color] of [
    [165, wine],
    [154, paper],
    [140, wine],
    [134, paper],
  ] as const) {
    c.fillStyle = color
    c.beginPath()
    c.ellipse(192, 158, radius * 1.07, radius * 0.91, -0.19, 0, Math.PI * 2)
    c.fill()
  }
  c.fillStyle = wine
  c.font = '900 italic 210px "Barlow Condensed", Impact'
  c.fillText(number, 183, 229, 230)
  c.translate(678, 158)
  for (const sign of [-1, 1]) {
    c.save()
    c.scale(sign, 1)
    for (let i = 0; i < 3; i++) {
      c.fillStyle = i === 1 ? paper : wine
      c.beginPath()
      c.moveTo(120, -44 + i * 34)
      c.lineTo(320 - i * 28, -71 + i * 44)
      c.lineTo(292 - i * 28, -39 + i * 40)
      c.lineTo(120, -21 + i * 34)
      c.fill()
    }
    c.restore()
  }
  c.fillStyle = paper
  c.strokeStyle = wine
  c.lineWidth = 10
  c.beginPath()
  c.ellipse(0, 0, 169, 86, 0, 0, Math.PI * 2)
  c.fill()
  c.stroke()
  c.fillStyle = wine
  c.font = '900 italic 86px "Exo 2", Arial'
  c.fillText('MIRA', -4, 30, 250)
}

function thrustPanel(c: CanvasRenderingContext2D, car: (typeof cars)[number]) {
  const bike = car.code === 'H1'
  const accent = bike ? '#a0ddff' : '#ff4a2a'
  c.transform(1, 0, -0.2, 1, 72, 0)
  c.fillStyle = '#111626'
  c.beginPath()
  c.moveTo(0, 24)
  c.lineTo(310, 24)
  c.lineTo(362, 64)
  c.lineTo(949, 64)
  c.lineTo(949, 190)
  c.lineTo(841, 255)
  c.lineTo(330, 255)
  c.lineTo(287, 294)
  c.lineTo(0, 294)
  c.fill()
  c.fillStyle = accent
  c.font = '900 275px "Barlow Condensed", Impact'
  c.fillText(car.number, 155, 252, 266)
  c.fillStyle = '#fff'
  c.font = '900 142px "Exo 2", Arial'
  c.fillText(car.make, 630, 192, 561)
  c.strokeStyle = accent
  c.lineWidth = 12
  c.beginPath()
  c.moveTo(346, 224)
  if (bike) {
    c.lineTo(508, 224)
    c.lineTo(545, 195)
    c.lineTo(589, 267)
    c.lineTo(631, 213)
    c.lineTo(663, 224)
  } else {
    c.lineTo(603, 224)
    c.lineTo(656, 272)
    c.lineTo(733, 224)
  }
  c.lineTo(847, 224)
  c.stroke()
}

// Lower 318 px of the same atlas as the plate and sidewall. Keep a clear
// border so the mip levels do not bleed onto the edges of the door.
function racePanel(c: CanvasRenderingContext2D, car: (typeof cars)[number]) {
  const ink = '#0d1120'
  const paper = '#f6f9ff'
  const rally = car.code === 'RS'
  const muscle = car.code === 'S9'
  const flash = rally ? '#d9ff19' : muscle ? '#ff5227' : '#ff3491'
  c.translate(0, 194)
  c.textAlign = 'center'
  if (car.code === 'SP') return roadsterPanel(c, car.number)
  if (car.code === 'XR' || car.code === 'H1') return thrustPanel(c, car)
  if (muscle) {
    // Concentric pinstripes around a vintage roundel.
    for (const [r, color] of [
      [154, ink],
      [145, paper],
      [135, ink],
      [129, paper],
    ] as const) {
      c.fillStyle = color
      c.beginPath()
      c.arc(169, 158, r, 0, Math.PI * 2)
      c.fill()
    }
    c.fillStyle = ink
    c.font = '900 italic 225px "Barlow Condensed",Impact'
    c.fillText(car.number, 162, 237, 202)
  } else {
    // Square rally card and a wider inverted endurance number board.
    c.fillStyle = ink
    c.fillRect(14, 7, 321, 299)
    c.fillStyle = rally ? paper : flash
    c.fillRect(24, 60, 301, rally ? 236 : 9)
    c.fillStyle = rally ? flash : paper
    c.font = '900 italic 40px "Exo 2",Arial'
    c.fillText('NIGHTRUSH', 174, 49, 281)
    c.fillStyle = rally ? ink : paper
    c.font = '900 285px "Barlow Condensed",Impact'
    c.fillText(car.number, 174, 277, 274)
  }
  c.transform(1, 0, -0.19, 1, 385, 0)
  c.textAlign = 'left'
  c.font = '900 150px "Exo 2",Arial'
  c.lineJoin = 'round'
  c.lineWidth = 14
  c.strokeStyle = ink
  c.strokeText(car.make, 0, 146, 612)
  c.fillStyle = paper
  c.fillText(car.make, 0, 146, 612)
  c.fillStyle = ink
  c.fillRect(4, 173, 626, 82)
  c.fillStyle = flash
  for (let j = 0; j < 3; j++) c.fillRect(17 + j * 34, 184, 22, 60)
  c.fillStyle = paper
  c.font = '900 74px "Barlow Condensed",Impact'
  c.fillText(rally ? 'RS  /  RALLY TEAM' : muscle ? 'S9  /  V8 SPORT' : 'LM  /  ENDURANCE', 141, 241, 468)
}

export function decalMap(model: number) {
  return canvasMap(1024, 512, c => {
    const car = cars[model]
    c.fillStyle = '#0e0e12'
    c.fillRect(0, 0, 512, 188)
    c.strokeStyle = '#e9e7dc'
    c.lineWidth = 4
    c.beginPath()
    c.roundRect(9, 9, 494, 170, 12)
    c.stroke()
    c.fillStyle = '#f8f7f4'
    c.textAlign = 'center'
    const team = model === 3 || model === 5 || model === 7
    if (team) {
      c.font = '900 italic 27px "Exo 2",Arial'
      c.fillText('N I G H T   R U S H', 256, 43)
    }
    c.font = team ? '900 134px "Barlow Condensed",Impact' : '900 162px "Barlow Condensed",Impact'
    c.fillText('NR-' + car.number, 256, team ? 153 : 150, 392)
    c.fillStyle = '#c7cdd6'
    c.font = '900 italic 73px "Exo 2",Arial'
    c.fillText(car.make.split('').join(' '), 766, 119, 464)
    if (model >= 3) return racePanel(c, car)
    c.save()
    c.translate(0, 194)
    c.transform(1, 0, -0.19, 1, 62, 0)
    c.fillStyle = '#fff'
    c.fillRect(15, 6, 312, 304)
    c.fillStyle = '#000'
    c.textAlign = 'center'
    c.font = '900 345px "Barlow Condensed",Impact'
    c.fillText(car.number, 171, 275, 278)
    c.fillStyle = '#fff'
    c.textAlign = 'left'
    c.font = '900 124px "Exo 2",Arial'
    c.fillText(car.make, 357, 132, 572)
    c.fillRect(357, 158, 551, 6)
    c.font = '900 69px "Barlow Condensed",Impact'
    c.fillText('S P E C   //  ' + car.code + '   RACING', 354, 242, 548)
    c.restore()
  })
}

const decals = new Map<number, Texture>()
export function carDecals(i: number) {
  if (!decals.has(i)) decals.set(i, decalMap(i))
  return decals.get(i)!
}

export function clearDecals() {
  for (const d of decals.values()) d.dispose()
  decals.clear()
}
