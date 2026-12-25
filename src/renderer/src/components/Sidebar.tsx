import { BookOpen, Clapperboard, Database, House, Play, Settings, type LucideIcon } from 'lucide-react'
import type { AppInfo, PageId } from '../../../shared/types'

interface SidebarProps {
  page: PageId
  onNavigate: (page: PageId) => void
  info: AppInfo | null
}

const NAV_ITEMS: { id: PageId; label: string; icon: LucideIcon }[] = [
  { id: 'home', label: 'الرئيسية', icon: House },
  { id: 'anime', label: 'الأنمي', icon: Clapperboard },
  { id: 'manga', label: 'المانجا', icon: BookOpen },
  { id: 'settings', label: 'الإعدادات', icon: Settings },
]

export function Sidebar({ page, onNavigate, info }: SidebarProps) {
  return (
    <aside className="flex w-[264px] shrink-0 flex-col border-l border-border/80 bg-surface/90">
      <div className="flex items-center gap-3 px-6 pb-6 pt-7">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-linear-to-br from-brand to-fuchsia-500 shadow-[0_8px_24px_-6px_rgba(139,92,246,0.7)]">
          <Play size={20} className="fill-white text-white" />
        </div>
        <div>
          <p className="text-lg font-extrabold leading-none tracking-tight">
            Ani<span className="text-brand-2">Player</span>
          </p>
          <p className="mt-1.5 text-[11px] text-muted">مكتبتك المحلية للأنمي والمانجا</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1.5 px-4">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = page === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              aria-current={active ? 'page' : undefined}
              className={
                'flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition-colors ' +
                (active
                  ? 'border border-brand/30 bg-linear-to-l from-brand/25 to-brand/5 text-white shadow-[0_0_28px_-12px_rgba(139,92,246,0.9)]'
                  : 'border border-transparent text-muted hover:bg-surface-2 hover:text-ink')
              }
            >
              <Icon size={18} className={active ? 'text-brand-2' : ''} />
              {label}
            </button>
          )
        })}
      </nav>

      <div className="p-4">
        <div className="rounded-2xl border border-border bg-surface-2/70 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Database size={16} className="text-brand-2" />
            قاعدة البيانات
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-muted">
            <span
              className={
                'h-2 w-2 rounded-full ' + (info ? 'bg-emerald-400' : 'animate-pulse bg-amber-400')
              }
            />
            {info ? 'جاهزة ومتصلة' : 'جارٍ التهيئة...'}
          </div>
        </div>
        <p className="mt-3 text-center text-[11px] text-muted/70">الإصدار {info?.version ?? '—'}</p>
      </div>
    </aside>
  )
}
