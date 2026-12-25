import { Film } from 'lucide-react'
import { useEffect, useState } from 'react'

interface CoverProps {
  url: string | null
  alt?: string
  className?: string
  iconSize?: number
}

/** غلاف مع بديل أنيق عند غياب الصورة أو فشل تحميلها (أوفلاين). */
export function Cover({ url, alt, className = '', iconSize = 28 }: CoverProps) {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [url])

  if (!url || failed) {
    return (
      <div
        aria-hidden
        className={
          'flex items-center justify-center bg-linear-to-br from-brand/25 via-surface-2 to-surface text-muted/50 ' +
          className
        }
      >
        <Film size={iconSize} />
      </div>
    )
  }
  return (
    <img
      src={url}
      alt={alt ?? ''}
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  )
}
