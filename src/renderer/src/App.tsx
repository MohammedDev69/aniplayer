import { Plus } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { AppInfo, ContinueItem, LibraryStats, MediaKind, PageId, TitleSummary } from '../../shared/types'
import { AddTitleModal } from './components/AddTitleModal'
import { Sidebar } from './components/Sidebar'
import { errorMessage } from './lib/format'
import { HomePage } from './pages/Home'
import { LibraryPage } from './pages/Library'
import { SettingsPage } from './pages/Settings'
import { TitlePage } from './pages/Title'

const PAGES: PageId[] = ['home', 'anime', 'manga', 'settings']

const PAGE_META: Record<PageId, { title: string; subtitle: string }> = {
  home: { title: 'الرئيسية', subtitle: 'نظرة عامة على مكتبتك' },
  anime: { title: 'الأنمي', subtitle: 'أعمال الأنمي في مكتبتك' },
  manga: { title: 'المانجا', subtitle: 'أعمال المانجا في مكتبتك' },
  settings: { title: 'الإعدادات', subtitle: 'معلومات النظام والتفضيلات' },
}

interface AddModalState {
  kind: MediaKind
  anilistId?: number
}

export default function App() {
  const [page, setPage] = useState<PageId>('home')
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [stats, setStats] = useState<LibraryStats | null>(null)
  const [library, setLibrary] = useState<TitleSummary[]>([])
  const [continueItems, setContinueItems] = useState<ContinueItem[]>([])
  const [libraryLoading, setLibraryLoading] = useState(true)
  const [selectedTitleId, setSelectedTitleId] = useState<number | null>(null)
  const [addModal, setAddModal] = useState<AddModalState | null>(null)
  const [rescanAllBusy, setRescanAllBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const navigatedRef = useRef(false)

  const reloadLibrary = useCallback(async () => {
    try {
      const [list, statsRes, continueRes] = await Promise.all([
        window.api.listLibrary(),
        window.api.getStats(),
        window.api.getContinueWatching(),
      ])
      setLibrary(list)
      setStats(statsRes)
      setContinueItems(continueRes)
    } catch (error) {
      console.error('فشل تحميل المكتبة', error)
    } finally {
      setLibraryLoading(false)
    }
  }, [])

  // تحديث الإحصائيات وقائمة "أكمل المشاهدة" عند حفظ تقدم جديد من المشغل
  useEffect(() => {
    const off = window.api.onDataChanged(() => {
      void reloadLibrary()
    })
    return off
  }, [reloadLibrary])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const [infoRes, saved] = await Promise.all([
          window.api.getAppInfo(),
          window.api.getSetting('ui.lastPage').catch(() => null),
        ])
        if (cancelled) return
        setInfo(infoRes)
        if (!navigatedRef.current && saved && (PAGES as string[]).includes(saved)) {
          setPage(saved as PageId)
        }
      } catch (error) {
        console.error('فشل تحميل بيانات التطبيق', error)
      }
      if (!cancelled) await reloadLibrary()
    })()
    return () => {
      cancelled = true
    }
  }, [reloadLibrary])

  function navigate(next: PageId) {
    navigatedRef.current = true
    setPage(next)
    setSelectedTitleId(null)
    setActionError(null)
    void window.api.setSetting('ui.lastPage', next).catch((error: unknown) => console.error(error))
  }

  function openTitle(titleId: number) {
    setSelectedTitleId(titleId)
  }

  function handleAdded(titleId: number, kind: MediaKind) {
    setAddModal(null)
    setPage(kind === 'manga' ? 'manga' : 'anime')
    setSelectedTitleId(titleId)
    void reloadLibrary()
  }

  function handleDeleted() {
    setSelectedTitleId(null)
    void reloadLibrary()
  }

  async function handleContinue(item: ContinueItem) {
    setActionError(null)
    try {
      if (item.kind === 'manga') await window.api.startReader(item.titleId, item.number)
      else await window.api.startPlayer(item.titleId, item.number)
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  async function handleRescanAll() {
    setRescanAllBusy(true)
    setActionError(null)
    try {
      await window.api.rescan(null)
      await reloadLibrary()
    } catch (error) {
      setActionError(errorMessage(error))
    } finally {
      setRescanAllBusy(false)
    }
  }

  const meta =
    selectedTitleId !== null
      ? { title: 'تفاصيل العمل', subtitle: 'الحلقات والمصادر والمعلومات' }
      : PAGE_META[page]

  return (
    <div dir="rtl" className="flex h-screen overflow-hidden bg-bg text-ink">
      <Sidebar page={page} onNavigate={navigate} info={info} />
      <main className="relative flex min-w-0 flex-1 flex-col">
        <div
          aria-hidden
          className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-brand/15 blur-3xl"
        />
        <header className="relative z-10 flex items-center justify-between gap-4 border-b border-border/70 bg-surface/50 px-8 py-4 backdrop-blur">
          <div className="min-w-0">
            <h1 className="text-xl font-extrabold">{meta.title}</h1>
            <p className="mt-0.5 text-sm text-muted">{meta.subtitle}</p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            {page !== 'settings' && (
              <button
                type="button"
                onClick={() => setAddModal({ kind: page === 'manga' ? 'manga' : 'anime' })}
                className="btn btn-primary px-4 py-2.5"
              >
                <Plus size={17} />
                إضافة عمل
              </button>
            )}
            <div className="hidden items-center gap-2 rounded-full border border-border bg-surface-2/80 px-4 py-1.5 text-xs text-muted lg:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              محلي • يعمل بدون إنترنت
            </div>
          </div>
        </header>
        <div className="relative z-10 min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-6xl px-8 py-8">
            {actionError && (
              <div
                data-testid="action-error"
                role="alert"
                className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-xs font-semibold text-red-300"
              >
                <span>{actionError}</span>
                <button
                  type="button"
                  onClick={() => setActionError(null)}
                  className="btn btn-ghost shrink-0 px-2.5 py-1 text-xs"
                >
                  إخفاء
                </button>
              </div>
            )}
            {selectedTitleId !== null ? (
              <TitlePage
                key={selectedTitleId}
                titleId={selectedTitleId}
                onBack={() => setSelectedTitleId(null)}
                onOpenTitle={openTitle}
                onAddRelated={(anilistId, kind) => setAddModal({ kind, anilistId })}
                onDeleted={handleDeleted}
                onChanged={() => void reloadLibrary()}
              />
            ) : page === 'home' ? (
              <HomePage
                info={info}
                stats={stats}
                hasLibrary={library.length > 0}
                continueItems={continueItems}
                onAdd={() => setAddModal({ kind: 'anime' })}
                onBrowse={() => navigate('anime')}
                onContinue={(item) => void handleContinue(item)}
              />
            ) : page === 'anime' || page === 'manga' ? (
              <LibraryPage
                kind={page}
                items={library}
                loading={libraryLoading}
                rescanning={rescanAllBusy}
                onOpen={openTitle}
                onAdd={() => setAddModal({ kind: page === 'manga' ? 'manga' : 'anime' })}
                onRescanAll={() => void handleRescanAll()}
              />
            ) : (
              <SettingsPage info={info} />
            )}
          </div>
        </div>
      </main>

      {addModal && (
        <AddTitleModal
          defaultKind={addModal.kind}
          initialAnilistId={addModal.anilistId ?? null}
          onClose={() => setAddModal(null)}
          onAdded={handleAdded}
          onOpenExisting={(titleId) => {
            setAddModal(null)
            openTitle(titleId)
          }}
        />
      )}
    </div>
  )
}
