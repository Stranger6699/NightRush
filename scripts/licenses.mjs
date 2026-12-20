import { spawnSync } from 'node:child_process'
import { constants, existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, readdir, realpath, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cargo } from './cargo.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const require = createRequire(import.meta.url)
const readJson = async file => JSON.parse(await readFile(file, 'utf8'))
const textFile = text => '\ufeff' + text.replace(/^\ufeff/, '').replace(/\r?\n/g, '\r\n')
const notice = /^(?:(?:un)?licen[cs]e|notice|copying|copyright|thirdpartynoticetext|ofl)(?:$|[-. _])/i

// These crates omit their repository's root license from the registry tarball.
// The pinned versions use the Dropbox rust-alloc-no-stdlib and wravery/webview2-rs
// LICENSE files at their .cargo_vcs_info.json revisions. selectors references
// the standard MPL 2.0 text, also shipped by the pinned cssparser crate.
const extraLicenses = new Map([
  ['alloc-stdlib@0.3.0', 'alloc-stdlib.txt'],
  ['selectors@0.41.0', 'MPL-2.0.txt'],
  ['webview2-com@0.39.1', 'webview2-rs.txt'],
  ['webview2-com-macros@0.8.1', 'webview2-rs.txt'],
  ['webview2-com-sys@0.39.1', 'webview2-rs.txt'],
])

async function notices(dir, { declared, recursive = false } = {}) {
  const files = (await readdir(dir, { withFileTypes: true, recursive }))
    .filter(entry => entry.isFile() && notice.test(entry.name))
    .map(entry => relative(dir, join(entry.parentPath, entry.name)))
  if (declared) {
    const file = relative(dir, await realpath(resolve(dir, declared)))
    if (isAbsolute(file) || file === '..' || file.startsWith('..' + sep)) {
      throw new Error('授权文件位于依赖目录外 ' + declared)
    }
    if (!files.includes(file)) files.push(file)
  }
  return files.sort()
}

async function collectStdlib(licenses, lines) {
  const local = join(root, '.cache/rust/bin/rustc.exe')
  const rustc = process.env.RUSTC || (existsSync(local) ? local : 'rustc')
  const result = spawnSync(rustc, ['--print', 'sysroot'], { cwd: join(root, 'src-tauri'), encoding: 'utf8' })
  const source = result.status === 0 && join(result.stdout.trim(), 'share/doc/rust/COPYRIGHT-library.html')
  if (source && existsSync(source)) {
    await copyFile(source, join(licenses, 'Rust-stdlib.html'), constants.COPYFILE_EXCL)
    lines.push('', 'Rust 标准库 / Rust standard library    Rust-stdlib.html')
  } else {
    console.warn('当前工具链未附标准库许可汇总，已记录 Rust 项目许可页面。')
    lines.push('', 'Rust 标准库 / Rust standard library    https://www.rust-lang.org/policies/licenses')
  }
}

// The pinned webview2-com-sys crate embeds Microsoft's static loader. These
// two files come from the NuGet package with the same x64 WebView2LoaderStatic.lib.
async function collectLoader(licenses, lines) {
  const files = ['WebView2-LICENSE.txt', 'WebView2-NOTICE.txt']
  for (const file of files) {
    await copyFile(join(root, 'scripts/licenses', file), join(licenses, file), constants.COPYFILE_EXCL)
  }
  lines.push(
    '',
    'Microsoft.Web.WebView2 1.0.3800.47    WebView2LoaderStatic.lib    ' + files.join(', '),
    'https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.3800.47'
  )
}

// Use Cargo's actual Windows dependency graph, including build dependencies.
// Collect equal texts once, preserving each crate's own attribution and file names.
async function collectRust(licenses, lines) {
  const result = cargo([
    'metadata',
    '--locked',
    '--format-version',
    '1',
    '--filter-platform',
    'x86_64-pc-windows-msvc',
  ])
  if (result.status !== 0) throw new Error('无法读取 Rust 依赖清单。\n' + result.stderr)
  const { packages, resolve: graph, workspace_members } = JSON.parse(result.stdout)
  const dependencies = new Set(graph.nodes.map(node => node.id))
  for (const id of workspace_members) dependencies.delete(id)
  const crates = packages.filter(pkg => dependencies.has(pkg.id))
  if (!crates.some(pkg => pkg.name === 'tauri')) throw new Error('Rust 依赖清单缺少 Tauri。')
  const texts = new Map()
  await collectStdlib(licenses, lines)
  await collectLoader(licenses, lines)
  lines.push(
    '',
    'Rust 依赖（含构建依赖）',
    '下列编号对应 Rust.txt 中去重保存的许可与声明。',
    'Rust dependencies, including build dependencies. IDs refer to the notices in Rust.txt.',
    ''
  )
  for (const pkg of crates.sort((a, b) => a.id.localeCompare(b.id, 'en'))) {
    const dir = dirname(pkg.manifest_path)
    const files = await notices(dir, { declared: pkg.license_file, recursive: true })
    const refs = []
    async function add(path, file) {
      const content = (await readFile(path, 'utf8')).replace(/^\ufeff/, '').replace(/\r\n/g, '\n')
      if (!content.trim()) throw new Error('许可文件为空 ' + pkg.name + '/' + file)
      if (!texts.has(content)) texts.set(content, '[' + (texts.size + 1) + ']')
      refs.push(texts.get(content) + ' ' + file)
    }
    for (const file of files) await add(join(dir, file), file.replaceAll(sep, '/'))
    const extra = extraLicenses.get(pkg.name + '@' + pkg.version)
    if (extra) await add(join(root, 'scripts/licenses', extra), '上游许可 / Upstream license ' + extra)
    const source = 'https://crates.io/crates/' + pkg.name + '/' + pkg.version
    if (!refs.length) {
      if (!pkg.license) throw new Error('没有许可信息 ' + pkg.name)
      console.warn('依赖包未附独立许可文件，已保留许可标识、作者和来源 ' + pkg.name)
      refs.push('未附独立许可文件 / No separate license file', ...pkg.authors)
    }
    lines.push(
      [pkg.name, pkg.version, pkg.license || '见许可原文 / See license text', refs.join(', '), source].join('    ')
    )
  }
  const content = Array.from(texts, ([text, id]) => id + '\n\n' + text).join('\n\n')
  await writeFile(join(licenses, 'Rust.txt'), textFile(content), { flag: 'wx' })
}

// Include the full production dependency graph from the lockfile, even when
// Vite removes some of its modules. Copy license and notice files verbatim.
export async function collectLicenses(output, { server = false } = {}) {
  await copyFile(join(root, 'LICENSE'), join(output, 'LICENSE'), constants.COPYFILE_EXCL)
  const { packages } = await readJson(join(root, 'package-lock.json'))
  const installed = require.resolve.paths('vue').find(dir => existsSync(join(dir, 'vue/package.json')))
  if (!installed) throw new Error('请运行 npm ci 安装依赖。')
  const licenses = join(output, 'licenses')
  await mkdir(licenses)
  const lines = [
    '极夜狂飙 · NIGHTRUSH     第三方许可索引 / Third-party licenses',
    '',
    '以下列出 npm 锁文件中非开发专用的包，含部分仅用于编译的间接依赖。',
    '许可标识来自包元数据，完整许可、署名与附加条款请查看对应原文。',
    'Lucide 图标的文件另含源自 Feather 的图标许可。',
    'This list covers non-dev npm packages, including transitive build dependencies.',
    'See the referenced files for notices, credits and full license terms.',
    'The Lucide notice also covers icons derived from Feather.',
    '',
  ]
  for (const key of Object.keys(packages).sort()) {
    if (!key || packages[key].dev) continue
    const path = key.slice('node_modules/'.length)
    const names = path.split('/node_modules/')
    if (!key.startsWith('node_modules/') || names.some(name => !/^(?:@[\w.-]+\/)?[\w-][\w.-]*$/.test(name))) {
      throw new Error('请检查依赖路径与许可文件名 ' + key)
    }
    const name = names.at(-1)
    const dir = join(installed, path)
    const pkg = await readJson(join(dir, 'package.json'))
    if (pkg.name !== name || pkg.version !== packages[key].version) {
      throw new Error('依赖版本与锁文件不一致，请运行 npm ci。' + name)
    }
    const files = await notices(dir)
    if (!files.length) throw new Error('未找到许可原文 ' + name)
    const targets = []
    for (const file of files) {
      const suffix = /^licen[cs]e(?:\.(?:txt|md))?$/i.test(file)
        ? '.txt'
        : '-' + file + (file.endsWith('.txt') ? '' : '.txt')
      const target = names.join('--').replaceAll('/', '-') + suffix
      await copyFile(join(dir, file), join(licenses, target), constants.COPYFILE_EXCL)
      targets.push(target)
    }
    lines.push([name, pkg.version, pkg.license, targets.join(', ')].join('    '))
  }
  if (server) {
    await copyFile(join(dirname(process.execPath), 'LICENSE'), join(licenses, 'Node.txt'), constants.COPYFILE_EXCL)
    lines.push('', 'Node.js ' + process.version + '    Node.txt')
  } else await collectRust(licenses, lines)
  await writeFile(join(licenses, 'INDEX.txt'), textFile(lines.join('\n') + '\n'), { flag: 'wx' })
  if (server) return
  for (const file of ['游玩说明.txt', 'How to Play.txt']) {
    const guide = await readFile(join(root, 'docs', file), 'utf8')
    await writeFile(join(output, file), textFile(guide), { flag: 'wx' })
  }
}
