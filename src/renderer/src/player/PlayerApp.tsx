import {
  AudioLines,
  Bookmark,
  Captions,
  Check,
  ChevronLeft,
  ChevronRight,
  Gauge,
  ListVideo,
  LoaderCircle,
  Maximize2,
  Minus,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipForward,
  TriangleAlert,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { PlayerCommand, PlayerState, PlayerTrack, PlayerWindowAction } from '../../../shared/types'
import { formatNumber, formatTime, unitLabel } from '../lib/format'

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]
const DELAY_STEP = 0.1

function send(command: PlayerCommand): void {
  window.api.sendPlayerCommand(command)
}

function winAction(action: PlayerWindowAction): void {
  window.api.playerWindowAction(action)
}

function trackLabel(track: PlayerTrack, index: number): string {
  const parts: string[] = []
  if (track.title) parts.push(track.title)
  if (track.lang) parts.push(`(${track.lang})`)
  if (track.codec && parts.length === 0) parts.push(track.codec)
  return parts.length > 0 ? parts.join(' ') : `المسار ${index + 1}`
}

export function PlayerApp() {
  const [state, setState] = useState<PlayerState | null>(null)
  const [controlsVisible, setControlsVisible] = useState(true)
  const [episodesOpen, setEpisodesOpen] = useState(false)
  const [menu, setMenu] = useState<'audio' | 'subs' | 'marks' | 'speed' | null>(null)
  const [marksError, setMarksError] = useState<string | null>(null)
  const [seeking, setSeeking] = useState<number | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const seqRef = useRef(0)
  const hideTimer = useRef<number | null>(null)
  const toastTimerRef = useRef<number | null>(null)
  const toastShownRef = useRef<string | null>(null)
  const stateRef = useRef<PlayerState | null>(null)

  // استقبال حالة المشغل من العملية الرئيسية
  useEffect(() => {
    const accept = (next: PlayerState | null): void => {
      if (!next || next.seq < seqRef.current) return
      seqRef.current = next.seq
      stateRef.current = next
      setState(next)
    }
    const unsubscribe = window.api.onPlayerEvent(accept)
    void window.api.getPlayerState().then(accept).catch(() => undefined)
    return unsubscribe
  }, [])

  const stateNow = state
  const status = stateNow?.status ?? 'starting'
  const duration = stateNow?.duration ?? null
  const position = seeking ?? stateNow?.position ?? 0
  const isPlaying = status === 'playing' && !stateNow?.paused
  const pinned = !isPlaying || episodesOpen || menu !== null || seeking !== null
  const progressPct = duration && duration > 0 ? Math.min(100, Math.max(0, (position / duration) * 100)) : 0
  const marks = stateNow?.marks ?? { introStart: null, introEnd: null }
  const introActive =
    marks.introStart !== null &&
    marks.introEnd !== null &&
    (status === 'playing' || status === 'paused') &&
    position >= marks.introStart &&
    position < marks.introEnd - 1

  const pinnedRef = useRef(pinned)
  pinnedRef.current = pinned

  const wake = useCallback(() => {
    setControlsVisible(true)
    if (hideTimer.current !== null) window.clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => {
      if (!pinnedRef.current) setControlsVisible(false)
    }, 2800)
  }, [])

  useEffect(() => {
    if (hideTimer.current !== null) {
      window.clearTimeout(hideTimer.current)
      hideTimer.current = null
    }
    if (pinned) setControlsVisible(true)
    else wake()
  }, [pinned, wake, stateNow?.number, status])

  useEffect(() => {
    return () => {
      if (hideTimer.current !== null) window.clearTimeout(hideTimer.current)
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
    }
  }, [])

  // رسالة الاستكمال عند بدء التشغيل — مؤقّت مستقل كي لا تُلغيه تحديثات الحالة المستمرة
  const resumeToastKey =
    stateNow && stateNow.status === 'playing' && stateNow.resumedFrom !== null
      ? `${stateNow.titleId}:${stateNow.number}:${stateNow.resumedFrom}`
      : null
  const resumeFrom = stateNow?.resumedFrom ?? null
  useEffect(() => {
    if (!resumeToastKey || resumeFrom === null) return
    if (toastShownRef.current === resumeToastKey) return
    toastShownRef.current = resumeToastKey
    setToast(`تم الاستكمال من ${formatTime(resumeFrom)}`)
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null
      setToast(null)
    }, 4000)
  }, [resumeToastKey, resumeFrom])

  // اختصارات لوحة المفاتيح
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      const current = stateRef.current
      if (!current) return
      switch (event.key) {
        case ' ':
          event.preventDefault()
          send({ type: 'toggle-pause' })
          break
        case 'ArrowLeft':
          event.preventDefault()
          send({ type: 'seek-by', delta: -5 })
          break
        case 'ArrowRight':
          event.preventDefault()
          send({ type: 'seek-by', delta: 5 })
          break
        case 'ArrowUp':
          event.preventDefault()
          send({ type: 'set-volume', volume: Math.min(100, current.volume + 5) })
          break
        case 'ArrowDown':
          event.preventDefault()
          send({ type: 'set-volume', volume: Math.max(0, current.volume - 5) })
          break
        case 'm':
        case 'M':
          send({ type: 'toggle-mute' })
          break
        case 'f':
        case 'F':
          winAction('toggle-fullscreen')
          break
        case 'n':
        case 'N':
          if (current.nextNumber !== null) send({ type: 'next' })
          break
        case 's':
        case 'S': {
          const currentMarks = current.marks
          if (
            (current.status === 'playing' || current.status === 'paused') &&
            currentMarks.introStart !== null &&
            currentMarks.introEnd !== null &&
            current.position >= currentMarks.introStart &&
            current.position < currentMarks.introEnd - 1
          ) {
            send({ type: 'seek', position: currentMarks.introEnd })
          }
          break
        }
        case 'Escape':
          if (menu) {
            setMenu(null)
            setMarksError(null)
          } else if (episodesOpen) setEpisodesOpen(false)
          else if (current.fullscreen) winAction('toggle-fullscreen')
          break
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [menu, episodesOpen])

  // تمرير قائمة الحلقات إلى الحلقة الحالية عند فتحها
  useEffect(() => {
    if (!episodesOpen) return
    const current = document.querySelector('[data-testid="episodes-drawer"] [data-current="1"]')
    current?.scrollIntoView({ block: 'nearest' })
  }, [episodesOpen])

  function finishSeek(blur?: () => void) {
    if (seeking === null) {
      blur?.()
      return
    }
    const value = seeking
    setSeeking(null)
    send({ type: 'seek', position: value })
    blur?.()
  }

  if (!stateNow) {
    return <div dir="rtl" className="player-root bg-neutral-950" />
  }

  const chromeVisible = controlsVisible || pinned
  const unit = unitLabel(stateNow.kind)
  const canControl = status === 'playing' || status === 'paused' || status === 'ended'
  const showBackdrop = status === 'starting' || status === 'loading'
  const hasSubs = stateNow.subTracks.length > 0
  const hasAudio = stateNow.audioTracks.length > 0
  const availableCount = stateNow.episodes.filter((ep) => ep.status === 'available').length

  function roundTenth(value: number): number {
    return Math.round(Math.max(0, value) * 10) / 10
  }

  function handleMarkStart(): void {
    if (!stateNow) return
    const start = roundTenth(stateNow.position)
    const end =
      stateNow.marks.introEnd !== null && stateNow.marks.introEnd >= start + 2
        ? stateNow.marks.introEnd
        : null
    setMarksError(null)
    send({ type: 'set-marks', introStart: start, introEnd: end })
  }

  function handleMarkEnd(): void {
    if (!stateNow) return
    const end = roundTenth(stateNow.position)
    const start = stateNow.marks.introStart
    if (start !== null && end - start < 2) {
      setMarksError('نهاية المقدمة يجب أن تكون بعد بدايتها بثانيتين على الأقل. حرّك التشغيل للأمام ثم أعد المحاولة.')
      return
    }
    setMarksError(null)
    send({ type: 'set-marks', introStart: start, introEnd: end })
  }

  function handleMarkClear(): void {
    setMarksError(null)
    send({ type: 'set-marks', introStart: null, introEnd: null })
  }

  return (
    <div
      dir="rtl"
      className={'player-root ' + (chromeVisible ? '' : 'hide-cursor')}
      onMouseMove={() => {
        if (!pinnedRef.current) wake()
      }}
    >
      {/* خلفية معتمة أثناء التحميل (الفيديو يرسمها mpv خلف الطبقة عند التشغيل) */}
      {showBackdrop && (
        <div className="absolute inset-0 z-0 flex flex-col items-center justify-center gap-4 bg-neutral-950">
          <LoaderCircle size={34} className="animate-spin text-white" />
          <div className="text-center">
            <p className="text-sm font-bold text-white">{stateNow.titleName}</p>
            <p className="mt-1 text-xs text-neutral-400">
              جارٍ تحميل {unit} {stateNow.number !== null ? formatNumber(stateNow.number) : ''}...
            </p>
          </div>
        </div>
      )}

      {/* خطأ */}
      {status === 'error' && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-neutral-950 p-6">
          <div className="w-full max-w-lg rounded-2xl border border-red-400/25 bg-neutral-900/95 p-6 text-center shadow-2xl shadow-black/80">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-red-950/40 text-danger">
              <TriangleAlert size={26} />
            </span>
            <h2 className="mt-4 text-lg font-bold text-white">تعذّر تشغيل المشغّل</h2>
            <p className="mt-2 text-sm leading-relaxed text-neutral-400">{stateNow.error}</p>
            {stateNow.errorCode === 'mpv-missing' && (
              <code
                dir="ltr"
                className="mt-3 inline-block rounded-lg bg-neutral-800 px-4 py-2 text-xs text-neutral-200"
              >
                npm run setup:mpv
              </code>
            )}
            <div className="mt-5 flex items-center justify-center gap-2">
              <button type="button" data-testid="error-close" onClick={() => winAction('close')} className="btn btn-secondary">
                إغلاق المشغل
              </button>
            </div>
          </div>
        </div>
      )}

      {/* نهاية الحلقة */}
      {status === 'ended' && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/60 p-6">
          <div className="w-full max-w-md rounded-2xl border border-neutral-800 bg-neutral-900/95 p-6 text-center shadow-2xl shadow-black/80">
            <h2 className="text-xl font-bold text-white">
              انتهت {unit} {stateNow.number !== null ? formatNumber(stateNow.number) : ''}
            </h2>
            <p className="mt-2 text-sm text-neutral-400">
              {stateNow.nextNumber !== null
                ? 'هل تريد المتابعة إلى التالية؟'
                : `لا توجد ${stateNow.kind === 'manga' ? 'فصول' : 'حلقات'} تالية متاحة في مكتبتك.`}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              {stateNow.nextNumber !== null && (
                <button type="button" data-testid="ended-next" onClick={() => send({ type: 'next' })} className="btn btn-primary">
                  <Play size={16} className="fill-black" />
                  {unit} التالية: {formatNumber(stateNow.nextNumber)}
                </button>
              )}
              <button type="button" data-testid="ended-replay" onClick={() => send({ type: 'replay' })} className="btn btn-secondary">
                <RotateCcw size={15} />
                إعادة
              </button>
              <button type="button" onClick={() => winAction('close')} className="btn btn-ghost">
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* رسالة مؤقتة */}
      {toast && (
        <div className="pointer-events-none absolute inset-x-0 top-16 z-30 flex justify-center">
          <div className="rounded-xl bg-neutral-800 px-4 py-2.5 text-xs font-medium text-neutral-200 shadow-2xl shadow-black/80">
            {toast}
          </div>
        </div>
      )}

      {/* الشريط العلوي */}
      <header
        className={
          'absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 bg-linear-to-b from-black/90 via-black/50 to-transparent px-4 pb-10 pt-3 transition-opacity duration-200 ' +
          (chromeVisible ? 'opacity-100' : 'pointer-events-none opacity-0')
        }
        style={{ WebkitAppRegion: 'drag' } as CSSProperties}
      >
        <div className="min-w-0">
          <p className="text-[10px] font-bold text-neutral-300">تشاهد الآن</p>
          <p className="mt-0.5 flex min-w-0 items-baseline gap-1.5 text-sm font-bold text-white drop-shadow">
            <span className="truncate">{stateNow.titleName}</span>
            <span className="shrink-0 font-medium text-neutral-300">
              {unit} {stateNow.number !== null ? formatNumber(stateNow.number) : ''}
            </span>
          </p>
          {stateNow.fileName && (
            <p dir="ltr" className="mt-0.5 max-w-[46vw] truncate text-left text-[11px] text-neutral-400">
              {stateNow.fileName}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1" style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}>
          <WindowButton label="تصغير" testId="win-minimize" onClick={() => winAction('minimize')}>
            <Minus size={16} />
          </WindowButton>
          <WindowButton
            label={stateNow.fullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}
            testId="win-fullscreen"
            onClick={() => winAction('toggle-fullscreen')}
          >
            {stateNow.fullscreen ? <Maximize2 size={14} className="rotate-45" /> : <Maximize2 size={15} />}
          </WindowButton>
          <WindowButton label="إغلاق المشغل" testId="win-close" danger onClick={() => winAction('close')}>
            <X size={17} />
          </WindowButton>
        </div>
      </header>

      {/* قائمة الحلقات الجانبية */}
      <aside
        data-testid="episodes-drawer"
        data-open={episodesOpen ? '1' : '0'}
        className={
          'absolute inset-y-0 start-0 z-30 flex w-[min(380px,88vw)] flex-col border-e border-neutral-800 bg-neutral-950/95 backdrop-blur-xl transition-transform duration-200 ' +
          (episodesOpen ? 'translate-x-0' : 'pointer-events-none translate-x-full')
        }
        aria-hidden={!episodesOpen}
        style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
      >
        <div className="flex items-center justify-between border-b border-neutral-800 px-4 py-4">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-white">{stateNow.kind === 'manga' ? 'الفصول' : 'الحلقات'}</h2>
            <p className="mt-0.5 truncate text-[11px] text-neutral-400">{stateNow.titleName}</p>
          </div>
          <button
            type="button"
            data-testid="drawer-close"
            aria-label="إغلاق القائمة"
            onClick={() => setEpisodesOpen(false)}
            className="icon-btn h-9 w-9"
          >
            <X size={17} />
          </button>
        </div>
        <div className="drawer-scroll min-h-0 flex-1 overflow-y-auto p-3">
          <div className="grid grid-cols-5 gap-2">
            {stateNow.episodes.map((episode) => {
              const isCurrent = episode.number === stateNow.number
              const available = episode.status === 'available'
              const fraction =
                episode.durationSec && episode.durationSec > 0 && episode.positionSec > 0 && !episode.finished
                  ? Math.min(1, episode.positionSec / episode.durationSec)
                  : 0
              return (
                <button
                  key={episode.number}
                  type="button"
                  data-episode={episode.number}
                  data-ep-status={episode.status}
                  data-current={isCurrent ? '1' : '0'}
                  data-finished={episode.finished ? '1' : '0'}
                  disabled={!available}
                  onClick={() => {
                    if (!isCurrent) send({ type: 'play-episode', number: episode.number })
                    setEpisodesOpen(false)
                  }}
                  className={
                    'relative flex h-[62px] flex-col items-center justify-center rounded-lg transition-colors ' +
                    (isCurrent
                      ? 'bg-white text-black'
                      : available
                        ? episode.finished
                          ? 'bg-neutral-900 text-white ring-1 ring-inset ring-white/15 hover:bg-neutral-800'
                          : 'bg-neutral-900 text-white hover:bg-neutral-800'
                        : 'cursor-default border border-dashed border-neutral-800 bg-transparent text-neutral-600')
                  }
                >
                  <span className="text-sm font-bold tabular-nums">{formatNumber(episode.number)}</span>
                  <span className={'mt-0.5 text-[9px] font-semibold ' + (isCurrent ? 'text-neutral-600' : !available ? 'text-neutral-600' : episode.finished ? 'text-success' : 'text-neutral-400')}>
                    {episode.finished && !isCurrent ? 'مُشاهدة' : available ? (isCurrent ? 'يعمل الآن' : 'متاح') : episode.status === 'missing' ? 'غير موجود' : 'قريباً'}
                  </span>
                  {fraction > 0 && !isCurrent && (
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

      {/* زر تخطي المقدمة */}
      {introActive && marks.introEnd !== null && (
        <button
          type="button"
          data-testid="skip-intro"
          onClick={() => send({ type: 'seek', position: marks.introEnd! })}
          className="absolute bottom-28 start-4 z-20 inline-flex items-center gap-2 rounded-lg border border-white/15 bg-black/70 px-4 py-2.5 text-xs font-bold text-white shadow-2xl shadow-black/60 backdrop-blur-md transition-colors hover:bg-white hover:text-black"
        >
          <SkipForward size={16} />
          تخطي المقدمة
        </button>
      )}

      {/* شريط التحكم السفلي */}
      <footer
        className={
          'absolute inset-x-0 bottom-0 z-20 px-4 pb-3 pt-12 transition-opacity duration-200 ' +
          (chromeVisible ? 'opacity-100' : 'pointer-events-none opacity-0')
        }
        style={{ background: 'linear-gradient(to top, rgba(13,13,13,0.97), rgba(13,13,13,0.62) 55%, transparent)' }}
      >
        {menu === 'marks' && (
          <MenuPanel
            title="علامات المقدمة"
            onClose={() => {
              setMenu(null)
              setMarksError(null)
            }}
          >
            <div className="space-y-1.5 px-1 pb-1">
              <div className="flex items-center justify-between px-2 text-[11px] text-white/70">
                <span>البداية</span>
                <span data-testid="mark-start-value" className="font-bold tabular-nums text-white/90">
                  {stateNow.marks.introStart !== null ? formatTime(stateNow.marks.introStart) : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between px-2 text-[11px] text-white/70">
                <span>النهاية</span>
                <span data-testid="mark-end-value" className="font-bold tabular-nums text-white/90">
                  {stateNow.marks.introEnd !== null ? formatTime(stateNow.marks.introEnd) : '—'}
                </span>
              </div>
              <button
                type="button"
                data-testid="mark-start"
                onClick={handleMarkStart}
                className="w-full rounded-lg border border-neutral-800 bg-white/5 px-3 py-2 text-right text-xs font-medium text-neutral-200 transition-colors hover:bg-neutral-800 hover:text-white"
              >
                تعيين البداية عند {formatTime(stateNow.position)}
              </button>
              <button
                type="button"
                data-testid="mark-end"
                onClick={handleMarkEnd}
                className="w-full rounded-lg border border-neutral-800 bg-white/5 px-3 py-2 text-right text-xs font-medium text-neutral-200 transition-colors hover:bg-neutral-800 hover:text-white"
              >
                تعيين النهاية عند {formatTime(stateNow.position)}
              </button>
              {(stateNow.marks.introStart !== null || stateNow.marks.introEnd !== null) && (
                <button
                  type="button"
                  data-testid="mark-clear"
                  onClick={handleMarkClear}
                  className="w-full rounded-lg px-3 py-2 text-right text-xs font-medium text-danger transition-colors hover:bg-red-950/40"
                >
                  مسح علامة المقدمة
                </button>
              )}
              {marksError && <p className="px-2 pt-1 text-[11px] leading-relaxed text-warning">{marksError}</p>}
              <div className="my-1.5 h-px bg-white/10" />
              <button
                type="button"
                data-testid="auto-skip-intro"
                data-on={stateNow.autoSkipIntro ? '1' : '0'}
                aria-pressed={stateNow.autoSkipIntro}
                onClick={() => send({ type: 'set-auto-skip-intro', enabled: !stateNow.autoSkipIntro })}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-neutral-200 transition-colors hover:bg-white/10"
              >
                <span>تخطي المقدمة تلقائياً</span>
                <span
                  className={
                    'h-2.5 w-2.5 rounded-full ' + (stateNow.autoSkipIntro ? 'bg-white shadow-[0_0_8px_rgba(255,255,255,0.8)]' : 'bg-neutral-600')
                  }
                />
              </button>
              <p className="px-2 pt-1 text-[10px] leading-relaxed text-neutral-500">
                تُحفظ العلامة لكل العمل وتُطبَّق على جميع حلقاته. زر التخطي يظهر أثناء المقدمة، والمفتاح S يخطيها أيضاً.
              </p>
            </div>
          </MenuPanel>
        )}

        {menu === 'speed' && (
          <MenuPanel
            title="السرعة والتأخير"
            note="السرعة تُحفظ لكل الحلقات؛ تأخيرا الصوت والترجمة يُعاد ضبطهما عند بدء حلقة جديدة."
            onClose={() => setMenu(null)}
          >
            <div className="px-1.5 pb-2">
              <p className="px-1.5 pb-1.5 text-xs font-bold text-neutral-400">سرعة التشغيل</p>
              <div className="flex flex-wrap gap-1.5" data-testid="speed-options">
                {SPEED_OPTIONS.map((value) => {
                  const active = Math.abs(stateNow.speed - value) < 0.01
                  return (
                    <button
                      key={value}
                      type="button"
                      data-testid={`speed-${value}`}
                      data-on={active ? '1' : '0'}
                      aria-pressed={active}
                      onClick={() => send({ type: 'set-speed', speed: value })}
                      className={
                        'rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors ' +
                        (active
                          ? 'border-white bg-white text-black'
                          : 'border-neutral-800 bg-white/5 text-neutral-300 hover:bg-neutral-800 hover:text-white')
                      }
                    >
                      {value === 1 ? 'عادي 1x' : `${value}x`}
                    </button>
                  )
                })}
              </div>
              <div className="mt-3 space-y-1.5">
                <DelayRow
                  label="تأخير الترجمة"
                  value={stateNow.subDelay}
                  testId="sub-delay"
                  onChange={(delay) => send({ type: 'set-sub-delay', delay })}
                />
                <DelayRow
                  label="تأخير الصوت"
                  value={stateNow.audioDelay}
                  testId="audio-delay"
                  onChange={(delay) => send({ type: 'set-audio-delay', delay })}
                />
              </div>
            </div>
          </MenuPanel>
        )}

        {menu === 'audio' && (
          <MenuPanel
            title="مسار الصوت"
            note="يُحفظ اختيارك تلقائياً لهذا العمل ويُطبَّق على حلقاته."
            onClose={() => setMenu(null)}
          >
            {!hasAudio && <p className="px-3 py-2.5 text-xs text-white/50">لا توجد مسارات صوتية.</p>}
            {stateNow.audioTracks.map((track, index) => (
              <MenuItem
                key={track.id}
                testId={`audio-track-${track.id}`}
                label={trackLabel(track, index)}
                selected={track.selected}
                onClick={() => {
                  send({ type: 'set-audio', id: track.id })
                  setMenu(null)
                }}
              />
            ))}
          </MenuPanel>
        )}
        {menu === 'subs' && (
          <MenuPanel
            title="الترجمة"
            note="يُحفظ اختيارك تلقائياً لهذا العمل ويُطبَّق على حلقاته."
            onClose={() => setMenu(null)}
          >
            <MenuItem
              testId="sub-off"
              label="إيقاف الترجمة"
              selected={!stateNow.subTracks.some((track) => track.selected)}
              onClick={() => {
                send({ type: 'set-sub', id: null })
                setMenu(null)
              }}
            />
            {stateNow.subTracks.map((track, index) => (
              <MenuItem
                key={track.id}
                testId={`sub-track-${track.id}`}
                label={trackLabel(track, index)}
                selected={track.selected}
                onClick={() => {
                  send({ type: 'set-sub', id: track.id })
                  setMenu(null)
                }}
              />
            ))}
          </MenuPanel>
        )}

        <div dir="ltr" className="flex items-center gap-3">
          <span data-testid="time-current" className="w-11 text-center text-[11px] font-semibold tabular-nums text-white/85">
            {formatTime(position)}
          </span>
          <input
            type="range"
            data-testid="seek"
            aria-label="شريط التقدم"
            className="seek-range flex-1"
            min={0}
            max={duration ?? 0}
            step={0.1}
            value={Math.min(position, duration ?? 0)}
            style={{ '--progress': `${progressPct}%` } as CSSProperties}
            disabled={!duration || !canControl}
            onChange={(event) => setSeeking(Number(event.target.value))}
            onPointerUp={(event) => finishSeek(() => event.currentTarget.blur())}
            onKeyUp={(event) => {
              if (seeking !== null) finishSeek(() => event.currentTarget.blur())
            }}
          />
          <span data-testid="time-duration" className="w-11 text-center text-[11px] font-semibold tabular-nums text-white/60">
            {duration ? formatTime(duration) : '--:--'}
          </span>
        </div>

        <div className="mt-0.5 flex items-center gap-1.5">
          <button
            type="button"
            data-testid="play-toggle"
            aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
            disabled={status === 'loading' || status === 'starting' || status === 'error'}
            onClick={() => send({ type: 'toggle-pause' })}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-black shadow-2xl shadow-black/50 transition hover:bg-neutral-200 active:scale-95 disabled:opacity-50"
          >
            {status === 'loading' || status === 'starting' ? (
              <LoaderCircle size={19} className="animate-spin" />
            ) : isPlaying ? (
              <Pause size={19} className="fill-black" />
            ) : (
              <Play size={19} className="fill-black" />
            )}
          </button>

          <ControlButton
            testId="prev"
            label={`${unit} السابقة`}
            disabled={stateNow.prevNumber === null || status === 'loading' || status === 'error'}
            onClick={() => send({ type: 'prev' })}
          >
            <ChevronRight size={19} />
          </ControlButton>
          <ControlButton
            testId="next"
            label={`${unit} التالية`}
            disabled={stateNow.nextNumber === null || status === 'loading' || status === 'error'}
            onClick={() => send({ type: 'next' })}
          >
            <ChevronLeft size={19} />
          </ControlButton>

          <ControlButton
            testId="seek-back"
            label="رجوع 10 ثوانٍ"
            disabled={!canControl}
            onClick={() => send({ type: 'seek-by', delta: -10 })}
          >
            <span className="flex flex-col items-center leading-none">
              <RotateCcw size={15} />
              <span className="mt-0.5 text-[8px] font-bold">10</span>
            </span>
          </ControlButton>
          <ControlButton
            testId="seek-forward"
            label="تقدّم 10 ثوانٍ"
            disabled={!canControl}
            onClick={() => send({ type: 'seek-by', delta: 10 })}
          >
            <span className="flex flex-col items-center leading-none">
              <RotateCw size={15} />
              <span className="mt-0.5 text-[8px] font-bold">10</span>
            </span>
          </ControlButton>

          <div className="ms-1 flex items-center gap-1" dir="ltr">
            <ControlButton
              testId="mute"
              label={stateNow.muted ? 'إلغاء كتم الصوت' : 'كتم الصوت'}
              disabled={status === 'error'}
              onClick={() => send({ type: 'toggle-mute' })}
            >
              {stateNow.muted || stateNow.volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </ControlButton>
            <input
              type="range"
              data-testid="volume"
              aria-label="مستوى الصوت"
              className="seek-range vol hidden w-20 sm:block"
              min={0}
              max={100}
              step={1}
              value={stateNow.muted ? 0 : stateNow.volume}
              style={{ '--progress': `${stateNow.muted ? 0 : stateNow.volume}%` } as CSSProperties}
              onChange={(event) => send({ type: 'set-volume', volume: Number(event.target.value) })}
              onPointerUp={(event) => event.currentTarget.blur()}
              onKeyUp={(event) => event.currentTarget.blur()}
            />
          </div>

          <div className="flex-1" />

          <button
            type="button"
            data-testid="auto-next"
            data-on={stateNow.autoNext ? '1' : '0'}
            aria-pressed={stateNow.autoNext}
            title="تشغيل الحلقة التالية تلقائياً عند انتهاء الحالية"
            onClick={() => send({ type: 'set-auto-next', enabled: !stateNow.autoNext })}
            className={
              'hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold transition-colors md:inline-flex ' +
              (stateNow.autoNext
                ? 'border-white bg-white text-black'
                : 'border-white/15 bg-white/5 text-white/60 hover:text-white')
            }
          >
            <span className={'h-1.5 w-1.5 rounded-full ' + (stateNow.autoNext ? 'bg-black' : 'bg-white/40')} />
            التالية تلقائياً
          </button>

          <button
            type="button"
            data-testid="speed-button"
            aria-label="السرعة والتأخير"
            title={`السرعة والتأخير (${stateNow.speed}x)`}
            onClick={() => {
              setMarksError(null)
              setMenu(menu === 'speed' ? null : 'speed')
            }}
            className={
              'relative grid h-9 w-9 place-items-center rounded-lg transition-colors hover:bg-white/10 hover:text-white ' +
              (menu === 'speed' ? 'bg-white text-black' : 'text-white/80')
            }
          >
            <Gauge size={17} />
            {Math.abs(stateNow.speed - 1) > 0.01 && (
              <span className={'absolute end-0.5 top-1 h-1.5 w-1.5 rounded-full ' + (menu === 'speed' ? 'bg-black' : 'bg-white')} />
            )}
          </button>
          <button
            type="button"
            data-testid="marks-button"
            aria-label="علامات المقدمة"
            title="علامات المقدمة"
            onClick={() => {
              setMarksError(null)
              setMenu(menu === 'marks' ? null : 'marks')
            }}
            className={
              'relative grid h-9 w-9 place-items-center rounded-lg transition-colors hover:bg-white/10 hover:text-white ' +
              (menu === 'marks' ? 'bg-white text-black' : 'text-white/80')
            }
          >
            <Bookmark size={17} />
            {marks.introEnd !== null && (
              <span className={'absolute end-1.5 top-1.5 h-1.5 w-1.5 rounded-full ' + (menu === 'marks' ? 'bg-black' : 'bg-white')} />
            )}
          </button>
          {hasAudio && (
            <button
              type="button"
              data-testid="audio-button"
              aria-label="مسار الصوت"
              title="مسار الصوت"
              onClick={() => setMenu(menu === 'audio' ? null : 'audio')}
              className={
                'relative grid h-9 w-9 place-items-center rounded-lg transition-colors hover:bg-white/10 hover:text-white ' +
                (menu === 'audio' ? 'bg-white text-black' : 'text-white/80')
              }
            >
              <AudioLines size={17} />
            </button>
          )}
          {hasSubs && (
            <button
              type="button"
              data-testid="subs-button"
              aria-label="الترجمة"
              title="الترجمة"
              onClick={() => setMenu(menu === 'subs' ? null : 'subs')}
              className={
                'relative grid h-9 w-9 place-items-center rounded-lg transition-colors hover:bg-white/10 hover:text-white ' +
                (menu === 'subs' ? 'bg-white text-black' : 'text-white/80')
              }
            >
              <Captions size={18} />
            </button>
          )}
          <button
            type="button"
            data-testid="episodes-button"
            aria-label="قائمة الحلقات"
            title={stateNow.kind === 'manga' ? 'قائمة الفصول' : 'قائمة الحلقات'}
            onClick={() => {
              setMenu(null)
              setEpisodesOpen((open) => !open)
            }}
            className={
              'relative grid h-9 w-9 place-items-center rounded-lg transition-colors hover:bg-white/10 hover:text-white ' +
              (episodesOpen ? 'bg-white text-black' : 'text-white/80')
            }
          >
            <ListVideo size={18} />
            <span className="absolute -end-1 -top-1 rounded-full bg-white px-1 text-[9px] font-bold leading-4 text-black">
              {availableCount}
            </span>
          </button>
        </div>
      </footer>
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
        'grid h-8 w-9 place-items-center rounded-lg text-white/80 transition-colors ' +
        (danger ? 'hover:bg-red-500/80 hover:text-white' : 'hover:bg-white/15 hover:text-white')
      }
    >
      {children}
    </button>
  )
}

function ControlButton({
  testId,
  label,
  disabled,
  onClick,
  children,
}: {
  testId: string
  label: string
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-white/80 transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
    >
      {children}
    </button>
  )
}

function MenuPanel({
  title,
  note,
  onClose,
  children,
}: {
  title: string
  note?: string
  onClose: () => void
  children: ReactNode
}) {
  return (
    <>
      <div className="fixed inset-0 z-20" onClick={onClose} aria-hidden />
      <div className="absolute bottom-full end-0 z-30 mb-2 me-2 w-72 overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900/95 shadow-2xl shadow-black/80 backdrop-blur-xl">
        <p className="border-b border-neutral-800 px-3.5 py-2.5 text-xs font-bold text-neutral-400">{title}</p>
        <div className="max-h-72 overflow-y-auto p-1.5">{children}</div>
        {note && (
          <p className="border-t border-neutral-800 px-3.5 py-2 text-[10px] leading-relaxed text-neutral-500">{note}</p>
        )}
      </div>
    </>
  )
}

function DelayRow({
  label,
  value,
  testId,
  onChange,
}: {
  label: string
  value: number
  testId: string
  onChange: (delay: number) => void
}) {
  const step = (delta: number): void => onChange(Math.round((value + delta) * 1000) / 1000)
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-neutral-800 bg-white/5 px-2.5 py-1.5">
      <span className="text-xs font-bold text-neutral-300">{label}</span>
      <div className="flex items-center gap-1" dir="ltr">
        <button
          type="button"
          data-testid={`${testId}-minus`}
          aria-label={`إنقاص ${label}`}
          onClick={() => step(-DELAY_STEP)}
          className="grid h-7 w-7 place-items-center rounded-lg bg-white/5 text-white/80 hover:bg-white/15"
        >
          −
        </button>
        <button
          type="button"
          data-testid={`${testId}-value`}
          title="إعادة الضبط إلى 0"
          onClick={() => onChange(0)}
          className="min-w-[58px] rounded-lg px-1 py-1 text-center text-[11px] font-extrabold tabular-nums text-white/90 hover:bg-white/10"
        >
          {value > 0 ? '+' : ''}
          {value.toFixed(1)} ث
        </button>
        <button
          type="button"
          data-testid={`${testId}-plus`}
          aria-label={`زيادة ${label}`}
          onClick={() => step(DELAY_STEP)}
          className="grid h-7 w-7 place-items-center rounded-lg bg-white/5 text-white/80 hover:bg-white/15"
        >
          +
        </button>
      </div>
    </div>
  )
}

function MenuItem({
  label,
  selected,
  testId,
  onClick,
}: {
  label: string
  selected: boolean
  testId?: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      className={'flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-right text-xs font-medium text-neutral-200 transition-colors hover:bg-white/10 ' + (selected ? 'bg-white/5' : '')}
    >
      <span className="truncate">{label}</span>
      {selected && <Check size={15} className="shrink-0 text-white" />}
    </button>
  )
}
