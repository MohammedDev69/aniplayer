import { BookOpen, CircleAlert, CircleCheck, Clapperboard, Layers, Plus, RefreshCw, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  filterAndSortTitles,
  type LibraryFilter,
  type LibrarySort,
} from '../../../shared/libraryFilter'
import type { MediaKind, TitleSummary } from '../../../shared/types'
import { Cover } from '../components/Cover'
import { displayTitle, formatLabel, statusLabel, unitLabel, unitPlural } from '../lib/format'

interface LibraryPageProps {
  kind: MediaKind
  items: TitleSummary[]
  loading: boolean
  rescanning: boolean
  onOpen: (id: number) => void
  onAdd: () => void
  onRescanAll: () => void
}

export function LibraryPage({
  kind,
  items,
  loading,
  rescanning,
  onOpen,
  onAdd,
  onRescanAll,
}: LibraryPageProps) {
  const list = useMemo(() => items.filter((item) => item.kind === kind), [items, kind])
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<LibraryFilter>('all')
  const [sort, setSort] = useState<LibrarySort>('added')
  const visible = useMemo(
    () => filterAndSortTitles(items, kind, query, filter, sort),
    [items, kind, query, filter, sort],
  )
  const kindLabel = kind === 'anime' ? 'الأنمي' : 'المانجا'

  return (
    <div>
      <div className="mb-5 flex min-h-9 items-center justify-between gap-4">
        <p className="text-sm text-muted">
          {list.length > 0
            ? visible.length === list.length
              ? `${list.length} عمل في مكتبة ${kindLabel}`
              : `${visible.length} من ${list.length} عمل في مكتبة ${kindLabel}`
            : ''}
        </p>
        {list.length > 0 && (
          <button
            type="button"
            onClick={onRescanAll}
            disabled={rescanning}
            className="btn btn-secondary px-3.5 py-2 text-xs"
          >
            <RefreshCw size={14} className={rescanning ? 'animate-spin' : ''} />
            {rescanning ? 'جارٍ الفحص...' : 'إعادة فحص الكل'}
          </button>
        )}
      </div>

      {list.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2" data-testid="library-controls">
          <div className="relative min-w-[200px] flex-1">
            <Search size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="ابحث بالاسم..."
              aria-label="بحث في المكتبة"
              data-testid="library-search"
              className="field pe-9 py-2 text-xs"
            />
          </div>
          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value as LibraryFilter)}
            aria-label="تصفية المكتبة"
            data-testid="library-filter"
            className="field w-auto py-2 text-xs"
          >
            <option value="all">الكل</option>
            <option value="missing">ناقص</option>
            <option value="upcoming">قيد العرض</option>
            <option value="complete">مكتمل</option>
            <option value="unlinked">بدون مجلد</option>
          </select>
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as LibrarySort)}
            aria-label="ترتيب المكتبة"
            data-testid="library-sort"
            className="field w-auto py-2 text-xs"
          >
            <option value="added">الأحدث إضافة</option>
            <option value="title">الاسم (أ–ي)</option>
            <option value="score">التقييم</option>
            <option value="year">السنة</option>
            <option value="progress">نسبة التوفر</option>
          </select>
        </div>
      )}

      {loading && list.length === 0 ? (
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="aspect-[2/3] animate-pulse rounded-2xl border border-border bg-surface" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyLibrary kind={kind} onAdd={onAdd} />
      ) : visible.length === 0 ? (
        <div
          data-testid="library-no-results"
          className="rounded-2xl border border-dashed border-border bg-surface/50 p-8 text-center text-sm text-muted"
        >
          لا توجد نتائج مطابقة.
          <button
            type="button"
            onClick={() => {
              setQuery('')
              setFilter('all')
            }}
            className="btn btn-secondary mx-auto mt-4 px-3.5 py-2 text-xs"
          >
            مسح البحث والتصفية
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {visible.map((item) => (
            <TitleCard key={item.id} item={item} onOpen={() => onOpen(item.id)} />
          ))}
        </div>
      )}
    </div>
  )
}

function TitleCard({ item, onOpen }: { item: TitleSummary; onOpen: () => void }) {
  const total = item.available + item.missing + item.upcoming
  const percent = total > 0 ? Math.round((item.available / total) * 100) : 0
  const meta = [item.year, formatLabel(item.format), statusLabel(item.status)].filter(Boolean).join(' • ')

  return (
    <button
      type="button"
      data-testid="title-card"
      data-series-count={item.seriesCount}
      onClick={onOpen}
      className="group flex flex-col text-right"
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-2xl border border-border bg-surface-2 shadow-lg shadow-black/20">
        <Cover
          url={item.coverUrl}
          alt={displayTitle(item)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
        <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-black/85 via-black/10 to-transparent" />

        {item.seriesCount > 1 && (
          <span
            data-testid="series-badge"
            className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-extrabold text-white/90 backdrop-blur-sm"
          >
            <Layers size={11} /> {item.seriesCount} مواسم
          </span>
        )}

        <div className="absolute right-2 top-2 flex flex-col items-end gap-1.5">
          {item.missing > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/90 px-2 py-0.5 text-[10px] font-extrabold text-amber-950">
              <CircleAlert size={11} /> ناقص {item.missing}
            </span>
          ) : item.upcoming > 0 ? (
            <span className="rounded-full bg-sky-400/90 px-2 py-0.5 text-[10px] font-extrabold text-sky-950">
              قيد العرض
            </span>
          ) : item.available > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/90 px-2 py-0.5 text-[10px] font-extrabold text-emerald-950">
              <CircleCheck size={11} /> مكتمل
            </span>
          ) : item.sourceCount === 0 ? (
            <span className="rounded-full bg-surface-2/90 px-2 py-0.5 text-[10px] font-extrabold text-muted">
              بدون مجلد
            </span>
          ) : null}
        </div>

        <div className="absolute inset-x-3 bottom-2.5">
          <div className="flex items-center justify-between text-[10px] font-bold text-white/90">
            <span>متاح {item.available}</span>
            <span>{total > 0 ? `${total} ${unitLabel(item.kind)}` : '—'}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-linear-to-l from-brand to-brand-2"
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>
      </div>

      <p className="mt-2.5 line-clamp-1 text-sm font-bold transition-colors group-hover:text-brand-2">
        {displayTitle(item)}
      </p>
      <p className="mt-0.5 line-clamp-1 text-[11px] text-muted">{meta || ' '}</p>
    </button>
  )
}

function EmptyLibrary({ kind, onAdd }: { kind: MediaKind; onAdd: () => void }) {
  const Icon = kind === 'anime' ? Clapperboard : BookOpen
  return (
    <div className="flex min-h-[55vh] items-center justify-center">
      <div className="w-full max-w-xl rounded-3xl border border-dashed border-border bg-surface/70 px-8 py-12 text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-brand/15 text-brand-2">
          <Icon size={30} />
        </span>
        <h2 className="mt-5 text-2xl font-extrabold">
          لا يوجد {kind === 'anime' ? 'أنمي' : 'مانجا'} في مكتبتك بعد
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
          ابحث عن العمل في AniList، اربطه بمجلد ملفاتك، وسيكتشف البرنامج {unitPlural(kind)} المتاحة
          والناقصة تلقائياً.
        </p>
        <button type="button" onClick={onAdd} className="btn btn-primary mx-auto mt-6">
          <Plus size={17} />
          إضافة أول عمل
        </button>
      </div>
    </div>
  )
}
