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
    <aside className="flex w-[264px] shrink-0 flex-col border-l border-neutral-800/80 bg-neutral-950">
      <div className="flex items-center gap-3 px-6 pb-6 pt-7">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white text-black">
          <Play size={18} className="fill-black text-black" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-xl font-bold leading-none text-white">AniPlayer</p>
          <p className="mt-1.5 truncate text-[11px] text-neutral-400">مكتبتك للأنمي والمانجا</p>
        </div>
      </div>

      <div className="mx-6 mb-4 h-px bg-neutral-800/80" />

      <nav className="flex-1 space-y-1 px-4">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = page === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              aria-current={active ? 'page' : undefined}
              className={
                'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ' +
                (active
                  ? 'bg-neutral-800/80 font-bold text-white'
                  : 'font-medium text-neutral-400 hover:bg-neutral-800/50 hover:text-white')
              }
            >
              <span
                aria-hidden
                className={'h-4 w-1 shrink-0 rounded-full ' + (active ? 'bg-white' : 'bg-transparent')}
              />
              <Icon size={18} className={active ? 'text-white' : 'text-neutral-400'} />
              {label}
            </button>
          )
        })}
      </nav>

      <div className="p-4">
        <div className="rounded-xl bg-neutral-900 p-4">
          <div className="flex items-center gap-2 text-sm font-medium text-white">
            <Database size={15} className="text-neutral-400" />
            قاعدة البيانات
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-neutral-400">
            <span
              className={
                'h-1.5 w-1.5 rounded-full ' + (info ? 'bg-success' : 'animate-pulse bg-warning')
              }
            />
            {info ? 'جاهزة ومتصلة' : 'جارٍ التهيئة...'}
          </div>
        </div>
        <p className="mt-3 text-center text-[11px] text-neutral-500">الإصدار {info?.version ?? '—'}</p>
      </div>
    </aside>
  )
}
