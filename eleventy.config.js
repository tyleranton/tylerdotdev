import { writeCards } from './scripts/cards.js'
import { rm } from 'node:fs/promises'
import { loadPosts } from './scripts/posts.js'

export default function (config) {
  const preview = process.env.ELEVENTY_RUN_MODE === 'watch' && process.env.TYLER_PREVIEW === '1'
  config.addGlobalData('preview', preview)
  let posts
  config.addGlobalData('posts', () => posts)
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
  for (const file of ['CNAME', '.nojekyll', 'src/fonts', 'src/*.css', 'src/*.svg']) {
    config.addPassthroughCopy(file)
  }
  // Remove stale pages when a slug changes or a post is withdrawn.
  config.on('eleventy.before', async ({ dir }) => {
    posts = await loadPosts(preview)
    if (['_site', '_preview'].includes(dir.output)) {
      await rm(dir.output + '/writing', { recursive: true, force: true })
    }
  })
  config.on('eleventy.after', ({ dir }) => writeCards(dir.output, posts))
  return { dir: { input: 'src', output: preview ? '_preview' : '_site' }, templateFormats: ['njk'] }
}
