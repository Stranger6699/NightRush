// The bottom quarter of the pass atlas holds sixteen 2:1 light boxes.
// Distances are per lap, so they read the same on all three visits.
export function drawPassSigns(c: CanvasRenderingContext2D) {
  const mint = '#79ffdb'
  const amber = '#ffc370'
  const boards = [
    ['AURORA', '极 光 山 口'],
    ['RIDGE  01', '雪 岭 隧 道'],
    ['FROST  02', '霜 谷 隧 道'],
    ['CLIMB', '上 坡 路 段'],
    ['DESCENT', '连 续 下 坡'],
  ]
  for (let i = 0; i < 16; i++) {
    const km = i + 1
    const marker = km <= 11
    const accent = i === 15 || km === 8 ? amber : mint
    const [title, subtitle] = marker
      ? [String(km).padStart(2, '0') + ' KM', km === 4 ? 'SECTOR   02' : km === 8 ? 'SECTOR   03' : 'AURORA  PASS']
      : boards[i - 11]
    c.save()
    c.translate((i % 4) * 256, 1536 + Math.floor(i / 4) * 128)
    c.fillStyle = '#061321'
    c.fillRect(0, 0, 256, 128)
    c.fillStyle = '#124151'
    c.beginPath()
    c.moveTo(3, 90)
    for (const [x, y] of [
      [53, 23],
      [74, 54],
      [106, 11],
      [167, 84],
      [204, 26],
      [253, 90],
    ])
      c.lineTo(x, y)
    c.fill()
    c.fillStyle = accent
    c.fillRect(5, 7, 246, 4)
    c.fillRect(5, 89, 246, 33)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = 'italic 900 73px "Exo 2",sans-serif'
    c.fillText(title, 125, 48, 218)
    c.fillStyle = '#071523'
    c.font = '900 26px "Barlow Condensed", "Microsoft YaHei",sans-serif'
    c.fillText(subtitle, 128, 105, 202)
    c.restore()
  }
}
