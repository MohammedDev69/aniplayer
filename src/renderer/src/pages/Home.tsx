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
  Sparkles,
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

const STAT_CARDS: { key: StatKey; label: string; icon: LucideIcon; tint: string }[] = [
  { key: 'titles', label: 'أعمال في المكتبة', icon: Library, tint: 'bg-brand/15 text-brand-2' },
  { key: 'files', label: 'ملفات مفهرسة', icon: ListVideo, tint: 'bg-sky-400/10 text-sky-300' },
  { key: 'inProgress', label: 'قيد المتابعة', icon: Clock, tint: 'bg-amber-400/10 text-amber-300' },
  { key: 'completed', label: 'مكتملة', icon: CircleCheck, tint: 'bg-emerald-400/10 text-emerald-300' },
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

  return (
    <div>
      <section className="relative overflow-hidden rounded-3xl border border-border bg-surface p-8">
        <div
          aria-hidden
          className="pointer-events-none absolute -left-20 -top-24 h-72 w-72 rounded-full bg-brand/25 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-28 right-10 h-64 w-64 rounded-full bg-fuchsia-500/10 blur-3xl"
        />
        <div className="relative">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand/30 bg-brand/10 px-3.5 py-1.5 text-xs font-semibold text-brand-2">
            <Sparkles size={14} />
            مكتبة الأنمي جاهزة — الإصدار {info?.version ?? '…'}
          </span>
          <h2 className="mt-5 text-3xl font-extrabold leading-snug">
            مكتبتك المحلية للأنمي والمانجا
          </h2>
          <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted">
            أضف أعمالك من AniList، اربطها بمجلداتك، واكتشف الحلقات الناقصة تلقائياً — كل شيء محلي على
            جهازك، بدون حسابات ولا خادم.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button type="button" onClick={onAdd} className="btn btn-primary px-5 py-3">
              <Plus size={18} />
              إضافة عمل
            </button>
            {hasLibrary && (
              <button type="button" onClick={onBrowse} className="btn btn-secondary px-5 py-3">
                <Library size={17} />
                استعراض المكتبة
              </button>
            )}
          </div>
        </div>
      </section>

      {continueItems.length > 0 && (
        <section className="mt-6" data-testid="continue-watching">
          <h3 className="text-lg font-bold">أكمل المشاهدة</h3>
          <div className="mt-3 flex gap-4 overflow-x-auto pb-2">
            {continueItems.map((item) => {
              const isManga = item.kind === 'manga'
              const fraction =
                item.durationSec && item.durationSec > 0
                  ? Math.min(100, Math.max(0, (item.positionSec / item.durationSec) * 100))
                  : 0
              const remaining = item.durationSec ? Math.max(0, item.durationSec - item.positionSec) : null
              return (
                <button
                  key={`${item.titleId}-${item.number}`}
                  type="button"
                  data-testid="continue-card"
                  data-number={item.number}
                  onClick={() => onContinue(item)}
                  className="group flex w-[340px] shrink-0 items-center gap-3 rounded-2xl border border-border bg-surface p-3 text-right transition-colors hover:border-brand/50 hover:bg-surface-2/70"
                >
                  <div className="relative h-[88px] w-[62px] shrink-0 overflow-hidden rounded-xl border border-border">
                    <Cover url={item.coverUrl} className="h-full w-full object-cover" iconSize={18} />
                    <span className="absolute inset-0 grid place-items-center bg-black/35 opacity-0 transition-opacity group-hover:opacity-100">
                      <Play size={20} className="fill-white text-white" />
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-1 text-sm font-bold">{displayTitle(item)}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {isManga
                        ? `الفصل ${formatNumber(item.number)}${item.durationSec ? ` • صفحة ${Math.floor(item.positionSec) + 1} من ${Math.round(item.durationSec)}` : ''}`
                        : `${unitLabel(item.kind)} ${formatNumber(item.number)}${remaining !== null ? ` • ${formatTime(remaining)} متبقية` : ''}`}
                    </p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2">
                      <div
                        className="h-full rounded-full bg-linear-to-l from-brand to-brand-2"
                        style={{ width: `${fraction}%` }}
                      />
                    </div>
                    <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-bold text-brand-2">
                      <Play size={12} className="fill-brand-2" />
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

      <section className="mt-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        {STAT_CARDS.map(({ key, label, icon: Icon, tint }) => (
          <div key={key} className="rounded-2xl border border-border bg-surface p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted">{label}</p>
              <span className={'grid h-9 w-9 place-items-center rounded-xl ' + tint}>
                <Icon size={17} />
              </span>
            </div>
            <p className="mt-3 text-3xl font-extrabold tabular-nums">
              {stats ? stats[key] : '—'}
            </p>
          </div>
        ))}
      </section>

      <section className="mt-10">
        <h3 className="text-lg font-bold">كيف يعمل التطبيق؟</h3>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {STEPS.map(({ title, text, icon: Icon }, index) => (
            <div key={title} className="rounded-2xl border border-border bg-surface p-5">
              <div className="flex items-center justify-between">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand/15 text-brand-2">
                  <Icon size={18} />
                </span>
                <span className="text-xs font-bold text-muted/60">{index + 1}</span>
              </div>
              <h4 className="mt-4 font-bold">{title}</h4>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-10 rounded-2xl border border-border bg-surface p-6">
        <div className="flex items-center gap-2">
          <Database size={17} className="text-brand-2" />
          <h3 className="font-bold">جاهزية النظام</h3>
        </div>
        <ul className="mt-4 space-y-3 text-sm">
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
      <CircleCheck
        size={18}
        className={'mt-0.5 shrink-0 ' + (ok ? 'text-emerald-400' : 'text-muted/40')}
      />
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        <p
          dir={ltr ? 'ltr' : undefined}
          className={'mt-0.5 text-xs text-muted ' + (ltr ? 'break-all text-right' : '')}
        >
          {detail}
        </p>
      </div>
    </li>
  )
}
