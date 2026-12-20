import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { lstat, mkdir, readdir, readFile, realpath, rm } from 'node:fs/promises'
import { basename, dirname, join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export const base = await realpath(fileURLToPath(new URL('../', import.meta.url)))
export const { version } = JSON.parse(await readFile(join(base, 'package.json'), 'utf8'))
const root = join(base, 'release')

// Never let an invalid version silently fall back to the stable package.
export function releaseFor(value) {
  const parts = /^\d+\.\d+\.\d+(-[0-9a-z-]+(?:\.[0-9a-z-]+)*)?(?:\+[0-9a-z-]+(?:\.[0-9a-z-]+)*)?$/i.exec(value)
  if (!parts || typeof value !== 'string') throw new Error('无效的发行版本号 ' + value)
  return parts[1] ? join(root, 'v' + value) : root
}

// Keep local multiplayer builds separate from the existing published 1.2.2 files.
export const release = process.env.NIGHTRUSH_EDITION === 'online' ? join(root, 'online') : releaseFor(version)
export const gameDirectory = 'NightRush-win32-x64'
export const destination = join(release, gameDirectory)
export const stamp = 'build.sha256'

export async function ensureRelease() {
  // Check the parent before creating a candidate directory beneath it.
  for (const dir of new Set([root, release])) {
    await mkdir(dir, { recursive: true })
    if ((await lstat(dir)).isSymbolicLink() || (await realpath(dir)) !== dir) {
      throw new Error('发行目录不能是重定向路径。')
    }
  }
}

// Never follow links when inventorying a distribution or its sources.
export async function listFiles(dir, exclude = () => false, includeDirectories = false) {
  const result = []
  async function visit(prefix) {
    const full = join(dir, prefix)
    const info = await lstat(full)
    if (info.isSymbolicLink()) throw new Error('目录中包含链接 ' + full)
    if (info.isFile() && prefix) return result.push(prefix)
    if (!info.isDirectory()) throw new Error('无效路径 ' + full)
    if (prefix && includeDirectories) result.push(prefix)
    for (const name of await readdir(full)) {
      if (!exclude(name)) await visit(prefix ? prefix + '/' + name : name)
    }
  }
  await visit('')
  return result.sort()
}

// Only a byte-for-byte match may supersede an earlier generated package.
export async function fingerprint(dir, marker = stamp) {
  const digest = createHash('sha256')
  const files = await listFiles(dir, undefined, true)
  for (const path of files.map(file => file.replaceAll('/', sep)).sort()) {
    const file = path.replaceAll(sep, '/')
    if (file === marker) continue
    const src = join(dir, file)
    const info = await lstat(src)
    digest.update(file + '\0' + info.size + '\0')
    if (info.isFile()) for await (const block of createReadStream(src)) digest.update(block)
  }
  return digest.digest('hex')
}

export async function removeStaging(dir) {
  if (dirname(dir) !== release || (await realpath(dir)) !== dir || !/^[.]nightrush-[\w-]+$/.test(basename(dir))) {
    throw new Error('拒绝清理未识别的路径。')
  }
  await rm(dir, { recursive: true, maxRetries: 3 })
}
