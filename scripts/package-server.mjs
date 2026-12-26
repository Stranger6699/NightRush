import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, mkdtemp, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { build } from 'esbuild'
import { base, ensureRelease, listFiles, release, removeStaging, version } from './distribution.mjs'
import { collectLicenses } from './licenses.mjs'
import { fileHash, isReleaseZip, verifyZip, writeZip } from './zip.mjs'

if (process.platform !== 'win32' || process.arch !== 'x64')
  throw new Error('请在 Windows x64 上使用 x64 Node.js 打包')
await ensureRelease()
const stage = await mkdtemp(join(release, '.nightrush-server-'))
const name = 'NightRush-Server-win32-x64'
const dir = join(stage, name)
const archive = name + '.zip'
const zip = join(stage, archive)
try {
  await mkdir(dir)
  const exe = join(dir, 'NightRush-Server.exe')
  const compiler = join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe')
  execFileSync(
    compiler,
    [
      '/nologo',
      '/target:winexe',
      '/platform:x64',
      '/optimize+',
      '/codepage:65001',
      '/reference:System.Windows.Forms.dll',
      '/reference:System.Drawing.dll',
      '/win32icon:' + join('src-tauri', 'icons', 'icon.ico'),
      '/out:' + exe,
      join('server', 'Launcher.cs'),
    ],
    { stdio: 'inherit', windowsHide: true }
  )
  await build({
    entryPoints: ['scripts/server.ts'],
    outfile: join(dir, 'server.cjs'),
    platform: 'node',
    format: 'cjs',
    target: 'node22',
    bundle: true,
    define: { 'process.env.WS_NO_BUFFER_UTIL': '"1"', 'process.env.WS_NO_UTF_8_VALIDATE': '"1"' },
  })
  await copyFile(process.execPath, join(dir, 'node.exe'))
  // Keep the language switch local and link back to the matching release's game guide.
  for (const suffix of ['.md', '.en.md']) {
    const guide = await readFile(join(base, 'docs', 'MULTIPLAYER' + suffix), 'utf8')
    const content = guide
      .replace('](MULTIPLAYER.', '](README.')
      .replace('](../README.', `](https://github.com/Stranger6699/NightRush/blob/v${version}/README.`)
    await writeFile(join(dir, 'README' + suffix), content)
  }
  await collectLicenses(dir, { server: true })
  execFileSync(join(dir, 'node.exe'), ['server.cjs', '--help'], { cwd: dir, windowsHide: true, stdio: 'inherit' })
  const files = new Map()
  for (const file of await listFiles(dir)) files.set(name + '/' + file, join(dir, file))
  for (const file of await listFiles(join(base, 'dist'))) {
    if (
      !/^(?:icon\.svg|index\.html|(?:assets|covers|art)\/[\w-]+\.(?:svg|webp|png|jpg|js|css|ogg|woff2?))$/.test(
        file
      )
    )
      throw new Error('请核对网页资源 ' + file)
    files.set(name + '/dist/' + file, join(base, 'dist', file))
  }
  await writeZip(zip, files)
  await verifyZip(zip, files)
  const target = join(release, archive)
  if (existsSync(target) && !(await isReleaseZip(target))) throw new Error('已有同名未知文件 ' + target)
  const hash = await fileHash(zip)
  await rename(zip, target)
  await writeFile(target + '.sha256', hash + '  ' + archive + '\n')
  console.log(target, hash)
} finally {
  await removeStaging(stage)
}
