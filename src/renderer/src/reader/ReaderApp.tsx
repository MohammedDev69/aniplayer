import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  ListVideo,
  LoaderCircle,
  Maximize2,
  Minus,
  TriangleAlert,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { ReaderCommand, ReaderState, ReaderWindowAction } from '../../../shared/types'
import { formatNumber } from '../lib/format'

function send(command: ReaderCommand): void {
  window.api.sendReaderCommand(command)
}

function winAction(action: ReaderWindowAction): void {
  window.api.readerWindowAction(action)
}

export function ReaderApp() {
  const [state, setState] = useState<ReaderState | null>(null)
  const [chaptersOpen, setChaptersOpen] = useState(false)
  const seqRef = useRef(0)
  const stateRef = useRef<ReaderState | null>(null)
  const chaptersOpenRef = useRef(false)
  chaptersOpenRef.current = chaptersOpen

  useEffect(() => {
    const accept = (next: ReaderState | null): void => {
      if (!next || next.seq < seqRef.current) return
      seqRef.current = next.seq
      stateRef.current = next
      setState(next)
    }
    const unsubscribe = window.api.onReaderEvent(accept)
    void window.api.getReaderState().then(accept).catch(() => undefined)
    return unsubscribe
  }, [])

  // إغلاق درج الفصول عند الانتقال لفصل آخر
  const chapterNumber = state?.number ?? null
  useEffect(() => {
    setChaptersOpen(false)
  }, [chapterNumber])

  // اختصارات لوحة المفاتيح
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const current = stateRef.current
      if (!current) return
      const nextKey = current.direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight'
      const prevKey = current.direction === 'rtl' ? 'ArrowRight' : 'ArrowLeft'
      if (event.key === 'd' || event.key === 'D') {
        send({ type: 'set-double', double: !current.double })
        return
      }
      if (event.key === 'Escape') {
        if (chaptersOpenRef.current) setChaptersOpen(false)
        return
      }
      if (current.status !== 'ready') return
      if (event.key === nextKey || event.key === ' ' || event.key === 'PageDown') {
        event.preventDefault()
        send({ type: 'next-page' })
      } else if (event.key === prevKey || event.key === 'PageUp') {
        event.preventDefault()
        send({ type: 'prev-page' })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  if (!state) {
    return (
      <div dir="rtl" className="flex h-screen items-center justify-center bg-bg text-neutral-400">
        <LoaderCircle className="animate-spin" />
      </div>
    )
  }

  const status = state.status
  const direction = state.direction
  const ready = status === 'ready' && state.pageCount > 0
  const visiblePages = ready
    ? state.double && state.pageCount > 1
      ? [state.page, ...(state.page + 1 < state.pageCount ? [state.page + 1] : [])]
      : [state.page]
    : []
  const pageUrl = (index: number): string => `anireader://pages/${state.sessionId}/${index}`
  const nextOnLeft = direction === 'rtl'
  const clickLeft = (): void => send({ type: nextOnLeft ? 'next-page' : 'prev-page' })
  const clickRight = (): void => send({ type: nextOnLeft ? 'prev-page' : 'next-page' })

  return (
    <div dir="rtl" className="relative flex h-screen flex-col overflow-hidden bg-bg text-ink">
      {/* الشريط العلوي */}
      <header
        className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-neutral-800/80 bg-neutral-950/90 px-3 backdrop-blur-xl"
        style={{ WebkitAppRegion: 'drag' } as CSSProperties}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-white text-black">
            <BookOpen size={15} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold leading-tight text-white">{state.titleName}</p>
            <p data-testid="reader-subtitle" className="truncate text-[10px] font-medium text-neutral-400">
              {state.number !== null ? `الفصل ${formatNumber(state.number)}` : ''}
              {ready ? ` • صفحة ${state.page + 1} من ${state.pageCount}` : ''}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1" style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}>
          <WindowButton label="تصغير" testId="reader-win-minimize" onClick={() => winAction('minimize')}>
            <Minus size={16} />
          </WindowButton>
          <WindowButton label="ملء الشاشة" testId="reader-win-fullscreen" onClick={() => winAction('toggle-fullscreen')}>
            <Maximize2 size={14} />
          </WindowButton>
          <WindowButton label="إغلاق القارئ" testId="reader-win-close" danger onClick={() => winAction('close')}>
            <X size={17} />
          </WindowButton>
        </div>
      </header>

      {/* منطقة القراءة */}
      <main className="relative min-h-0 flex-1 overflow-hidden bg-black">
        {(status === 'loading' || status === 'starting') && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-black">
            <LoaderCircle size={34} className="animate-spin text-white" />
            <div className="text-center">
              <p className="text-sm font-bold text-white">{state.titleName}</p>
              <p className="mt-1 text-xs text-neutral-400">
                جارٍ فتح الفصل {state.number !== null ? formatNumber(state.number) : ''}...
              </p>
            </div>
          </div>
        )}

        {status === 'error' && (
          <div data-testid="reader-error-panel" className="absolute inset-0 z-20 flex items-center justify-center p-6">
            <div className="w-full max-w-md rounded-2xl border border-red-400/25 bg-neutral-900 p-6 text-center shadow-2xl shadow-black/80">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-red-950/40 text-danger">
                <TriangleAlert size={26} />
              </span>
              <h2 className="mt-4 text-lg font-bold text-white">تعذّر فتح الفصل</h2>
              <p data-testid="reader-error" className="mt-2 text-sm leading-relaxed text-neutral-400">
                {state.error}
              </p>
              <div className="mt-5 flex items-center justify-center gap-2">
                <button type="button" onClick={() => setChaptersOpen(true)} className="btn btn-secondary py-2 text-xs">
                  <ListVideo size={15} />
                  قائمة الفصول
                </button>
                <button type="button" onClick={() => winAction('close')} className="btn btn-ghost py-2 text-xs">
                  إغلاق القارئ
                </button>
              </div>
            </div>
          </div>
        )}

        {ready && (
          <>
            <button
              type="button"
              data-testid="reader-zone-left"
              aria-label="منطقة النقر اليسرى"
              onClick={clickLeft}
              className="absolute inset-y-0 left-0 z-10 w-[22%] cursor-pointer focus:outline-none"
            />
            <button
              type="button"
              data-testid="reader-zone-right"
              aria-label="منطقة النقر اليمنى"
              onClick={clickRight}
              className="absolute inset-y-0 right-0 z-10 w-[22%] cursor-pointer focus:outline-none"
            />
            <div
              data-testid="reader-spread"
              data-direction={direction}
              data-double={visiblePages.length > 1 ? '1' : '0'}
              dir={direction}
              className="pointer-events-none relative z-0 flex h-full w-full items-center justify-center gap-0 px-2 py-2"
            >
              {visiblePages.map((index) => (
                <img
                  key={`${state.sessionId}-${index}`}
                  data-testid="reader-page"
                  data-page={index}
                  src={pageUrl(index)}
                  alt={`صفحة ${index + 1}`}
                  draggable={false}
                  className={'h-full select-none object-contain ' + (visiblePages.length > 1 ? 'w-1/2' : 'w-full')}
                />
              ))}
            </div>
          </>
        )}

        {ready && state.atEnd && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center">
            <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-2xl border border-neutral-800 bg-neutral-900/95 px-4 py-2.5 shadow-2xl shadow-black/80 backdrop-blur-xl">
              <span className="flex items-center gap-2 text-xs font-bold text-white">
                <CircleCheck size={15} className="text-success" />
                نهاية الفصل {state.number !== null ? formatNumber(state.number) : ''}
              </span>
              {state.nextChapter !== null ? (
                <button
                  type="button"
                  data-testid="next-chapter-end"
                  onClick={() => send({ type: 'next-chapter' })}
                  className="btn btn-primary px-3 py-1.5 text-xs"
                >
                  <ChevronLeft size={15} />
                  الفصل التالي: {formatNumber(state.nextChapter)}
                </button>
              ) : (
                <span className="text-xs text-neutral-400">لا يوجد فصل تالٍ متاح.</span>
              )}
            </div>
          </div>
        )}
      </main>

      {/* شريط التحكم السفلي */}
      <footer className="flex h-12 shrink-0 items-center gap-1 border-t border-neutral-800/80 bg-neutral-950/90 px-2.5 backdrop-blur-xl">
        <button
          type="button"
          data-testid="prev-chapter"
          aria-label="الفصل السابق"
          title="الفصل السابق"
          disabled={state.prevChapter === null}
          onClick={() => send({ type: 'prev-chapter' })}
          className="grid h-9 w-10 shrink-0 place-items-center rounded-lg text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
        >
          <span className="flex items-center">
            <ChevronRight size={17} />
            <ChevronRight size={17} className="-ms-2.5" />
          </span>
        </button>
        <button
          type="button"
          data-testid="reader-prev"
          aria-label="الصفحة السابقة"
          title="الصفحة السابقة"
          disabled={!ready || state.page <= 0}
          onClick={() => send({ type: 'prev-page' })}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-neutral-200 transition-colors hover:bg-neutral-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
        >
          {direction === 'rtl' ? <ChevronRight size={19} /> : <ChevronLeft size={19} />}
        </button>
        <span
          data-testid="page-indicator"
          className="inline-flex h-8 min-w-[74px] items-center justify-center rounded-md bg-black/60 px-2 text-center text-xs font-bold tabular-nums text-neutral-200"
        >
          {ready ? `${state.page + 1} / ${state.pageCount}` : '— / —'}
        </span>
        <button
          type="button"
          data-testid="reader-next"
          aria-label="الصفحة التالية"
          title="الصفحة التالية"
          disabled={!ready || state.atEnd}
          onClick={() => send({ type: 'next-page' })}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-neutral-200 transition-colors hover:bg-neutral-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
        >
          {direction === 'rtl' ? <ChevronLeft size={19} /> : <ChevronRight size={19} />}
        </button>
        <button
          type="button"
          data-testid="next-chapter"
          aria-label="الفصل التالي"
          title="الفصل التالي"
          disabled={state.nextChapter === null}
          onClick={() => send({ type: 'next-chapter' })}
          className="grid h-9 w-10 shrink-0 place-items-center rounded-lg text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
        >
          <span className="flex items-center">
            <ChevronLeft size={17} />
            <ChevronLeft size={17} className="-ms-2.5" />
          </span>
        </button>

        <div className="flex-1" />

        <button
          type="button"
          data-testid="mode-toggle"
          data-on={state.double ? '1' : '0'}
          aria-pressed={state.double}
          title="تبديل صفحة واحدة / صفحتين (D)"
          onClick={() => send({ type: 'set-double', double: !state.double })}
          className={
            'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ' +
            (state.double
              ? 'border-white bg-white text-black'
              : 'border-neutral-800 bg-neutral-900 text-neutral-300 hover:bg-neutral-800 hover:text-white')
          }
        >
          <BookOpen size={14} />
          {state.double ? 'صفحتان' : 'صفحة واحدة'}
        </button>
        <button
          type="button"
          data-testid="direction-toggle"
          data-direction={direction}
          title="اتجاه القراءة"
          onClick={() => send({ type: 'set-direction', direction: direction === 'rtl' ? 'ltr' : 'rtl' })}
          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-1.5 text-xs font-bold text-neutral-300 transition-colors hover:bg-neutral-800 hover:text-white"
        >
          {direction === 'rtl' ? 'يمين ← يسار' : 'يسار ← يمين'}
        </button>
        <button
          type="button"
          data-testid="chapters-button"
          aria-label="قائمة الفصول"
          title="قائمة الفصول"
          onClick={() => setChaptersOpen((open) => !open)}
          className={
            'grid h-9 w-9 place-items-center rounded-lg transition-colors hover:bg-neutral-800 hover:text-white ' +
            (chaptersOpen ? 'bg-white text-black' : 'text-neutral-400')
          }
        >
          <ListVideo size={18} />
        </button>
      </footer>

      {/* درج الفصول */}
      <aside
        data-testid="chapters-drawer"
        data-open={chaptersOpen ? '1' : '0'}
        aria-hidden={!chaptersOpen}
        className={
          'absolute bottom-12 start-0 top-12 z-30 flex w-[min(360px,86vw)] flex-col border-e border-neutral-800 bg-neutral-950/95 shadow-2xl shadow-black/80 backdrop-blur-xl transition-transform duration-200 ' +
          (chaptersOpen ? 'translate-x-0' : 'pointer-events-none translate-x-full')
        }
      >
        <div className="flex items-center justify-between border-b border-neutral-800 px-4 py-3">
          <h2 className="text-sm font-bold text-white">الفصول</h2>
          <button
            type="button"
            data-testid="drawer-close"
            aria-label="إغلاق القائمة"
            onClick={() => setChaptersOpen(false)}
            className="icon-btn h-8 w-8"
          >
            <X size={16} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          <div className="grid grid-cols-5 gap-2">
            {state.chapters.map((chapter) => {
              const available = chapter.status === 'available'
              const fraction =
                chapter.current && chapter.pageCount && chapter.pageCount > 0 && !chapter.finished
                  ? Math.min(1, (chapter.page + 1) / chapter.pageCount)
                  : 0
              return (
                <button
                  key={chapter.number}
                  type="button"
                  data-chapter={chapter.number}
                  data-ch-status={chapter.status}
                  data-current={chapter.current ? '1' : '0'}
                  data-finished={chapter.finished ? '1' : '0'}
                  disabled={!available}
                  onClick={() => {
                    if (!chapter.current) send({ type: 'play-chapter', number: chapter.number })
                    setChaptersOpen(false)
                  }}
                  className={
                    'relative flex h-[58px] flex-col items-center justify-center rounded-lg transition-colors ' +
                    (chapter.current
                      ? 'bg-white text-black'
                      : available
                        ? chapter.finished
                          ? 'bg-neutral-900 text-white ring-1 ring-inset ring-white/15 hover:bg-neutral-800'
                          : 'bg-neutral-900 text-white hover:bg-neutral-800'
                        : 'cursor-default border border-dashed border-neutral-800 bg-transparent text-neutral-600')
                  }
                >
                  <span className="text-sm font-bold tabular-nums">{formatNumber(chapter.number)}</span>
                  <span className={'mt-0.5 text-[9px] font-semibold ' + (chapter.current ? 'text-neutral-600' : !available ? 'text-neutral-600' : chapter.finished ? 'text-success' : 'text-neutral-400')}>
                    {chapter.finished && !chapter.current
                      ? 'مقروء'
                      : available
                        ? chapter.current
                          ? 'قيد القراءة'
                          : 'متاح'
                        : chapter.status === 'missing'
                          ? 'غير موجود'
                          : 'قريباً'}
                  </span>
                  {fraction > 0 && !chapter.current && (
                    <span className="absolute inset-x-2 bottom-1 h-0.5 overflow-hidden rounded-full bg-white/15">
                      <span className="block h-full rounded-full bg-white" style={{ width: `${fraction * 100}%` }} />
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </aside>
    </div>
  )
}

function WindowButton({
  label,
  testId,
  danger,
  onClick,
  children,
}: {
  label: string
  testId: string
  danger?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-label={label}
      title={label}
      onClick={onClick}
      className={
        'grid h-8 w-9 place-items-center rounded-lg text-neutral-400 transition-colors ' +
        (danger ? 'hover:bg-red-500/80 hover:text-white' : 'hover:bg-neutral-800 hover:text-white')
      }
    >
      {children}
    </button>
  )
}
