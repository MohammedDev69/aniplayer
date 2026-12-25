import { BookOpen, Clapperboard } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { AppInfo, LibraryStats, PageId } from '../../shared/types'
import { Sidebar } from './components/Sidebar'
import { ComingSoonPage } from './pages/ComingSoon'
import { HomePage } from './pages/Home'
import { SettingsPage } from './pages/Settings'

const PAGES: PageId[] = ['home', 'anime', 'manga', 'settings']

const PAGE_META: Record<PageId, { title: string; subtitle: string }> = {
  home: { title: 'الرئيسية', subtitle: 'نظرة عامة على مكتبتك' },
  anime: { title: 'الأنمي', subtitle: 'أعمال الأنمي في مكتبتك' },
  manga: { title: 'المانجا', subtitle: 'أعمال المانجا في مكتبتك' },
  settings: { title: 'الإعدادات', subtitle: 'معلومات النظام والتفضيلات' },
}

export default function App() {
  const [page, setPage] = useState<PageId>('home')
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [stats, setStats] = useState<LibraryStats | null>(null)
  const navigatedRef = useRef(false)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const [infoRes, statsRes, saved] = await Promise.all([
          window.api.getAppInfo(),
          window.api.getStats(),
          window.api.getSetting('ui.lastPage').catch(() => null),
        ])
        if (cancelled) return
        setInfo(infoRes)
        setStats(statsRes)
        if (!navigatedRef.current && saved && (PAGES as string[]).includes(saved)) {
          setPage(saved as PageId)
        }
      } catch (error) {
        console.error('فشل تحميل بيانات التطبيق', error)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  function navigate(next: PageId) {
    navigatedRef.current = true
    setPage(next)
    void window.api.setSetting('ui.lastPage', next).catch((error: unknown) => console.error(error))
  }

  const meta = PAGE_META[page]

  return (
    <div dir="rtl" className="flex h-screen overflow-hidden bg-bg text-ink">
      <Sidebar page={page} onNavigate={navigate} info={info} />
      <main className="relative flex min-w-0 flex-1 flex-col">
        <div
          aria-hidden
          className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-brand/15 blur-3xl"
        />
        <header className="relative z-10 flex items-center justify-between border-b border-border/70 bg-surface/50 px-8 py-5 backdrop-blur">
          <div>
            <h1 className="text-xl font-extrabold">{meta.title}</h1>
            <p className="mt-0.5 text-sm text-muted">{meta.subtitle}</p>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-border bg-surface-2/80 px-4 py-1.5 text-xs text-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            محلي • يعمل بدون إنترنت
          </div>
        </header>
        <div className="relative z-10 min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-6xl px-8 py-8">
            {page === 'home' && <HomePage info={info} stats={stats} />}
            {page === 'anime' && (
              <ComingSoonPage
                icon={Clapperboard}
                title="مكتبة الأنمي"
                description="هنا ستضيف أعمالك، تربطها بمجلداتك، وتشاهد الحلقات المتاحة وتكتشف الناقص تلقائياً."
                items={[
                  'البحث في AniList وإضافة العمل بكل تفاصيله',
                  'ربط مجلد الملفات مع نمط تسمية ومعاينة فورية',
                  'شبكة الحلقات: متاح، غير موجود، لم يُبث بعد',
                  'مشاهدة عبر mpv مع حفظ مكان التوقف تلقائيًا',
                ]}
              />
            )}
            {page === 'manga' && (
              <ComingSoonPage
                icon={BookOpen}
                title="مكتبة المانجا"
                description="نفس فكرة الأنمي، لكن للفصول: اربط مجلدات الفصول وتابع قراءتك من حيث توقفت."
                items={[
                  'قراءة ملفات CBZ ومجلدات الصور',
                  'حفظ رقم الصفحة وآخر فصل مقروء',
                  'كشف الفصول الناقصة مقارنة بعدد الفصول في AniList',
                ]}
              />
            )}
            {page === 'settings' && <SettingsPage info={info} />}
          </div>
        </div>
      </main>
    </div>
  )
}
