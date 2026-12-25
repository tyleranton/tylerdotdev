import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename } from 'node:path'
import { parseArgs } from 'node:util'
import { stringify } from 'yaml'
import { splitPost, validatePost, validateSlug } from './metadata.js'

const { positionals: [action, file], values } = parseArgs({
  allowPositionals: true,
  options: Object.fromEntries(['slug', 'series', 'part', 'description', 'date'].map(k => [k, { type: 'string' }]))
})
if (!file || !['preview','export'].includes(action)) throw new Error('Expected preview or export and an article path')
const { data, body } = splitPost(await readFile(file, 'utf8'))
if (data.type !== 'article') {
  throw new Error('Select a note with type: article')
}
const slug = values.slug || data.slug
validateSlug(slug)
const draft = action === 'preview'
const date = values.date || data.published
const series = values.series || data.series
const part = values.part !== undefined ? Number(values.part) : data.part
const metadata = {
  title: data.title || basename(file, '.md'), description: values.description || data.description,
  status: draft ? 'draft' : 'published', date: draft ? undefined : date, series, part
}
validatePost(metadata, body, draft)
const dir = draft ? 'drafts' : 'posts'
if (draft && existsSync('posts/' + slug + '.md')) {
  throw new Error('Already exported. Edit the public post or choose another preview slug.')
}
await mkdir(dir, { recursive: true })
const path = dir + '/' + slug + '.md'
await writeFile(path, '---\n' + stringify(metadata) + '---\n' + body + '\n', { flag: draft ? 'w' : 'wx' })
console.log('Wrote ' + path)
