import { Archive, CircleAlert, CircleCheck, Download, Info, MonitorPlay, RefreshCw, Settings as SettingsIcon, Upload } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { AppInfo, MpvStatus } from '../../../shared/types'
import { errorMessage } from '../lib/format'

const UPCOMING = [
  'تخطي النهاية (Outro)',
  'مزامنة قائمة المشاهدة مع AniList (تتطلب تسجيل OAuth)',
]

const SOURCE_LABELS: Record<string, string> = {
  env: 'متغير البيئة ANIPLAYER_MPV_PATH',
  setting: 'المسار المحدد أدناه',
  bundled: 'النسخة المرفقة مع التطبيق (vendor/mpv)',
  path: 'من PATH في النظام',
}

export function SettingsPage({ info }: { info: AppInfo | null }) {
  const [mpv, setMpv] = useState<MpvStatus | null>(null)
  const [mpvInput, setMpvInput] = useState('')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [libBusy, setLibBusy] = useState<'refresh' | 'export' | 'import' | null>(null)
  const [libMessage, setLibMessage] = useState<string | null>(null)
  const [libError, setLibError] = useState<string | null>(null)

  async function runRefresh(): Promise<void> {
    setLibBusy('refresh')
    setLibMessage(null)
    setLibError(null)
    try {
      const res = await window.api.refreshMetadata()
      setLibMessage(
        res.total === 0
          ? 'المكتبة فارغة — لا يوجد ما يُحدَّث.'
          : `تم تحديث بيانات ${res.updated} من ${res.total} عمل${res.failed > 0 ? ` (فشل ${res.failed})` : ''}.`,
      )
    } catch (err) {
      setLibError(errorMessage(err))
    } finally {
      setLibBusy(null)
    }
  }

  async function runExport(): Promise<void> {
    setLibBusy('export')
    setLibMessage(null)
    setLibError(null)
    try {
      const res = await window.api.exportBackup()
      if (res.saved) {
        setLibMessage(`تم حفظ النسخة الاحتياطية (${res.counts?.titles ?? 0} عمل) في: ${res.path ?? ''}`)
      }
    } catch (err) {
      setLibError(errorMessage(err))
    } finally {
      setLibBusy(null)
    }
  }

  async function runImport(): Promise<void> {
    setLibBusy('import')
    setLibMessage(null)
    setLibError(null)
    try {
      const res = await window.api.importBackup()
      if (res.imported) {
        setLibMessage(
          `تم استيراد المكتبة: ${res.counts?.titles ?? 0} عمل، ${res.counts?.sources ?? 0} مصدر، ${res.counts?.progress ?? 0} سجل تقدم.` +
            (res.safetyBackupPath ? ` حُفظت نسخة أمان من مكتبتك السابقة في: ${res.safetyBackupPath}` : ''),
        )
      } else if (res.error) {
        setLibError(res.error)
      }
    } catch (err) {
      setLibError(errorMessage(err))
    } finally {
      setLibBusy(null)
    }
  }

  const refresh = useCallback(async () => {
    try {
      const [status, saved] = await Promise.all([
        window.api.getMpvStatus(),
        window.api.getSetting('mpv.path'),
      ])
      setMpv(status)
      setMpvInput(saved ?? '')
    } catch (err) {
      setError(errorMessage(err))
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  async function saveMpvPath(clear: boolean) {
    setSaving(true)
    setError(null)
    setMessage(null)
    try {
      await window.api.setSetting('mpv.path', clear ? '' : mpvInput.trim())
      await refresh()
      setMessage(
        clear
          ? 'تم مسح المسار المخصص؛ سيُستخدم المسار التلقائي.'
          : 'تم حفظ المسار. يُطبَّق عند بدء التشغيل التالي للمشغل.',
      )
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border bg-surface p-6">
        <div className="flex items-center gap-2">
          <MonitorPlay size={17} className="text-brand-2" />
          <h2 className="font-bold">المشغّل (mpv)</h2>
        </div>

        <div className="mt-4 rounded-xl border border-border bg-surface-2/50 p-4 text-sm">
          {mpv?.path ? (
            <>
              <p className="flex items-center gap-2 font-semibold text-emerald-300">
                <CircleCheck size={16} /> mpv جاهز
              </p>
              <p dir="ltr" className="mt-2 break-all text-right text-xs text-muted">
                {mpv.path}
              </p>
              <p className="mt-1 text-[11px] text-muted">
                المصدر: {mpv.source ? (SOURCE_LABELS[mpv.source] ?? mpv.source) : '—'}
              </p>
            </>
          ) : (
            <>
              <p className="flex items-center gap-2 font-semibold text-amber-300">
                <CircleAlert size={16} /> mpv غير موجود
              </p>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                شغّل الأمر التالي من مجلد المشروع لتنزيله تلقائياً، أو حدّد مسار mpv.exe أدناه:
              </p>
              <code
                dir="ltr"
                className="mt-2 inline-block rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-brand-2"
              >
                npm run setup:mpv
              </code>
            </>
          )}
        </div>

        <div className="mt-4">
          <label className="mb-1.5 block text-xs font-semibold text-muted">
            مسار مخصص لـ mpv.exe (اختياري)
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              dir="ltr"
              value={mpvInput}
              onChange={(event) => setMpvInput(event.target.value)}
              placeholder="C:\mpv\mpv.exe"
              className="field flex-1 text-left"
              aria-label="مسار mpv.exe"
            />
            <div className="flex gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveMpvPath(false)}
                className="btn btn-primary shrink-0"
              >
                حفظ المسار
              </button>
              {mpvInput.trim() !== '' && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void saveMpvPath(true)}
                  className="btn btn-ghost shrink-0"
                >
                  مسح
                </button>
              )}
            </div>
          </div>
          {message && <p className="mt-2 text-xs font-semibold text-emerald-300">{message}</p>}
          {error && <p className="mt-2 text-xs font-semibold text-red-300">{error}</p>}
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-6">
        <div className="flex items-center gap-2">
          <Archive size={17} className="text-brand-2" />
          <h2 className="font-bold">المكتبة والنسخ الاحتياطي</h2>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          تُفحص المكتبة تلقائياً عند كل تشغيل. هنا يمكنك تحديث ميتاداتا الأعمال من AniList، أو حفظ/استعادة نسخة من
          المكتبة (الأعمال، المصادر، التقدم، العلامات، التفضيلات، الإعدادات) — ملفات الوسائط نفسها لا تُنسخ.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="refresh-metadata"
            disabled={libBusy !== null}
            onClick={() => void runRefresh()}
            className="btn btn-secondary"
          >
            <RefreshCw size={15} className={libBusy === 'refresh' ? 'animate-spin' : ''} />
            {libBusy === 'refresh' ? 'جارٍ التحديث...' : 'تحديث البيانات من AniList'}
          </button>
          <button
            type="button"
            data-testid="export-backup"
            disabled={libBusy !== null}
            onClick={() => void runExport()}
            className="btn btn-secondary"
          >
            <Download size={15} />
            تصدير نسخة احتياطية
          </button>
          <button
            type="button"
            data-testid="import-backup"
            disabled={libBusy !== null}
            onClick={() => void runImport()}
            className="btn btn-secondary"
          >
            <Upload size={15} />
            استيراد نسخة احتياطية
          </button>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-muted">
          الاستيراد يستبدل المكتبة الحالية بالكامل بعد تأكيد، ثم يعيد فحص الملفات.
        </p>
        {libMessage && (
          <p data-testid="library-message" className="mt-3 break-all text-xs font-semibold text-emerald-300">
            {libMessage}
          </p>
        )}
        {libError && (
          <p data-testid="library-error" className="mt-3 text-xs font-semibold text-red-300">
            {libError}
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-surface p-6">
        <div className="flex items-center gap-2">
          <Info size={17} className="text-brand-2" />
          <h2 className="font-bold">معلومات النظام</h2>
        </div>
        <dl className="mt-5 divide-y divide-border/70 text-sm">
          <Row label="اسم التطبيق" value={info?.name} />
          <Row label="الإصدار" value={info?.version} />
          <Row label="Electron" value={info?.electron} ltr />
          <Row label="Node.js" value={info?.node} ltr />
          <Row label="Chromium" value={info?.chrome} ltr />
          <Row label="مسار قاعدة البيانات" value={info?.dbPath} ltr wrap />
        </dl>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-6">
        <div className="flex items-center gap-2">
          <SettingsIcon size={17} className="text-brand-2" />
          <h2 className="font-bold">إعدادات قادمة</h2>
        </div>
        <ul className="mt-4 space-y-2.5 text-sm text-muted">
          {UPCOMING.map((item) => (
            <li key={item} className="flex items-center gap-2.5">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-2/70" />
              {item}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

function Row({
  label,
  value,
  ltr,
  wrap,
}: {
  label: string
  value?: string
  ltr?: boolean
  wrap?: boolean
}) {
  return (
    <div className="flex items-start justify-between gap-6 py-3">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd
        dir={ltr ? 'ltr' : undefined}
        className={'font-semibold text-ink ' + (wrap ? 'break-all text-right' : '')}
      >
        {value ?? '—'}
      </dd>
    </div>
  )
}
