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
        <div className="flex flex-col items-center justify-center gap-3 py-16 text-sm text-neutral-400">
          <LoaderCircle size={26} className="animate-spin text-white" />
          جارٍ جلب تفاصيل العمل من AniList...
        </div>
      ) : detailsError && !details ? (
        <div className="space-y-4 py-8 text-center">
          <p className="mx-auto max-w-md rounded-xl border border-red-400/30 bg-red-950/40 px-4 py-3 text-sm font-semibold text-danger">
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
              className="btn btn-ghost -ms-2 mb-4 px-2 py-1.5 text-xs"
            >
              <ArrowRight size={15} />
              رجوع إلى البحث
            </button>
          )}

          <div className="flex flex-col gap-5 sm:flex-row">
            <Cover
              url={details.coverUrl}
              alt={displayTitle(details)}
              className="h-44 w-32 shrink-0 self-start rounded-xl object-cover shadow-2xl shadow-black/50"
              iconSize={22}
            />
            <div className="min-w-0 flex-1">
              <h3 className="text-xl font-bold leading-snug text-white sm:text-2xl" dir="auto">
                {displayTitle(details)}
              </h3>
              {altTitle(details) && (
                <p className="mt-1 text-sm text-neutral-400" dir="auto">
                  {altTitle(details)}
                </p>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {formatLabel(details.format) && (
                  <span className="inline-flex h-6 items-center rounded-md bg-white px-2 text-xs font-bold text-black">
                    {formatLabel(details.format)}
                  </span>
                )}
                {statusLabel(details.status) && (
                  <span className="inline-flex h-6 items-center rounded-md bg-neutral-800 px-2 text-xs font-medium text-white">
                    {statusLabel(details.status)}
                  </span>
                )}
                {details.year && (
                  <span className="inline-flex h-6 items-center rounded-md bg-black/60 px-2 text-xs font-bold text-white">
                    {details.year}
                  </span>
                )}
                {details.totalUnits != null && (
                  <span className="inline-flex h-6 items-center rounded-md bg-black/60 px-2 text-xs font-bold text-white">
                    {details.totalUnits} {unitLabel(details.kind)}
                  </span>
                )}
                {details.score != null && (
                  <span className="inline-flex h-6 items-center rounded-md bg-black/60 px-2 text-xs font-bold text-white">
                    {details.score}%
                  </span>
                )}
              </div>
              {(details.studios[0] || details.genres.length > 0) && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {details.genres.slice(0, 6).map((genre) => (
                    <span key={genre} className="rounded-full bg-white/10 px-3 py-1 text-xs text-neutral-200">
                      {genre}
                    </span>
                  ))}
                  {details.studios[0] && (
                    <span className="text-xs text-neutral-400">{details.studios[0]}</span>
                  )}
                </div>
              )}
            </div>
          </div>

          {details.description && (
            <p className="mt-5 line-clamp-3 text-sm leading-relaxed text-neutral-300" dir="auto">
              {details.description}
            </p>
          )}

          <div className="my-5 h-px bg-neutral-800" />

          {details.inLibrary ? (
            <div className="rounded-xl border border-success/30 bg-success/10 p-4 text-sm">
              <p className="flex items-center gap-2 font-medium text-success">
                <Check size={16} /> هذا العمل موجود بالفعل في مكتبتك.
              </p>
              <div className="mt-3 flex gap-2">
                {details.libraryId && (
                  <button
                    type="button"
                    className="btn btn-primary px-4 py-2 text-xs"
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
              <h3 className="text-base font-bold text-white">المصدر: مجلد {unitPlural(details.kind)}</h3>
              <p className="mb-4 mt-1.5 text-xs leading-relaxed text-neutral-400">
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
            <div className="inline-flex rounded-lg bg-neutral-800 p-1">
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
                    'rounded-md px-5 py-2 text-sm transition-colors ' +
                    (kind === item
                      ? 'bg-white font-bold text-black'
                      : 'font-medium text-neutral-400 hover:text-white')
                  }
                >
                  {item === 'anime' ? 'أنمي' : 'مانجا'}
                </button>
              ))}
            </div>
          )}

          <div className="relative mt-4">
            <Search size={17} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={kind === 'anime' ? 'ابحث عن أنمي... مثال: Jujutsu Kaisen' : 'ابحث عن مانجا... مثال: Berserk'}
              className="field ps-10"
              aria-label="بحث AniList"
            />
          </div>

          {searching && results === null && (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-neutral-400">
              <LoaderCircle size={18} className="animate-spin text-white" />
              جارٍ البحث في AniList...
            </div>
          )}

          {searchError && (
            <p className="mt-4 rounded-lg border border-red-400/30 bg-red-950/40 px-4 py-3 text-xs font-semibold text-danger">
              {searchError}
            </p>
          )}

          {!searching && !searchError && results === null && query.trim().length < 2 && (
            <p className="mt-6 text-center text-xs leading-relaxed text-neutral-400">
              اكتب حرفين على الأقل للبحث في قاعدة بيانات AniList.
              <br />
              النتائج تشمل الأنمي والمانجا وأفلام الأنمي.
            </p>
          )}

          {results !== null && results.length === 0 && !searching && (
            <p className="mt-6 text-center text-sm text-neutral-400">
              لا توجد نتائج لـ «{query.trim()}». جرّب الاسم الياباني أو الإنجليزي.
            </p>
          )}

          {results !== null && results.length > 0 && (
            <ul className={'mt-4 grid gap-1 transition-opacity ' + (searching ? 'opacity-60' : '')}>
              {results.map((result) => (
                <li key={result.anilistId}>
                  <button
                    type="button"
                    onClick={() => handleResultClick(result)}
                    disabled={openingId !== null}
                    className="group flex w-full items-center gap-4 rounded-lg p-2.5 text-right transition-colors hover:bg-neutral-800 disabled:cursor-wait disabled:opacity-70"
                  >
                    <Cover
                      url={result.coverUrl}
                      alt={displayTitle(result)}
                      className="h-20 w-14 shrink-0 rounded-lg object-cover opacity-90 transition-opacity group-hover:opacity-100"
                      iconSize={18}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-white">{displayTitle(result)}</p>
                      {altTitle(result) && (
                        <p className="truncate text-xs text-neutral-400" dir="auto">
                          {altTitle(result)}
                        </p>
                      )}
                      <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs text-neutral-400">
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
                      <LoaderCircle size={18} className="shrink-0 animate-spin text-white" />
                    ) : result.inLibrary ? (
                      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-success/10 px-3 py-1 text-xs font-medium text-success">
                        <Check size={13} /> في المكتبة
                      </span>
                    ) : (
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-neutral-800 text-neutral-200 transition-colors group-hover:bg-white group-hover:text-black">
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
