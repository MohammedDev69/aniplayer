/**
 * محرك أنماط أسماء الملفات.
 * الرموز: {n} رقم الحلقة، {season} الموسم، {title} نص، {quality} الجودة.
 * النمط الفارغ = وضع الأفلام (كل ملف = الحلقة 1).
 */

import type { MediaKind } from './types'

export interface CompiledPattern {
  regex: RegExp | null
  error: string | null
  hasNumber: boolean
  movieMode: boolean
}

export interface ParsedNumber {
  number: number
  numberTo: number
}

const TOKEN_RE = /\{([^{}]*)\}/g
const WORD_CHAR = /[\p{L}\p{N}]/u

const GENERIC_CANDIDATES = [
  'S{season}E{n}',
  'EP {n}',
  'Episode {n}',
  'الحلقة {n}',
  'حلقة {n}',
  ' - {n}',
  '{n}',
]

const MANGA_CANDIDATES = [
  'Chapter {n}',
  'Ch. {n}',
  'Ch {n}',
  'الفصل {n}',
  'فصل {n}',
  'c{n}',
  ' - {n}',
  '{n}',
]

/** أنماط ذات علامة قبل الرقم: تُشتق منها بادئة مشتركة لنمط أدق. */
const PREFIX_DERIVABLE = new Set([
  'EP {n}',
  'Episode {n}',
  'الحلقة {n}',
  'حلقة {n}',
  'Chapter {n}',
  'Ch. {n}',
  'Ch {n}',
  'الفصل {n}',
  'فصل {n}',
  'c{n}',
])

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function literalToRegex(literal: string): string {
  let out = ''
  for (const part of literal.split(/(\s+)/)) {
    if (!part) continue
    out += /^\s+$/.test(part) ? '\\s+' : escapeRegex(part)
  }
  return out
}

export function compilePattern(patternInput: string): CompiledPattern {
  const pattern = patternInput.trim()
  if (pattern === '') {
    return { regex: null, error: null, hasNumber: false, movieMode: true }
  }

  const pieces: { literal?: string; token?: string }[] = []
  let lastIndex = 0
  TOKEN_RE.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = TOKEN_RE.exec(pattern)) !== null) {
    if (match.index > lastIndex) pieces.push({ literal: pattern.slice(lastIndex, match.index) })
    pieces.push({ token: match[1].trim() })
    lastIndex = match.index + match[0].length
  }
  if (lastIndex < pattern.length) pieces.push({ literal: pattern.slice(lastIndex) })

  // نمط {n} وحده: نطلب حدوداً غير حرفية حتى لا يلتقط رقماً داخل رمز مثل JK0
  if (pattern === '{n}') {
    return {
      regex: /(?<![\p{L}\p{N}])(?<n>\d+(?:\.\d+)?)(?![\p{L}\p{N}])/iu,
      error: null,
      hasNumber: true,
      movieMode: false,
    }
  }

  let source = ''
  let hasNumber = false
  for (const piece of pieces) {
    if (piece.token !== undefined) {
      switch (piece.token) {
        case 'n':
          if (hasNumber) {
            return { regex: null, error: 'رمز {n} لا يمكن تكراره في النمط', hasNumber: false, movieMode: false }
          }
          hasNumber = true
          source += '(?<n>\\d+(?:\\.\\d+)?)'
          break
        case 'season':
          source += '(?:\\d+)'
          break
        case 'title':
          source += '.+?'
          break
        case 'quality':
          source += '[^\\[\\]()]+?'
          break
        default:
          return {
            regex: null,
            error: `رمز غير معروف: {${piece.token}} — الرموز المتاحة: {n} {season} {title} {quality}`,
            hasNumber: false,
            movieMode: false,
          }
      }
    } else if (piece.literal) {
      source += literalToRegex(piece.literal)
    }
  }

  if (!source) {
    return { regex: null, error: 'النمط غير صالح', hasNumber: false, movieMode: false }
  }

  // حدود كلمة عندما يبدأ/ينتهي النمط بحرف حرفي (يمنع مطابقة "ep {n}" داخل "prep 05")
  const first = pattern[0] ?? ''
  const last = pattern[pattern.length - 1] ?? ''
  if (WORD_CHAR.test(first)) source = `(?<![\\p{L}\\p{N}])${source}`
  if (last !== '}' && WORD_CHAR.test(last)) source = `${source}(?![\\p{L}\\p{N}])`

  try {
    return { regex: new RegExp(source, 'iu'), error: null, hasNumber, movieMode: false }
  } catch {
    return { regex: null, error: 'تعذّر تفسير النمط', hasNumber: false, movieMode: false }
  }
}

export function stripExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.')
  return dot > 0 ? fileName.slice(0, dot) : fileName
}

export function parseEpisodeFromStem(stem: string, compiled: CompiledPattern): ParsedNumber | null {
  if (compiled.error || !compiled.regex || !compiled.hasNumber) return null
  const match = compiled.regex.exec(stem)
  if (!match?.groups?.n) return null
  const number = Number(match.groups.n)
  if (!Number.isFinite(number)) return null

  // نطاق حلقات في نفس الملف: "EP 01-02"
  let numberTo = number
  const rest = stem.slice(match.index + match[0].length)
  const range = /^\s*[-~–]\s*(\d{1,3})(?![\d.\p{L}])/u.exec(rest)
  if (range) {
    const candidate = Number(range[1])
    if (Number.isInteger(candidate) && candidate > number && candidate - number <= 12) {
      numberTo = candidate
    }
  }
  return { number, numberTo }
}

/** اكتشاف النمط من أسماء ملفات كاملة (يُحذف الامتداد أولاً). */
export function autoDetectPattern(fileNames: string[], kind: MediaKind = 'anime'): string | null {
  return autoDetectStems(fileNames.map(stripExtension).filter((s) => s.length > 0), kind)
}

/** اكتشاف النمط من نصوص جاهزة (بعد حذف الامتداد أو أسماء مجلدات الفصول). null = لم يتعرف، '' = وحدة واحدة. */
export function autoDetectStems(stems: string[], kind: MediaKind = 'anime'): string | null {
  const candidates = kind === 'manga' ? MANGA_CANDIDATES : GENERIC_CANDIDATES

  let best: { candidate: string; compiled: CompiledPattern; matched: string[] } | null = null
  // أنماط ذات علامة مميزة أولاً (EP / SxxE / Ch / "- ")، و{n} المجرد آخر ملاذ فقط لأنه يلتقط أي رقم في الاسم
  for (const candidate of candidates) {
    if (candidate === '{n}') continue
    const compiled = compilePattern(candidate)
    if (!compiled.regex) continue
    const regex = compiled.regex
    const matched = stems.filter((s) => regex.test(s))
    if (matched.length > (best?.matched.length ?? 0)) best = { candidate, compiled, matched }
  }
  if (!best || best.matched.length * 2 < stems.length) {
    const compiled = compilePattern('{n}')
    if (compiled.regex) {
      const regex = compiled.regex
      const matched = stems.filter((s) => regex.test(s))
      if (matched.length > (best?.matched.length ?? 0)) best = { candidate: '{n}', compiled, matched }
    }
  }

  if (!best || best.matched.length === 0) {
    return stems.length === 1 ? '' : null
  }
  if (best.matched.length * 2 < stems.length) return null
  if (!PREFIX_DERIVABLE.has(best.candidate)) {
    // S{season}E{n} و "- {n}" و "{n}" أنماط عامة جاهزة
    return best.candidate
  }

  // اشتقاق نمط أدق من البادئة المشتركة قبل رقم الحلقة (مفيد للمجلدات المختلطة)
  const bestRegex = best.compiled.regex
  if (!bestRegex) return best.candidate
  const regex = new RegExp(bestRegex.source, `${bestRegex.flags}d`)
  const prefixes: string[] = []
  for (const stem of best.matched) {
    const m = regex.exec(stem) as (RegExpExecArray & { indices?: { groups?: Record<string, [number, number]> } }) | null
    const nIndex = m?.indices?.groups?.n
    if (!m || !nIndex) return best.candidate
    prefixes.push(stem.slice(0, nIndex[0]))
  }
  let common = prefixes[0]
  for (const prefix of prefixes) {
    while (common.length > 0 && !prefix.startsWith(common)) common = common.slice(0, -1)
  }
  if (common.trim().length < 2) return best.candidate
  const specific = `${common}{n}`
  const compiledSpecific = compilePattern(specific)
  if (compiledSpecific.error || !compiledSpecific.regex) return best.candidate
  const specificRegex = compiledSpecific.regex
  if (!best.matched.every((s) => specificRegex.test(s))) return best.candidate
  return specific
}
