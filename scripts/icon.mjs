import { readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import { Data } from 'resedit'

const svg = await readFile(new URL('../public/icon.svg', import.meta.url))
const ico = new Data.IconFile()
for (const size of [16, 20, 24, 32, 40, 48, 64, 96, 128, 256]) {
  const png = await sharp(svg, { density: 288 }).resize(size, size).ensureAlpha().png().toBuffer()
  if (size === 256) await writeFile(new URL('../src-tauri/icons/icon.png', import.meta.url), png)
  ico.icons.push({ data: new Data.RawIconItem(png, size, size, 32) })
}
await writeFile(new URL('../src-tauri/icons/icon.ico', import.meta.url), Buffer.from(ico.generate()))
