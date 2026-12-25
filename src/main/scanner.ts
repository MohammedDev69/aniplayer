import { existsSync, readdirSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'
import { autoDetectPattern, compilePattern, parseEpisodeFromStem, stripExtension } from '../shared/pattern'
import type { PreviewFile, PreviewInput, PreviewResult } from '../shared/types'

const VIDEO_EXTENSIONS = new Set([
  '.mkv', '.mp4', '.avi', '.mov', '.webm', '.m4v', '.ts', '.wmv', '.flv', '.m2ts', '.mpg', '.mpeg', '.ogm', '.3gp',
])

const PREVIEW_LIMIT = 100

export interface VideoFile {
  path: string
  name: string
  sizeBytes: number
  mtimeMs: number
}

export interface ParsedVideo extends VideoFile {
  rawNumber: number
  numberFrom: number
  numberTo: number
}

export function listVideoFiles(folderPath: string): VideoFile[] {
  let entries
  try {
    entries = readdirSync(folderPath, { withFileTypes: true })
  } catch {
    return []
  }
  const files: VideoFile[] = []
  for (const entry of entries) {
    if (!entry.isFile()) continue
    if (!VIDEO_EXTENSIONS.has(extname(entry.name).toLowerCase())) continue
    const fullPath = join(folderPath, entry.name)
    try {
      const stat = statSync(fullPath)
      files.push({ path: fullPath, name: entry.name, sizeBytes: stat.size, mtimeMs: Math.round(stat.mtimeMs) })
    } catch {
      // ملف غير قابل للقراءة — نتجاهله
    }
  }
  files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }))
  return files
}

export interface MatchResult {
  matched: ParsedVideo[]
  unmatched: VideoFile[]
  error: string | null
}

export function matchVideos(videos: VideoFile[], pattern: string, offset: number): MatchResult {
  const compiled = compilePattern(pattern)
  if (compiled.error) return { matched: [], unmatched: videos, error: compiled.error }

  const matched: ParsedVideo[] = []
  const unmatched: VideoFile[] = []

  // وضع الأفلام: كل ملفات الفيديو = الحلقة 1
  if (compiled.movieMode) {
    for (const video of videos) {
      matched.push({ ...video, rawNumber: 1, numberFrom: 1, numberTo: 1 })
    }
    return { matched, unmatched, error: null }
  }

  // نمط بلا {n} (نص حرفي): الملفات المطابقة = الحلقة 1
  if (!compiled.hasNumber) {
    const regex = compiled.regex!
    for (const video of videos) {
      if (regex.test(stripExtension(video.name))) {
        matched.push({ ...video, rawNumber: 1, numberFrom: 1, numberTo: 1 })
      } else {
        unmatched.push(video)
      }
    }
    return { matched, unmatched, error: null }
  }

  for (const video of videos) {
    const parsed = parseEpisodeFromStem(stripExtension(video.name), compiled)
    if (!parsed) {
      unmatched.push(video)
      continue
    }
    matched.push({
      ...video,
      rawNumber: parsed.number,
      numberFrom: parsed.number - offset,
      numberTo: parsed.numberTo - offset,
    })
  }
  return { matched, unmatched, error: null }
}

function isDirectory(path: string): boolean {
  try {
    return existsSync(path) && statSync(path).isDirectory()
  } catch {
    return false
  }
}

export function previewSource(input: PreviewInput): PreviewResult {
  const { folderPath } = input
  const offset = input.numberOffset ?? 0
  const folderExists = isDirectory(folderPath)
  const videos = folderExists ? listVideoFiles(folderPath) : []

  const unmatchedAll = (): PreviewFile[] =>
    videos.slice(0, PREVIEW_LIMIT).map((v) => ({ name: v.name, sizeBytes: v.sizeBytes, matched: false, number: null, numberTo: null }))

  let pattern: string
  let suggestedPattern: string | null = null
  let autoDetected = false

  if (typeof input.pattern === 'string') {
    pattern = input.pattern
  } else {
    autoDetected = true
    suggestedPattern = autoDetectPattern(videos.map((v) => v.name))
    if (suggestedPattern === null) {
      return {
        folderPath,
        folderExists,
        totalVideos: videos.length,
        matchedCount: 0,
        unmatchedCount: videos.length,
        suggestedPattern: null,
        autoDetected: true,
        patternError: null,
        movieMode: false,
        duplicates: [],
        files: unmatchedAll(),
        truncated: videos.length > PREVIEW_LIMIT,
      }
    }
    pattern = suggestedPattern
  }

  const compiled = compilePattern(pattern)
  if (compiled.error) {
    return {
      folderPath,
      folderExists,
      totalVideos: videos.length,
      matchedCount: 0,
      unmatchedCount: videos.length,
      suggestedPattern,
      autoDetected,
      patternError: compiled.error,
      movieMode: false,
      duplicates: [],
      files: unmatchedAll(),
      truncated: videos.length > PREVIEW_LIMIT,
    }
  }

  const { matched, unmatched } = matchVideos(videos, pattern, offset)

  const coverage = new Map<number, number>()
  for (const item of matched) {
    const lo = Math.ceil(item.numberFrom - 1e-9)
    const hi = Math.floor(item.numberTo + 1e-9)
    for (let n = lo; n <= hi; n++) coverage.set(n, (coverage.get(n) ?? 0) + 1)
  }
  const duplicates = [...coverage.entries()]
    .filter(([, count]) => count > 1)
    .map(([n]) => n)
    .sort((a, b) => a - b)

  const files: PreviewFile[] = [
    ...matched.map((m) => ({
      name: m.name,
      sizeBytes: m.sizeBytes,
      matched: true,
      number: m.numberFrom,
      numberTo: m.numberTo,
    })),
    ...unmatched.map((v) => ({ name: v.name, sizeBytes: v.sizeBytes, matched: false, number: null, numberTo: null })),
  ]

  return {
    folderPath,
    folderExists,
    totalVideos: videos.length,
    matchedCount: matched.length,
    unmatchedCount: unmatched.length,
    suggestedPattern,
    autoDetected,
    patternError: null,
    movieMode: compiled.movieMode || !compiled.hasNumber,
    duplicates,
    files: files.slice(0, PREVIEW_LIMIT),
    truncated: files.length > PREVIEW_LIMIT,
  }
}
