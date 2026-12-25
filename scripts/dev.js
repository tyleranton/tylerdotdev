import { mkdir } from 'node:fs/promises'
import Eleventy from '@11ty/eleventy'
import DevServer from '@11ty/eleventy-dev-server'

// Eleventy's default listener binds all interfaces. Drafts stay on loopback.
class PreviewServer extends DevServer {
  _serverListen(port) {
    this.server.listen(port, '127.0.0.1')
  }
}

const server = new PreviewServer('tyler.dev', '_preview')
process.env.TYLER_PREVIEW = '1'
const site = new Eleventy('src', '_preview', {
  runMode: 'watch',
  config(config) {
    config.on('eleventy.after', () => server.reload())
  }
})
for (const dir of ['drafts', 'posts']) await mkdir(dir, { recursive: true })
await site.init()
await site.watch()
server.serve(Number(process.env.PORT || 8080))
