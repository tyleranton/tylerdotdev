// Series with a landing page use its URL as the prefix for each part.
export const seriesList = [
  {
    title: 'Designing a system for AI usage limits',
    url: '/writing/ai-usage-limits/',
    description: 'How do you count usage across five-hour and weekly windows, enforce limits when requests overlap, and handle resets?'
  }
]

export function seriesPages(posts) {
  return seriesList.map(series => ({
    ...series,
    parts: posts.filter(post => post.series === series.title).sort((a, b) => a.part - b.part)
  })).filter(series => series.parts.length)
}
