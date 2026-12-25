import { CircleCheck, type LucideIcon } from 'lucide-react'

interface ComingSoonPageProps {
  icon: LucideIcon
  title: string
  description: string
  items: string[]
}

export function ComingSoonPage({ icon: Icon, title, description, items }: ComingSoonPageProps) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="w-full max-w-2xl rounded-3xl border border-dashed border-border bg-surface/70 px-8 py-12 text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-brand/15 text-brand-2">
          <Icon size={30} />
        </span>
        <span className="mt-5 inline-block rounded-full border border-border bg-surface-2 px-3 py-1 text-[11px] font-semibold text-muted">
          قيد التطوير — المرحلة القادمة
        </span>
        <h2 className="mt-3 text-2xl font-extrabold">{title}</h2>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-muted">{description}</p>
        <ul className="mx-auto mt-7 max-w-md space-y-3 text-right text-sm">
          {items.map((item) => (
            <li key={item} className="flex items-start gap-2.5">
              <CircleCheck size={17} className="mt-0.5 shrink-0 text-brand-2" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
