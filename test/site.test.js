import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { validatePost, validateSlug } from '../scripts/metadata.js'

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
  function card(folder) {
    const html = read(folder + 'index.html')
    const url = 'https://tyler.dev/' + folder + 'og-image.png'
    assert.ok(html.includes('property="og:image" content="' + url + '"'))
    assert.ok(html.includes('name="twitter:image" content="' + url + '"'))
    const png = readFileSync(join(cwd, '_site', folder, 'og-image.png'))
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a')
    assert.equal(png.readUInt32BE(16), 1200)
    assert.equal(png.readUInt32BE(20), 630)
    return png
  }
  const article = (action, ...args) => run('scripts/article.js', action, 'A & B.md', '--slug', 'first',
    '--series', 'Testing', '--part', '1', ...args)
  const note = '---\ntype: article\nstatus: draft\nprivate: never-import\n---\n'
  writeFileSync(join(cwd, 'A & B.md'), note + 'Private draft')
  article('preview')
  build()
  assert.doesNotMatch(read('index.html'), /Private draft|class="recent"|noindex/)
  assert.doesNotMatch(read('feed.xml'), /<item>/)
  assert.ok(!existsSync(join(cwd, '_site/writing/first')))
  assert.equal(read('CNAME').trim(), 'tyler.dev')
  assert.ok(read('index.html').includes('ProfilePage'))
  const homeCard = card('')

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
  assert.deepEqual(homeCard, card(''))
  assert.notDeepEqual(homeCard, card('writing/first/'))
  assert.notDeepEqual(card('writing/post-2/'), card('writing/post-3/'))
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
  build()
  assert.ok(!existsSync(join(cwd, '_site/writing/first')))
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
  assert.ok(overview.includes('href="' + url + '"'))
  assert.ok(overview.indexOf(url) < overview.indexOf(base + 'second/'))
  assert.ok(first.includes('class="series" href="' + base + '"'))
  assert.ok(first.includes('rel="next" href="' + base + 'second/"'))
  for (const path of [base, url]) {
    const html = read(path + 'index.html')
    assert.ok(html.includes('rel="canonical" href="https://tyler.dev' + path + '"'))
    assert.ok(html.includes('property="og:image" content="https://tyler.dev' + path + 'og-image.png"'))
    assert.ok(existsSync(join(cwd, '_site', path, 'og-image.png')))
  }
  assert.ok(read('feed.xml').includes('<link>https://tyler.dev' + url + '</link>'))
  assert.ok(read('feed.xml').includes('<guid isPermaLink="false">https://tyler.dev' + base + '</guid>'))
})
