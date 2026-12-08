import { Star } from 'lucide-react'
import { t } from '../lib/i18n'

/** The stars there are to spend. */
export function StarCount({
  n,
  size = 18,
  className = ''
}: {
  n: number
  size?: number
  className?: string
}): React.JSX.Element {
  return (
    <span
      title={t('{n} 颗星星', { n })}
      className={`inline-flex items-center gap-1.5 font-semibold tabular ${className}`}
    >
      <Star size={size} className="fill-[#facc15] text-[#eab308]" aria-label={t('星星')} />
      {n}
    </span>
  )
}
