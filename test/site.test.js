import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { validatePost, validateSlug } from '../scripts/metadata.js'

function sitemapUrls(read) {
  const xml = read('sitemap.xml')
  assert.ok(xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'))
  return Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), match => match[1]).sort()
}

function structuredData(html) {
  return JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])
}

function favicon(cwd) {
  const ico = readFileSync(join(cwd, '_site/favicon.ico'))
  const sizes = [16, 32, 48, 64]
  assert.equal(ico.readUInt16LE(0), 0)
  assert.equal(ico.readUInt16LE(2), 1)
  assert.equal(ico.readUInt16LE(4), sizes.length)
  for (const [i, size] of sizes.entries()) {
    const entry = 6 + i * 16
    assert.equal(ico[entry], size)
    assert.equal(ico[entry + 1], size)
    const length = ico.readUInt32LE(entry + 8)
    const start = ico.readUInt32LE(entry + 12)
    const png = ico.subarray(start, start + length)
    assert.equal(png.length, length)
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a')
    assert.equal(png.readUInt32BE(16), size)
    assert.equal(png.readUInt32BE(20), size)
  }
  return ico
}

function card(cwd, page) {
  const folder = page === '/writing/' ? '/' : page
  const html = readFileSync(join(cwd, '_site', page, 'index.html'), 'utf8')
  const url = html.match(/property="og:image" content="([^"]+)"/)[1]
  assert.ok(html.includes('name="twitter:image" content="' + url + '"'))
  const png = readFileSync(join(cwd, '_site', new URL(url).pathname))
  const hash = createHash('sha256').update(png).digest('hex').slice(0, 16)
  assert.equal(url, 'https://tyler.dev' + folder + 'og-image.' + hash + '.png')
  assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a')
  assert.equal(png.readUInt32BE(16), 1200)
  assert.equal(png.readUInt32BE(20), 630)
  return url
}

test('invalid dates, unsafe slugs and private markup are rejected', () => {
  for (const slug of ['../other', 'a/b', 'Title', '']) assert.throws(() => validateSlug(slug))
  const post = { title: 'A post', date: '2026-02-30' }
  assert.throws(() => validatePost(post, 'Article', false))
  for (const body of ['[[Private note]]', '%% internal %%']) {
    assert.throws(() => validatePost(post, body, true))
  }
})

test('draft to publication, navigation, feed and withdrawal in a clean checkout', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'tyler-site-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  for (const name of ['src', 'scripts', 'package.json', 'eleventy.config.js', 'CNAME', '.nojekyll']) {
    cpSync(name, join(cwd, name), { recursive: true })
  }
  symlinkSync(resolve('node_modules'), join(cwd, 'node_modules'), 'dir')
  const run = (...args) => execFileSync(process.execPath, args, { cwd, stdio: 'pipe' })
  const build = () => run('node_modules/@11ty/eleventy/cmd.cjs')
  const read = file => readFileSync(join(cwd, '_site', file), 'utf8')
  const article = (action, ...args) => run('scripts/article.js', action, 'A & B.md', '--slug', 'first',
    '--series', 'Testing', '--part', '1', ...args)
  const note = '---\ntype: article\nstatus: draft\nprivate: never-import\n---\n'
  writeFileSync(join(cwd, 'A & B.md'), note + 'Private draft')
  article('preview')
  build()
  assert.doesNotMatch(read('index.html'), /Private draft|class="recent"|noindex/)
  assert.doesNotMatch(read('feed.xml'), /<item>/)
  assert.deepEqual(sitemapUrls(read), ['https://tyler.dev/', 'https://tyler.dev/writing/'])
  const missing = read('404.html')
  assert.match(missing, /<meta name="robots" content="noindex">/)
  assert.doesNotMatch(missing, /rel="canonical"|property="og:url"|All writing/)
  assert.match(missing, /href="\/">.*Return home/)
  assert.match(missing, /href="\/404\.css"/)
  assert.ok(read('404.css').length > 0)
  assert.equal(read('robots.txt').trim(), 'User-agent: *\nAllow: /\n\nSitemap: https://tyler.dev/sitemap.xml')
  assert.ok(!existsSync(join(cwd, '_site/writing/first')))
  assert.equal(read('CNAME').trim(), 'tyler.dev')
  assert.ok(read('index.html').includes('ProfilePage'))
  const icon = favicon(cwd)
  for (const html of [read('index.html'), read('writing/index.html'), missing]) {
    assert.deepEqual(html.match(/<link rel="icon"[^>]*>/g), ['<link rel="icon" href="/favicon.ico">'])
  }
  assert.ok(read('writing/index.html').includes('src="/favicon.svg#signature"'))
  assert.ok(read('favicon.svg').includes('id="signature"'))
  const homeCard = card(cwd, '/')
  assert.equal(card(cwd, '/writing/'), homeCard)

  writeFileSync(join(cwd, 'A & B.md'), note + 'First paragraph.\n\n### Why?\n\n' +
    '```mermaid\nflowchart LR\nA[Client] <--> B[API]\n```')
  article('export', '--date', '2026-01-01')
  assert.throws(() => article('export', '--date', '2026-01-02'))
  assert.doesNotMatch(readFileSync(join(cwd,'posts/first.md'), 'utf8'), /never-import/)
  for (const part of [2, 3, 4]) {
    writeFileSync(join(cwd, 'posts/post-' + part + '.md'),
      '---\ntitle: Post ' + part + '\nstatus: published\nseries: Testing\npart: ' + part +
      '\ndate: 2026-01-0' + part + '\n---\nPublic.')
  }
  writeFileSync(join(cwd, 'posts/hidden.md'), '---\nstatus: draft\ntitle: Secret\n---\nHidden')
  build()
  const first = read('writing/first/index.html')
  assert.equal(structuredData(first).headline, 'A & B')
  assert.deepEqual(sitemapUrls(read), ['/', '/writing/', '/writing/first/', '/writing/post-2/',
    '/writing/post-3/', '/writing/post-4/'].map(path => 'https://tyler.dev' + path))
  assert.equal(homeCard, card(cwd, '/'))
  assert.deepEqual(favicon(cwd), icon)
  assert.equal(structuredData(first).image, card(cwd, '/writing/first/'))
  const secondCard = card(cwd, '/writing/post-2/')
  const thirdCard = card(cwd, '/writing/post-3/')
  assert.notEqual(secondCard.split('/').pop(), thirdCard.split('/').pop())
  assert.match(first, /twitter:image:alt" content="A &amp; B/)
  assert.match(first, /<h1>A &amp; B<\/h1>/)
  assert.match(first, /<h2 id="why"/)
  assert.match(first, /<svg .*mermaid-flowchart/)
  assert.match(first, /rel="next" href="\/writing\/post-2\/"/)
  assert.match(read('writing/post-2/index.html'), /rel="prev" href="\/writing\/first\/"/)
  assert.equal(read('index.html').match(/class="latest"/g).length, 3)
  assert.doesNotMatch(read('index.html'), /writing\/first/)
  const archive = read('writing/index.html')
  assert.ok(archive.indexOf('Post 4') < archive.indexOf('A &amp; B'))
  assert.match(read('feed.xml'), /<title>A &amp; B<\/title>/)
  for (const html of [first, archive, read('feed.xml')]) assert.doesNotMatch(html, /Secret|Private draft|noindex/)
  writeFileSync(join(cwd, 'posts/first.md'), note + 'Withdrawn')
  const second = join(cwd, 'posts/post-2.md')
  writeFileSync(second, readFileSync(second, 'utf8').replace('Post 2', 'Updated title'))
  const iconSource = join(cwd, 'src/favicon.njk')
  writeFileSync(iconSource, readFileSync(iconSource, 'utf8').replace('{{ phosphene.link }}', '#ffffff'))
  build()
  assert.notDeepEqual(favicon(cwd), icon)
  assert.notEqual(card(cwd, '/writing/post-2/'), secondCard)
  assert.ok(!existsSync(join(cwd, '_site', new URL(secondCard).pathname)))
  assert.equal(card(cwd, '/writing/post-3/'), thirdCard)
  assert.doesNotMatch(read('sitemap.xml'), /first/)
  assert.ok(!existsSync(join(cwd, '_site/writing/first')))

  const mark = join(cwd, 'src/_includes/mark.svg')
  writeFileSync(mark, readFileSync(mark, 'utf8').replaceAll('{{ phosphene.link }}', '#ffffff'))
  build()
  const updatedHome = card(cwd, '/')
  assert.notEqual(updatedHome, homeCard)
  assert.equal(card(cwd, '/writing/'), updatedHome)
  assert.ok(!existsSync(join(cwd, '_site', new URL(homeCard).pathname)))
})

test('series overview lists published parts in sequence with distinct article URLs', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'tyler-series-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  for (const name of ['src', 'scripts', 'package.json', 'eleventy.config.js', 'CNAME', '.nojekyll']) {
    cpSync(name, join(cwd, name), { recursive: true })
  }
  symlinkSync(resolve('node_modules'), join(cwd, 'node_modules'), 'dir')
  mkdirSync(join(cwd, 'posts'))
  cpSync('posts/ai-usage-limits.md', join(cwd, 'posts/ai-usage-limits.md'))
  const base = '/writing/ai-usage-limits/'
  const url = base + 'more-than-counting-tokens/'
  writeFileSync(join(cwd, 'posts/second.md'), [
    '---', 'title: Second example', 'series: Designing a system for AI usage limits',
    'status: published', 'part: 2', 'date: 2026-12-25', '---', 'Example.'
  ].join('\n'))
  execFileSync(process.execPath, ['node_modules/@11ty/eleventy/cmd.cjs'], { cwd })
  const read = path => readFileSync(join(cwd, '_site', path), 'utf8')
  const overview = read(base + 'index.html')
  const first = read(url + 'index.html')
  assert.deepEqual(sitemapUrls(read), ['/', '/writing/', base, url, base + 'second/']
    .map(path => 'https://tyler.dev' + path))
  assert.doesNotMatch(overview, /BlogPosting/)
  const person = structuredData(read('index.html')).mainEntity
  const canonical = 'https://tyler.dev' + url
  assert.deepEqual(structuredData(first), {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: 'More than counting tokens',
    author: { '@type': 'Person', '@id': person['@id'], name: person.name, url: person.url },
    datePublished: '2026-12-24',
    url: canonical,
    mainEntityOfPage: canonical,
    image: card(cwd, url)
  })
  assert.ok(overview.includes('href="' + url + '"'))
  assert.ok(overview.indexOf(url) < overview.indexOf(base + 'second/'))
  assert.ok(first.includes('class="series" href="' + base + '"'))
  assert.ok(first.includes('rel="next" href="' + base + 'second/"'))
  for (const path of [base, url, base + 'second/']) {
    const html = read(path + 'index.html')
    assert.ok(html.includes('rel="canonical" href="https://tyler.dev' + path + '"'))
    card(cwd, path)
  }
  assert.ok(read('feed.xml').includes('<link>https://tyler.dev' + url + '</link>'))
  assert.ok(read('feed.xml').includes('<guid isPermaLink="false">https://tyler.dev' + base + '</guid>'))
})
