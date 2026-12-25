import { ArrowRight, Check, LoaderCircle, Plus, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { MediaDetails, MediaKind, SearchResult } from '../../../shared/types'
import { altTitle, displayTitle, errorMessage, formatLabel, statusLabel, unitLabel, unitPlural } from '../lib/format'
import { Cover } from './Cover'
import { Modal } from './Modal'
import { SourceForm } from './SourceForm'

interface AddTitleModalProps {
  defaultKind: MediaKind
  initialAnilistId?: number | null
  onClose: () => void
  onAdded: (titleId: number, kind: MediaKind) => void
  onOpenExisting: (titleId: number) => void
}

export function AddTitleModal({
  defaultKind,
  initialAnilistId,
  onClose,
  onAdded,
  onOpenExisting,
}: AddTitleModalProps) {
  const [kind, setKind] = useState<MediaKind>(defaultKind)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)

  const [details, setDetails] = useState<MediaDetails | null>(null)
  const [detailsLoading, setDetailsLoading] = useState(Boolean(initialAnilistId))
  const [detailsError, setDetailsError] = useState<string | null>(null)
  const [detailsReq, setDetailsReq] = useState(0)
  const [openingId, setOpeningId] = useState<number | null>(null)

  const searchSeq = useRef(0)

  // تفاصيل عمل محدد مسبقاً (من السلسلة/المواسم)
  useEffect(() => {
    if (!initialAnilistId) return
    let cancelled = false
    setDetailsLoading(true)
    setDetailsError(null)
    window.api
      .getMediaDetails(initialAnilistId, kind)
      .then((data) => {
        if (!cancelled) setDetails(data)
      })
      .catch((error: unknown) => {
        if (!cancelled) setDetailsError(errorMessage(error))
      })
      .finally(() => {
        if (!cancelled) setDetailsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [initialAnilistId, kind, detailsReq])

  // بحث مؤجل أثناء الكتابة
  useEffect(() => {
    const seq = ++searchSeq.current
    if (details) return
    const q = query.trim()
    if (q.length < 2) {
      setResults(null)
      setSearching(false)
      setSearchError(null)
      return
    }
    setSearching(true)
    const timer = setTimeout(async () => {
      try {
        const res = await window.api.searchMedia(q, kind)
        if (seq !== searchSeq.current) return
        setResults(res)
        setSearchError(null)
      } catch (error) {
        if (seq !== searchSeq.current) return
        setSearchError(errorMessage(error))
        setResults(null)
      } finally {
        if (seq === searchSeq.current) setSearching(false)
      }
    }, 450)
    return () => clearTimeout(timer)
  }, [query, kind, details])

  async function openDetails(anilistId: number) {
    setOpeningId(anilistId)
    setSearchError(null)
    try {
      const data = await window.api.getMediaDetails(anilistId, kind)
      setDetails(data)
    } catch (error) {
      setSearchError(errorMessage(error))
    } finally {
      setOpeningId(null)
    }
  }

  function handleResultClick(result: SearchResult) {
    if (result.inLibrary && result.libraryId) {
      onOpenExisting(result.libraryId)
      return
    }
    void openDetails(result.anilistId)
  }

  const modalTitle = initialAnilistId
    ? 'إضافة عمل من السلسلة'
    : details
      ? 'اربط مجلد الحلقات'
      : 'إضافة عمل جديد'

  return (
    <Modal title={modalTitle} onClose={onClose}>
      {detailsLoading && !details ? (
        <div className="flex flex-col items-center justify-center gap-3 py-16 text-sm text-muted">
          <LoaderCircle size={26} className="animate-spin text-brand-2" />
          جارٍ جلب تفاصيل العمل من AniList...
        </div>
      ) : detailsError && !details ? (
        <div className="space-y-4 py-8 text-center">
          <p className="mx-auto max-w-md rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-300">
            {detailsError}
          </p>
          <button type="button" onClick={() => setDetailsReq((n) => n + 1)} className="btn btn-secondary">
            إعادة المحاولة
          </button>
        </div>
      ) : details ? (
        <div>
          {!initialAnilistId && (
            <button
              type="button"
              onClick={() => setDetails(null)}
              className="btn btn-ghost -ms-2 mb-3 px-2 py-1.5 text-xs"
            >
              <ArrowRight size={15} />
              رجوع إلى البحث
            </button>
          )}

          <div className="flex gap-4">
            <Cover
              url={details.coverUrl}
              alt={displayTitle(details)}
              className="h-36 w-24 shrink-0 rounded-xl border border-border object-cover"
              iconSize={22}
            />
            <div className="min-w-0 flex-1">
              <h3 className="text-xl font-extrabold leading-snug">{displayTitle(details)}</h3>
              {altTitle(details) && (
                <p className="mt-0.5 text-xs text-muted" dir="auto">
                  {altTitle(details)}
                </p>
              )}
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {details.year && <span className="chip">{details.year}</span>}
                {formatLabel(details.format) && <span className="chip">{formatLabel(details.format)}</span>}
                {statusLabel(details.status) && <span className="chip">{statusLabel(details.status)}</span>}
                {details.totalUnits != null && (
                  <span className="chip">
                    {details.totalUnits} {unitLabel(details.kind)}
                  </span>
                )}
                {details.score != null && <span className="chip">التقييم {details.score}%</span>}
                {details.studios[0] && <span className="chip">{details.studios[0]}</span>}
              </div>
              {details.genres.length > 0 && (
                <p className="mt-2 text-[11px] text-muted">{details.genres.slice(0, 6).join(' • ')}</p>
              )}
            </div>
          </div>

          {details.description && (
            <p className="mt-4 line-clamp-3 text-sm leading-relaxed text-muted" dir="auto">
              {details.description}
            </p>
          )}

          <div className="my-5 h-px bg-border/70" />

          {details.inLibrary ? (
            <div className="rounded-2xl border border-emerald-400/30 bg-emerald-400/10 p-4 text-sm">
              <p className="flex items-center gap-2 font-semibold text-emerald-300">
                <Check size={16} /> هذا العمل موجود بالفعل في مكتبتك.
              </p>
              <div className="mt-3 flex gap-2">
                {details.libraryId && (
                  <button
                    type="button"
                    className="btn btn-secondary py-2 text-xs"
                    onClick={() => onOpenExisting(details.libraryId!)}
                  >
                    فتح العمل
                  </button>
                )}
                <button type="button" className="btn btn-ghost py-2 text-xs" onClick={onClose}>
                  إغلاق
                </button>
              </div>
            </div>
          ) : (
            <>
              <h3 className="text-sm font-extrabold">المصدر: مجلد {unitPlural(details.kind)}</h3>
              <p className="mb-4 mt-1 text-xs leading-relaxed text-muted">
                اختر المجلد الذي يحتوي على ملفات {unitPlural(details.kind)} على جهازك، وسيُقترح نمط التسمية
                تلقائياً مع معاينة فورية.
                {details.kind === 'manga' && (
                  <>
                    {' '}
                    الصيغ المدعومة للقراءة: ملفات CBZ وZIP ومجلدات الصور (صيغة CBR غير مدعومة حالياً).
                  </>
                )}
              </p>
              <SourceForm
                kind={details.kind}
                submitLabel="إضافة إلى المكتبة"
                autoEndHint={details.totalUnits ? `تلقائي (${details.totalUnits})` : 'تلقائي'}
                onSubmit={async (source) => {
                  const res = await window.api.addTitle({
                    anilistId: details.anilistId,
                    kind: details.kind,
                    source,
                  })
                  onAdded(res.titleId, details.kind)
                }}
              />
            </>
          )}
        </div>
      ) : (
        <div>
          {!initialAnilistId && (
            <div className="inline-flex rounded-2xl border border-border bg-surface-2/50 p-1">
              {(['anime', 'manga'] as MediaKind[]).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    setKind(item)
                    setResults(null)
                    setSearchError(null)
                  }}
                  className={
                    'rounded-xl px-5 py-2 text-sm font-bold transition-colors ' +
                    (kind === item ? 'bg-brand text-white shadow' : 'text-muted hover:text-ink')
                  }
                >
                  {item === 'anime' ? 'أنمي' : 'مانجا'}
                </button>
              ))}
            </div>
          )}

          <div className="relative mt-4">
            <Search size={17} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={kind === 'anime' ? 'ابحث عن أنمي... مثال: Jujutsu Kaisen' : 'ابحث عن مانجا... مثال: Berserk'}
              className="field pe-10"
              aria-label="بحث AniList"
            />
          </div>

          {searching && results === null && (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted">
              <LoaderCircle size={18} className="animate-spin text-brand-2" />
              جارٍ البحث في AniList...
            </div>
          )}

          {searchError && (
            <p className="mt-4 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-xs font-semibold text-red-300">
              {searchError}
            </p>
          )}

          {!searching && !searchError && results === null && query.trim().length < 2 && (
            <p className="mt-6 text-center text-xs leading-relaxed text-muted">
              اكتب حرفين على الأقل للبحث في قاعدة بيانات AniList.
              <br />
              النتائج تشمل الأنمي والمانجا وأفلام الأنمي.
            </p>
          )}

          {results !== null && results.length === 0 && !searching && (
            <p className="mt-6 text-center text-sm text-muted">
              لا توجد نتائج لـ «{query.trim()}». جرّب الاسم الياباني أو الإنجليزي.
            </p>
          )}

          {results !== null && results.length > 0 && (
            <ul className={'mt-4 space-y-2 transition-opacity ' + (searching ? 'opacity-60' : '')}>
              {results.map((result) => (
                <li key={result.anilistId}>
                  <button
                    type="button"
                    onClick={() => handleResultClick(result)}
                    disabled={openingId !== null}
                    className="flex w-full items-center gap-4 rounded-2xl border border-border bg-surface p-3 text-right transition-colors hover:border-brand/50 hover:bg-surface-2/70 disabled:cursor-wait disabled:opacity-70"
                  >
                    <Cover
                      url={result.coverUrl}
                      alt={displayTitle(result)}
                      className="h-20 w-14 shrink-0 rounded-lg object-cover"
                      iconSize={18}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{displayTitle(result)}</p>
                      {altTitle(result) && (
                        <p className="truncate text-xs text-muted" dir="auto">
                          {altTitle(result)}
                        </p>
                      )}
                      <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] text-muted">
                        {result.year && <span>{result.year}</span>}
                        {formatLabel(result.format) && <span>• {formatLabel(result.format)}</span>}
                        {result.totalUnits != null && (
                          <span>
                            • {result.totalUnits} {unitLabel(result.kind)}
                          </span>
                        )}
                        {statusLabel(result.status) && <span>• {statusLabel(result.status)}</span>}
                      </div>
                    </div>
                    {openingId === result.anilistId ? (
                      <LoaderCircle size={18} className="shrink-0 animate-spin text-brand-2" />
                    ) : result.inLibrary ? (
                      <span className="chip shrink-0 border-emerald-400/30 py-1 text-[11px] text-emerald-300">
                        <Check size={13} /> في المكتبة
                      </span>
                    ) : (
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand/15 text-brand-2">
                        <Plus size={17} />
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Modal>
  )
}
