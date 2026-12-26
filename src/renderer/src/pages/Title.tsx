import {
  ArrowRight,
  CircleAlert,
  CircleCheck,
  Clock,
  FolderOpen,
  FolderPlus,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Star,
  Trash2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { EpisodeFile, MediaKind, SourceInfo, TitleDetail } from '../../../shared/types'
import { Cover } from '../components/Cover'
import { Modal } from '../components/Modal'
import { SourceForm } from '../components/SourceForm'
import {
  altTitle,
  displayTitle,
  errorMessage,
  formatLabel,
  formatNumber,
  formatTime,
  relationLabel,
  statusLabel,
  unitLabel,
  unitPlural,
} from '../lib/format'

interface TitlePageProps {
  titleId: number
  onBack: () => void
  onOpenTitle: (titleId: number) => void
  onAddRelated: (anilistId: number, kind: MediaKind) => void
  onDeleted: () => void
  onChanged: () => void
}

type SourceModalState = { mode: 'add' } | { mode: 'edit'; source: SourceInfo } | null

export function TitlePage({
  titleId,
  onBack,
  onOpenTitle,
  onAddRelated,
  onDeleted,
  onChanged,
}: TitlePageProps) {
  const [detail, setDetail] = useState<TitleDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [descExpanded, setDescExpanded] = useState(false)
  const [sourceModal, setSourceModal] = useState<SourceModalState>(null)
  const [confirmSourceId, setConfirmSourceId] = useState<number | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [rescanning, setRescanning] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const data = await window.api.getTitle(titleId)
      setDetail(data)
      setError(null)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [titleId])

  useEffect(() => {
    setLoading(true)
    setDetail(null)
    setConfirmDelete(false)
    setConfirmSourceId(null)
    setSourceModal(null)
    setActionError(null)
    setDescExpanded(false)
    void load()
  }, [load])

  // تحديث تلقائي عند حفظ تقدم المشاهدة من المشغل أو العودة من نافذة المشغل
  useEffect(() => {
    const off = window.api.onDataChanged(() => {
      void load()
    })
    function onFocus() {
      void load()
    }
    window.addEventListener('focus', onFocus)
    return () => {
      off()
      window.removeEventListener('focus', onFocus)
    }
  }, [load])

  const progressByNumber = useMemo(() => {
    const map = new Map<number, { positionSec: number; durationSec: number | null; finished: boolean }>()
    if (!detail) return map
    for (const prog of detail.progress) map.set(prog.number, prog)
    return map
  }, [detail])

  const filesByNumber = useMemo(() => {
    const map = new Map<number, EpisodeFile[]>()
    if (!detail) return map
    for (const file of detail.files) {
      const lo = Math.ceil(file.numberFrom - 1e-9)
      const hi = Math.floor(file.numberTo + 1e-9)
      if (lo > hi) {
        const list = map.get(file.numberFrom) ?? []
        list.push(file)
        map.set(file.numberFrom, list)
        continue
      }
      for (let n = lo; n <= hi; n++) {
        const list = map.get(n) ?? []
        list.push(file)
        map.set(n, list)
      }
    }
    return map
  }, [detail])

  async function handleRescan() {
    setRescanning(true)
    setActionError(null)
    try {
      await window.api.rescan(titleId)
      await load()
      onChanged()
    } catch (err) {
      setActionError(errorMessage(err))
    } finally {
      setRescanning(false)
    }
  }

  async function handlePlay(number: number) {
    setActionError(null)
    try {
      if (detail?.kind === 'manga') await window.api.startReader(titleId, number)
      else await window.api.startPlayer(titleId, number)
    } catch (err) {
      setActionError(errorMessage(err))
    }
  }

  async function handleToggleWatched(number: number, watched: boolean) {
    setActionError(null)
    try {
      await window.api.setProgress(titleId, number, watched)
      await load()
      onChanged()
    } catch (err) {
      setActionError(errorMessage(err))
    }
  }

  async function handleRemoveSource(sourceId: number) {
    setRemoving(true)
    setActionError(null)
    try {
      await window.api.removeSource(sourceId)
      setConfirmSourceId(null)
      await load()
      onChanged()
    } catch (err) {
      setActionError(errorMessage(err))
    } finally {
      setRemoving(false)
    }
  }

  async function handleDeleteTitle() {
    setRemoving(true)
    setActionError(null)
    try {
      await window.api.removeTitle(titleId)
      onDeleted()
    } catch (err) {
      setActionError(errorMessage(err))
      setRemoving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-sm text-neutral-400">
        <LoaderCircle size={26} className="animate-spin text-white" />
        جارٍ تحميل العمل...
      </div>
    )
  }

  if (error || !detail) {
    return (
      <div className="space-y-4 py-8 text-center">
        <p className="mx-auto max-w-md rounded-xl border border-red-400/30 bg-red-950/40 px-4 py-3 text-sm font-semibold text-danger">
          {error ?? 'لم يُعثر على العمل في المكتبة.'}
        </p>
        <button type="button" onClick={onBack} className="btn btn-secondary">
          <ArrowRight size={16} />
          العودة إلى المكتبة
        </button>
      </div>
    )
  }

  const unitWord = detail.kind === 'manga' ? 'الفصل' : 'الحلقة'
  const upcomingWord = detail.kind === 'manga' ? 'لم يُنشر بعد' : 'لم يُبث بعد'
  const watchedCount = detail.progress.filter((prog) => prog.finished).length

  const nextAiringText = detail.nextAiringEpisode
    ? new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium', timeStyle: 'short' }).format(
        new Date(detail.nextAiringEpisode.airingAt * 1000),
      )
    : null

  const hasHeroImage = Boolean(detail.bannerUrl || detail.coverUrl)

  return (
    <div className="pb-4">
      <button type="button" onClick={onBack} className="btn btn-ghost -ms-2 mb-3 px-2.5 py-1.5 text-xs">
        <ArrowRight size={15} />
        العودة إلى المكتبة
      </button>

      {/* البطاقة الرئيسية (Hero) */}
      <section className="relative mb-8 overflow-hidden rounded-2xl border border-neutral-800/80 bg-neutral-950">
        <div aria-hidden className="absolute inset-0">
          {detail.bannerUrl ? (
            <img
              src={detail.bannerUrl}
              alt=""
              className="h-full w-full object-cover opacity-70"
              onError={(event) => {
                event.currentTarget.style.display = 'none'
              }}
            />
          ) : detail.coverUrl ? (
            <img
              src={detail.coverUrl}
              alt=""
              className="h-full w-full scale-110 object-cover opacity-35 blur-2xl"
              onError={(event) => {
                event.currentTarget.style.display = 'none'
              }}
            />
          ) : (
            <div className="h-full w-full bg-linear-to-br from-neutral-800 via-neutral-900 to-neutral-950" />
          )}
          {hasHeroImage && (
            <>
              <div className="absolute inset-0 bg-linear-to-l from-neutral-950 via-neutral-950/70 to-neutral-950/20" />
              <div className="absolute inset-0 bg-linear-to-t from-neutral-950 via-neutral-950/40 to-neutral-950/10" />
            </>
          )}
        </div>

        <div className="relative flex min-h-[280px] flex-col justify-end gap-6 px-6 pb-7 pt-24 sm:flex-row sm:items-end sm:px-8 lg:px-10">
          <div className="min-w-0 flex-1">
            <h1
              dir="auto"
              className="break-words text-balance text-2xl font-bold leading-tight text-white sm:text-3xl lg:text-4xl"
            >
              {displayTitle(detail)}
            </h1>
            {altTitle(detail) && (
              <p className="mt-1.5 text-sm text-neutral-300 sm:text-base" dir="auto">
                {altTitle(detail)}
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-2">
              {formatLabel(detail.format) && (
                <span className="inline-flex h-6 items-center rounded-md bg-white px-2 text-xs font-bold text-black">
                  {formatLabel(detail.format)}
                </span>
              )}
              {statusLabel(detail.status) && (
                <span className="inline-flex h-6 items-center rounded-md bg-neutral-800 px-2 text-xs font-medium text-white">
                  {statusLabel(detail.status)}
                </span>
              )}
              {detail.score != null && (
                <span className="inline-flex h-6 items-center gap-1 rounded-md bg-black/60 px-2 text-xs font-bold text-white backdrop-blur-sm">
                  <Star size={12} className="fill-white text-white" />
                  {detail.score}%
                </span>
              )}
              {detail.year && (
                <span className="inline-flex h-6 items-center rounded-md bg-black/60 px-2 text-xs font-bold text-white backdrop-blur-sm">
                  {detail.year}
                </span>
              )}
              {detail.totalUnits != null && (
                <span className="inline-flex h-6 items-center rounded-md bg-black/60 px-2 text-xs font-bold text-white backdrop-blur-sm">
                  {detail.totalUnits} {unitLabel(detail.kind)}
                </span>
              )}
            </div>

            {detail.genres.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {detail.genres.slice(0, 8).map((genre) => (
                  <span key={genre} className="rounded-full bg-white/10 px-3 py-1 text-xs text-neutral-200">
                    {genre}
                  </span>
                ))}
              </div>
            )}

            {detail.studios.length > 0 && (
              <p className="mt-3 text-xs text-neutral-400">
                الاستوديو: <span className="text-neutral-200">{detail.studios.slice(0, 2).join('، ')}</span>
              </p>
            )}

            {detail.description && (
              <div className="mt-4 max-w-3xl">
                <p
                  dir="auto"
                  className={
                    'whitespace-pre-line text-sm leading-relaxed text-neutral-300 ' +
                    (descExpanded ? '' : 'line-clamp-3')
                  }
                >
                  {detail.description}
                </p>
                <button
                  type="button"
                  onClick={() => setDescExpanded((v) => !v)}
                  className="mt-2 text-xs font-bold text-neutral-200 transition-colors hover:text-white hover:underline"
                >
                  {descExpanded ? 'عرض أقل' : 'المزيد'}
                </button>
              </div>
            )}
          </div>

          <Cover
            url={detail.coverUrl}
            alt={displayTitle(detail)}
            className="h-[220px] w-[150px] shrink-0 self-start rounded-xl object-cover opacity-95 shadow-2xl shadow-black/70 ring-1 ring-white/10 sm:self-end"
            iconSize={30}
          />
        </div>
      </section>

      {/* التنقل بين مواسم السلسلة الموجودة في المكتبة */}
      {detail.series.length > 1 && (
        <section data-testid="series-bar" className="mb-8 flex flex-wrap items-center gap-2">
          <span className="me-1 text-xs font-medium text-neutral-400">السلسلة:</span>
          {detail.series.map((member) => {
            const active = member.id === detail.id
            return (
              <button
                key={member.id}
                type="button"
                data-series-member={member.id}
                data-active={active ? '1' : '0'}
                disabled={active}
                onClick={() => onOpenTitle(member.id)}
                className={
                  'rounded-lg px-3 py-1.5 text-xs transition-colors ' +
                  (active
                    ? 'cursor-default bg-white font-bold text-black'
                    : 'bg-neutral-900 font-medium text-neutral-300 hover:bg-neutral-800 hover:text-white')
                }
              >
                {displayTitle(member)}
                {active && <span className="ms-1.5 text-[10px] font-medium text-neutral-600">الحالي</span>}
              </button>
            )
          })}
        </section>
      )}

      {/* الأزرار */}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void handleRescan()} disabled={rescanning} className="btn btn-secondary">
          <RefreshCw size={16} className={rescanning ? 'animate-spin' : ''} />
          {rescanning ? 'جارٍ الفحص...' : 'إعادة فحص'}
        </button>
        <button type="button" onClick={() => setSourceModal({ mode: 'add' })} className="btn btn-secondary">
          <FolderPlus size={16} />
          إضافة مجلد
        </button>
        <button
          type="button"
          onClick={() => setConfirmDelete(true)}
          className="btn btn-ghost ms-auto font-medium text-danger hover:bg-red-950/40 hover:text-danger"
        >
          <Trash2 size={15} />
          حذف من المكتبة
        </button>
      </div>

      {confirmDelete && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-400/30 bg-red-950/40 p-4 text-sm">
          <p>
            سيُحذف هذا العمل من المكتبة فقط.{' '}
            <span className="font-bold">ملفاتك على القرص لن تُلمس.</span>
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void handleDeleteTitle()}
              disabled={removing}
              className="btn btn-danger px-3 py-1.5 text-xs"
            >
              تأكيد الحذف
            </button>
            <button type="button" onClick={() => setConfirmDelete(false)} className="btn btn-ghost px-3 py-1.5 text-xs">
              إلغاء
            </button>
          </div>
        </div>
      )}

      {actionError && (
        <p className="mb-6 rounded-xl border border-red-400/30 bg-red-950/40 px-4 py-3 text-xs font-semibold text-danger">
          {actionError}
        </p>
      )}

      {/* السلسلة والمواسم */}
      {detail.relations.length > 0 && (
        <section className="mb-10">
          <div className="section-head">
            <div className="section-title">
              <span className="section-bar" />
              <h2>السلسلة والمواسم</h2>
            </div>
          </div>
          <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
            {detail.relations.map((relation) => (
              <div
                key={`${relation.relationType}-${relation.relatedAnilistId}`}
                className="flex w-72 shrink-0 items-center gap-3 rounded-xl border border-neutral-800/80 bg-neutral-900 p-3 transition-colors hover:bg-neutral-800/70"
              >
                <Cover
                  url={relation.coverUrl}
                  alt={displayTitle(relation)}
                  className="h-[72px] w-12 shrink-0 rounded-lg bg-neutral-800 object-cover"
                  iconSize={16}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold text-neutral-400">{relationLabel(relation.relationType)}</p>
                  <p className="line-clamp-2 text-sm font-semibold leading-snug text-white" title={displayTitle(relation)}>
                    {displayTitle(relation)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-neutral-400">
                    {[
                      relation.year,
                      formatLabel(relation.format),
                      relation.totalUnits != null ? `${relation.totalUnits} ${unitLabel(relation.kind)}` : null,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </p>
                </div>
                {relation.inLibrary && relation.libraryId ? (
                  <button
                    type="button"
                    className="btn btn-secondary shrink-0 px-3 py-1.5 text-xs"
                    onClick={() => onOpenTitle(relation.libraryId!)}
                  >
                    فتح
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary shrink-0 px-3 py-1.5 text-xs"
                    onClick={() => onAddRelated(relation.relatedAnilistId, relation.kind)}
                  >
                    <Plus size={14} />
                    إضافة
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* المصادر */}
      <section className="mb-10">
        <div className="section-head">
          <div className="section-title">
            <span className="section-bar" />
            <h2>المصادر والمجلدات</h2>
          </div>
          <button
            type="button"
            onClick={() => setSourceModal({ mode: 'add' })}
            className="btn btn-secondary shrink-0 px-3.5 py-2 text-xs"
          >
            <FolderPlus size={15} />
            إضافة مجلد
          </button>
        </div>

        {detail.sources.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-neutral-800 bg-neutral-900/40 p-6 text-sm text-neutral-400">
            لا توجد مجلدات مرتبطة بهذا العمل بعد. أضف مجلداً يحتوي على الملفات ليبدأ الفحص.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {detail.sources.map((source) => (
              <li
                key={source.id}
                className="flex flex-wrap items-center gap-4 rounded-xl border border-neutral-800/80 bg-neutral-900 p-4"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white/5 text-neutral-200">
                  <FolderOpen size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <p
                    dir="ltr"
                    title={source.folderPath}
                    className="truncate text-right text-xs font-medium text-neutral-200"
                  >
                    {source.folderPath}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-neutral-400">
                    <code
                      dir="ltr"
                      className="rounded-md bg-neutral-800 px-1.5 py-0.5 text-[11px] text-neutral-200"
                    >
                      {source.pattern || 'وضع الأفلام'}
                    </code>
                    <span>{source.matchedCount} ملف</span>
                    {source.firstExpected !== 1 && <span>أول {unitWord}: {source.firstExpected}</span>}
                    {source.numberOffset !== 0 && <span>إزاحة: {source.numberOffset}</span>}
                    {source.lastExpected != null && <span>آخر متوقع: {source.lastExpected}</span>}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {confirmSourceId === source.id ? (
                    <>
                      <button
                        type="button"
                        disabled={removing}
                        onClick={() => void handleRemoveSource(source.id)}
                        className="btn btn-danger px-3 py-1.5 text-xs"
                      >
                        تأكيد الحذف
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmSourceId(null)}
                        className="btn btn-ghost px-3 py-1.5 text-xs"
                      >
                        إلغاء
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        title="تعديل"
                        aria-label="تعديل المصدر"
                        onClick={() => setSourceModal({ mode: 'edit', source })}
                        className="grid h-9 w-9 place-items-center rounded-lg border border-neutral-700 text-neutral-300 transition-colors hover:bg-neutral-800 hover:text-white"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        title="حذف"
                        aria-label="حذف المصدر"
                        onClick={() => setConfirmSourceId(source.id)}
                        className="grid h-9 w-9 place-items-center rounded-lg border border-neutral-700 text-neutral-300 transition-colors hover:border-red-400/40 hover:bg-red-950/40 hover:text-danger"
                      >
                        <Trash2 size={15} />
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* الحلقات / الفصول */}
      <section>
        <div className="section-head mb-3">
          <div className="section-title flex-wrap">
            <span className="section-bar" />
            <h2>{unitPlural(detail.kind)}</h2>
            <span className="count-pill">متاح {detail.counts.available}</span>
            {watchedCount > 0 && (
              <span className="count-pill gap-1.5 text-success">
                <CircleCheck size={13} /> {detail.kind === 'manga' ? 'مقروءة' : 'مُشاهدة'} {watchedCount}
              </span>
            )}
            {detail.counts.missing > 0 && (
              <span className="count-pill gap-1.5 text-warning">
                <CircleAlert size={13} /> غير موجود {detail.counts.missing}
              </span>
            )}
            {detail.counts.upcoming > 0 && (
              <span className="count-pill gap-1.5 text-info">
                <Clock size={13} /> {upcomingWord} {detail.counts.upcoming}
              </span>
            )}
          </div>
        </div>
        <p className="mb-5 text-xs leading-relaxed text-neutral-400">
          اضغط على أي {unitWord} متاحة {detail.kind === 'manga' ? 'لقراءتها في القارئ' : 'للتشغيل عبر المشغل'}، أو
          استخدم زر ✓ لتعليمها {detail.kind === 'manga' ? 'كمقروءة' : 'كمُشاهدة'} يدوياً.
          {detail.marks.introStart !== null && detail.marks.introEnd !== null && (
            <span data-testid="marks-info" className="ms-1 font-medium text-neutral-200">
              • المقدمة محددة: {formatTime(detail.marks.introStart)} – {formatTime(detail.marks.introEnd)}
            </span>
          )}
        </p>

        {detail.episodes.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-neutral-800 bg-neutral-900/40 p-6 text-center text-sm leading-relaxed text-neutral-400">
            {detail.status === 'NOT_YET_RELEASED'
              ? 'لم يُطرح هذا العمل بعد، ولا توجد حلقات متوقعة معروفة.'
              : 'لا توجد حلقات معروفة بعد. أضف مجلداً يحتوي على الملفات، أو حدّد «آخر حلقة متوقعة» من تعديل المصدر.'}
          </p>
        ) : (
          <div
            data-testid="episodes-grid"
            className="grid grid-cols-[repeat(auto-fill,minmax(86px,1fr))] gap-2.5"
          >
            {detail.episodes.map((episode) => {
              if (episode.status === 'available') {
                const prog = progressByNumber.get(episode.number)
                const finished = prog?.finished ?? false
                const fraction =
                  prog && !prog.finished && prog.durationSec && prog.durationSec > 0
                    ? Math.min(1, prog.positionSec / prog.durationSec)
                    : 0
                const fileNames = (filesByNumber.get(episode.number) ?? []).map((file) => file.fileName)
                return (
                  <div key={episode.number} className="group relative">
                    <button
                      type="button"
                      data-status="available"
                      data-number={episode.number}
                      data-finished={finished ? '1' : '0'}
                      data-progress={fraction > 0 ? fraction.toFixed(3) : undefined}
                      onClick={() => void handlePlay(episode.number)}
                      title={
                        fileNames.length > 0
                          ? `${unitWord} ${formatNumber(episode.number)} — ${detail.kind === 'manga' ? 'قراءة' : 'تشغيل'}\n${fileNames.join('\n')}`
                          : `${unitWord} ${formatNumber(episode.number)} — ${detail.kind === 'manga' ? 'قراءة' : 'تشغيل'}`
                      }
                      className={
                        'group/ep relative flex h-[68px] w-full flex-col items-center justify-center overflow-hidden rounded-lg text-white transition-colors hover:bg-white hover:text-black ' +
                        (finished ? 'bg-neutral-900 ring-1 ring-inset ring-white/15' : 'bg-neutral-900')
                      }
                    >
                      <span className="text-base font-bold tabular-nums">{formatNumber(episode.number)}</span>
                      <span
                        className={
                          'mt-0.5 text-[10px] font-semibold transition-colors ' +
                          (finished
                            ? 'text-success group-hover/ep:text-neutral-700'
                            : 'text-neutral-400 group-hover/ep:text-neutral-600')
                        }
                      >
                        {finished
                          ? detail.kind === 'manga'
                            ? 'مقروء'
                            : 'مُشاهدة'
                          : fraction > 0
                            ? 'متابعة'
                            : 'متاح'}
                      </span>
                      {fraction > 0 && (
                        <span className="absolute inset-x-2 bottom-1.5 h-1 overflow-hidden rounded-full bg-white/15 group-hover/ep:bg-black/15">
                          <span
                            className="block h-full rounded-full bg-white group-hover/ep:bg-black/70"
                            style={{ width: `${fraction * 100}%` }}
                          />
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      aria-label={
                        detail.kind === 'manga'
                          ? finished
                            ? 'إلغاء تعليم كمقروء'
                            : 'تعليم كمقروء'
                          : finished
                            ? 'إلغاء تعليم المشاهدة'
                            : 'تعليم كمُشاهدة'
                      }
                      title={
                        detail.kind === 'manga'
                          ? finished
                            ? 'إلغاء تعليم كمقروء'
                            : 'تعليم كمقروء'
                          : finished
                            ? 'إلغاء تعليم المشاهدة'
                            : 'تعليم كمُشاهدة'
                      }
                      onClick={() => void handleToggleWatched(episode.number, !finished)}
                      className={
                        'absolute -start-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full border transition-all ' +
                        (finished
                          ? 'border-success/60 bg-success text-neutral-950'
                          : 'border-neutral-700 bg-neutral-900 text-neutral-500 opacity-0 hover:border-success/60 hover:text-success group-hover:opacity-100 focus-visible:opacity-100')
                      }
                    >
                      <CircleCheck size={14} />
                    </button>
                  </div>
                )
              }
              if (episode.status === 'missing') {
                return (
                  <div
                    key={episode.number}
                    data-status="missing"
                    data-number={episode.number}
                    className="flex h-[68px] flex-col items-center justify-center rounded-lg border border-dashed border-neutral-800 bg-transparent text-neutral-500"
                  >
                    <span className="text-base font-bold tabular-nums">{formatNumber(episode.number)}</span>
                    <span className="mt-0.5 text-[10px] font-semibold text-neutral-600">غير موجود</span>
                  </div>
                )
              }
              const airingNow = detail.nextAiringEpisode?.episode === episode.number
              return (
                <div
                  key={episode.number}
                  data-status="upcoming"
                  data-number={episode.number}
                  title={airingNow && nextAiringText ? `موعد البث: ${nextAiringText}` : upcomingWord}
                  className="flex h-[68px] flex-col items-center justify-center rounded-lg border border-neutral-800/70 bg-neutral-900/40 text-neutral-500"
                >
                  <span className="text-base font-bold tabular-nums">{formatNumber(episode.number)}</span>
                  <span className="mt-0.5 text-[10px] font-semibold text-info/80">قريباً</span>
                </div>
              )
            })}
          </div>
        )}

        {detail.extras.length > 0 && (
          <div className="mt-6">
            <h3 className="text-sm font-bold text-neutral-300">
              {detail.kind === 'manga' ? 'فصول إضافية' : 'حلقات إضافية'} (خارج النطاق المتوقع)
            </h3>
            <div className="mt-3 flex flex-wrap gap-2.5">
              {detail.extras.map((extra) => (
                <button
                  key={extra}
                  type="button"
                  data-extra={extra}
                  onClick={() => void handlePlay(extra)}
                  title={`${unitWord} ${formatNumber(extra)} — ${detail.kind === 'manga' ? 'قراءة' : 'تشغيل'}`}
                  className="group/ep flex h-[68px] w-[86px] flex-col items-center justify-center rounded-lg bg-neutral-900 text-white transition-colors hover:bg-white hover:text-black"
                >
                  <span className="text-base font-bold tabular-nums">{formatNumber(extra)}</span>
                  <span className="mt-0.5 text-[10px] font-semibold text-neutral-400 group-hover/ep:text-neutral-600">إضافي</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {detail.counts.missing === 0 && detail.counts.available > 0 && detail.counts.upcoming === 0 && (
          <p className="mt-5 flex items-center gap-2 text-xs font-medium text-success">
            <CircleCheck size={15} />
            كل {detail.kind === 'manga' ? 'الفصول' : 'الحلقات'} متوفرة في مكتبتك.
          </p>
        )}
      </section>

      {sourceModal && (
        <Modal
          title={sourceModal.mode === 'add' ? 'إضافة مجلد' : 'تعديل المصدر'}
          onClose={() => setSourceModal(null)}
          maxWidth="max-w-2xl"
        >
          {sourceModal.mode === 'add' ? (
            <SourceForm
              kind={detail.kind}
              submitLabel="إضافة المصدر"
              autoEndHint={detail.totalUnits ? `تلقائي (${detail.totalUnits})` : 'تلقائي'}
              onCancel={() => setSourceModal(null)}
              onSubmit={async (source) => {
                await window.api.addSource(titleId, source)
                setSourceModal(null)
                await load()
                onChanged()
              }}
            />
          ) : (
            <SourceForm
              kind={detail.kind}
              initialFolder={sourceModal.source.folderPath}
              lockFolder
              initial={{
                pattern: sourceModal.source.pattern,
                firstExpected: sourceModal.source.firstExpected,
                lastExpected: sourceModal.source.lastExpected,
                numberOffset: sourceModal.source.numberOffset,
              }}
              submitLabel="حفظ التعديلات"
              autoEndHint={detail.totalUnits ? `تلقائي (${detail.totalUnits})` : 'تلقائي'}
              onCancel={() => setSourceModal(null)}
              onSubmit={async (source) => {
                await window.api.updateSource(sourceModal.source.id, {
                  pattern: source.pattern,
                  firstExpected: source.firstExpected,
                  lastExpected: source.lastExpected,
                  numberOffset: source.numberOffset,
                })
                setSourceModal(null)
                await load()
                onChanged()
              }}
            />
          )}
        </Modal>
      )}
    </div>
  )
}
