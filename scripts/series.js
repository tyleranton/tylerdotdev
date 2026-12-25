// Series with a landing page use its URL as the prefix for each part.
export const seriesList = [
  {
    title: 'Designing a system for AI usage limits',
    url: '/writing/ai-usage-limits/',
    description: "Most of us only think about AI usage limits when we hit them. I'm using them as an excuse to learn more about distributed systems."
  }
]

export function seriesPages(posts) {
  return seriesList.map(series => ({
    ...series,
    parts: posts.filter(post => post.series === series.title).sort((a, b) => a.part - b.part)
  })).filter(series => series.parts.length)
}
