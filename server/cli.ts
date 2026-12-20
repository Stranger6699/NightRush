import { parseArgs } from 'node:util'
import { startServer } from './host'
import { lanAddress } from './lan'
import { supportedVersions } from './versions'

const versions = '支持的联机规则  ' + supportedVersions.map(v => v.rules).join(' / ')

const usage = [
  'npm run server -- --lan 192.168.1.23 [--port 8787] [--web-port 8788]',
  'npm run server -- --listen 127.0.0.1:8787 --public-url wss://race.example.org/ws',
  '可选参数  --name 服务器名  --origin https://game.example.org',
  versions,
].join('\n')

function port(value: string) {
  if (!/^\d{1,5}$/.test(value) || +value < 1 || +value > 65535) throw new Error('端口应为 1 至 65535 的整数')
  return Number(value)
}

export function parseOptions(args: string[]) {
  const { values: flags } = parseArgs({
    args,
    options: {
      lan: { type: 'string' },
      port: { type: 'string' },
      'web-port': { type: 'string' },
      listen: { type: 'string' },
      'public-url': { type: 'string' },
      origin: { type: 'string', multiple: true },
      name: { type: 'string' },
    },
  })
  const common = { name: flags.name, origins: flags.origin }
  if (flags.lan !== undefined) {
    if (flags.listen !== undefined || flags['public-url'] !== undefined || !lanAddress(flags.lan))
      throw new Error(usage)
    return {
      ...common,
      host: flags.lan,
      port: port(flags.port ?? '8787'),
      webPort: flags['web-port'] === undefined ? undefined : port(flags['web-port']),
    }
  }
  const proxy = /^127\.0\.0\.1:(\d+)$/.exec(flags.listen ?? '')
  if (!proxy || !flags['public-url'] || flags.port !== undefined || flags['web-port'] !== undefined)
    throw new Error(usage)
  return { ...common, host: '127.0.0.1', port: port(proxy[1]), publicUrl: flags['public-url'] }
}

export async function main(args: string[]) {
  if (args.includes('--help')) return console.log(usage)
  try {
    const server = await startServer(parseOptions(args))
    console.log('NightRush\n' + server.url)
    if (server.fingerprint) console.log('SHA-256  ' + server.fingerprint)
    console.log(versions)
    if (server.webUrl) {
      console.log('网页试玩使用明文连接。请仅在可信内网中使用。')
      console.log(server.webUrl + '\n' + server.webUrl.replace('http:', 'ws:') + '/ws')
    }
    if (process.stdout.isTTY) console.log('按 Ctrl+C 停止服务器')
    const stop = () => void server.stop()
    process.once('SIGINT', stop)
    process.once('SIGTERM', stop)
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    console.error(
      code === 'EADDRINUSE'
        ? '端口已被占用，请选择其他端口'
        : code === 'EADDRNOTAVAIL'
          ? '本机没有这个内网地址，请检查网卡'
          : code === 'ENOENT'
            ? '找不到网页游戏文件，请先运行 npm run build'
            : (error as Error).message
    )
    process.exitCode = 1
  }
}
