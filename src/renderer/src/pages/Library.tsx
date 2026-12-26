import { BookOpen, CircleAlert, CircleCheck, Clapperboard, Layers, Plus, RefreshCw, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  filterAndSortTitles,
  type LibraryFilter,
  type LibrarySort,
} from '../../../shared/libraryFilter'
import type { MediaKind, TitleSummary } from '../../../shared/types'
import { Cover } from '../components/Cover'
import { displayTitle, formatLabel, unitLabel, unitPlural } from '../lib/format'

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
        <p className="text-sm text-neutral-400">
          {list.length > 0 ? (
            <>
              عرض <span className="font-medium text-white">{visible.length}</span>
              {visible.length !== list.length ? ` من ${list.length}` : ''} عمل في مكتبة {kindLabel}
            </>
          ) : (
            ''
          )}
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
        <div className="mb-6 flex flex-wrap items-center gap-2.5" data-testid="library-controls">
          <div className="relative min-w-[220px] flex-1">
            <Search
              size={16}
              className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-neutral-400"
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="ابحث بالاسم..."
              aria-label="بحث في المكتبة"
              data-testid="library-search"
              className="field ps-10"
            />
          </div>
          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value as LibraryFilter)}
            aria-label="تصفية المكتبة"
            data-testid="library-filter"
            className="field w-auto min-w-[130px]"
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
            className="field w-auto min-w-[150px]"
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
        <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: 10 }).map((_, index) => (
            <div key={index} className="animate-pulse">
              <div className="aspect-[2/3] rounded-xl bg-neutral-900" />
              <div className="mt-2.5 h-4 w-3/4 rounded bg-neutral-900" />
              <div className="mt-2 h-3 w-1/2 rounded bg-neutral-900/70" />
            </div>
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyLibrary kind={kind} onAdd={onAdd} />
      ) : visible.length === 0 ? (
        <div
          data-testid="library-no-results"
          className="rounded-2xl border border-dashed border-neutral-800 bg-neutral-900/40 p-10 text-center text-sm text-neutral-400"
        >
          لا توجد نتائج مطابقة.
          <button
            type="button"
            onClick={() => {
              setQuery('')
              setFilter('all')
            }}
            className="btn btn-secondary mx-auto mt-4 px-4 py-2 text-xs"
          >
            مسح البحث والتصفية
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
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
  const meta = [item.year, formatLabel(item.format)].filter(Boolean).join(' • ')

  return (
    <button
      type="button"
      data-testid="title-card"
      data-series-count={item.seriesCount}
      onClick={onOpen}
      className="group flex w-full flex-col text-right"
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl bg-neutral-900">
        <Cover
          url={item.coverUrl}
          alt={displayTitle(item)}
          className="h-full w-full object-cover opacity-80 transition duration-300 group-hover:scale-110 group-hover:opacity-100"
        />

        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 p-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {item.missing > 0 ? (
              <span className="inline-flex h-6 items-center gap-1 rounded-md bg-white px-2 text-xs font-bold text-black">
                <CircleAlert size={12} /> ناقص {item.missing}
              </span>
            ) : item.upcoming > 0 ? (
              <span className="inline-flex h-6 items-center rounded-md bg-black/70 px-2 text-xs font-bold text-white backdrop-blur-sm">
                قيد العرض
              </span>
            ) : item.available > 0 ? (
              <span className="inline-flex h-6 items-center gap-1 rounded-md bg-black/70 px-2 text-xs font-bold text-success backdrop-blur-sm">
                <CircleCheck size={12} /> مكتمل
              </span>
            ) : item.sourceCount === 0 ? (
              <span className="inline-flex h-6 items-center rounded-md bg-black/70 px-2 text-xs font-bold text-neutral-300 backdrop-blur-sm">
                بدون مجلد
              </span>
            ) : null}
          </div>

          {item.seriesCount > 1 && (
            <span
              data-testid="series-badge"
              className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md bg-black/70 px-2 text-xs font-bold text-white backdrop-blur-sm"
            >
              <Layers size={12} /> {item.seriesCount} مواسم
            </span>
          )}
        </div>

        {percent > 0 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-black/50">
            <div className="h-full bg-white" style={{ width: `${percent}%` }} />
          </div>
        )}
      </div>

      <p className="mt-2.5 line-clamp-1 text-sm font-bold leading-snug text-white transition-colors group-hover:text-neutral-200 sm:text-base">
        {displayTitle(item)}
      </p>
      <div className="mt-1 flex items-center justify-between gap-2 text-xs text-neutral-400">
        <span className="truncate">{meta || ' '}</span>
        <span className="shrink-0 text-neutral-300">
          متاح {item.available}
          {total > 0 ? ` / ${total} ${unitLabel(item.kind)}` : ''}
        </span>
      </div>
    </button>
  )
}

function EmptyLibrary({ kind, onAdd }: { kind: MediaKind; onAdd: () => void }) {
  const Icon = kind === 'anime' ? Clapperboard : BookOpen
  return (
    <div className="flex min-h-[55vh] items-center justify-center">
      <div className="w-full max-w-xl rounded-2xl border border-dashed border-neutral-800 bg-neutral-900/40 px-8 py-12 text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-white/5 text-neutral-200">
          <Icon size={30} />
        </span>
        <h2 className="mt-5 text-2xl font-bold text-white">
          لا يوجد {kind === 'anime' ? 'أنمي' : 'مانجا'} في مكتبتك بعد
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-neutral-400">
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
