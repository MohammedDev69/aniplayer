import type { MediaKind, TitleSummary } from './types'

export type LibrarySort = 'added' | 'title' | 'score' | 'year' | 'progress'
export type LibraryFilter = 'all' | 'missing' | 'upcoming' | 'complete' | 'unlinked'

function titleText(item: TitleSummary): string {
  return item.titleEnglish || item.titleRomaji || item.titleNative || ''
}

function progressPercent(item: TitleSummary): number {
  const total = item.available + item.missing + item.upcoming
  return total > 0 ? item.available / total : 0
}

function matchesFilter(item: TitleSummary, filter: LibraryFilter): boolean {
  switch (filter) {
    case 'missing':
      return item.missing > 0
    case 'upcoming':
      return item.upcoming > 0
    case 'complete':
      return item.available > 0 && item.missing === 0 && item.upcoming === 0
    case 'unlinked':
      return item.sourceCount === 0
    default:
      return true
  }
}

/** تصفية وفرز مكتبة الأنمي/المانجا (منطق خالص قابل للاختبار). */
export function filterAndSortTitles(
  items: TitleSummary[],
  kind: MediaKind,
  query: string,
  filter: LibraryFilter,
  sort: LibrarySort,
): TitleSummary[] {
  const q = query.trim().toLowerCase()
  const list = items.filter((item) => {
    if (item.kind !== kind) return false
    if (!matchesFilter(item, filter)) return false
    if (!q) return true
    return [item.titleEnglish, item.titleRomaji, item.titleNative].some(
      (title) => typeof title === 'string' && title.toLowerCase().includes(q),
    )
  })
  if (sort === 'added') return list
  return [...list].sort((a, b) => {
    switch (sort) {
      case 'title':
        return titleText(a).localeCompare(titleText(b), 'ar', { numeric: true, sensitivity: 'base' })
      case 'score':
        return (b.score ?? -1) - (a.score ?? -1)
      case 'year':
        return (b.year ?? 0) - (a.year ?? 0)
      case 'progress':
        return progressPercent(b) - progressPercent(a)
      default:
        return 0
    }
  })
}
