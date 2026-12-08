import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { GameWord } from '../../../../shared/types'
import { Bubo } from '../../components/Bubo'
import { Kbd } from '../../components/ui'
import { t } from '../../lib/i18n'
import type { GameProps } from './Game'
import { shuffle } from './meta'

const SECONDS = 60
/** The last seconds, when the clock turns red. */
const HURRY = 10
const OPTIONS = 4
/** How long a wrong pick shows the right meaning before moving on. */
const SHOW_RIGHT_MS = 900

interface Question {
  word: GameWord
  options: GameWord[]
}

function makeQuestion(word: GameWord, words: GameWord[]): Question {
  const others = shuffle(words.filter((w) => w.wordId !== word.wordId)).slice(0, OPTIONS - 1)
  return { word, options: shuffle([word, ...others]) }
}

/** ⏱️ 60秒挑战: an English word, four Chinese meanings; as many right as possible in a minute. */
export function Sprint({
  words,
  sfx,
  report,
  pet,
  reaction,
  onFinish
}: GameProps): React.JSX.Element {
  const [first] = useState(() => {
    const cards = shuffle(words)
    return { deck: cards, question: makeQuestion(cards.pop()!, words) }
  })
  const deck = useRef(first.deck)
  const [question, setQuestion] = useState(first.question)
  const [picked, setPicked] = useState<number | null>(null)
  const [score, setScore] = useState(0)
  const [combo, setCombo] = useState(0)
  const [left, setLeft] = useState(SECONDS)
  const missed = useRef(new Map<number, GameWord>())
  const scoreRef = useRef(0)
  const finished = useRef(false)
  const urgent = left <= HURRY

  useEffect(() => {
    if (urgent) report('hurry')
    // Once, when the last seconds begin.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urgent])

  // The clock. Whatever is on screen when it runs out does not count.
  useEffect(() => {
    const end = performance.now() + SECONDS * 1000
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((end - performance.now()) / 1000))
      setLeft(remaining)
      if (remaining === 0 && !finished.current) {
        finished.current = true
        clearInterval(timer)
        onFinish({ score: scoreRef.current, total: 0, missed: [...missed.current.values()] })
      }
    }, 200)
    return () => clearInterval(timer)
    // Runs once for the round; onFinish is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const advance = (): void => {
    if (deck.current.length === 0) deck.current = shuffle(words)
    setQuestion(makeQuestion(deck.current.pop()!, words))
    setPicked(null)
  }

  const choose = (option: GameWord): void => {
    if (picked !== null || finished.current) return
    setPicked(option.wordId)
    if (option.wordId === question.word.wordId) {
      scoreRef.current++
      setScore(scoreRef.current)
      const run = combo + 1
      setCombo(run)
      sfx('correct')
      if (run >= 3) sfx('combo', run)
      report('right')
      setTimeout(advance, 250)
    } else {
      setCombo(0)
      missed.current.set(question.word.wordId, question.word)
      sfx('wrong')
      report('wrong')
      setTimeout(advance, SHOW_RIGHT_MS)
    }
  }

  const onKey = useRef<(e: KeyboardEvent) => void>(() => {})
  useLayoutEffect(() => {
    onKey.current = (e) => {
      const n = Number(e.key)
      if (!e.repeat && n >= 1 && n <= question.options.length) {
        e.preventDefault()
        choose(question.options[n - 1])
      }
    }
  })
  useEffect(() => {
    const handler = (e: KeyboardEvent): void => onKey.current(e)
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  return (
    <div className="animate-fade-in text-center">
      <div className="flex items-center justify-center gap-6 text-lg tabular">
        <span className={`font-semibold ${urgent ? 'text-bad-ink' : 'text-ink'}`}>⏱️ {left}s</span>
        <span className="text-ink-2">{t('答对 {n} 个', { n: score })}</span>
        {combo >= 3 && (
          <span key={combo} className="animate-pop font-semibold text-accent-text">
            🔥 ×{combo}
          </span>
        )}
      </div>
      <div className="mx-auto mt-3 h-2 max-w-md overflow-hidden rounded-full bg-surface-3">
        <div
          className={`h-full rounded-full transition-[width] duration-200 ${urgent ? 'bg-[var(--bad-ink)]' : 'bg-accent'}`}
          style={{ width: `${(left / SECONDS) * 100}%` }}
        />
      </div>

      {pet ? (
        // The pet asks the word.
        <div className="mx-auto mt-6 flex max-w-2xl items-center gap-5">
          <Bubo
            tone={pet.tone}
            wear={pet.wearing}
            reaction={reaction}
            label={pet.name}
            className="h-[210px] w-[230px] shrink-0"
          />
          <div className="relative flex min-h-40 min-w-0 flex-1 flex-col items-center justify-center gap-2 rounded-3xl border border-[var(--border)] bg-surface px-5 py-5">
            <span
              aria-hidden
              className="absolute top-1/2 -left-[9px] h-4 w-4 -translate-y-1/2 rotate-45 border-b border-l border-[var(--border)] bg-surface"
            />
            <h1
              key={question.word.wordId}
              className="animate-pop max-w-full text-[44px] leading-tight font-semibold wrap-anywhere"
            >
              {question.word.headword}
            </h1>
            <p aria-live="polite" className="min-h-6 text-base text-accent-text">
              {reaction?.line}
              {!!reaction?.bonus && ` +${reaction.bonus} ⭐`}
            </p>
          </div>
        </div>
      ) : (
        <h1 key={question.word.wordId} className="animate-pop mt-10 text-5xl font-semibold">
          {question.word.headword}
        </h1>
      )}

      <div className="mx-auto mt-8 grid max-w-2xl grid-cols-2 gap-3">
        {question.options.map((option, i) => {
          const isRight = option.wordId === question.word.wordId
          const tone =
            picked === null
              ? 'border-[var(--border)] bg-surface hover:bg-surface-2'
              : isRight
                ? 'border-transparent bg-good-bg text-good-ink'
                : picked === option.wordId
                  ? 'animate-shake border-transparent bg-bad-bg text-bad-ink'
                  : 'border-[var(--border)] bg-surface opacity-50'
          return (
            <button
              key={option.wordId}
              type="button"
              onClick={() => choose(option)}
              className={`flex min-h-20 cursor-pointer items-center gap-3 rounded-xl border-2 px-4 py-3 text-left text-lg! leading-snug! transition ${tone}`}
            >
              <Kbd>{i + 1}</Kbd>
              <span className="line-clamp-2">{option.defZh}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
