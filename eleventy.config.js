import phosphene from './scripts/brand.js'
import { seriesPages } from './scripts/series.js'
import { writeCards } from './scripts/cards.js'
import { writeFavicon } from './scripts/favicon.js'
import { readdir, rm } from 'node:fs/promises'
import { loadPosts } from './scripts/posts.js'

export default function (config) {
  const preview = process.env.ELEVENTY_RUN_MODE === 'watch' && process.env.TYLER_PREVIEW === '1'
  config.addGlobalData('preview', preview)
  config.addGlobalData('phosphene', phosphene)
  let posts
  let series
  let cards
  config.addFilter('cardPath', url => {
    if (!cards.has(url)) throw new Error('Missing embed card for ' + url)
    return cards.get(url)
  })
  config.addGlobalData('posts', () => posts)
  config.addGlobalData('seriesPages', () => series)
  config.addWatchTarget("src/_includes/mark.svg")
  config.addWatchTarget('posts/')
  if (preview) {
    config.setUseGitIgnore(false)
    config.addWatchTarget('drafts/')
  }
  config.addGlobalData('origin', 'https://tyler.dev')
  config.addFilter('latest', posts => posts.slice(0, 3))
  config.addFilter('utc', date => new Date(date).toUTCString())
  config.addFilter('publishedOnly', posts => posts.filter(post => !post.draft))
  config.addFilter('sitemapPaths', pages => {
    const publicPages = pages.filter(({ data }) =>
      data.layout === 'base.njk' && !data.post?.draft &&
      (!data.overview || data.overview.parts.some(part => !part.draft)))
    return [...new Set(publicPages.map(page => page.url))].sort()
  })
  config.addFilter('blogPosting', (post, origin, image) => JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    author: {
      '@type': 'Person',
      '@id': origin + '/#person',
      name: 'Tyler Anton',
      url: origin + '/'
    },
    datePublished: post.date,
    url: origin + post.url,
    mainEntityOfPage: origin + post.url,
    image
  }).replaceAll('<', '\\u003c'))
  for (const file of ['CNAME', '.nojekyll', 'src/fonts', 'src/*.css', 'src/*.svg']) {
    config.addPassthroughCopy(file)
  }
  // Remove stale pages when a slug changes or a post is withdrawn.
  config.on('eleventy.before', async ({ dir }) => {
    posts = await loadPosts(preview)
    series = seriesPages(posts)
    if (['_site', '_preview'].includes(dir.output)) {
      await rm(dir.output + '/writing', { recursive: true, force: true })
    }
    cards = await writeCards(dir.output, [...posts, ...series])
  })
  config.on('eleventy.after', async ({ dir, results }) => {
    const favicon = results.find(page => page.url === '/favicon.svg')
    if (favicon) await writeFavicon(dir.output, favicon.content)

    // The writing tree is rebuilt above, but the shared homepage card lives at the root.
    if (!['_site', '_preview'].includes(dir.output)) return
    for (const name of await readdir(dir.output)) {
      if (/^og-image(?:\.[a-f0-9]{16})?\.png$/.test(name) && '/' + name !== cards.get('/')) {
        await rm(dir.output + '/' + name)
      }
    }
  })
  return { dir: { input: 'src', output: preview ? '_preview' : '_site' }, templateFormats: ['njk'] }
}
