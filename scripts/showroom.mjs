import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { build, createServer } from 'vite'
import vue from '@vitejs/plugin-vue'

// Keep the exhibit and its large optional design sheets out of the game,
// the desktop installer and the Android package.
const directory = resolve('../output/NightRush-Vehicle-References')
const files = await readdir(directory).catch(error => {
  if (error.code === 'ENOENT') return []
  throw error
})
const drawings = {}
for (const file of files) {
  const match = /^\d\d-([A-Z0-9]+)-.+\.png$/i.exec(file)
  if (match) drawings[match[1]] = join(directory, file)
}
function attach(html, images) {
  const marker = /(<script id="reference-data" type="application\/json">)\s*\{\s*\}\s*<\/script>/
  if (!marker.test(html)) throw new Error('Missing reference-data placeholder in src/showroom.html')
  return html.replace(marker, (_, opening) => opening + JSON.stringify(images) + '</script>')
}

if (process.argv.includes('--dev')) {
  const links = Object.fromEntries(Object.keys(drawings).map(code => [code, '/designs/' + code + '.png']))
  const server = await createServer({
    server: { host: '127.0.0.1', open: '/showroom.html' },
    plugins: [
      {
        name: 'showroom-drawings',
        transformIndexHtml: { order: 'pre', handler: html => attach(html, links) },
        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            const code = /^\/designs\/([A-Z0-9]+)\.png$/.exec(req.url)?.[1]
            if (!code || !Object.hasOwn(drawings, code)) return next()
            try {
              const data = await readFile(drawings[code])
              res.writeHead(200, { 'Content-Type': 'image/png' })
              res.end(data)
            } catch (error) {
              next(error)
            }
          })
        },
      },
    ],
  })
  await server.listen()
  server.printUrls()
} else {
  // Vite library mode inlines the thumbnail strip and local fonts. A single
  // classic script also works from file://, without a module server.
  const result = await build({
    configFile: false,
    root: resolve('src'),
    publicDir: false,
    plugins: [vue()],
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    build: {
      write: false,
      target: 'es2022',
      cssCodeSplit: false,
      lib: { entry: resolve('src/showroom/main.ts'), name: 'NightRushShowroom', formats: ['iife'] },
      rollupOptions: { output: { inlineDynamicImports: true } },
    },
  })
  const output = (Array.isArray(result) ? result[0] : result).output
  const js = output.find(item => item.type === 'chunk' && item.isEntry).code
  const css = output.find(item => item.fileName.endsWith('.css')).source
  const images = {}
  for (const [code, path] of Object.entries(drawings))
    images[code] = 'data:image/png;base64,' + (await readFile(path, 'base64'))
  const template = await readFile('src/showroom.html', 'utf8')
  const html = attach(template, images)
    .replace('</head>', () => '<style>' + css + '</style></head>')
    .replace(
      '<script type="module" src="./showroom/main.ts"></script>',
      () => '<script>' + js.replaceAll('</script', '<\\/script') + '</script>'
    )
  const dest = resolve('../output/NightRush-Showroom')
  await mkdir(dest, { recursive: true })
  const path = join(dest, 'index.html')
  await writeFile(path, html)
  console.log(basename(dest) + ' · ' + Object.keys(images).length + ' design sheets · ' + path)
}
