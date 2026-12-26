import { X509Certificate } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdir, readFile, writeFile, realpath, stat } from 'node:fs/promises'
import type { RequestListener } from 'node:http'
import { isIPv4 } from 'node:net'
import { extname, join } from 'node:path'
import { generate } from 'selfsigned'

export function lanAddress(address: string) {
  return isIPv4(address) && /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(address)
}

export async function lanCertificate(host: string, directory = '.nightrush-certs') {
  if (!lanAddress(host)) throw new Error('请选择本机网卡的内网 IPv4 地址')
  await mkdir(directory, { recursive: true, mode: 0o700 })
  const file = join(directory, host + '.pem')
  let pem = await readFile(file, 'utf8').catch(e => {
    if (e.code !== 'ENOENT') throw e
    return ''
  })
  if (!pem || Date.parse(new X509Certificate(pem).validTo) <= Date.now()) {
    const pair = await generate([{ name: 'commonName', value: host }], {
      algorithm: 'sha256',
      notBeforeDate: new Date(Date.now() - 300_000),
      extensions: [
        { name: 'basicConstraints', cA: false, critical: true },
        { name: 'keyUsage', digitalSignature: true, keyEncipherment: true, critical: true },
        { name: 'extKeyUsage', serverAuth: true },
        { name: 'subjectAltName', altNames: [{ type: 7, ip: host }] },
      ],
    })
    pem = pair.cert + '\n' + pair.private
    await writeFile(file, pem, { mode: 0o600 })
  }
  const cert = new X509Certificate(pem)
  if (!cert.checkIP(host) || Date.parse(cert.validFrom) > Date.now()) throw new Error('请检查系统时间与局域网证书')
  return { cert: cert.toString(), key: pem, fingerprint: cert.fingerprint256.replaceAll(':', '') }
}

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ogg': 'audio/ogg',
}

// Only the Vite entry and static assets, never the workspace or the key directory.
export async function webGame(directory = 'dist'): Promise<RequestListener> {
  const root = await realpath(directory)
  if (!(await stat(join(root, 'index.html'))).isFile()) throw new Error('请先运行 npm run build')
  return async (request, response) => {
    const path = request.url === '/' ? '/index.html' : (request.url ?? '')
    const type = types[extname(path)]
    if (
      !type ||
      !/^\/(?:index\.html|icon\.svg|(?:assets|art|covers)\/[\w-]+\.\w+)$/.test(path) ||
      (request.method !== 'GET' && request.method !== 'HEAD')
    )
      return response.writeHead(404).end()
    const file = join(root, path)
    try {
      if ((await realpath(file)) !== file || !(await stat(file)).isFile()) return response.writeHead(404).end()
      response.writeHead(200, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' })
      if (request.method === 'HEAD') return response.end()
      createReadStream(file)
        .on('error', () => response.destroy())
        .pipe(response)
    } catch {
      response.writeHead(404).end()
    }
  }
}
