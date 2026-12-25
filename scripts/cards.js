import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Resvg } from '@resvg/resvg-js'
import woff2 from 'wawoff2'

const paper = '#eee4c8'
const gold = '#d6a33a'
const ash = '#9aa39e'
const green = '#9fdca5'

function escape(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

function wordmark(x, y, size) {
  return `<text x="${x}" y="${y}" font-size="${size}" letter-spacing="${-size * .035}" font-weight="300">tyler<tspan fill="${gold}">.</tspan>dev</text>`
}

// JetBrains Mono advances by 0.6 em. Wrap at word boundaries when possible.
function fit(text, width, maxSize, minSize, maxLines) {
  const chars = Array.from(text.trim().replace(/\s+/g, ' '))
  for (let size = maxSize; size >= minSize; size -= 2) {
    const limit = Math.floor(width / (.6 * size))
    const remaining = [...chars]
    const lines = []
    while (remaining.length && lines.length < maxLines) {
      const space = remaining.lastIndexOf(' ', limit)
      const count = remaining.length > limit && space > 0 ? space : limit
      lines.push(remaining.splice(0, count).join(''))
      if (remaining[0] === ' ') remaining.shift()
    }
    if (!remaining.length) return { size, lines }
    if (size === minSize) {
      lines[maxLines - 1] = Array.from(lines.at(-1)).slice(0, limit - 1).join('').trimEnd() + '…'
      return { size, lines }
    }
  }
}

function homepage(logo) {
  return `${logo(222, 311, 2)}
    ${wordmark(394, 333, 132)}
    <text x="400" y="417" font-size="36" letter-spacing="7" fill="${ash}">TYLER ANTON</text>`
}

function article(logo, post) {
  const { size, lines } = fit(post.title, 1030, post.parts ? 86 : 100, 48, 3)
  const title = lines.map((line, i) => {
    const y = 310 + size * (.34 + (i - (lines.length - 1) / 2) * 1.15)
    return `<text x="78" y="${y}" font-size="${size}" letter-spacing="-2">${escape(line)}</text>`
  }).join('')
  const label = post.parts ? 'SERIES' : post.series ? 'PART ' + post.part : 'WRITING'
  const detail = post.parts ? 'Tyler Anton' : post.series || post.date || 'Draft'
  const x = 82 + label.length * 19 + 80
  const footer = fit(detail, 1118 - x, 32, 22, 1)
  return `${logo(121, 100, .68)}
    ${wordmark(180, 116, 50)}
    <text x="1118" y="112" text-anchor="end" font-size="30" letter-spacing="4" fill="${ash}">TYLER ANTON</text>
    ${title}
    <path d="M82 478H1118" stroke="#303a37" stroke-width="2"/>
    <text x="82" y="555" font-size="30" letter-spacing="1" fill="${gold}">${label}</text>
    <text x="${x-50}" y="555" font-size="30" fill="#6f9b72">/</text>
    <text x="${x}" y="555" font-size="${footer.size}" fill="${green}">${escape(footer.lines[0])}</text>`
}

export async function writeCards(output, posts) {
  const dir = await mkdtemp(join(tmpdir(), 'tyler-cards-'))
  try {
    // resvg reads font files by path. Use the site's own faces on every host.
    const fontFiles = []
    for (const weight of ['Light', 'Regular']) {
      const file = join(dir, weight + '.ttf')
      const bytes = await readFile('src/fonts/JetBrainsMono-' + weight + '.woff2')
      await writeFile(file, await woff2.decompress(bytes))
      fontFiles.push(file)
    }
    const mark = await readFile('src/_includes/mark.svg', 'utf8')
    function logo(x, y, scale) {
      return mark.replace('<svg ', `<svg x="${x - 79 * scale}" y="${y - 68 * scale}" width="${158 * scale}" height="${136 * scale}" `)
    }
    for (const post of [null, ...posts]) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" font-family="JetBrains Mono" fill="${paper}">
        <style>.pen,.github,.x-profile,.email { display:none }</style>
        <rect width="1200" height="630" fill="#050606"/>
        ${post ? article(logo, post) : homepage(logo)}
      </svg>`
      const renderer = new Resvg(svg, { font: { loadSystemFonts: false, fontFiles } })
      const folder = join(output, post?.url || '/')
      await mkdir(folder, { recursive: true })
      await writeFile(join(folder, 'og-image.png'), renderer.render().asPng())
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
