import phosphene from './phosphene.json' with { type: 'json' }
import { seriesList } from './series.js'
import { readdir, readFile } from 'node:fs/promises'
import { splitPost, validatePost, validateSlug } from './metadata.js'
import MarkdownIt from 'markdown-it'
import anchor from 'markdown-it-anchor'

const md = new MarkdownIt().use(anchor, {
  slugify: text => text.toLowerCase().replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')
})
md.renderer.rules.heading_open = (tokens, i, options, env, renderer) =>
  renderer.renderToken(tokens, i, options) + '<span aria-hidden="true">#</span>'
md.renderer.rules.link_open = (tokens, i, options, env, renderer) => {
  if (/^https?:/.test(tokens[i].attrGet('href'))) {
    tokens[i].attrSet('target', '_blank')
    tokens[i].attrSet('rel', 'noopener noreferrer')
  }
  return renderer.renderToken(tokens, i, options)
}

async function renderMarkdown(body, slug) {
  const tokens = md.parse(body, {})
  // Obsidian drafts may start their sections at ###. The post title is h1.
  const firstHeading = tokens.find(t => t.type === 'heading_open')
  const offset = firstHeading ? Number(firstHeading.tag[1]) - 2 : 0
  let diagrams = 0
  for (const token of tokens) {
    if (token.type === 'heading_open' || token.type === 'heading_close') {
      token.tag = 'h' + Math.max(2, Math.min(6, Number(token.tag[1]) - offset))
    }
    if (token.type !== 'fence' || token.info.trim() !== 'mermaid') continue
    const { default: mermaid } = await import('mermaid')
    mermaid.initialize({
      securityLevel: 'strict', theme: 'base', htmlLabels: false,
      themeVariables: {
        darkMode: true, background: phosphene.background, primaryColor: phosphene.background,
        primaryBorderColor: phosphene.marker, nodeTextColor: phosphene.heading, lineColor: phosphene.gold,
        fontFamily: 'JetBrains Mono, monospace', fontSize: '18px'
      },
      flowchart: { htmlLabels: false, padding: 6, rankSpacing: 80, diagramPadding: 5 }
    })
    const { svg } = await mermaid.render('diagram-' + slug + '-' + ++diagrams, token.content)
    token.type = 'html_block'
    token.content = '<figure class="architecture">' + svg + '</figure>'
  }
  return md.renderer.render(tokens, md.options, {})
}

export async function loadPosts(preview) {
  const posts = []
  for (const folder of preview ? ['posts', 'drafts'] : ['posts']) {
    const draft = folder === 'drafts'
    const files = await readdir(folder).catch(err => {
      if (err.code === 'ENOENT') return []
      throw err
    })
    for (const name of files.filter(f => f.endsWith('.md'))) {
      const slug = name.slice(0, -3)
      validateSlug(slug)
      if (posts.some(post => post.slug === slug)) continue
      const { data, body } = splitPost(await readFile(folder + '/' + name, 'utf8'))
      if (!draft && data.status !== 'published') continue
      const { title, description, series, part, date } = data
      validatePost(data, body, draft)
      const seriesUrl = seriesList.find(item => item.title === series)?.url
      const pageSlug = data.slug ?? slug
      validateSlug(pageSlug)
      const url = (seriesUrl || '/writing/') + pageSlug + '/'
      if (seriesList.some(item => item.url === url) || posts.some(p => p.url === url)) {
        throw new Error('Duplicate writing URL ' + url)
      }
      posts.push({
        slug, title, series, part, date, draft, url, seriesUrl, feedId: data.feedId,
        description: description || body.split(/\n\s*\n/)[0].replace(/\[([^\]]+)\]\([^)]+\)/g, '$1'),
        minutes: Math.max(1, Math.round(body.split(/\s+/).length / 225)),
        html: await renderMarkdown(body, slug)
      })
    }
  }
  posts.sort((a, b) => Number(b.draft) - Number(a.draft) || (b.date || '').localeCompare(a.date || ''))
  for (const post of posts) {
    if (!post.series || !post.part) continue
    for (const other of posts.filter(p => p.series === post.series)) {
      if (other.part === post.part - 1) post.previous = other.url
      if (other.part === post.part + 1) post.next = other.url
    }
  }
  return posts
}
