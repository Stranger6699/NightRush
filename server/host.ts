import { createServer, type Server } from 'node:http'
import { createServer as createSecureServer } from 'node:https'
import { isIP } from 'node:net'
import { WebSocket, WebSocketServer } from 'ws'
import { localServer, normalizeAddress } from '../src/net/address'
import { lanAddress, lanCertificate, webGame } from './lan'
import { Lobby } from './lobby'

export interface ServerOptions {
  host: string
  port: number
  publicUrl?: string
  name?: string
  webPort?: number
  certDir?: string
  dist?: string
  origins?: string[]
}

function proxyUrl(value: string) {
  const url = normalizeAddress(value)
  if (url && value.startsWith('wss://')) {
    const h = new URL(url).hostname
    if (!localServer(url) && !/^(?:0\.|169\.254\.|\[(?:f[cd]|fe[89ab]|::ffff:))/.test(h)) return url
  }
  throw new Error('代理模式需要公网 WSS 地址，例如 wss://race.example.org/ws')
}

function listen(server: Server, host: string, port: number): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.maxConnections = 512
    server.headersTimeout = 10_000
    server.requestTimeout = 15_000
    if (host !== '127.0.0.1') {
      server.prependListener('connection', socket => {
        if (!lanAddress(socket.remoteAddress ?? '')) socket.destroy()
      })
    }
    server.listen(port, host, () => {
      const address = server.address()
      if (address && typeof address !== 'string') resolve(address.port)
    })
  })
}

/** A single in-memory lobby is shared by the LAN TLS listener and the
 * optional, explicitly enabled browser listener. Proxies bind loopback only. */
export async function startServer(options: ServerOptions) {
  const { host, publicUrl, name = 'NightRush', webPort, origins = [] } = options
  const proxy = host === '127.0.0.1'
  if (!proxy && (!lanAddress(host) || publicUrl)) throw new Error('请选择本机网卡的内网 IPv4 地址')
  if (name.length > 96 || !name.trim() || /[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/u.test(name))
    throw new Error('服务器名应为 1 至 96 个字符')
  const advertised = proxy ? proxyUrl(publicUrl ?? '') : undefined
  const allowed = new Set(
    origins.map(origin => {
      const parsed = new URL(origin)
      if (parsed.protocol !== 'https:' || parsed.origin !== origin) throw new Error('请填写不含路径的 HTTPS 来源')
      return origin
    })
  )
  const web = webPort === undefined ? undefined : await webGame(options.dist)
  const tls = proxy ? undefined : await lanCertificate(host, options.certDir)
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false })
  const lobby = new Lobby(name)
  const servers: Server[] = []
  const timer = setInterval(() => lobby.tick(), 8)

  async function stop() {
    clearInterval(timer)
    for (const client of sockets.clients) client.terminate()
    sockets.close()
    await Promise.all(
      servers.map(
        server =>
          new Promise<void>(resolve => {
            server.close(() => resolve())
            server.closeAllConnections()
          })
      )
    )
  }

  function upgrade(server: Server, page?: URL) {
    server.on('upgrade', (req, socket, head) => {
      const origin = req.headers.origin
      const from = req.socket.remoteAddress ?? ''
      const ok = page
        ? origin === page.origin && req.headers.host === page.host
        : origin === undefined || allowed.has(origin)
      if (req.url !== '/ws' || !ok) {
        socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
        return
      }
      // Only the local reverse proxy may supply the address for rate limits.
      const real = req.headers['x-real-ip']
      const ip = proxy && !page && typeof real === 'string' && isIP(real) ? real : from
      sockets.handleUpgrade(req, socket, head, ws => {
        ws.on('error', () => ws.terminate())
        const client = lobby.connect(
          ip,
          message => {
            if (ws.readyState !== WebSocket.OPEN) return
            if (ws.bufferedAmount > 1_048_576) return ws.terminate()
            if (message.type === 'voice' && ws.bufferedAmount > 8192) return
            if (message.type === 'snapshot' && ws.bufferedAmount > 32_768) return
            ws.send(JSON.stringify(message))
          },
          () => ws.terminate()
        )
        if (!client) return ws.close(1013)
        ws.on('close', () => client.disconnect())
        ws.on('message', (data, binary) => {
          if (binary) return ws.close(1003)
          client.receive(data.toString())
        })
      })
    })
  }

  try {
    const main = tls ? createSecureServer({ cert: tls.cert, key: tls.key, minVersion: 'TLSv1.2' }) : createServer()
    main.on('request', (_request, response) => response.writeHead(404).end())
    servers.push(main)
    const port = await listen(main, host, options.port)
    const url = advertised ?? 'wss://' + host + ':' + port + '/ws'
    allowed.add(new URL(url).origin.replace(/^wss:/, 'https:'))
    upgrade(main)
    let webUrl: string | undefined
    if (web && webPort !== undefined) {
      const pages = createServer(web)
      servers.push(pages)
      const bound = await listen(pages, host, webPort)
      webUrl = 'http://' + host + ':' + bound
      upgrade(pages, new URL(webUrl))
    }
    return { url, port, fingerprint: tls?.fingerprint, webUrl, stop }
  } catch (error) {
    await stop()
    throw error
  }
}
