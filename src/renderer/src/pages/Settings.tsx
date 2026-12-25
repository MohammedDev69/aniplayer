import { Info, Settings as SettingsIcon } from 'lucide-react'
import type { AppInfo } from '../../../shared/types'

const UPCOMING = [
  'مسار مشغّل mpv وإعداداته',
  'تفضيلات الترجمة والصوت',
  'نسخ احتياطي واستيراد المكتبة',
  'ربط حساب AniList لمزامنة قائمة المشاهدة',
]

export function SettingsPage({ info }: { info: AppInfo | null }) {
  return (
    <div className="space-y-6">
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
