import { existsSync } from 'node:fs'
import { lstat, mkdir, mkdtemp, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { NtExecutable, NtExecutableResource, Resource } from 'resedit'
import {
  base,
  destination,
  ensureRelease,
  fingerprint,
  release,
  removeStaging,
  stamp,
  version,
} from './distribution.mjs'
import { collectLicenses } from './licenses.mjs'

const binary = join(base, 'src-tauri/target/release/nightrush.exe')

// Tauri embeds the Vite build and the application icon in the release binary.
async function bundle(output) {
  if (!(await lstat(binary)).isFile()) throw new Error('需要构建好的 Windows x64 可执行文件。')
  const exe = await readFile(binary)
  const image = NtExecutable.from(exe)
  if (image.newHeader.fileHeader.machine !== 0x8664) throw new Error('请使用 Windows x64 目标编译 NightRush。')
  // Windows' numeric VERSIONINFO omits the prerelease label. Check its text
  // fields so a stale release build cannot be shipped as a candidate.
  const { entries } = NtExecutableResource.from(image)
  const [info] = Resource.VersionInfo.fromEntries(entries)
  const matches = info?.getAllLanguagesForStringValues().some(language => {
    const fields = info.getStringValues(language)
    return fields.FileVersion === version && fields.ProductVersion === version
  })
  if (!matches) {
    throw new Error('桌面程序版本与 package.json 不一致，请重新编译 ' + version)
  }
  await mkdir(output)
  const game = join(output, 'NightRush.exe')
  await writeFile(game, exe, { flag: 'wx' })
  if (!exe.equals(await readFile(game))) throw new Error('复制程序后校验未通过。')
  await collectLicenses(output)
  await writeFile(join(output, stamp), await fingerprint(output), { flag: 'wx' })
}

async function publish(stage) {
  const next = join(stage, 'next')
  await bundle(next)

  if (!existsSync(destination)) return rename(next, destination)
  const status = await lstat(destination)
  if (status.isSymbolicLink() || !status.isDirectory()) throw new Error('输出路径必须是实际文件夹。')
  const previous = join(release, '.nightrush-old-' + stage.slice(-6))
  // Older releases kept the stamp under resources/. Never discard a modified copy.
  const marker = existsSync(join(destination, stamp)) ? stamp : 'resources/build.sha256'
  const digest = await fingerprint(destination, marker)
  const saved = await readFile(join(destination, marker), 'utf8').catch(() => '')
  await rename(destination, previous)
  try {
    await rename(next, destination)
  } catch (error) {
    await rename(previous, destination)
    throw error
  }
  if (saved === digest) await removeStaging(previous)
  else console.warn('旧版本目录有额外文件或变动，已保留在 ' + previous)
}

if (process.platform !== 'win32') throw new Error('请在 Windows x64 中执行打包。')
if (!existsSync(binary)) throw new Error('没有找到 Tauri 发行程序，请运行 npm run package。')
await ensureRelease()
const stage = await mkdtemp(join(release, '.nightrush-'))
try {
  await publish(stage)
  console.log('已生成 ' + join(destination, 'NightRush.exe'))
} finally {
  await removeStaging(stage)
}
