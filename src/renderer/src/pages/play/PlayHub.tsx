import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { BadgeBook, BadgeId, PetView } from '../../../../shared/types'
import { Page } from '../../components/ui'
import { api, errorText } from '../../lib/api'
import { t } from '../../lib/i18n'
import { useApp } from '../../lib/useApp'
import { GAMES } from './meta'
import { PetSection } from './Pet'
import { NewStickers, StickerBook } from './Stickers'

export default function PlayHub(): React.JSX.Element {
  const { toast } = useApp()
  const [book, setBook] = useState<BadgeBook | null>(null)
  const [fresh, setFresh] = useState<BadgeId[]>([])
  const [pet, setPet] = useState<PetView | null>(null)

  useEffect(() => {
    let cancelled = false
    api.fun
      .badges()
      .then((b) => {
        if (cancelled) return
        setBook(b)
        setFresh(b.newlyEarned)
      })
      .catch((err) => toast(errorText(err), 'error'))
    api.pet
      .get()
      .then((v) => {
        if (!cancelled) setPet(v)
      })
      .catch((err) => toast(errorText(err), 'error'))
    return () => {
      cancelled = true
    }
  }, [toast])

  return (
    <Page>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">{t('乐园')}</h1>
        <p className="mt-1 text-sm text-ink-2">
          {t('用学过的词玩小游戏。游戏是额外练习，不影响复习计划。')}
        </p>
      </div>

      {pet && (
        <div className="mb-8">
          <PetSection view={pet} onChange={setPet} />
        </div>
      )}

      <div className="grid grid-cols-2 gap-4">
        {GAMES.map((g) => (
          <Link
            key={g.id}
            to={`/play/${g.id}`}
            className="group flex items-center gap-5 rounded-2xl border border-[var(--border)] bg-surface p-6 transition hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98]"
          >
            <span className="text-5xl transition group-hover:scale-110">{g.emoji}</span>
            <span>
              <span className="block text-xl font-semibold">{t(g.name)}</span>
              <span className="mt-1 block text-sm text-ink-2">{t(g.desc)}</span>
            </span>
          </Link>
        ))}
      </div>

      {book && <StickerBook book={book} />}
      {fresh.length > 0 && <NewStickers ids={fresh} onClose={() => setFresh([])} />}
    </Page>
  )
}
