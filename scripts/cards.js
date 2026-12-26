import { createHash } from 'node:crypto'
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

function edgeFade(id, x2, y2, extent) {
  return `<linearGradient id="${id}" x2="${x2}%" y2="${y2}%">
    <stop stop-color="#050606"/>
    <stop offset="${extent / 2}%" stop-color="#050606" stop-opacity=".57"/>
    <stop offset="${extent}%" stop-color="#050606" stop-opacity="0"/>
    <stop offset="${100 - extent}%" stop-color="#050606" stop-opacity="0"/>
    <stop offset="${100 - extent / 2}%" stop-color="#050606" stop-opacity=".57"/>
    <stop offset="100%" stop-color="#050606"/>
  </linearGradient>`
}

function homepage(logo) {
  // The bottom frame of the 2× mark occupies the missing tile at (0, 0).
  // Preserve the banner’s 23px gap when scaling the stack from 2.46× to 2×.
  const pitch = 102 + 23 * 2 / 2.46
  const tiles = []
  for (let row = -7; row <= 6; row++) {
    for (let col = -3; col <= 10; col++) {
      if ((row + col) % 2 || (row === 0 && col === 0)) continue
      const x = 222 + col * pitch
      const y = 363 + row * pitch * 26 / 51
      const distance = Math.hypot((x - 462) / 915, (y - 330) / 423)
      const opacity = .275 * Math.max(0, 1 - distance ** 1.6)
      tiles.push(`<g transform="translate(${x} ${y})" stroke-opacity="${opacity}">
        <path d="M-102 0v12l102 52 102 -52V0Z M0 52v12"/>
        <path d="M-102 0L0 -52 102 0 0 52Z"/>
      </g>`)
    }
  }
  // Match the banner's stroke proportions only on the large card logo.
  return `<style>.mark { stroke-width: 1.118 } .idle { stroke-width: 1.209 }</style>
    <g stroke="#91cba6" stroke-width="1.9" stroke-linejoin="round" fill="#050606">
      ${tiles.join('')}
    </g>
    <defs>${edgeFade('x', 100, 0, 23)}${edgeFade('y', 0, 100, 35)}</defs>
    <rect width="1200" height="630" fill="url(#x)"/>
    <rect width="1200" height="630" fill="url(#y)"/>
    ${logo(222, 311, 2)}
    ${wordmark(394, 350, 132)}`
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
  const paths = new Map()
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
      const png = renderer.render().asPng()
      const hash = createHash('sha256').update(png).digest('hex').slice(0, 16)
      const filename = `og-image.${hash}.png`
      const url = post?.url || '/'
      const folder = join(output, url)
      await mkdir(folder, { recursive: true })
      await writeFile(join(folder, filename), png)
      paths.set(url, url + filename)
    }
    return paths
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
