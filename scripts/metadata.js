import { parse } from 'yaml'

export function splitPost(text) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)
  if (!match) throw new Error('Expected YAML front matter')
  return { data: parse(match[1]), body: text.slice(match[0].length).trim() }
}

export function validateSlug(slug) {
  if (typeof slug !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
    throw new Error('Use a lowercase, hyphenated slug')
  }
}

export function validatePost({ title, series, part, date }, body, draft) {
  if (typeof title !== 'string' || !title.trim() || !body) throw new Error('Missing title or body')
  if (/%%|\[\[/.test(body)) {
    throw new Error('Resolve Obsidian comments and wikilinks before importing')
  }
  if ((series || part != null) && (!series || !Number.isInteger(part) || part < 1)) {
    throw new Error('Provide a series name and positive integer part together')
  }
  if (!draft && (!/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date)) {
    throw new Error('Provide a valid publication date YYYY-MM-DD')
  }
}
