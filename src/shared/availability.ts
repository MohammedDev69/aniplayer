import type { EpisodeSlot, EpisodeStatus, MediaKind } from './types'

export interface AvailabilitySource {
  firstExpected: number
  lastExpected: number | null
}

export interface AvailabilityFile {
  numberFrom: number
  numberTo: number
}

export interface AvailabilityInput {
  kind: MediaKind
  status: string | null
  /** إجمالي الحلقات (أنمي) أو الفصول (مانجا) من AniList */
  totalUnits: number | null
  nextAiringEpisode: { episode: number; airingAt: number } | null
  sources: AvailabilitySource[]
  files: AvailabilityFile[]
}

export interface AvailabilityResult {
  episodes: EpisodeSlot[]
  extras: number[]
  counts: { available: number; missing: number; upcoming: number }
}

/**
 * يحسب حالة كل حلقة/فصل:
 * - متاح: يوجد ملف يغطي الرقم
 * - ناقص: داخل النطاق المتوقع والمتاح فعلياً (مذاع/منشور) ولا ملف له
 * - لم يُبث بعد: داخل النطاق المخطط لكنه لم يُذع/يُنشر بعد
 * - إضافات: أرقام موجودة خارج النطاق (حلقة 0، كسور، أرقام قبل أول حلقة متوقعة)
 */
export function computeAvailability(input: AvailabilityInput): AvailabilityResult {
  const { kind, status, totalUnits, nextAiringEpisode, sources, files } = input

  const found = new Set<number>()
  const fractional = new Set<number>()
  let maxFound = 0

  for (const file of files) {
    const lo = Math.ceil(file.numberFrom - 1e-9)
    const hi = Math.floor(file.numberTo + 1e-9)
    if (lo > hi) {
      fractional.add(file.numberFrom)
      continue
    }
    if (!Number.isInteger(file.numberFrom) && file.numberFrom > 0) fractional.add(file.numberFrom)
    for (let n = lo; n <= hi; n++) {
      found.add(n)
      if (n > maxFound) maxFound = n
    }
  }

  const first = sources.length > 0 ? Math.max(1, Math.min(...sources.map((s) => s.firstExpected))) : 1
  const userLasts = sources.map((s) => s.lastExpected).filter((v): v is number => v != null)
  const userLast = userLasts.length > 0 ? Math.max(...userLasts) : null
  const apiTotal = totalUnits != null && totalUnits > 0 ? totalUnits : null

  let airedCap: number
  let plannedEnd: number | null

  if (kind === 'anime') {
    if (status === 'NOT_YET_RELEASED') {
      airedCap = 0
      plannedEnd = apiTotal
    } else if (status === 'RELEASING' && nextAiringEpisode) {
      airedCap = Math.max(0, nextAiringEpisode.episode - 1)
      plannedEnd = apiTotal ?? airedCap
    } else if (status === 'RELEASING') {
      airedCap = apiTotal ?? Number.POSITIVE_INFINITY
      plannedEnd = apiTotal
    } else {
      airedCap = apiTotal ?? Number.POSITIVE_INFINITY
      plannedEnd = apiTotal
    }
  } else {
    // المانجا: عدد الفصول المنشورة = total_units (وقد يكون غير معروف)
    airedCap = apiTotal ?? Number.POSITIVE_INFINITY
    plannedEnd = apiTotal
  }

  const baseEnd = userLast ?? plannedEnd ?? 0
  const end = Math.max(baseEnd, maxFound, 0)

  const episodes: EpisodeSlot[] = []
  const counts = { available: 0, missing: 0, upcoming: 0 }
  for (let n = first; n <= end; n++) {
    let slotStatus: EpisodeStatus
    if (found.has(n)) slotStatus = 'available'
    else if (n <= airedCap) slotStatus = 'missing'
    else slotStatus = 'upcoming'
    counts[slotStatus] += 1
    episodes.push({ number: n, status: slotStatus })
  }

  const extrasSet = new Set<number>(fractional)
  for (const n of found) {
    if (n < first || n > end) extrasSet.add(n)
  }
  const extras = [...extrasSet].sort((a, b) => a - b)

  return { episodes, extras, counts }
}
