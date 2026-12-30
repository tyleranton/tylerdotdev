import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright-core'

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { compare: { type: 'string' }, follow: { type: 'boolean' } }
})
const before = values.compare
const previous = before && JSON.parse(readFileSync(join(before, 'run.json'), 'utf8'))
const routes = previous?.routes ?? (positionals.length ? positionals : ['/'])
const follow = previous?.follow ?? Boolean(values.follow)
if (before) assert(!positionals.length && !values.follow, '--compare reuses the first run’s routes and actions')
for (const route of routes) assert(/^\/(?:[\w-]+\/)*$/.test(route), 'Use a site path with trailing slash: ' + route)
const widths = [1280, 320]
if (previous) assert.deepEqual(previous.widths, widths, 'Baseline viewport sizes differ')
const evidence = mkdtempSync(join(tmpdir(), 'tyler-visual-'))
console.log('Evidence:', evidence)
const work = mkdtempSync(join(tmpdir(), 'tyler-build-'))
const output = join(work, '_site')
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const types = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.ico': 'image/vnd.microsoft.icon', '.woff2': 'font/woff2', '.png': 'image/png' }
const files = new Map()
const server = createServer((req, res) => {
  const file = files.get(req.url)
  if (!file) return res.writeHead(404).end()
  res.writeHead(200, { 'Content-Type': types[extname(file)], 'Cache-Control': 'no-store' })
  res.end(readFileSync(file))
})

function build() {
  for (const name of ['src', 'scripts', 'posts', 'package.json', 'eleventy.config.js', 'CNAME', '.nojekyll']) {
    cpSync(name, join(work, name), { recursive: true })
  }
  symlinkSync(resolve('node_modules'), join(work, 'node_modules'), 'dir')
  execFileSync(process.execPath, ['node_modules/@11ty/eleventy/cmd.cjs'], { cwd: work, stdio: 'inherit' })
  for (const entry of readdirSync(output, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !types[extname(entry.name)]) continue
    const file = join(entry.parentPath, entry.name)
    files.set(file.slice(output.length).replace(/\/index\.html$/, '/'), file)
  }
}

async function card(page, route, prefix) {
  const meta = selector => page.locator(selector).getAttribute('content')
  const image = new URL(await meta('meta[property="og:image"]'))
  assert.equal(await meta('meta[name="twitter:image"]'), image.href)
  const folder = route === '/writing/' ? '/' : route
  assert.equal(image.origin, 'https://tyler.dev')
  const response = await page.request.get(new URL(page.url()).origin + image.pathname, { maxRedirects: 0 })
  assert.equal(response.status(), 200, image.pathname)
  const png = await response.body()
  const hash = digest(png)
  assert.equal(image.href, 'https://tyler.dev' + folder + 'og-image.' + hash.slice(0, 16) + '.png')
  assert.equal(hash, digest(readFileSync(join(output, image.pathname))))
  assert.equal(png.readUInt32BE(16), 1200)
  assert.equal(png.readUInt32BE(20), 630)
  writeFileSync(join(evidence, prefix + '-card.png'), png)
  const title = await meta('meta[property="og:title"]')
  const description = await meta('meta[property="og:description"]')
  assert(title?.trim() && description?.trim(), 'Missing card title or description')
  const mock = await page.context().newPage()
  await mock.setContent(`<style>
    body { margin:0; background:#242429; color:#eee; font:14px/18px Arial,sans-serif }
    main { width:400px; padding:14px 16px; overflow-wrap:anywhere }
    strong { display:block; color:#46a6ff; font-size:16px; margin-bottom:9px }
    img { display:block; margin-top:16px; border-radius:5px }
  </style><main><strong></strong><span></span><img width="400" src="data:image/png;base64,${png.toString('base64')}"></main>`)
  await mock.locator('strong').evaluate((el, text) => el.textContent = text, title)
  await mock.locator('span').evaluate((el, text) => el.textContent = text, description)
  await mock.locator('main').screenshot({ path: join(evidence, prefix + '-embed.png') })
  await mock.close()
  return { title, description, image: image.href }
}

async function capture(browser, origin, width, results) {
  const context = await browser.newContext({ viewport: { width, height: 900 } })
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  await page.route('**/*', r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort())
  const failures = []
  page.on('requestfailed', r => failures.push(r.url()))
  page.on('response', r => { if (!r.ok()) failures.push(r.url()) })
  for (const [index, route] of routes.entries()) {
    const prefix = String(index + 1)
    const url = origin + route
    const responses = new Map()
    const collect = r => responses.set(r.url(), r)
    page.on('response', collect)
    if (follow && index) {
      const link = page.locator('a[href="' + route + '"]:visible').first()
      await link.click()
      await page.waitForURL(url)
    } else {
      await page.goto(url)
    }
    await page.waitForLoadState('load')
    const failedFonts = await page.evaluate(async () => {
      await Promise.all([...document.images].map(image => image.decode()))
      await document.fonts.ready
      return [...document.fonts].filter(font => font.status === 'error').map(font => font.family)
    })
    assert.deepEqual(failedFonts, [], 'Failed fonts on ' + route)
    page.off('response', collect)
    assert.equal(page.url(), url)
    const assets = [route, ...await page.locator('link[rel=stylesheet]').evaluateAll(links => links.map(l => new URL(l.href).pathname))]
    for (const css of ['/styles.css', '/writing.css']) assert(assets.includes(css), 'Missing stylesheet: ' + css)
    for (const path of assets) {
      const served = responses.get(origin + path)
      assert(served?.ok(), 'Missing browser response: ' + path)
      const local = join(output, path, path === route ? 'index.html' : '')
      assert.equal(digest(await served.body()), digest(readFileSync(local)), 'Stale response: ' + path)
    }
    assert.deepEqual(failures, [])
    await page.locator('h1').waitFor({ state: 'visible' })
    await page.screenshot({ path: join(evidence, prefix + '-' + width + '.png'), fullPage: true, animations: 'disabled' })
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Horizontal overflow: ' + url)
    if (width === widths[0]) results.push(await card(page, route, prefix))
    console.log(width, url, await page.locator('h1').innerText())
  }
  await context.close()
}

function compare() {
  const panels = []
  for (const [i, route] of routes.entries()) {
    for (const size of [...widths, 'embed']) {
      const file = (i + 1) + '-' + size + '.png'
      const images = [before, evidence].map(dir =>
        '<img src="data:image/png;base64,' + readFileSync(join(dir, file)).toString('base64') + '">')
      panels.push(`<h2>${route} · ${size}</h2><div>${images.join('')}</div>`)
    }
  }
  writeFileSync(join(evidence, 'compare.html'), `<!doctype html><meta charset="utf-8">
    <title>Before and after</title><style>body{background:#222;color:white;font:15px system-ui}
    div{display:flex;align-items:start;gap:12px}img{max-width:49%}</style>
    <h1>Before (left) and after (right)</h1>${panels.join('')}`)
}

let browser
try {
  build()
  await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok))
  const origin = 'http://127.0.0.1:' + server.address().port
  const executablePath = process.env.CHROMIUM || execFileSync('which', ['chromium'], { encoding: 'utf8' }).trim()
  browser = await chromium.launch({ executablePath })
  const results = []
  for (const width of widths) await capture(browser, origin, width, results)
  if (before) compare()
  writeFileSync(join(evidence, 'run.json'), JSON.stringify({ origin, routes, follow, widths, results }, null, 2))
  console.log('Verified:', evidence)
} finally {
  server.close()
  rmSync(work, { recursive: true, force: true })
  await browser?.close()
}
