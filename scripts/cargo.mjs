import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const localBin = join(root, '.cache/rust/bin')

export function cargo(args, options = {}) {
  const env = { ...process.env }
  // Use an isolated project installation when present. A standard rustup install works unchanged.
  if (process.platform === 'win32' && existsSync(join(localBin, 'cargo.exe'))) {
    const pathKey = Object.keys(env).find(key => key.toLowerCase() === 'path') ?? 'PATH'
    env[pathKey] = localBin + delimiter + env[pathKey]
    env.CARGO_HOME ??= join(root, '.cache/cargo')
  }
  const result = spawnSync('cargo', args, {
    cwd: join(root, 'src-tauri'),
    env,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    ...options,
  })
  if (result.error?.code === 'ENOENT') throw new Error('未找到 Cargo。请安装 Rust 的 Windows MSVC 工具链。')
  if (result.error) throw result.error
  return result
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const result = cargo(process.argv.slice(2), { stdio: 'inherit' })
  process.exitCode = result.status ?? 1
}
