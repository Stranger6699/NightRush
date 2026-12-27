import { constants } from 'node:fs'
import { copyFile, lstat, mkdtemp, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  base,
  destination,
  ensureRelease,
  fingerprint,
  gameDirectory,
  listFiles,
  release,
  removeStaging,
  stamp,
} from './distribution.mjs'
import { fileHash, isReleaseZip, verifyZip, writeZip } from './zip.mjs'

const desktopZip = 'NightRush-Windows-x64.zip'
const sourceZip = 'NightRush-Source.zip'
const checksums = 'SHA256SUMS.txt'
const outputs = [desktopZip, sourceZip, checksums]
const requiredGame = [
  'NightRush.exe',
  'LICENSE',
  stamp,
  '游玩说明.txt',
  'How to Play.txt',
  'licenses/INDEX.txt',
  'licenses/Rust.txt',
  'licenses/WebView2-LICENSE.txt',
  'licenses/WebView2-NOTICE.txt',
  'licenses/vue.txt',
  'licenses/three.txt',
  'licenses/@lucide-vue.txt',
  'licenses/@tauri-apps-api-LICENSE-MIT.txt',
  'licenses/@tauri-apps-api-LICENSE-APACHE-2.0.txt',
  'licenses/@fontsource-barlow-condensed.txt',
  'licenses/@fontsource-exo-2.txt',
  'licenses/@fontsource-jetbrains-mono.txt',
]
// Keep local SDK settings, signing material and build output out of the source ZIP.
const sourceFolders = ['android/src', 'docs', 'public', 'scripts', 'server', 'src', 'src-tauri', 'tests']
const requiredSource = [
  'AGENTS.md',
  'README.md',
  'README.en.md',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'vite.config.ts',
  'LICENSE',
  'android/build.gradle',
  'android/settings.gradle',
  'android/gradle.properties',
  'android/gradlew',
  'android/gradlew.bat',
  'android/gradle/wrapper/gradle-wrapper.jar',
  'android/gradle/wrapper/gradle-wrapper.properties',
  ...[0, 1, 2, 3, 4].map(i => `website/art/track-${i}.webp`),
]
const requiredNative = [
  '.cargo/config.toml',
  'Cargo.toml',
  'Cargo.lock',
  'tauri.conf.json',
  'build.rs',
  'src/main.rs',
  'icons/icon.ico',
  'icons/icon.png',
]
const optionalSource = ['.gitattributes', '.gitignore', 'LICENSE.md', 'CHANGELOG.md', 'NOTICE']
const exclude = name =>
  name.startsWith('.') ||
  /^(?:node_modules|dist|release|target|gen|__pycache__|coverage|thumbs.db|desktop.ini|backup(?:s|[-_].*)?)$/i.test(
    name
  ) ||
  /(?:~|\.(?:pem|key|p12|jks|crt|cer|env|keystore|pyc|log|tmp|tsbuildinfo|bak|old|orig|pdb|zip))$/i.test(name)

async function regularFile(path) {
  try {
    if (!(await lstat(path)).isFile()) throw new Error('请检查路径，要求为普通文件 ' + path)
    return true
  } catch (error) {
    if (error.code === 'ENOENT') return false
    throw error
  }
}

async function inventory() {
  const desktop = new Map(),
    source = new Map()
  const gameFiles = await listFiles(destination)
  for (const file of requiredGame) {
    if (!gameFiles.includes(file)) throw new Error('发行目录缺少文件，请重新打包 ' + file)
  }
  const actual = await fingerprint(destination)
  if (actual !== (await readFile(join(destination, stamp), 'utf8'))) {
    throw new Error('发行目录已改动，请先重新打包。')
  }
  for (const file of gameFiles) {
    const src = join(destination, file)
    desktop.set(gameDirectory + '/' + file, src)
    if (file.startsWith('licenses/')) {
      source.set('NightRush/third-party/' + file, src)
    }
  }
  for (const file of [...requiredSource, ...optionalSource]) {
    const src = join(base, file)
    if (await regularFile(src)) source.set('NightRush/' + file, src)
    else if (requiredSource.includes(file)) throw new Error('源码缺少文件 ' + file)
  }
  for (const folder of sourceFolders) {
    const dir = join(base, folder)
    for (const file of await listFiles(dir, exclude)) {
      if (folder === 'server' && !/^(?:[\w-]+\.ts|Launcher\.cs)$/.test(file)) continue
      source.set('NightRush/' + folder + '/' + file, join(dir, file))
    }
  }
  // Include the CRT settings, never a local Cargo cache or credentials.
  const cargoConfig = join(base, 'src-tauri/.cargo')
  for (const file of await listFiles(cargoConfig, name => name !== 'config.toml')) {
    source.set('NightRush/src-tauri/.cargo/' + file, join(cargoConfig, file))
  }
  for (const file of requiredNative) {
    if (!source.has('NightRush/src-tauri/' + file)) throw new Error('缺少桌面端源码或资源 ' + file)
  }
  return new Map([
    [desktopZip, desktop],
    [sourceZip, source],
  ])
}

async function sums(dir) {
  let text = ''
  for (const file of [desktopZip, sourceZip]) text += (await fileHash(join(dir, file))) + '  ' + file + '\n'
  return text
}

// Replace only an intact trio from a previous build. An unknown file,
// directory, link, incomplete set or mismatched checksum aborts publication.
async function previousSet() {
  const present = await Promise.all(outputs.map(name => regularFile(join(release, name))))
  if (!present.some(Boolean)) return null
  if (
    present.every(Boolean) &&
    (await lstat(join(release, checksums))).size < 512 &&
    (await isReleaseZip(join(release, desktopZip))) &&
    (await isReleaseZip(join(release, sourceZip)))
  ) {
    const existing = await readFile(join(release, checksums), 'utf8')
    if (existing === (await sums(release))) return existing
  }
  throw new Error('已有同名文件缺失或校验未通过，已原样保留。请检查 release 中的两个 ZIP 和 SHA256SUMS.txt。')
}

async function create(archives, previous) {
  const stage = await mkdtemp(join(release, '.nightrush-zips-'))
  const backup = name => join(stage, 'previous-' + name)
  let cleanup = true
  try {
    for (const [name, files] of archives) {
      const path = join(stage, name)
      console.log('正在压缩和核对', name, files.size, '个文件')
      await writeZip(path, files)
      await verifyZip(path, files)
    }
    const next = await sums(stage)
    await writeFile(join(stage, checksums), next, { flag: 'wx' })
    if ((await previousSet()) !== previous) throw new Error('生成期间发行文件已变动，已停止写入。')
    if (next === previous) return next

    const moved = [],
      installed = []
    try {
      if (previous) {
        for (const name of outputs) {
          await rename(join(release, name), backup(name))
          moved.push(name)
        }
      }
      for (const name of outputs) {
        await copyFile(join(stage, name), join(release, name), constants.COPYFILE_EXCL)
        installed.push(name)
      }
      if ((await previousSet()) !== next) throw new Error('写入后校验未通过。')
    } catch (error) {
      try {
        for (const name of installed) {
          const path = join(release, name)
          if ((await fileHash(path)) !== (await fileHash(join(stage, name)))) throw error
          await rename(path, join(stage, 'incomplete-' + name))
        }
        for (const name of moved) {
          await copyFile(backup(name), join(release, name), constants.COPYFILE_EXCL)
        }
      } catch {
        cleanup = false
        throw new Error('发行文件未能完整还原，已保留备份 ' + stage, { cause: error })
      }
      throw error
    }
    return next
  } finally {
    if (cleanup) await removeStaging(stage)
  }
}

if (process.argv.slice(2).some(arg => arg !== '--verify'))
  throw new Error('用法：node scripts/archive.mjs [--verify]')
await lstat(release)
await ensureRelease()
const previous = await previousSet()
const archives = await inventory()
if (process.argv.includes('--verify')) {
  if (!previous) throw new Error('还没有可校验的发行归档。')
  for (const [name, files] of archives) await verifyZip(join(release, name), files)
  console.log('归档与当前发行包及源码一致。\n' + previous)
} else {
  console.log('发行文件已就绪。\n' + (await create(archives, previous)))
}
