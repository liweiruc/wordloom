import { Shirt } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { PetView } from '../../../shared/types'
import { t } from '../lib/i18n'
import { petImage } from '../lib/pet'
import { tapReaction, useReactions } from '../lib/reactions'
import { useSfx } from '../lib/sfx'
import { Bubo } from './Bubo'
import { StarCount } from './StarCount'
import { Button } from './ui'

/** How many stars there were today, and whether games still bring any. */
export function StarsToday({ stars }: { stars: PetView['stars'] }): React.JSX.Element {
  return (
    <>
      {t('今天赚了 {n} 颗星星。', { n: stars.today })}{' '}
      {stars.gameRoundsLeft > 0
        ? t('今天还有 {n} 局游戏能赚星星。', { n: stars.gameRoundsLeft })
        : t('今天的游戏星星领完啦，复习还能继续赚星星。')}
    </>
  )
}

/** The pet on 乐园, with the way to its wardrobe. */
export function PetPanel({ view }: { view: PetView }): React.JSX.Element {
  const sfx = useSfx()
  const { reaction, react } = useReactions()
  const { pet, stars, studiedToday } = view
  const frame =
    'flex items-center gap-6 rounded-2xl border border-[var(--border)] bg-surface px-6 py-4'

  if (!pet) {
    return (
      <div className={frame}>
        <img src={petImage('tone-milk')} alt="" className="h-32 w-32 object-contain" />
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-semibold">{t('领养一只泡泡团子')}</h2>
          <p className="mt-1 text-sm text-ink-2">
            {t('它会陪你学单词。复习答对、玩游戏都能赚星星，用星星给它买装扮。')}
          </p>
        </div>
        <Link to="/wardrobe">
          <Button size="lg" variant="primary">
            {t('去看看')}
          </Button>
        </Link>
      </div>
    )
  }
  return (
    <div className={frame}>
      <Bubo
        tone={pet.tone}
        wear={pet.wearing}
        mood={studiedToday ? 'idle' : 'sleep'}
        reaction={reaction}
        onTap={() => {
          sfx('tap')
          react(tapReaction(studiedToday))
        }}
        label={pet.name}
        className="h-40 w-40 shrink-0"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-4">
          <h2 className="text-2xl font-semibold">{pet.name}</h2>
          <StarCount n={stars.balance} size={22} className="text-2xl" />
        </div>
        <p className="mt-2 text-sm text-ink-2">
          <StarsToday stars={stars} />
        </p>
        <p aria-live="polite" className="mt-1 text-sm text-accent-text">
          {reaction?.line ??
            (studiedToday
              ? t('{name}今天很开心！', { name: pet.name })
              : t('{name}在睡觉，复习一下它就醒啦。', { name: pet.name }))}
        </p>
      </div>
      <Link to="/wardrobe">
        <Button size="lg" icon={<Shirt size={18} />}>
          {t('换装')}
        </Button>
      </Link>
    </div>
  )
}
