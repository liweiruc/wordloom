import type { ReactNode } from 'react'
import type { PetView } from '../../../shared/types'
import type { Mood } from '../bubo/view'
import { t } from '../lib/i18n'
import type { Reaction } from '../lib/reactions'
import { Bubo } from './Bubo'

/** What the pet says: its tail points left beside the pet, and down (from lg) above it. */
function Speech({ reaction }: { reaction: Reaction }): React.JSX.Element {
  return (
    <div
      key={reaction.id}
      className="animate-say relative max-w-[300px] rounded-2xl border border-[var(--border)] bg-surface px-4 py-2.5 text-base lg:max-w-[216px] lg:text-center"
    >
      {reaction.line}
      {!!reaction.bonus && (
        <strong className="block text-accent-text">
          {t('再送你 {n} 颗星星', { n: reaction.bonus })}
        </strong>
      )}
      <span
        aria-hidden
        className="absolute top-1/2 -left-[7px] h-3 w-3 -translate-y-1/2 rotate-45 border-b border-l border-[var(--border)] bg-surface lg:top-auto lg:-bottom-[7px] lg:left-1/2 lg:-translate-x-1/2 lg:translate-y-0 lg:-rotate-45"
      />
    </div>
  )
}

/**
 * A card or a game with the pet keeping company: beside it on a wide screen, where it stays in
 * view while the card scrolls, and above it on a narrow one. Without a pet, just the card.
 */
export function WithCompanion({
  pet,
  mood = 'idle',
  reaction,
  width,
  children
}: {
  pet: PetView['pet']
  mood?: Mood
  reaction: Reaction | null
  /** The card's widest, as a class. */
  width: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <main className="min-h-0 flex-1 [container-type:size] overflow-y-auto">
      <div className="mx-auto flex min-h-full max-w-[1120px] flex-col justify-center px-8 lg:flex-row-reverse lg:gap-8">
        {pet && (
          <aside
            aria-label={pet.name}
            className="mx-auto flex w-full max-w-[780px] shrink-0 items-center gap-3 pt-5 lg:sticky lg:top-0 lg:mx-0 lg:h-[100cqh] lg:w-[216px] lg:flex-col-reverse lg:justify-center lg:gap-1 lg:self-start lg:pt-0"
          >
            <Bubo
              tone={pet.tone}
              wear={pet.wearing}
              mood={mood}
              reaction={reaction}
              label={pet.name}
              className="h-[116px] w-[116px] shrink-0 lg:h-[216px] lg:w-[216px]"
            />
            <div
              aria-live="polite"
              className="flex min-w-0 items-center lg:min-h-[108px] lg:items-end"
            >
              {reaction?.line && <Speech reaction={reaction} />}
            </div>
          </aside>
        )}
        <div
          className={`mx-auto w-full min-w-0 lg:self-center ${pet ? 'pt-4 pb-10 lg:mx-0 lg:py-10' : 'py-10'} ${width}`}
        >
          {children}
        </div>
      </div>
    </main>
  )
}
