import {
  CircleCheck,
  Clock,
  Database,
  FolderOpen,
  Library,
  ListVideo,
  Play,
  Plus,
  Search,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import type { AppInfo, ContinueItem, LibraryStats, MpvStatus } from '../../../shared/types'
import { Cover } from '../components/Cover'
import { displayTitle, formatNumber, formatTime, unitLabel } from '../lib/format'

interface HomePageProps {
  info: AppInfo | null
  stats: LibraryStats | null
  hasLibrary: boolean
  continueItems: ContinueItem[]
  onAdd: () => void
  onBrowse: () => void
  onContinue: (item: ContinueItem) => void
}

type StatKey = 'titles' | 'files' | 'inProgress' | 'completed'

const STAT_CARDS: { key: StatKey; label: string; icon: LucideIcon }[] = [
  { key: 'titles', label: 'أعمال في المكتبة', icon: Library },
  { key: 'files', label: 'ملفات مفهرسة', icon: ListVideo },
  { key: 'inProgress', label: 'قيد المتابعة', icon: Clock },
  { key: 'completed', label: 'مكتملة', icon: CircleCheck },
]

const STEPS: { title: string; text: string; icon: LucideIcon }[] = [
  {
    title: 'أضف عملاً',
    text: 'ابحث عن الأنمي أو المانجا في AniList واحفظ بياناته في مكتبتك.',
    icon: Search,
  },
  {
    title: 'اربط مجلدك',
    text: 'اختر مجلد الملفات وحدّد نمط التسمية مثل EP {n} مع معاينة فورية.',
    icon: FolderOpen,
  },
  {
    title: 'اكتشف الناقص',
    text: 'يعرض البرنامج كل حلقة: متاحة، غير موجودة، أو لم تُبث بعد — ويعيد الفحص عند الطلب.',
    icon: Play,
  },
]

function progressFraction(item: ContinueItem): number {
  return item.durationSec && item.durationSec > 0
    ? Math.min(100, Math.max(0, (item.positionSec / item.durationSec) * 100))
    : 0
}

export function HomePage({
  info,
  stats,
  hasLibrary,
  continueItems,
  onAdd,
  onBrowse,
  onContinue,
}: HomePageProps) {
  const [mpv, setMpv] = useState<MpvStatus | null>(null)
  useEffect(() => {
    let active = true
    void window.api
      .getMpvStatus()
      .then((status) => {
        if (active) setMpv(status)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  const featured = continueItems[0] ?? null
  const featuredFraction = featured ? progressFraction(featured) : 0
  const featuredRemaining =
    featured && featured.durationSec ? Math.max(0, featured.durationSec - featured.positionSec) : null

  return (
    <div>
      {/* ===== اللافتة الرئيسية ===== */}
      {featured ? (
        <section className="relative overflow-hidden rounded-2xl border border-neutral-800/80 bg-neutral-900">
          <div aria-hidden className="absolute inset-0">
            <Cover
              url={featured.coverUrl}
              className="h-full w-full scale-110 object-cover opacity-30 blur-2xl"
              iconSize={1}
            />
            <div className="absolute inset-0 bg-gradient-to-l from-neutral-950 via-neutral-950/75 to-neutral-950/30" />
            <div className="absolute inset-0 bg-gradient-to-t from-neutral-950 via-neutral-950/20 to-transparent" />
          </div>
          <div className="relative flex min-h-[300px] flex-col justify-center gap-8 px-6 py-9 sm:px-10 lg:flex-row lg:items-center lg:justify-between lg:py-11">
            <div className="min-w-0 max-w-2xl">
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <span className="inline-flex h-6 items-center rounded-md bg-white px-2 text-xs font-bold text-black">
                  {featured.kind === 'manga' ? 'تابع القراءة' : 'تابع المشاهدة'}
                </span>
                <span className="inline-flex h-6 items-center rounded-md bg-black/60 px-2 text-xs font-bold text-white backdrop-blur-sm">
                  {featured.kind === 'manga'
                    ? `الفصل ${formatNumber(featured.number)}`
                    : `${unitLabel(featured.kind)} ${formatNumber(featured.number)}`}
                </span>
                {featuredRemaining !== null && (
                  <span className="text-xs text-neutral-300">
                    {featured.kind === 'manga'
                      ? `صفحة ${Math.floor(featured.positionSec) + 1} من ${Math.round(featured.durationSec ?? 0)}`
                      : `${formatTime(featuredRemaining)} متبقية`}
                  </span>
                )}
              </div>
              <h2
                dir="auto"
                className="break-words text-2xl font-bold leading-tight text-white sm:text-3xl lg:text-4xl"
              >
                {displayTitle(featured)}
              </h2>
              <div className="mt-4 max-w-sm">
                <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
                  <div className="h-full rounded-full bg-white" style={{ width: `${Math.max(2, featuredFraction)}%` }} />
                </div>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onContinue(featured)}
                  className="group/cta relative flex h-12 items-center justify-center gap-2 px-7 font-bold text-black"
                >
                  <span
                    aria-hidden
                    className="absolute inset-0 rounded-full bg-white transition duration-300 group-hover/cta:scale-x-105 group-hover/cta:bg-neutral-200"
                  />
                  <Play size={17} className="relative fill-black text-black" />
                  <span className="relative">
                    {featured.kind === 'manga'
                      ? `أكمل القراءة من صفحة ${Math.floor(featured.positionSec) + 1}`
                      : `أكمل من ${formatTime(featured.positionSec)}`}
                  </span>
                </button>
                {hasLibrary && (
                  <button
                    type="button"
                    onClick={onBrowse}
                    className="flex h-12 items-center gap-2 rounded-xl border border-neutral-700 px-6 font-medium text-white transition-colors hover:bg-neutral-800"
                  >
                    <Library size={17} />
                    استعراض المكتبة
                  </button>
                )}
              </div>
            </div>
            <Cover
              url={featured.coverUrl}
              alt={displayTitle(featured)}
              className="hidden h-[232px] w-[154px] shrink-0 rounded-xl object-cover opacity-90 shadow-2xl shadow-black/70 ring-1 ring-white/10 lg:block"
              iconSize={28}
            />
          </div>
        </section>
      ) : (
        <section className="relative overflow-hidden rounded-2xl border border-neutral-800/80 bg-neutral-900">
          <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black via-neutral-900 to-neutral-800" />
          <div
            aria-hidden
            className="absolute -left-24 top-1/2 h-80 w-80 -translate-y-1/2 rounded-full bg-white/5 blur-3xl"
          />
          <div className="relative flex flex-col justify-center px-6 py-10 sm:px-10 sm:py-12">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-6 items-center rounded-md bg-white px-2 text-xs font-bold text-black">
                مكتبتك المحلية
              </span>
              <span className="inline-flex h-6 items-center rounded-md bg-black/60 px-2 text-xs font-bold text-white backdrop-blur-sm">
                الإصدار {info?.version ?? '…'}
              </span>
            </div>
            <h2 className="mt-4 max-w-2xl break-words text-3xl font-bold leading-tight text-white sm:text-4xl">
              مكتبتك المحلية للأنمي والمانجا
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-neutral-300 sm:text-base">
              أضف أعمالك من AniList، اربطها بمجلداتك، واكتشف الحلقات الناقصة تلقائياً — كل شيء محلي على
              جهازك، بدون حسابات ولا خادم.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onAdd}
                className="group/cta relative flex h-12 items-center justify-center gap-2 px-7 font-bold text-black"
              >
                <span
                  aria-hidden
                  className="absolute inset-0 rounded-full bg-white transition duration-300 group-hover/cta:scale-x-105 group-hover/cta:bg-neutral-200"
                />
                <Plus size={18} className="relative" />
                <span className="relative">إضافة عمل</span>
              </button>
              {hasLibrary && (
                <button
                  type="button"
                  onClick={onBrowse}
                  className="flex h-12 items-center gap-2 rounded-xl border border-neutral-700 px-6 font-medium text-white transition-colors hover:bg-neutral-800"
                >
                  <Library size={17} />
                  استعراض المكتبة
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ===== تابع المشاهدة ===== */}
      {continueItems.length > 0 && (
        <section className="mt-10" data-testid="continue-watching">
          <div className="section-head">
            <div className="section-title">
              <span className="section-bar" />
              <h3>تابع المشاهدة</h3>
              <span className="count-pill">متابعة</span>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {continueItems.map((item) => {
              const isManga = item.kind === 'manga'
              const fraction = progressFraction(item)
              const remaining = item.durationSec ? Math.max(0, item.durationSec - item.positionSec) : null
              return (
                <button
                  key={`${item.titleId}-${item.number}`}
                  type="button"
                  data-testid="continue-card"
                  data-number={item.number}
                  onClick={() => onContinue(item)}
                  className="group block w-full text-right"
                >
                  <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-neutral-900">
                    <Cover
                      url={item.coverUrl}
                      className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-lg"
                      iconSize={1}
                    />
                    <Cover
                      url={item.coverUrl}
                      className="relative h-full w-full object-contain opacity-80 transition duration-300 group-hover:scale-105 group-hover:opacity-100"
                      iconSize={26}
                    />
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <span className="absolute inset-0 flex items-center justify-center bg-black/80 text-white opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                        <Play size={26} className="fill-white text-white" />
                      </span>
                    </div>
                    <span className="pointer-events-none absolute start-2 top-2 flex h-6 items-center rounded-md bg-black/70 px-2 text-xs font-bold text-white backdrop-blur-sm">
                      {isManga ? `الفصل ${formatNumber(item.number)}` : `الحلقة ${formatNumber(item.number)}`}
                    </span>
                    {fraction > 0 && (
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-white/20">
                        <div className="h-full rounded-full bg-white" style={{ width: `${fraction}%` }} />
                      </div>
                    )}
                  </div>
                  <div className="pt-2">
                    <h3 dir="auto" className="truncate text-sm font-medium text-white">
                      {displayTitle(item)}
                    </h3>
                    <p className="mt-0.5 truncate text-xs text-neutral-400">
                      {isManga
                        ? `الفصل ${formatNumber(item.number)}${item.durationSec ? ` • صفحة ${Math.floor(item.positionSec) + 1} من ${Math.round(item.durationSec)}` : ''}`
                        : `${unitLabel(item.kind)} ${formatNumber(item.number)}${remaining !== null ? ` • ${formatTime(remaining)} متبقية` : ''}`}
                    </p>
                    <p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-bold text-neutral-200">
                      <Play size={11} className="fill-neutral-200" />
                      {isManga
                        ? `أكمل القراءة من صفحة ${Math.floor(item.positionSec) + 1}`
                        : `أكمل من ${formatTime(item.positionSec)}`}
                    </p>
                  </div>
                </button>
              )
            })}
          </div>
        </section>
      )}

      {/* ===== الإحصائيات ===== */}
      <section className="mt-10 grid grid-cols-2 gap-4 xl:grid-cols-4">
        {STAT_CARDS.map(({ key, label, icon: Icon }) => (
          <div key={key} className="rounded-xl border border-neutral-800/80 bg-neutral-900 p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm text-neutral-400">{label}</p>
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-white/5 text-neutral-200">
                <Icon size={17} />
              </span>
            </div>
            <p className="mt-3 text-3xl font-bold tabular-nums text-white">
              {stats ? stats[key] : '—'}
            </p>
          </div>
        ))}
      </section>

      {/* ===== كيف يعمل التطبيق ===== */}
      <section className="mt-10">
        <div className="section-head">
          <div className="section-title">
            <span className="section-bar" />
            <h3>كيف يعمل التطبيق؟</h3>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {STEPS.map(({ title, text, icon: Icon }, index) => (
            <div key={title} className="rounded-xl border border-neutral-800/80 bg-neutral-900 p-5">
              <div className="flex items-center justify-between">
                <span className="grid h-10 w-10 place-items-center rounded-lg bg-white/5 text-neutral-200">
                  <Icon size={18} />
                </span>
                <span className="text-xs font-bold tabular-nums text-neutral-500">
                  {String(index + 1).padStart(2, '0')}
                </span>
              </div>
              <h4 className="mt-4 font-bold text-white">{title}</h4>
              <p className="mt-1.5 text-sm leading-relaxed text-neutral-400">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ===== جاهزية النظام ===== */}
      <section className="mt-10 rounded-2xl border border-neutral-800/80 bg-neutral-900 p-6">
        <div className="flex items-center gap-3">
          <span className="h-5 w-1 rounded-full bg-white" />
          <Database size={16} className="text-neutral-400" />
          <h3 className="text-lg font-bold text-white">جاهزية النظام</h3>
        </div>
        <ul className="mt-4 space-y-3.5 text-sm">
          <CheckRow
            ok={Boolean(mpv?.path)}
            title="مشغّل الفيديو (mpv)"
            detail={mpv?.path ?? 'غير موجود — شغّل npm run setup:mpv أو حدّد مساره من الإعدادات'}
            ltr={Boolean(mpv?.path)}
          />
          <CheckRow
            ok={Boolean(info)}
            title="قاعدة البيانات المحلية (SQLite)"
            detail={info?.dbPath ?? 'جارٍ التهيئة...'}
            ltr
          />
          <CheckRow
            ok={Boolean(info)}
            title="بيئة التشغيل"
            detail={
              info
                ? `Electron ${info.electron} • Node ${info.node} • Chromium ${info.chrome}`
                : 'جارٍ التهيئة...'
            }
            ltr
          />
          <CheckRow
            ok={Boolean(info)}
            title="الحفظ التلقائي لآخر صفحة"
            detail="بدّل الصفحة ثم أعد تشغيل البرنامج — ستعود لنفس الصفحة."
          />
        </ul>
      </section>
    </div>
  )
}

function CheckRow({
  ok,
  title,
  detail,
  ltr,
}: {
  ok: boolean
  title: string
  detail: string
  ltr?: boolean
}) {
  return (
    <li className="flex items-start gap-3">
      <CircleCheck size={18} className={'mt-0.5 shrink-0 ' + (ok ? 'text-success' : 'text-neutral-600')} />
      <div className="min-w-0">
        <p className="font-medium text-white">{title}</p>
        <p
          dir={ltr ? 'ltr' : undefined}
          className={'mt-0.5 text-xs text-neutral-400 ' + (ltr ? 'break-all text-right' : '')}
        >
          {detail}
        </p>
      </div>
    </li>
  )
}
