import { FolderOpen, LoaderCircle, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { MediaKind, PreviewResult, SourceInput } from '../../../shared/types'
import { errorMessage, formatBytes, formatNumber } from '../lib/format'

interface SourceFormProps {
  kind?: MediaKind
  initialFolder?: string
  initial?: Partial<Pick<SourceInput, 'pattern' | 'firstExpected' | 'lastExpected' | 'numberOffset'>>
  lockFolder?: boolean
  submitLabel: string
  autoEndHint?: string
  onSubmit: (source: SourceInput) => Promise<void>
  onCancel?: () => void
}

function parseInteger(value: string): number | null {
  const trimmed = value.trim()
  if (!/^-?\d+$/.test(trimmed)) return null
  const n = Number(trimmed)
  return Number.isSafeInteger(n) ? n : null
}

export function SourceForm({
  kind = 'anime',
  initialFolder,
  initial,
  lockFolder = false,
  submitLabel,
  autoEndHint,
  onSubmit,
  onCancel,
}: SourceFormProps) {
  const isManga = kind === 'manga'
  const unit = isManga ? 'فصل' : 'حلقة'
  const units = isManga ? 'فصول' : 'حلقات'
  const unitCap = isManga ? 'الفصل' : 'الحلقة'
  const firstLabel = isManga ? 'أول فصل متوقع' : 'أول حلقة متوقعة'
  const lastLabel = isManga ? 'آخر فصل متوقع' : 'آخر حلقة متوقعة'
  const [folderPath, setFolderPath] = useState(initialFolder ?? '')
  const [pattern, setPattern] = useState(initial?.pattern ?? '')
  const [firstExpected, setFirstExpected] = useState(String(initial?.firstExpected ?? 1))
  const [lastExpected, setLastExpected] = useState(
    initial?.lastExpected != null ? String(initial.lastExpected) : '',
  )
  const [numberOffset, setNumberOffset] = useState(String(initial?.numberOffset ?? 0))

  const [preview, setPreview] = useState<PreviewResult | null>(null)
  const [previewBusy, setPreviewBusy] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [autoFailed, setAutoFailed] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const pendingAutoRef = useRef(false)
  const reqIdRef = useRef(0)

  function applyFolder(next: string) {
    pendingAutoRef.current = true
    setAutoFailed(false)
    setFolderPath(next)
  }

  async function handlePickFolder() {
    try {
      const picked = await window.api.pickFolder()
      if (picked) applyFolder(picked)
    } catch (error) {
      setPreviewError(errorMessage(error))
    }
  }

  useEffect(() => {
    const folder = folderPath.trim()
    const reqId = ++reqIdRef.current
    if (!folder) {
      setPreview(null)
      setPreviewError(null)
      setAutoFailed(false)
      setPreviewBusy(false)
      return
    }
    const offsetValue = parseInteger(numberOffset) ?? 0
    setPreviewBusy(true)
    const timer = setTimeout(async () => {
      try {
        if (pendingAutoRef.current) {
          const res = await window.api.previewSource({ folderPath: folder, kind })
          if (reqId !== reqIdRef.current) return
          pendingAutoRef.current = false
          setAutoFailed(res.suggestedPattern === null)
          setPreview(res)
          setPreviewError(null)
          if (res.suggestedPattern !== null) setPattern(res.suggestedPattern)
        } else {
          const res = await window.api.previewSource({ folderPath: folder, pattern, numberOffset: offsetValue, kind })
          if (reqId !== reqIdRef.current) return
          setPreview(res)
          setPreviewError(null)
        }
      } catch (error) {
        if (reqId !== reqIdRef.current) return
        setPreviewError(errorMessage(error))
      } finally {
        if (reqId === reqIdRef.current) setPreviewBusy(false)
      }
    }, 350)
    return () => clearTimeout(timer)
  }, [folderPath, pattern, numberOffset, kind])

  const firstNum = parseInteger(firstExpected)
  const offsetNum = parseInteger(numberOffset)
  const lastTrimmed = lastExpected.trim()
  const lastNum = lastTrimmed === '' ? null : parseInteger(lastExpected)

  let fieldsError: string | null = null
  if (firstNum === null || firstNum < 1) fieldsError = `${firstLabel}: يجب إدخال رقم صحيح (1 أو أكثر).`
  else if (offsetNum === null) fieldsError = 'إزاحة الترقيم يجب أن تكون رقماً صحيحاً.'
  else if (lastTrimmed !== '' && lastNum === null) fieldsError = `${lastLabel}: يجب إدخال رقم صحيح.`
  else if (lastNum !== null && lastNum < firstNum) fieldsError = `${lastLabel} يجب أن تكون أكبر من أو تساوي ${firstLabel}.`

  const canSubmit =
    !submitting &&
    !previewBusy &&
    folderPath.trim() !== '' &&
    preview !== null &&
    preview.folderExists &&
    !preview.patternError &&
    !autoFailed &&
    fieldsError === null

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!canSubmit || firstNum === null || offsetNum === null) return
    setSubmitError(null)
    setSubmitting(true)
    try {
      await onSubmit({
        folderPath: folderPath.trim(),
        pattern: pattern.trim(),
        firstExpected: firstNum,
        lastExpected: lastNum,
        numberOffset: offsetNum,
      })
    } catch (error) {
      setSubmitError(errorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="mb-2 block text-xs font-medium text-neutral-300">مجلد {units}</label>
        <div className="flex gap-2">
          <input
            dir="ltr"
            value={folderPath}
            onChange={(event) => applyFolder(event.target.value)}
            disabled={lockFolder}
            placeholder={isManga ? 'E:\\Manga\\Series' : 'E:\\Anime\\Show\\Season 1'}
            className="field flex-1 text-left"
            aria-label={isManga ? 'مسار مجلد الفصول' : 'مسار مجلد الحلقات'}
          />
          {!lockFolder && (
            <button type="button" onClick={() => void handlePickFolder()} className="btn btn-secondary h-11 shrink-0">
              <FolderOpen size={16} />
              اختيار مجلد
            </button>
          )}
        </div>
      </div>

      <div>
        <label className="mb-2 block text-xs font-medium text-neutral-300">نمط التسمية</label>
        <input
          dir="ltr"
          value={pattern}
          onChange={(event) => {
            setAutoFailed(false)
            setPattern(event.target.value)
          }}
          placeholder={isManga ? 'Ch {n}' : 'EP {n}'}
          className="field text-left font-medium"
          aria-label="نمط التسمية"
        />
        {isManga ? (
          <p className="mt-2 text-[11px] leading-relaxed text-neutral-400">
            <code dir="ltr" className="rounded bg-neutral-800 px-1 text-neutral-200">{'{n}'}</code> = رقم الفصل (مثال:{' '}
            <code dir="ltr" className="rounded bg-neutral-800 px-1 text-neutral-200">{'Ch {n}'}</code> أو{' '}
            <code dir="ltr" className="rounded bg-neutral-800 px-1 text-neutral-200">{'Chapter {n}'}</code>). المدعوم: ملفات CBZ
            وZIP ومجلدات الصور. اتركه فارغاً لمجلد فصل واحد: الوحدة = الفصل 1.
          </p>
        ) : (
          <p className="mt-2 text-[11px] leading-relaxed text-neutral-400">
            <code dir="ltr" className="rounded bg-neutral-800 px-1 text-neutral-200">{'{n}'}</code> = رقم الحلقة (مثال:{' '}
            <code dir="ltr" className="rounded bg-neutral-800 px-1 text-neutral-200">{'EP {n}'}</code> أو{' '}
            <code dir="ltr" className="rounded bg-neutral-800 px-1 text-neutral-200">{'S{season}E{n}'}</code>). اتركه فارغاً
            لمجلد فيلم واحد: كل ملف = الحلقة 1.
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label className="mb-2 block text-xs font-medium text-neutral-300">{firstLabel}</label>
          <input
            type="number"
            min={1}
            dir="ltr"
            value={firstExpected}
            onChange={(event) => setFirstExpected(event.target.value)}
            className="field text-left"
            aria-label={firstLabel}
          />
        </div>
        <div>
          <label className="mb-2 block text-xs font-medium text-neutral-300">{lastLabel} (اختياري)</label>
          <input
            type="number"
            min={1}
            dir="ltr"
            value={lastExpected}
            onChange={(event) => setLastExpected(event.target.value)}
            placeholder={autoEndHint ?? 'تلقائي'}
            className="field text-left"
            aria-label={lastLabel}
          />
        </div>
        <div>
          <label className="mb-2 block text-xs font-medium text-neutral-300">إزاحة الترقيم</label>
          <input
            type="number"
            dir="ltr"
            value={numberOffset}
            onChange={(event) => setNumberOffset(event.target.value)}
            className="field text-left"
            title={`تُطرح من رقم الملف: ملف 13 مع إزاحة 12 يصبح ${unitCap} 1`}
            aria-label="إزاحة الترقيم"
          />
        </div>
      </div>
      {fieldsError && <p className="text-xs font-semibold text-warning">{fieldsError}</p>}

      {folderPath.trim() !== '' && (
        <div className="rounded-xl border border-neutral-800 bg-neutral-950/60 p-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="chip">{isManga ? 'ملفات الفصول' : 'ملفات الفيديو'}: {preview?.totalVideos ?? '…'}</span>
            {preview && (
              <>
                <span className="chip text-success">
                  مطابق: {preview.matchedCount}
                </span>
                {preview.unmatchedCount > 0 && (
                  <span className="chip text-warning">
                    غير مطابق: {preview.unmatchedCount}
                  </span>
                )}
              </>
            )}
            {previewBusy && <LoaderCircle size={15} className="animate-spin text-neutral-300" />}
          </div>

          {previewError && <p className="mt-3 text-xs font-semibold text-danger">{previewError}</p>}

          {preview && !preview.folderExists && (
            <p className="mt-3 flex items-center gap-2 text-xs font-semibold text-warning">
              <TriangleAlert size={15} /> المجلد غير موجود أو لا يمكن قراءته.
            </p>
          )}

          {preview && preview.folderExists && (
            <div className="mt-3 space-y-2">
              {autoFailed && (
                <p className="flex items-start gap-2 text-xs leading-relaxed text-warning">
                  <TriangleAlert size={15} className="mt-0.5 shrink-0" />
                  لم أتعرف على النمط تلقائياً. اكتب النمط يدوياً (مثل{' '}
                  <code dir="ltr">{isManga ? 'Ch {n}' : 'EP {n}'}</code>)، أو اتركه فارغاً إن كانت كل
                  الوحدات في المجلد {isManga ? 'لفصل واحد (الوحدة = الفصل 1)' : 'لفيلم واحد (كل ملف = الحلقة 1)'}.
                </p>
              )}
              {preview.patternError && <p className="text-xs font-semibold text-danger">{preview.patternError}</p>}
              {!preview.patternError && preview.totalVideos === 0 && (
                <p className="text-xs text-neutral-400">
                  {isManga
                    ? 'لا توجد ملفات CBZ/ZIP أو مجلدات صور في هذا المجلد.'
                    : 'لا توجد ملفات فيديو في هذا المجلد.'}
                </p>
              )}
              {!preview.patternError && preview.movieMode && preview.totalVideos > 0 && (
                <p
                  className={
                    'flex items-start gap-2 text-xs leading-relaxed ' +
                    (preview.totalVideos > 1 ? 'text-warning' : 'text-neutral-400')
                  }
                >
                  {preview.totalVideos > 1 ? (
                    <>
                      <TriangleAlert size={15} className="mt-0.5 shrink-0" />
                      {isManga
                        ? 'النمط بلا {n}: كل الوحدات المطابقة ستُعتبر الفصل 1.'
                        : 'النمط بلا {n}: كل الملفات المطابقة ستُعتبر الحلقة 1 (وضع الأفلام).'}
                    </>
                  ) : isManga ? (
                    'وحدة واحدة: تُعتبر الفصل 1.'
                  ) : (
                    'وضع الأفلام: الملف يُعتبر الحلقة 1.'
                  )}
                </p>
              )}
              {preview.duplicates.length > 0 && (
                <p className="flex items-start gap-2 text-xs leading-relaxed text-warning">
                  <TriangleAlert size={15} className="mt-0.5 shrink-0" />
                  أكثر من ملف لنفس الرقم: {preview.duplicates.map(formatNumber).join('، ')}
                </p>
              )}
              {!preview.patternError && preview.files.length > 0 && (
                <ul className="max-h-48 space-y-1 overflow-y-auto pe-1">
                  {preview.files.map((file, index) => (
                    <li
                      key={`${file.name}-${index}`}
                      className="flex items-center justify-between gap-3 rounded-md px-2 py-1 text-[11px] odd:bg-white/5"
                    >
                      <span dir="ltr" title={file.name} className="min-w-0 flex-1 truncate text-right text-neutral-400">
                        {file.name}
                      </span>
                      <span className="shrink-0 text-neutral-500">{formatBytes(file.sizeBytes)}</span>
                      {file.matched ? (
                        <span className="shrink-0 font-bold text-white">
                          {unitCap}{' '}
                          {file.numberTo != null && file.number != null && file.numberTo > file.number
                            ? `${formatNumber(file.number)}–${formatNumber(file.numberTo)}`
                            : formatNumber(file.number ?? 0)}
                        </span>
                      ) : (
                        <span className="shrink-0 font-semibold text-warning/80">غير مطابق</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {preview.truncated && (
                <p className="text-[11px] text-neutral-400">تُعرض أول {preview.files.length} ملف من {preview.totalVideos}.</p>
              )}
            </div>
          )}
        </div>
      )}

      {submitError && (
        <p className="rounded-lg border border-red-400/30 bg-red-950/40 px-3.5 py-2.5 text-xs font-semibold text-danger">
          {submitError}
        </p>
      )}

      <div className="flex items-center justify-end gap-2 pt-1">
        {onCancel && (
          <button type="button" onClick={onCancel} className="btn btn-ghost">
            إلغاء
          </button>
        )}
        <button type="submit" disabled={!canSubmit} className="btn btn-primary">
          {submitting && <LoaderCircle size={16} className="animate-spin" />}
          {submitLabel}
        </button>
      </div>
    </form>
  )
}
