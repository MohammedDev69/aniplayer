import type { MediaKind } from '../../../shared/types'

interface Titled {
  titleEnglish: string | null
  titleRomaji: string | null
  titleNative?: string | null
}

const FORMAT_LABELS: Record<string, string> = {
  TV: 'TV',
  TV_SHORT: 'TV قصير',
  MOVIE: 'فيلم',
  SPECIAL: 'حلقة خاصة',
  OVA: 'OVA',
  ONA: 'ONA',
  MUSIC: 'موسيقي',
  MANGA: 'مانجا',
  NOVEL: 'رواية',
  ONE_SHOT: 'ون شوت',
}

const STATUS_LABELS: Record<string, string> = {
  FINISHED: 'مكتمل',
  RELEASING: 'يُعرض الآن',
  NOT_YET_RELEASED: 'لم يُطرح بعد',
  HIATUS: 'متوقف مؤقتاً',
  CANCELLED: 'ملغي',
}

const RELATION_LABELS: Record<string, string> = {
  PREQUEL: 'الموسم السابق',
  SEQUEL: 'التتمة',
  SIDE_STORY: 'قصة جانبية',
  SPIN_OFF: 'عمل مشتق',
  ALTERNATIVE: 'نسخة بديلة',
  SUMMARY: 'ملخص',
  COMPILATION: 'مُجمَّع',
  PARENT: 'العمل الأصلي',
  OTHER: 'ذو صلة',
}

export function displayTitle(item: Titled): string {
  return item.titleEnglish || item.titleRomaji || item.titleNative || 'بدون عنوان'
}

export function altTitle(item: Titled): string | null {
  const main = displayTitle(item)
  return [item.titleRomaji, item.titleNative].find((t): t is string => Boolean(t) && t !== main) ?? null
}

export function formatLabel(format: string | null): string | null {
  return format ? (FORMAT_LABELS[format] ?? format) : null
}

export function statusLabel(status: string | null): string | null {
  return status ? (STATUS_LABELS[status] ?? status) : null
}

export function relationLabel(type: string): string {
  return RELATION_LABELS[type] ?? type
}

export function unitLabel(kind: MediaKind): string {
  return kind === 'manga' ? 'فصل' : 'حلقة'
}

export function unitPlural(kind: MediaKind): string {
  return kind === 'manga' ? 'فصول' : 'حلقات'
}

export function formatNumber(n: number): string {
  if (Number.isInteger(n)) return n < 100 ? String(n).padStart(2, '0') : String(n)
  return String(n)
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1_073_741_824) return `${(bytes / 1_073_741_824).toFixed(2)} GB`
  if (bytes >= 1_048_576) return `${Math.round(bytes / 1_048_576)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/** يستخرج رسالة الخطأ الأصلية من خطأ IPC الخاص بـ Electron. */
export function errorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error)
  const idx = raw.lastIndexOf('Error: ')
  return idx >= 0 ? raw.slice(idx + 7) : raw
}
